import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { parseUserAgent } from "@/lib/device-utils";
import { cookies } from "next/headers";
import type { UserDeviceSession } from "@/types";
import crypto from "crypto";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { idToken, portal, isHeartbeat, clientType } = body;

    // ── 1. Silent Heartbeat Refresh (Keeps Active Sessions Fresh) ──
    if (isHeartbeat) {
      const cookieStore = await cookies();
      const sessionId = cookieStore.get("cctv_session_id")?.value;
      
      if (sessionId) {
        try {
          await adminDb.collection("user_sessions").doc(sessionId).set({
            last_active_at: new Date().toISOString()
          }, { merge: true });
        } catch (dbErr) {
          console.warn("Heartbeat timestamp update warning:", dbErr);
        }
        return NextResponse.json({ status: "success", refreshed: true }, { status: 200 });
      }

      // If idToken is provided in heartbeat, verify it to keep session alive
      if (idToken) {
        try {
          await adminAuth.verifyIdToken(idToken);
          return NextResponse.json({ status: "success", refreshed: true }, { status: 200 });
        } catch {
          return NextResponse.json({ error: "Invalid token" }, { status: 401 });
        }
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
        maxAge: (1000 * 60 * 60 * 24 * 5) / 1000,
        httpOnly: true,
        secure: false,
        path: "/",
        sameSite: "lax",
      });
      return response;
    }

    // Detect client mode: PWA Standalone / Desktop App gets 30-day persistent session
    const isPwa = clientType === "pwa";
    const expiresIn = isPwa
      ? 1000 * 60 * 60 * 24 * 30 // 30 Days for PWA / Desktop App
      : 1000 * 60 * 60 * 24 * 5;  // 5 Days for Standard Web Browser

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
    const sessionId = crypto.randomUUID();

    // Store in active device sessions ledger
    const sessionRecord: UserDeviceSession = {
      id: sessionId,
      uid: decoded.uid,
      email: decoded.email || decoded.phone_number || "User",
      role,
      client_type: isPwa ? "pwa" : "browser",
      device_name: deviceInfo.deviceName,
      os: deviceInfo.os,
      browser: deviceInfo.browser,
      device_type: deviceInfo.deviceType,
      ip_address: ip,
      status: "active",
      created_at: new Date().toISOString(),
      last_active_at: new Date().toISOString(),
    };

    try {
      await adminDb.collection("user_sessions").doc(sessionId).set(sessionRecord);
    } catch (dbErr) {
      console.warn("Session ledger write warning:", dbErr);
    }

    const response = NextResponse.json(
      { status: "success", role, clientType: isPwa ? "pwa" : "browser", sessionId },
      { status: 200 }
    );

    const cookieOptions = {
      maxAge: expiresIn / 1000,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      sameSite: "lax" as const,
    };

    // Set unique session ID tracker cookie
    response.cookies.set({
      name: "cctv_session_id",
      value: sessionId,
      ...cookieOptions,
    });

    // Set role-specific cookies. If they explicitly logged into the customer portal,
    // enforce a customer_session even if they are an admin.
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
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function DELETE() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("cctv_session_id")?.value;

  if (sessionId) {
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
  response.cookies.set({ name: "cctv_session_id", value: "", maxAge: 0, path: "/" });
  response.cookies.set({ name: "customer_session", value: "", maxAge: 0, path: "/" });
  response.cookies.set({ name: "admin_session", value: "", maxAge: 0, path: "/" });
  response.cookies.set({ name: "partner_session", value: "", maxAge: 0, path: "/" });
  response.cookies.set({ name: "installer_session", value: "", maxAge: 0, path: "/" });

  return response;
}
