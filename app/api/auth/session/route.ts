import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { parseUserAgent } from "@/lib/device-utils";
import { verifySession } from "@/lib/auth-server";
import { getDashboardPathForRole } from "@/lib/auth-lock-policy";
import { cookies } from "next/headers";
import { invalidateSessionRevocationCache } from "@/lib/auth-server";
import type { UserDeviceSession } from "@/types";
import crypto from "crypto";

// Firebase Auth session cookies strictly enforce a maximum duration of 14 days (2 weeks).
// Setting > 14 days causes Firebase Admin SDK to throw `auth/invalid-session-cookie-duration`.
const PWA_SESSION_EXPIRATION_MS = 1000 * 60 * 60 * 24 * 14; // 14 Days (Firebase maximum)
const BROWSER_SESSION_EXPIRATION_MS = 1000 * 60 * 60 * 24 * 5; // 5 Days for Standard Web Browser

export async function GET() {
  try {
    const session = await verifySession();
    if (!session.isAuthenticated || !session.role) {
      return NextResponse.json({ isAuthenticated: false, role: null, dashboardPath: null });
    }
    return NextResponse.json({
      isAuthenticated: true,
      role: session.role,
      dashboardPath: getDashboardPathForRole(session.role),
    });
  } catch {
    return NextResponse.json({ isAuthenticated: false, role: null, dashboardPath: null });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { idToken, portal, isHeartbeat, clientType } = body;

    // ── 1. Silent Heartbeat Refresh (Keeps Active Sessions Fresh & Rolls Expiration) ──
    if (isHeartbeat) {
      const cookieStore = await cookies();
      const sessionId = cookieStore.get("cctv_session_id")?.value;

      if (sessionId) {
        try {
          await adminDb.collection("user_sessions").doc(sessionId).set(
            {
              last_active_at: new Date().toISOString(),
            },
            { merge: true }
          );
        } catch (dbErr) {
          console.warn("Heartbeat timestamp update warning:", dbErr);
        }
      }

      // If idToken is provided in heartbeat, refresh session cookie to roll the 14-day window forward
      if (idToken) {
        try {
          const isPwa = clientType === "pwa";
          const expiresIn = isPwa ? PWA_SESSION_EXPIRATION_MS : BROWSER_SESSION_EXPIRATION_MS;
          const sessionCookie = await adminAuth.createSessionCookie(idToken, { expiresIn });
          const decoded = await adminAuth.verifyIdToken(idToken);
          const role = decoded.role || "customer";

          const response = NextResponse.json({ status: "success", refreshed: true }, { status: 200 });

          const cookieOptions = {
            maxAge: expiresIn / 1000,
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            path: "/",
            sameSite: "lax" as const,
          };

          if (portal === "customer" || role === "customer") {
            response.cookies.set({ name: "customer_session", value: sessionCookie, ...cookieOptions });
          } else if (role === "partner") {
            response.cookies.set({ name: "partner_session", value: sessionCookie, ...cookieOptions });
          } else if (role === "installer") {
            response.cookies.set({ name: "installer_session", value: sessionCookie, ...cookieOptions });
          } else {
            response.cookies.set({ name: "admin_session", value: sessionCookie, ...cookieOptions });
          }

          if (sessionId) {
            response.cookies.set({ name: "cctv_session_id", value: sessionId, ...cookieOptions });
          }
          if (isPwa) {
            response.cookies.set({
              name: "cctv_pwa_app",
              value: "1",
              maxAge: expiresIn / 1000,
              httpOnly: false,
              secure: process.env.NODE_ENV === "production",
              path: "/",
              sameSite: "lax" as const,
            });
          }

          return response;
        } catch (refreshErr) {
          console.warn("Session cookie refresh warning:", refreshErr);
          if (sessionId) {
            return NextResponse.json({ status: "success", refreshed: true }, { status: 200 });
          }
          return NextResponse.json({ error: "Invalid token" }, { status: 401 });
        }
      }

      if (sessionId) {
        return NextResponse.json({ status: "success", refreshed: true }, { status: 200 });
      }

      return NextResponse.json({ error: "No active session to refresh" }, { status: 400 });
    }

    // ── 2. Standard Session Creation ──
    if (!idToken) {
      return NextResponse.json({ error: "Missing ID token" }, { status: 400 });
    }

    // Allow mock token in local development for E2E testing
    if (idToken === "mock-jwt-token" && process.env.NODE_ENV !== "production") {
      const response = NextResponse.json({ status: "success" }, { status: 200 });
      response.cookies.set({
        name: "admin_session",
        value: "mock_session_cookie",
        maxAge: BROWSER_SESSION_EXPIRATION_MS / 1000,
        httpOnly: true,
        secure: false,
        path: "/",
        sameSite: "lax",
      });
      return response;
    }

    // Detect client mode: PWA Standalone / Desktop App gets maximum 14-day persistent session
    // (Firebase Admin SDK enforces: 5 minutes <= expiresIn <= 14 days)
    const isPwa = clientType === "pwa";
    const expiresIn = isPwa ? PWA_SESSION_EXPIRATION_MS : BROWSER_SESSION_EXPIRATION_MS;

    // Create session cookie
    const sessionCookie = await adminAuth.createSessionCookie(idToken, { expiresIn });
    const decoded = await adminAuth.verifyIdToken(idToken);
    const role = decoded.role || "customer";

    // Parse Device Information & User-Agent
    const userAgent = request.headers.get("user-agent") || "";
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "127.0.0.1";
    const deviceInfo = parseUserAgent(userAgent, isPwa);
    const cookieStore = await cookies();
    const existingDeviceId = cookieStore.get("cctv_device_id")?.value?.trim();
    const deviceId =
      existingDeviceId && /^[a-zA-Z0-9_-]{8,80}$/.test(existingDeviceId)
        ? existingDeviceId
        : crypto.randomUUID();
    const normalizedClientType: "pwa" | "browser" = isPwa ? "pwa" : "browser";
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    let sessionId: string = crypto.randomUUID();
    let reusedExistingSession = false;

    // Deduplicate concurrent login races (<=15s), supersede older sessions from the same device_id,
    // and auto-expire stale sessions (>14d PWA / >5d Browser) in a single non-blocking pass.
    try {
      const existingSnap = await adminDb
        .collection("user_sessions")
        .where("uid", "==", decoded.uid)
        .where("status", "==", "active")
        .get();

      const batch = adminDb.batch();
      let batchWrites = 0;

      for (const doc of existingSnap.docs) {
        const d = doc.data() as UserDeviceSession;
        const lastMs = new Date(d.last_active_at || d.created_at || 0).getTime();
        const createdMs = new Date(d.created_at || 0).getTime();
        const maxIdleMs =
          d.client_type === "pwa" ? PWA_SESSION_EXPIRATION_MS : BROWSER_SESSION_EXPIRATION_MS;

        // 1. Auto-expire stale session past Firebase cookie TTL
        if (Number.isFinite(lastMs) && nowMs - lastMs > maxIdleMs) {
          batch.set(
            doc.ref,
            { status: "revoked", revoked_at: nowIso, revoked_reason: "expired_ttl" },
            { merge: true }
          );
          invalidateSessionRevocationCache(doc.id);
          batchWrites++;
          continue;
        }

        // 2. Reuse concurrent duplicate POST from same login flow (<= 15s apart)
        const sameSignature =
          d.client_type === normalizedClientType &&
          d.os === deviceInfo.os &&
          d.browser === deviceInfo.browser &&
          (d.ip_address === ip || (existingDeviceId && d.device_id === deviceId));
        if (
          !reusedExistingSession &&
          sameSignature &&
          Number.isFinite(createdMs) &&
          nowMs - createdMs <= 15000
        ) {
          sessionId = doc.id;
          reusedExistingSession = true;
          batch.set(
            doc.ref,
            {
              device_id: deviceId,
              last_active_at: nowIso,
              ip_address: ip,
              role,
            },
            { merge: true }
          );
          batchWrites++;
          continue;
        }

        // 3. Supersede prior active session belonging to the exact same device profile
        if (
          existingDeviceId &&
          d.device_id === deviceId &&
          d.client_type === normalizedClientType
        ) {
          batch.set(
            doc.ref,
            { status: "revoked", revoked_at: nowIso, revoked_reason: "replaced_by_same_device" },
            { merge: true }
          );
          invalidateSessionRevocationCache(doc.id);
          batchWrites++;
        }
      }

      if (!reusedExistingSession) {
        const sessionRecord: UserDeviceSession = {
          id: sessionId,
          uid: decoded.uid,
          email: decoded.email || decoded.phone_number || "User",
          role,
          client_type: normalizedClientType,
          device_name: deviceInfo.deviceName,
          os: deviceInfo.os,
          browser: deviceInfo.browser,
          device_type: deviceInfo.deviceType,
          ip_address: ip,
          device_id: deviceId,
          status: "active",
          created_at: nowIso,
          last_active_at: nowIso,
        };
        batch.set(adminDb.collection("user_sessions").doc(sessionId), sessionRecord);
        batchWrites++;
      }

      if (batchWrites > 0) {
        await batch.commit();
      }
    } catch (dbErr) {
      console.warn("Session ledger write warning:", dbErr);
    }

    const response = NextResponse.json(
      {
        status: "success",
        role,
        dashboardPath: getDashboardPathForRole(role),
        clientType: normalizedClientType,
        sessionId,
      },
      { status: 200 }
    );

    const cookieOptions = {
      maxAge: expiresIn / 1000,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      sameSite: "lax" as const,
    };

    // Persistent anonymous per-browser-profile ID (prevents duplicate rows on re-login)
    response.cookies.set({
      name: "cctv_device_id",
      value: deviceId,
      maxAge: 60 * 60 * 24 * 365,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      sameSite: "lax" as const,
    });

    // Set unique session ID tracker cookie
    response.cookies.set({
      name: "cctv_session_id",
      value: sessionId,
      ...cookieOptions,
    });

    if (isPwa) {
      response.cookies.set({
        name: "cctv_pwa_app",
        value: "1",
        maxAge: expiresIn / 1000,
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        path: "/",
        sameSite: "lax" as const,
      });
    }

    // Set role-specific cookies
    if (portal === "customer" || role === "customer") {
      response.cookies.set({ name: "customer_session", value: sessionCookie, ...cookieOptions });
    } else if (role === "partner") {
      response.cookies.set({ name: "partner_session", value: sessionCookie, ...cookieOptions });
    } else if (role === "installer") {
      response.cookies.set({ name: "installer_session", value: sessionCookie, ...cookieOptions });
    } else {
      response.cookies.set({ name: "admin_session", value: sessionCookie, ...cookieOptions });
    }

    return response;
  } catch (error: unknown) {
    console.error("Session creation error:", error);
    const message = error instanceof Error ? error.message : "Unauthorized";
    return NextResponse.json({ error: message }, { status: 401 });
  }
}

export async function DELETE() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("cctv_session_id")?.value;

  if (sessionId) {
    invalidateSessionRevocationCache(sessionId);
    try {
      await adminDb.collection("user_sessions").doc(sessionId).set(
        {
          status: "revoked",
          revoked_at: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (dbErr) {
      console.warn("Session ledger logout warning:", dbErr);
    }
  }

  const response = NextResponse.json({ status: "success" }, { status: 200 });

  // Clear all role session cookies & session ID
  response.cookies.set({ name: "cctv_pwa_app", value: "", maxAge: 0, path: "/" });
  response.cookies.set({ name: "cctv_session_id", value: "", maxAge: 0, path: "/" });
  response.cookies.set({ name: "customer_session", value: "", maxAge: 0, path: "/" });
  response.cookies.set({ name: "admin_session", value: "", maxAge: 0, path: "/" });
  response.cookies.set({ name: "partner_session", value: "", maxAge: 0, path: "/" });
  response.cookies.set({ name: "installer_session", value: "", maxAge: 0, path: "/" });

  return response;
}
