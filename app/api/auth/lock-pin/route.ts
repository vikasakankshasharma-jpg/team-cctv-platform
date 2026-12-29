import { NextResponse } from "next/server";
import { verifySession } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { cookies } from "next/headers";
import crypto from "crypto";

const MAX_PIN_ATTEMPTS = 5;

function hashPin(pin: string, salt: string): string {
  return crypto.scryptSync(pin, salt, 32).toString("hex");
}

function verifyPinHash(pin: string, salt: string, storedHash: string): boolean {
  const computed = Buffer.from(hashPin(pin, salt), "hex");
  const expected = Buffer.from(storedHash, "hex");
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

export async function GET() {
  try {
    const session = await verifySession();
    if (!session.isAuthenticated || !session.user?.uid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const doc = await adminDb.collection("staff_security").doc(session.user.uid).get();
    const data = doc.exists ? doc.data() : null;

    return NextResponse.json({
      hasPin: Boolean(data?.pin_hash && data?.pin_salt),
      hasBiometric: false, // Disabled until full WebAuthn challenge/assertion verification is enabled
      updatedAt: data?.updated_at || null,
    });
  } catch (err) {
    console.error("Lock PIN status error:", err);
    return NextResponse.json({ error: "Failed to check security settings" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await verifySession();
    if (!session.isAuthenticated || !session.user?.uid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const uid = session.user.uid;
    const body = await request.json();
    const { action, pin, currentPin, credentialId } = body || {};

    const docRef = adminDb.collection("staff_security").doc(uid);
    const docSnap = await docRef.get();
    const existing = docSnap.exists ? docSnap.data() : null;

    // ── 1. Set or Change 4-Digit Quick Lock PIN ──
    if (action === "set") {
      if (!/^\d{4}$/.test(String(pin || ""))) {
        return NextResponse.json(
          { error: "PIN must be exactly 4 numeric digits." },
          { status: 400 }
        );
      }

      // If a PIN already exists, require currentPin to change it
      if (existing?.pin_hash && existing?.pin_salt) {
        if (!currentPin || !verifyPinHash(String(currentPin), existing.pin_salt, existing.pin_hash)) {
          return NextResponse.json(
            { error: "Current 4-digit PIN is incorrect." },
            { status: 403 }
          );
        }
      }

      const salt = crypto.randomBytes(16).toString("hex");
      const hashed = hashPin(String(pin), salt);

      await docRef.set(
        {
          uid,
          email: session.user.email || session.user.phone_number || "Staff",
          pin_hash: hashed,
          pin_salt: salt,
          failed_attempts: 0,
          updated_at: new Date().toISOString(),
        },
        { merge: true }
      );

      return NextResponse.json({ status: "success", hasPin: true });
    }

    // ── 2. Verify 4-Digit Quick Lock PIN ──
    if (action === "verify") {
      if (!existing?.pin_hash || !existing?.pin_salt) {
        return NextResponse.json(
          { error: "No Quick Lock PIN configured yet.", noPinConfigured: true },
          { status: 400 }
        );
      }

      const attempts = Number(existing.failed_attempts || 0);
      if (attempts >= MAX_PIN_ATTEMPTS) {
        // Server-side revocation on lockout so attacker cannot keep using the locked session
        const cookieStore = await cookies();
        const sessionId = cookieStore.get("cctv_session_id")?.value;
        if (sessionId) {
          await adminDb.collection("user_sessions").doc(sessionId).set(
            { status: "revoked", revoked_at: new Date().toISOString(), revoked_reason: "pin_lockout" },
            { merge: true }
          ).catch(() => {});
        }
        return NextResponse.json(
          {
            error: "Too many incorrect PIN attempts. Please sign in again.",
            forceRelogin: true,
          },
          { status: 429 }
        );
      }

      const isValid = verifyPinHash(String(pin || ""), existing.pin_salt, existing.pin_hash);
      if (!isValid) {
        const nextAttempts = attempts + 1;
        await docRef.set({ failed_attempts: nextAttempts }, { merge: true });

        if (nextAttempts >= MAX_PIN_ATTEMPTS) {
          return NextResponse.json(
            {
              error: "Too many incorrect PIN attempts. Please sign in again.",
              forceRelogin: true,
              remainingAttempts: 0,
            },
            { status: 429 }
          );
        }

        return NextResponse.json(
          {
            error: `Incorrect PIN (${MAX_PIN_ATTEMPTS - nextAttempts} attempts left)`,
            remainingAttempts: MAX_PIN_ATTEMPTS - nextAttempts,
          },
          { status: 401 }
        );
      }

      // Reset failed attempts & refresh session last_active_at
      await docRef.set({ failed_attempts: 0 }, { merge: true });
      const cookieStore = await cookies();
      const sessionId = cookieStore.get("cctv_session_id")?.value;
      if (sessionId) {
        await adminDb
          .collection("user_sessions")
          .doc(sessionId)
          .set({ last_active_at: new Date().toISOString() }, { merge: true })
          .catch(() => {});
      }

      return NextResponse.json({ status: "success", verified: true });
    }

    // ── 3. Register Windows Hello / Touch ID Biometric Credential ──
    if (action === "register_biometric") {
      if (!credentialId || typeof credentialId !== "string") {
        return NextResponse.json({ error: "Missing credentialId" }, { status: 400 });
      }
      await docRef.set(
        {
          uid,
          webauthn_credential_id: credentialId,
          updated_at: new Date().toISOString(),
        },
        { merge: true }
      );
      return NextResponse.json({ status: "success", hasBiometric: true });
    }

    // ── 4. Disable Biometric Credential ──
    if (action === "disable_biometric") {
      await docRef.set(
        {
          webauthn_credential_id: null,
          updated_at: new Date().toISOString(),
        },
        { merge: true }
      );
      return NextResponse.json({ status: "success", hasBiometric: false });
    }

    // ── 5. Verify Biometric Credential (Fail-closed pending full WebAuthn assertion verification) ──
    if (action === "verify_biometric") {
      return NextResponse.json(
        {
          error: "Biometric quick-unlock requires server WebAuthn verification. Please unlock with your 4-digit PIN.",
          fallbackToPin: true,
        },
        { status: 501 }
      );
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    console.error("Lock PIN API error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
