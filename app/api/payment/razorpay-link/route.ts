import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { cleanEnvVar } from "@/lib/env-utils";
import { getCachedAdminSettings } from "@/lib/cached-settings";
import {
  resolveQuoteDocument,
  isQuoteFullySettled,
  resolveChargeAmountForPaymentType,
  buildDiscountResetFields,
  deleteField,
} from "@/lib/server/quote-payment";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { quoteId, leadId, notes = {}, emiTenureMonths } = body;

    if (!quoteId || typeof quoteId !== "string") {
      return NextResponse.json(
        { success: false, error: "quoteId is required" },
        { status: 400 }
      );
    }

    const resolvedQuote = await resolveQuoteDocument(quoteId, leadId);
    let quoteRef: FirebaseFirestore.DocumentReference | null = resolvedQuote?.ref ?? null;
    let quoteData: Record<string, any> = resolvedQuote?.data ?? {};

    const effectiveLeadId = leadId || quoteData?.lead_id || quoteData?.leadId || quoteId;
    const leadDocSnap = effectiveLeadId
      ? await adminDb.collection("leads").doc(effectiveLeadId).get().catch(() => null)
      : null;
    const leadData = leadDocSnap?.exists ? (leadDocSnap.data() as Record<string, any>) : {};

    let paymentType = body.paymentType;
    if (!resolvedQuote) {
      if (paymentType === "site_visit_fee" && leadDocSnap?.exists) {
        quoteRef = leadDocSnap.ref;
        quoteData = leadData;
      } else {
        return NextResponse.json(
          { success: false, error: "Quote not found" },
          { status: 404 }
        );
      }
    }

    if (paymentType !== "site_visit_fee" && isQuoteFullySettled(quoteData)) {
      return NextResponse.json(
        { success: false, error: "Quote has already been fully paid" },
        { status: 400 }
      );
    }

    const isBookedPartial =
      String(quoteData.status || "").toUpperCase() === "BOOKED" ||
      String(quoteData.payment_status || "").toLowerCase() === "advance_paid";
    if (!isBookedPartial && paymentType !== "site_visit_fee" && quoteData.validUntil) {
      const expiry = new Date(quoteData.validUntil).getTime();
      if (!isNaN(expiry) && Date.now() > expiry) {
        return NextResponse.json(
          { success: false, error: "Quote has expired and cannot be paid" },
          { status: 400 }
        );
      }
    }

    if (!paymentType) {
      if (body.applyUpfrontDiscount === true) {
        paymentType = "full_discount";
      } else if (body.isTokenBooking === true || Number(body.amount) === 500) {
        paymentType = "advance";
      } else {
        paymentType = "full";
      }
    }

    const settings = await getCachedAdminSettings();
    const resolvedCharge = resolveChargeAmountForPaymentType({
      paymentType,
      quoteData,
      leadData,
      settings,
      emiTenureMonths: emiTenureMonths ?? notes?.emi_tenure_months,
    });

    if (!resolvedCharge.ok) {
      return NextResponse.json(
        { success: false, error: resolvedCharge.error || "Invalid charge amount computed" },
        { status: resolvedCharge.status || 400 }
      );
    }

    const key_id = cleanEnvVar(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID);
    const key_secret = cleanEnvVar(process.env.RAZORPAY_KEY_SECRET);

    if (!key_id || !key_secret) {
      return NextResponse.json(
        { success: false, error: "Payment gateway credentials not configured" },
        { status: 500 }
      );
    }

    const razorpay = new Razorpay({ key_id, key_secret });

    let customerMobile = notes.customer_phone || quoteData.customer_mobile || quoteData.customer?.phone || "+919876543210";
    const cleanMobile = customerMobile.replace(/[^0-9+]/g, "");
    if (cleanMobile.length === 10) {
      customerMobile = `+91${cleanMobile}`;
    }

    const effType = resolvedCharge.effectivePaymentType;
    const description =
      effType === "site_visit_fee"
        ? "TEAM CCTV Site Survey & Technician Travel Fee"
        : effType === "emi" || effType === "emi_remaining"
        ? `Security System Installation (EMI Checkout${resolvedCharge.emiTenureMonths ? ` • Est. ${resolvedCharge.emiTenureMonths}m` : ""})`
        : effType === "full_discount"
        ? "Security System Installation (Full Payment • 2% Off)"
        : effType === "delivery_90"
        ? "Security System Installation (Delivery Milestone 90%)"
        : effType === "installation_final"
        ? "Security System Installation (Final Milestone 10%)"
        : effType.includes("advance") || effType === "booking"
        ? "Security System Installation (Advance Booking)"
        : "Security System Installation (Full Payment)";

    const paymentLinkOptions = {
      amount: Math.round(resolvedCharge.chargeAmount * 100), // integer paise
      currency: "INR",
      accept_partial: false,
      description,
      customer: {
        name: quoteData.customer_name || quoteData.customer?.name || "Customer",
        contact: customerMobile,
        email: quoteData.customer_email || quoteData.customer?.email || "customer@example.com",
      },
      notify: {
        sms: true,
        email: true,
      },
      reminder_enable: true,
      notes: {
        ...notes,
        quote_id: quoteId,
        payment_type: effType,
        lead_id: effectiveLeadId,
        ...(resolvedCharge.emiTenureMonths
          ? { emi_tenure_months: String(resolvedCharge.emiTenureMonths) }
          : {}),
      },
      callback_url:
        effType === "site_visit_fee"
          ? `${process.env.NEXT_PUBLIC_BASE_URL || "https://cctvquotation.com"}/track/${effectiveLeadId}?visitPaid=1`
          : `${process.env.NEXT_PUBLIC_BASE_URL || "https://cctvquotation.com"}/payment-success?quoteId=${quoteId}`,
      callback_method: "get",
    };

    const paymentLink = await razorpay.paymentLink.create(paymentLinkOptions);

    if (quoteRef) {
      const updatePayload: Record<string, any> = {
        razorpay_payment_link_id: paymentLink.id,
        razorpay_order_amount: resolvedCharge.chargeAmount,
        payment_type: effType,
        currency: "INR",
        payment_status: isBookedPartial ? quoteData.payment_status : "PAYMENT_LINK_CREATED",
        ...buildDiscountResetFields(
          effType,
          resolvedCharge.appliedDiscount,
          resolvedCharge.chargeAmount
        ),
        emi_tenure_months:
          effType.startsWith("emi") && resolvedCharge.emiTenureMonths
            ? resolvedCharge.emiTenureMonths
            : deleteField(),
        updated_at: serverTimestamp(),
      };
      await quoteRef.update(updatePayload);
    }

    return NextResponse.json({
      success: true,
      payment_url: paymentLink.short_url,
      short_url: paymentLink.short_url,
      effectivePaymentType: effType,
      chargeAmount: resolvedCharge.chargeAmount,
    });
  } catch (error: any) {
    console.error("[Razorpay Link Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to create payment link", razorpayError: error },
      { status: 500 }
    );
  }
}
