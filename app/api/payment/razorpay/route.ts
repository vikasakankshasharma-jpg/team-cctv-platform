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
    const { quoteId, leadId, notes = {}, paymentType = "full", billingDetails, emiTenureMonths } = body;

    if (!quoteId || typeof quoteId !== "string") {
      return NextResponse.json(
        { success: false, error: "quoteId is required" },
        { status: 400 }
      );
    }

    const resolvedQuote = await resolveQuoteDocument(quoteId, leadId);
    if (!resolvedQuote) {
      return NextResponse.json(
        { success: false, error: "Quote not found" },
        { status: 404 }
      );
    }

    const { ref: quoteRef, data: quoteData } = resolvedQuote;

    // Prevent Double Payments
    if (isQuoteFullySettled(quoteData)) {
      return NextResponse.json(
        { success: false, error: "Quote has already been paid" },
        { status: 400 }
      );
    }

    // Enforce Quote Expiration (for quotes without prior booking payment)
    const isBookedPartial =
      String(quoteData.status || "").toUpperCase() === "BOOKED" ||
      String(quoteData.payment_status || "").toLowerCase() === "advance_paid";
    if (!isBookedPartial && quoteData.validUntil) {
      const expiry = new Date(quoteData.validUntil).getTime();
      if (!isNaN(expiry) && Date.now() > expiry) {
        return NextResponse.json(
          { success: false, error: "Quote has expired and cannot be paid" },
          { status: 400 }
        );
      }
    }

    const effectiveLeadId = leadId || quoteData.lead_id || quoteData.leadId;
    const leadSnap = effectiveLeadId
      ? await adminDb.collection("leads").doc(effectiveLeadId).get().catch(() => null)
      : null;
    const leadData = leadSnap?.exists ? (leadSnap.data() as Record<string, any>) : null;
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

    const options = {
      amount: Math.round(resolvedCharge.chargeAmount * 100), // integer paise
      currency: "INR",
      receipt: quoteId.slice(0, 40),
      notes: {
        ...notes,
        quote_id: quoteId,
        lead_id: effectiveLeadId || "",
        payment_type: resolvedCharge.effectivePaymentType,
        ...(resolvedCharge.emiTenureMonths
          ? { emi_tenure_months: String(resolvedCharge.emiTenureMonths) }
          : {}),
        customer_name: billingDetails?.customer_name || quoteData.customer_name || "",
        customer_mobile: billingDetails?.phone || quoteData.customer_mobile || "",
        company_name: billingDetails?.company_name || "",
        gstin: billingDetails?.gstin || "",
      },
    };

    const order = await razorpay.orders.create(options);

    // Bind Order ID and clear stale discount fields if switching away from `full_discount`
    const updatePayload: Record<string, any> = {
      razorpay_order_id: order.id,
      razorpay_order_amount: resolvedCharge.chargeAmount,
      payment_type: resolvedCharge.effectivePaymentType,
      currency: "INR",
      payment_status: isBookedPartial ? quoteData.payment_status : "ORDER_CREATED",
      ...buildDiscountResetFields(
        resolvedCharge.effectivePaymentType,
        resolvedCharge.appliedDiscount,
        resolvedCharge.chargeAmount
      ),
      emi_tenure_months:
        resolvedCharge.effectivePaymentType.startsWith("emi") && resolvedCharge.emiTenureMonths
          ? resolvedCharge.emiTenureMonths
          : deleteField(),
      updated_at: serverTimestamp(),
    };

    if (billingDetails) {
      updatePayload.billing_details = billingDetails;
      if (billingDetails.customer_name) updatePayload.customer_name = billingDetails.customer_name;
      if (billingDetails.company_name) updatePayload.company_name = billingDetails.company_name;
      if (billingDetails.gstin) updatePayload.gstin = billingDetails.gstin;
    }

    await quoteRef.update(updatePayload);

    return NextResponse.json({
      success: true,
      order,
      key_id,
      effectivePaymentType: resolvedCharge.effectivePaymentType,
      chargeAmount: resolvedCharge.chargeAmount,
      emiTenureMonths: resolvedCharge.emiTenureMonths,
    });
  } catch (error: any) {
    console.error("[Razorpay Order Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to create payment order" },
      { status: 500 }
    );
  }
}
