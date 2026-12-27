import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { sendCustomerWhatsApp } from "@/lib/notification-service";
import { cleanEnvVar } from "@/lib/env-utils";
import { rateLimit } from "@/lib/rate-limit";
import { getCachedAdminSettings } from "@/lib/cached-settings";
import {
  resolveQuoteDocument,
  isQuoteFullySettled,
  resolveChargeAmountForPaymentType,
} from "@/lib/server/quote-payment";

export async function POST(req: Request) {
  try {
    // Strict rate limit prevents WhatsApp link-resend spam even without Redis
    const rl = await rateLimit(req, 5, 60_000);
    if (!rl.success) {
      return NextResponse.json(
        { success: false, error: "Too many link requests. Please wait a minute before trying again." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const { quoteId, leadId, paymentType } = body || {};

    if (!quoteId || typeof quoteId !== "string") {
      return NextResponse.json({ success: false, error: "quoteId is required" }, { status: 400 });
    }

    if (
      !paymentType ||
      !["delivery_90", "installation_final", "advance_500_cod", "advance_500", "advance", "emi", "emi_remaining", "full"].includes(paymentType)
    ) {
      return NextResponse.json({ success: false, error: "Invalid paymentType" }, { status: 400 });
    }

    // 1. Resolve Quote (root OR subcollection) or fallback to Lead
    let quoteData: Record<string, any> | null = null;
    const resolvedQuote = await resolveQuoteDocument(quoteId, leadId);
    if (resolvedQuote) {
      quoteData = resolvedQuote.data;
    } else {
      const leadSnap = await adminDb.collection("leads").doc(quoteId).get();
      if (leadSnap.exists) {
        quoteData = leadSnap.data() || {};
      } else {
        return NextResponse.json({ success: false, error: "Quote/Lead not found" }, { status: 404 });
      }
    }

    if (isQuoteFullySettled(quoteData)) {
      return NextResponse.json(
        { success: false, error: "This quotation is already fully paid." },
        { status: 400 }
      );
    }

    const statusUpper = String(quoteData.status || "").toUpperCase();
    if (statusUpper === "CANCELLED" || statusUpper === "REJECTED") {
      return NextResponse.json(
        { success: false, error: "This quotation is cancelled or rejected." },
        { status: 400 }
      );
    }

    const settings = await getCachedAdminSettings();
    let leadData: Record<string, any> | null = null;
    const targetLeadId = leadId || quoteData.lead_id || quoteData.leadId;
    if (targetLeadId) {
      const lSnap = await adminDb.collection("leads").doc(targetLeadId).get();
      if (lSnap.exists) leadData = lSnap.data() || null;
    }

    const charge = resolveChargeAmountForPaymentType({
      paymentType,
      quoteData,
      leadData,
      settings,
    });
    if (!charge.ok || charge.chargeAmount <= 0) {
      return NextResponse.json(
        { success: false, error: charge.error || "Unable to compute payment link amount" },
        { status: charge.status || 400 }
      );
    }
    const amount = charge.chargeAmount;

    // 2. Build canonical baseUrl (prevents Host-header spoofing / SSRF)
    const configuredUrl = cleanEnvVar(process.env.NEXT_PUBLIC_APP_URL);
    const baseUrl =
      configuredUrl && /^https?:\/\//.test(configuredUrl)
        ? configuredUrl.replace(/\/+$/, "")
        : "https://cctvquotation.com";

    const rpRes = await fetch(`${baseUrl}/api/payment/razorpay-link`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        quoteId,
        leadId: targetLeadId,
        paymentType: charge.effectivePaymentType,
        notes: {
          source: "resend_link_api",
          payment_type: charge.effectivePaymentType,
        },
      }),
    });

    const rpData = await rpRes.json();
    if (!rpRes.ok || !rpData.payment_url) {
      throw new Error(rpData.error || "Failed to generate Razorpay link");
    }

    const paymentUrl = rpData.payment_url;
    const customerPhone = quoteData.mobile_number || quoteData.phone || quoteData.customer_mobile || leadData?.mobile_number;
    const customerName = quoteData.customer_name || leadData?.customer_name || "Customer";

    // 3. Send WhatsApp Notification
    if (customerPhone) {
      const { resolveCustomerLocale, getCustomerNotifications } = await import(
        "@/lib/whatsapp/customer-notifications-i18n"
      );
      const custLocale = await resolveCustomerLocale({ quoteData, phone: customerPhone });
      const notif = getCustomerNotifications(custLocale);
      const localizedStageName =
        paymentType === "delivery_90"
          ? notif.stageDelivery90
          : paymentType === "installation_final"
          ? notif.stageFinal10
          : notif.stageBooking;
      const waMessage = notif.paymentReminderLink({
        name: customerName,
        stageName: localizedStageName,
        amount: amount.toLocaleString("en-IN"),
        paymentUrl,
      });

      await sendCustomerWhatsApp(customerPhone, waMessage);
    }

    return NextResponse.json({
      success: true,
      payment_url: paymentUrl,
    });
  } catch (error: any) {
    console.error("Resend Payment Link Error:", error);
    return NextResponse.json(
      { success: false, error: "Could not resend payment link right now." },
      { status: 500 }
    );
  }
}
