import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getApiMessage, resolveRequestLocale } from "@/lib/i18n/api-messages";
import { Msg91WhatsAppProvider } from "@/lib/whatsapp/msg91-provider";
import { adminDb } from "@/lib/firebase-admin";
import { COLLECTIONS } from "@/lib/constants";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  let locale = resolveRequestLocale(req);
  const { success } = await rateLimit(req);
  if (!success) {
    return NextResponse.json({ error: getApiMessage(locale, "too_many_requests") }, { status: 429 });
  }

  try {
    const body = await req.json();
    locale = resolveRequestLocale(req, body);
    const { phone, portal } = body;

    if (!phone) {
      return NextResponse.json({ error: getApiMessage(locale, "phone_required") }, { status: 400 });
    }

    const cleanPhone = phone.replace(/\D/g, "");
    
    let formattedPhone = cleanPhone;
    if (cleanPhone.length === 10) {
      formattedPhone = "91" + cleanPhone;
    } else if (cleanPhone.length === 12 && cleanPhone.startsWith("91")) {
      formattedPhone = cleanPhone;
    } else {
      return NextResponse.json({ error: getApiMessage(locale, "phone_invalid") }, { status: 400 });
    }

    let role = "customer";
    let userName = "Valued Customer";
    let matched = false;
    const normalized = cleanPhone.length === 12 ? cleanPhone.substring(2) : cleanPhone;

    const isAllowedRecord = (data: FirebaseFirestore.DocumentData) =>
      data.kyc_status !== "suspended" &&
      data.status !== "suspended" &&
      data.status !== "rejected" &&
      data.is_active !== false &&
      (data.is_active === true || data.status === "active" || data.status === "approved");

    if (portal === "admin") {
      const adminSnap = await adminDb.collection("admins").where("mobile_number", "==", normalized).where("is_active", "==", true).limit(1).get();
      if (!adminSnap.empty) {
        const data = adminSnap.docs[0].data();
        role = typeof data.role === "string" && data.role ? data.role : "super_admin";
        userName = data.name || "Administrator";
        matched = true;
      } else {
        const spSnap = await adminDb.collection("salespeople").where("mobile_number", "==", normalized).where("is_active", "==", true).limit(1).get();
        if (!spSnap.empty) {
          role = "sales_staff";
          userName = spSnap.docs[0].data().name || "Sales Professional";
          matched = true;
        }
      }
      if (!matched) {
        return NextResponse.json({ error: getApiMessage(locale, "account_not_registered") }, { status: 404 });
      }
    } else if (portal === "installer") {
      const instSnap = await adminDb.collection("installers").where("mobile_number", "==", normalized).limit(5).get();
      const instDoc = instSnap.docs.find((d) => isAllowedRecord(d.data()));
      if (!instDoc) {
        return NextResponse.json({ error: "No active installer account found with this mobile number." }, { status: 404 });
      }
      role = "installer";
      userName = instDoc.data().name || "Installer";
      matched = true;
    } else if (portal === "partner") {
      const partnerSnap = await adminDb.collection("promoters").where("mobile_number", "==", normalized).limit(5).get();
      const partnerDoc = partnerSnap.docs.find((d) => isAllowedRecord(d.data()));
      if (!partnerDoc) {
        return NextResponse.json({ error: getApiMessage(locale, "partner_not_found") }, { status: 404 });
      }
      role = "partner";
      userName = partnerDoc.data().name || "Partner";
      matched = true;
    } else {
      // Customer / default RBAC Lookup
      const adminSnap = await adminDb.collection("admins").where("mobile_number", "==", normalized).where("is_active", "==", true).limit(1).get();
      if (!adminSnap.empty) { role = "super_admin"; userName = adminSnap.docs[0].data().name || "Administrator"; }
      else {
        const spSnap = await adminDb.collection("salespeople").where("mobile_number", "==", normalized).where("is_active", "==", true).limit(1).get();
        if (!spSnap.empty) { role = "sales_staff"; userName = spSnap.docs[0].data().name || "Sales Professional"; }
        else {
          const partnerSnap = await adminDb.collection("promoters").where("mobile_number", "==", normalized).limit(5).get();
          const partnerDoc = partnerSnap.docs.find((d) => isAllowedRecord(d.data()));
          if (partnerDoc) { role = "partner"; userName = partnerDoc.data().name || "Partner"; }
          else {
            const instSnap = await adminDb.collection("installers").where("mobile_number", "==", normalized).limit(5).get();
            const instDoc = instSnap.docs.find((d) => isAllowedRecord(d.data()));
            if (instDoc) { role = "installer"; userName = instDoc.data().name || "Installer"; }
          }
        }
      }
    }

    const otp = crypto.randomInt(1000, 10000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    console.info(`[WhatsApp] Generating 4-digit OTP for ${formattedPhone} (Role: ${role})`);

    await adminDb.collection(COLLECTIONS.OTP_VERIFICATIONS).doc(`+${formattedPhone}`).set({
      otp,
      expiresAt,
      type: "whatsapp",
      role,
      name: userName,
      createdAt: new Date(),
    });

    const msg91 = new Msg91WhatsAppProvider();
    const result = await msg91.sendOtpTemplate(formattedPhone, otp);

    if (result.missingCredentials) {
      console.error("[MSG91 WhatsApp] Missing credentials in environment.");
      return NextResponse.json({ error: getApiMessage(locale, "otp_service_error") }, { status: 500 });
    }

    if (!result.success) {
      console.error("[MSG91 WhatsApp] API Error:", result.error);
      return NextResponse.json({ error: getApiMessage(locale, "otp_service_error") }, { status: 400 });
    }

    return NextResponse.json({ success: true, message: getApiMessage(locale, "otp_sent_whatsapp"), userName });
  } catch (error: any) {
    console.error("WhatsApp OTP Error:", error);
    return NextResponse.json({ error: getApiMessage(locale, "internal_error") }, { status: 500 });
  }
}
