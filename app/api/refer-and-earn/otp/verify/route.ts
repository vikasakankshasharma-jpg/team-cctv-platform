import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { adminAuth, adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { COLLECTIONS } from "@/lib/constants";
import { rateLimit } from "@/lib/rate-limit";
import { getApiMessage, resolveRequestLocale } from "@/lib/i18n/api-messages";

const PRIVILEGED_STAFF_ROLES = new Set([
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
]);

function safeOtpEqual(stored: unknown, provided: string): boolean {
  if (typeof stored !== "string" || !stored || !provided) return false;
  const a = Buffer.from(stored.trim());
  const b = Buffer.from(provided.trim());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Collision-safe Referral Code Generator for B2C Individual Referrers (e.g. RAHU7193)
async function generateUniqueReferralCode(name: string): Promise<string> {
  const cleanName = name.replace(/[^a-zA-Z]/g, "").toUpperCase();
  const prefix = (cleanName.length >= 4 ? cleanName.substring(0, 4) : cleanName.padEnd(4, "X")).toUpperCase();

  let code = "";
  let exists = true;
  let attempts = 0;

  while (exists && attempts < 10) {
    const randomSuffix = crypto.randomInt(1000, 10000).toString();
    code = `${prefix}${randomSuffix}`;

    const snap = await adminDb
      .collection(COLLECTIONS.PROMOTERS)
      .where("referral_code", "==", code)
      .limit(1)
      .get();

    if (snap.empty) {
      exists = false;
    }
    attempts++;
  }

  return code;
}

export async function POST(req: Request) {
  let locale = resolveRequestLocale(req);
  const { success } = await rateLimit(req, 5, 60_000);
  if (!success) {
    return NextResponse.json(
      { error: getApiMessage(locale, "too_many_requests") },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    locale = resolveRequestLocale(req, body);
    const { fullName, mobile, email, otp } = body;

    if (!mobile || !otp) {
      return NextResponse.json({ error: getApiMessage(locale, "phone_otp_required") }, { status: 400 });
    }

    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: getApiMessage(locale, "email_invalid") }, { status: 400 });
    }

    const cleanPhone = mobile.toString().replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return NextResponse.json({ error: getApiMessage(locale, "phone_otp_required") }, { status: 400 });
    }
    const formattedPhone = `91${cleanPhone}`;
    const docId = `+${formattedPhone}`;

    // Always verify OTP against Firestore (no hardcoded production bypass)
    const otpDoc = await adminDb.collection(COLLECTIONS.OTP_VERIFICATIONS).doc(docId).get();
    if (!otpDoc.exists) {
      return NextResponse.json(
        { error: getApiMessage(locale, "otp_not_found") },
        { status: 404 }
      );
    }

    const data = otpDoc.data()!;
    const now = new Date();
    const expiry = data.expiresAt?.toDate?.() ?? new Date(0);

    if (now > expiry) {
      await otpDoc.ref.delete();
      return NextResponse.json(
        { error: getApiMessage(locale, "otp_expired") },
        { status: 400 }
      );
    }

    if (!safeOtpEqual(data.otp, otp.toString())) {
      return NextResponse.json({ error: getApiMessage(locale, "otp_incorrect") }, { status: 400 });
    }

    // Single-use code consumed
    await otpDoc.ref.delete();

    // 1. Get or Create Firebase Auth User by Phone
    let uid: string;
    let existingRole = "";
    let existingClaims: Record<string, any> = {};
    try {
      const userRecord = await adminAuth.getUserByPhoneNumber(docId);
      uid = userRecord.uid;
      existingClaims = userRecord.customClaims || {};
      existingRole = String(existingClaims.role || "").toLowerCase();
    } catch (e: any) {
      if (e.code === "auth/user-not-found") {
        const newUser = await adminAuth.createUser({
          phoneNumber: docId,
          displayName: fullName?.trim() || "Individual Partner",
        });
        uid = newUser.uid;
      } else {
        throw e;
      }
    }

    // 2. Query Existing Promoter Document
    const promoterSnap = await adminDb
      .collection(COLLECTIONS.PROMOTERS)
      .where("mobile_number", "==", cleanPhone)
      .limit(1)
      .get();

    let promoterId: string;
    let referralCode: string;

    if (!promoterSnap.empty) {
      const existingDoc = promoterSnap.docs[0];
      const existingData = existingDoc.data();
      if (existingData.firebase_uid && existingData.firebase_uid !== uid) {
        return NextResponse.json(
          { error: getApiMessage(locale, "unauthorized") },
          { status: 403 }
        );
      }

      promoterId = existingDoc.id;
      referralCode = existingData.referral_code;

      await existingDoc.ref.update({
        ...(!existingData.firebase_uid ? { firebase_uid: uid } : {}),
        ...(cleanEmail && !existingData.email ? { email: cleanEmail } : {}),
        updated_at: serverTimestamp(),
      });
    } else {
      // 3. Create Brand New B2C Promoter Document with Flat ₹500 Schema
      referralCode = await generateUniqueReferralCode(fullName || "TEAM");
      const newPromoterRef = adminDb.collection(COLLECTIONS.PROMOTERS).doc();
      promoterId = newPromoterRef.id;

      await newPromoterRef.set({
        id: promoterId,
        name: fullName?.trim() || "Individual Partner",
        business_name: `${fullName?.trim() || "Individual"} (Individual)`,
        mobile_number: cleanPhone,
        email: cleanEmail || null,
        partner_type: "promoter",
        tier: "b2c", // Flagged as B2C Individual Partner
        referral_code: referralCode,
        is_active: true,
        firebase_uid: uid,
        discount_type: "flat",
        discount_value: 500, // Customer gets flat ₹500 off
        use_global_commission: false,
        commission_slabs: [
          { from: 0, to: null, type: "flat", value: 500 }, // Partner earns flat ₹500
        ],
        total_won_leads: 0,
        total_leads_referred: 0,
        total_ex_tax_business: 0,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }

    // 4. Preserve privileged staff roles instead of downgrading to "partner"
    const nextRole = PRIVILEGED_STAFF_ROLES.has(existingRole) ? existingRole : "partner";
    const nextClaims = { ...existingClaims, role: nextRole };
    if (nextRole !== existingRole) {
      await adminAuth.setCustomUserClaims(uid, nextClaims);
    }

    // 5. Mint Custom Token for Client SDK matching preserved role
    const customToken = await adminAuth.createCustomToken(uid, { role: nextRole });

    return NextResponse.json({
      success: true,
      customToken,
      promoterId,
      referralCode,
    });
  } catch (error: any) {
    console.error("[Refer & Earn Verify Error]", error);
    return NextResponse.json({ error: getApiMessage(locale, "internal_error") }, { status: 500 });
  }
}
