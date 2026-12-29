import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { adminDb, adminAuth } from "@/lib/firebase-admin";
import { COLLECTIONS } from "@/lib/constants";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { createAuditLog, getRequestMetadata } from "@/lib/audit-logs";
import { getApiMessage, resolveRequestLocale } from "@/lib/i18n/api-messages";

function safeOtpEqual(stored: unknown, provided: string): boolean {
  if (typeof stored !== "string" || !stored || !provided) return false;
  const a = Buffer.from(stored.trim());
  const b = Buffer.from(provided.trim());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const VALID_STAFF_OTP_ROLES = new Set([
  "super_admin",
  "admin",
  "sales_manager",
  "sales_staff",
  "dispatch_coordinator",
  "inventory_admin",
  "internal_accountant",
  "external_ca",
  "operations_manager",
  "finance_staff",
  "manager",
  "support_staff",
  "marketing_staff",
  "custom",
  "partner",
  "installer",
]);

function resolveVerifiedRole(rawRole: unknown): string | null {
  const role = typeof rawRole === "string" ? rawRole.trim().toLowerCase() : "";
  return VALID_STAFF_OTP_ROLES.has(role) ? role : null;
}

async function linkUidSafely(
  collectionName: "salespeople" | "promoters" | "installers",
  normalized: string,
  uid: string
): Promise<boolean> {
  const snap = await adminDb
    .collection(collectionName)
    .where("mobile_number", "==", normalized)
    .limit(1)
    .get();
  if (snap.empty) return true;
  const existingUid = snap.docs[0].data()?.firebase_uid;
  if (existingUid && existingUid !== uid) {
    return false;
  }
  if (!existingUid) {
    await snap.docs[0].ref.update({ firebase_uid: uid });
  }
  return true;
}

export async function POST(req: NextRequest) {
  let locale = resolveRequestLocale(req);
  try {
    // 1. Enterprise Throttling
    const limit = await rateLimit(req, 5, 60_000);
    if (!limit.success) {
      return NextResponse.json({ error: getApiMessage(locale, "too_many_attempts") }, { status: 429 });
    }

    // 2. Strict Request Validation
    const bodySchema = z.object({
      identifier: z.string().min(1),
      otp: z.string().min(1),
      type: z.enum(["email", "mobile"]),
    });

    const rawBody = await req.json();
    locale = resolveRequestLocale(req, rawBody);
    const parsed = bodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: getApiMessage(locale, "missing_fields") }, { status: 400 });
    }

    const { identifier, otp, type } = parsed.data;

    // ── EMAIL FLOW ────────────────────────────────────────────────────────────
    if (type === "email") {
      const email = identifier.toLowerCase().trim();
      const otpDoc = await adminDb.collection(COLLECTIONS.OTP_VERIFICATIONS).doc(email).get();

      if (!otpDoc.exists) {
        return NextResponse.json({ error: getApiMessage(locale, "otp_not_found") }, { status: 404 });
      }

      const data = otpDoc.data()!;
      const now = new Date();
      const expiry = (data?.expiresAt as any)?.toDate?.();

      if (!expiry || now > expiry) {
        await otpDoc.ref.delete();
        return NextResponse.json({ error: getApiMessage(locale, "otp_expired") }, { status: 400 });
      }

      if (!safeOtpEqual(data?.otp, otp)) {
        await createAuditLog({
          action: "ADMIN_LOGIN_FAILURE",
          actor_id: "unknown",
          actor_email: email,
          resource_type: "auth",
          metadata: { reason: "INVALID_OTP", type: "email" },
          ...getRequestMetadata(req)
        });
        return NextResponse.json({ error: getApiMessage(locale, "otp_incorrect") }, { status: 400 });
      }

      const role = resolveVerifiedRole(data?.role);
      if (!role) {
        await otpDoc.ref.delete();
        return NextResponse.json({ error: getApiMessage(locale, "unauthorized") }, { status: 403 });
      }

      // Cleanup OTP after successful verification
      await otpDoc.ref.delete();

      let uid: string;
      try {
        const userRecord = await adminAuth.getUserByEmail(email);
        uid = userRecord.uid;
      } catch {
        const newUser = await adminAuth.createUser({
          email,
          emailVerified: true,
          displayName: data?.name || "Staff User"
        });
        uid = newUser.uid;
      }

      const existingUser = await adminAuth.getUser(uid);
      const claims = { ...(existingUser.customClaims || {}), role };
      await adminAuth.setCustomUserClaims(uid, claims);
      const customToken = await adminAuth.createCustomToken(uid, claims);

      await createAuditLog({
        action: "ADMIN_LOGIN",
        actor_id: uid,
        actor_email: email,
        resource_type: "auth",
        metadata: { role, type: "email" },
        ...getRequestMetadata(req)
      });

      return NextResponse.json({ success: true, customToken, role });
    }

    // ── MOBILE FLOW ───────────────────────────────────────────────────────────
    if (type === "mobile") {
      // Normalize mobile: strip +91 prefix, keep 10 digits
      const normalized = identifier.toString().replace(/^\+?91/, "").replace(/\D/g, "").slice(-10).trim();
      if (!/^[6-9]\d{9}$/.test(normalized)) {
        return NextResponse.json({ error: getApiMessage(locale, "missing_fields") }, { status: 400 });
      }

      const otpDoc = await adminDb.collection(COLLECTIONS.OTP_VERIFICATIONS).doc(normalized).get();

      if (!otpDoc.exists) {
        return NextResponse.json({ error: getApiMessage(locale, "otp_not_found") }, { status: 403 });
      }

      const data = otpDoc.data()!;
      const now = new Date();
      const expiry = (data?.expiresAt as any)?.toDate?.();
      if (!expiry || now > expiry) {
        await otpDoc.ref.delete();
        return NextResponse.json({ error: getApiMessage(locale, "otp_expired") }, { status: 400 });
      }

      const role = resolveVerifiedRole(data?.role);
      if (!role) {
        await otpDoc.ref.delete();
        return NextResponse.json({ error: getApiMessage(locale, "unauthorized") }, { status: 403 });
      }

      const phoneNumber = `+91${normalized}`;

      // Handle numeric OTP verification from Firestore
      if (!safeOtpEqual(data?.otp, otp)) {
        // Fallback check: if the "otp" field is a Firebase Phone Auth ID Token,
        // strictly verify that its verified phone_number matches the requested mobile number.
        try {
          const decoded = await adminAuth.verifyIdToken(otp, true);
          if (!decoded.phone_number || decoded.phone_number !== phoneNumber) {
            await createAuditLog({
              action: "ADMIN_LOGIN_FAILURE",
              actor_id: decoded.uid,
              resource_id: normalized,
              resource_type: "auth",
              metadata: { reason: "PHONE_CLAIM_MISMATCH", type: "mobile_token" },
              ...getRequestMetadata(req)
            });
            return NextResponse.json({ error: getApiMessage(locale, "otp_invalid_token") }, { status: 403 });
          }

          const uid = decoded.uid;

          // Link account safely without overwriting an already-linked UID
          const targetCollection =
            role === "sales_staff" ? "salespeople" :
            role === "partner" ? "promoters" :
            role === "installer" ? "installers" : null;

          if (targetCollection) {
            const linkedOk = await linkUidSafely(targetCollection, normalized, uid);
            if (!linkedOk) {
              return NextResponse.json({ error: getApiMessage(locale, "unauthorized") }, { status: 403 });
            }
          }

          const existingUser = await adminAuth.getUser(uid);
          const claims = { ...(existingUser.customClaims || {}), role };
          await adminAuth.setCustomUserClaims(uid, claims);
          const customToken = await adminAuth.createCustomToken(uid, claims);
          await otpDoc.ref.delete();

          await createAuditLog({
            action: "ADMIN_LOGIN",
            actor_id: uid,
            resource_id: normalized,
            resource_type: "auth",
            metadata: { role, type: "mobile_token" },
            ...getRequestMetadata(req)
          });

          return NextResponse.json({ success: true, customToken, role });
        } catch {
          await createAuditLog({
            action: "ADMIN_LOGIN_FAILURE",
            actor_id: "unknown",
            resource_id: normalized,
            resource_type: "auth",
            metadata: { reason: "INVALID_TOKEN", type: "mobile" },
            ...getRequestMetadata(req)
          });
          return NextResponse.json({ error: getApiMessage(locale, "otp_invalid_token") }, { status: 400 });
        }
      }

      // Numeric OTP matched in Firestore
      await otpDoc.ref.delete();

      let uid: string;
      try {
        const userRecord = await adminAuth.getUserByPhoneNumber(phoneNumber);
        uid = userRecord.uid;
      } catch {
        const newUser = await adminAuth.createUser({
          phoneNumber,
          displayName: data?.name || "Staff User"
        });
        uid = newUser.uid;
      }

      const targetCollection =
        role === "sales_staff" ? "salespeople" :
        role === "partner" ? "promoters" :
        role === "installer" ? "installers" : null;

      if (targetCollection) {
        const linkedOk = await linkUidSafely(targetCollection, normalized, uid);
        if (!linkedOk) {
          return NextResponse.json({ error: getApiMessage(locale, "unauthorized") }, { status: 403 });
        }
      }

      const existingUser = await adminAuth.getUser(uid);
      const claims = { ...(existingUser.customClaims || {}), role };
      await adminAuth.setCustomUserClaims(uid, claims);
      const customToken = await adminAuth.createCustomToken(uid, claims);

      await createAuditLog({
        action: "ADMIN_LOGIN",
        actor_id: uid,
        resource_id: normalized,
        resource_type: "auth",
        metadata: { role, type: "mobile_otp" },
        ...getRequestMetadata(req)
      });

      return NextResponse.json({ success: true, customToken, role });
    }

    return NextResponse.json({ error: getApiMessage(locale, "otp_invalid_method") }, { status: 400 });

  } catch (error) {
    console.error("🔥 [Admin OTP Verify] Enterprise Security Boundary Error:", error);
    return NextResponse.json({ error: getApiMessage(locale, "internal_error") }, { status: 500 });
  }
}
