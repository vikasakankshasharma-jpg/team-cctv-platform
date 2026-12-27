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
    const { quoteId, leadId, paymentType = "booking", emiTenureMonths } = await req.json();

    if (!quoteId || typeof quoteId !== "string") {
      return NextResponse.json({ success: false, error: "quoteId is required" }, { status: 400 });
    }

    const resolvedQuote = await resolveQuoteDocument(quoteId, leadId);
    if (!resolvedQuote) {
      return NextResponse.json({ success: false, error: "Quote not found" }, { status: 404 });
    }

    const { ref: quoteRef, data: quoteData } = resolvedQuote;

    if (isQuoteFullySettled(quoteData)) {
      return NextResponse.json({ success: false, error: "Already paid" }, { status: 400 });
    }

    const isBookedPartial =
      String(quoteData.status || "").toUpperCase() === "BOOKED" ||
      String(quoteData.payment_status || "").toLowerCase() === "advance_paid";
    if (!isBookedPartial && paymentType !== "site_visit_fee" && quoteData.validUntil) {
      const expiry = new Date(quoteData.validUntil).getTime();
      if (!isNaN(expiry) && Date.now() > expiry) {
        return NextResponse.json({ success: false, error: "Quote has expired and cannot be paid" }, { status: 400 });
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
      emiTenureMonths,
    });

    if (!resolvedCharge.ok) {
      return NextResponse.json(
        { success: false, error: resolvedCharge.error || "Invalid payment amount" },
        { status: resolvedCharge.status || 400 }
      );
    }

    const key_id = cleanEnvVar(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID);
    const key_secret = cleanEnvVar(process.env.RAZORPAY_KEY_SECRET);

    if (!key_id || !key_secret) {
      return NextResponse.json({ success: false, error: "Razorpay credentials missing on server" }, { status: 500 });
    }

    const razorpay = new Razorpay({ key_id, key_secret });

    const options = {
      amount: Math.round(resolvedCharge.chargeAmount * 100), // integer paise
      currency: "INR",
      receipt: `rcpt_${quoteId.substring(0, 8)}_${Date.now()}`,
      notes: {
        quote_id: quoteId,
        lead_id: effectiveLeadId || "",
        payment_type: resolvedCharge.effectivePaymentType,
        ...(resolvedCharge.emiTenureMonths
          ? { emi_tenure_months: String(resolvedCharge.emiTenureMonths) }
          : {}),
      },
    };

    const order = await razorpay.orders.create(options);

    const updatePayload: Record<string, any> = {
      razorpay_order_id: order.id,
      razorpay_order_amount: resolvedCharge.chargeAmount,
      payment_type: resolvedCharge.effectivePaymentType,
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

    await quoteRef.update(updatePayload);

    return NextResponse.json({
      success: true,
      orderId: order.id,
      amount: options.amount,
      keyId: key_id,
      effectivePaymentType: resolvedCharge.effectivePaymentType,
      chargeAmount: resolvedCharge.chargeAmount,
    });
  } catch (error: any) {
    console.error("[Razorpay UI Order Error]:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
