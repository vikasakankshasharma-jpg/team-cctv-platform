import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { cleanEnvVar } from "@/lib/env-utils";
import { getCachedAdminSettings } from "@/lib/cached-settings";
import { rateLimit } from "@/lib/rate-limit";
import {
  resolveQuoteDocument,
  isQuoteFullySettled,
  resolveChargeAmountForPaymentType,
} from "@/lib/server/quote-payment";

export async function POST(req: Request) {
  try {
    const rl = await rateLimit(req, 15, 60_000);
    if (!rl.success) {
      return NextResponse.json(
        { success: false, error: "Too many QR requests. Please wait a minute and try again." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const { quoteId, leadId, amount: clientAmount, paymentType = "full", description } = body || {};

    if (!quoteId || typeof quoteId !== "string") {
      return NextResponse.json({ success: false, error: "Valid quoteId is required" }, { status: 400 });
    }

    const resolved = await resolveQuoteDocument(quoteId, leadId);
    if (!resolved) {
      return NextResponse.json({ success: false, error: "Quotation not found" }, { status: 404 });
    }

    const quoteData = resolved.data;
    if (paymentType !== "change_order" && isQuoteFullySettled(quoteData)) {
      return NextResponse.json({ success: false, error: "This quotation is already fully paid." }, { status: 400 });
    }

    let authoritativeAmount = 0;
    if (paymentType === "change_order") {
      const storedChangeAmount = Number(
        quoteData.pending_change_order_amount ?? quoteData.change_order_amount ?? 0
      );
      if (storedChangeAmount > 0 && Number.isFinite(storedChangeAmount)) {
        authoritativeAmount = Math.round(storedChangeAmount);
      } else {
        const parsedClient = Math.round(Number(clientAmount || 0));
        if (!Number.isFinite(parsedClient) || parsedClient <= 0 || parsedClient > 500000) {
          return NextResponse.json({ success: false, error: "Invalid change order amount" }, { status: 400 });
        }
        authoritativeAmount = parsedClient;
      }
    } else {
      const settings = await getCachedAdminSettings();
      let leadData: Record<string, any> | null = null;
      const targetLeadId = leadId || quoteData.lead_id || quoteData.leadId;
      if (targetLeadId) {
        const leadSnap = await adminDb.collection("leads").doc(targetLeadId).get();
        if (leadSnap.exists) leadData = leadSnap.data() || null;
      }

      const charge = resolveChargeAmountForPaymentType({
        paymentType: String(paymentType),
        quoteData,
        leadData,
        settings,
      });
      if (!charge.ok || charge.chargeAmount <= 0) {
        return NextResponse.json(
          { success: false, error: charge.error || "Unable to compute authoritative payment amount" },
          { status: charge.status || 400 }
        );
      }
      authoritativeAmount = charge.chargeAmount;
    }

    const key_id = cleanEnvVar(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID);
    const key_secret = cleanEnvVar(process.env.RAZORPAY_KEY_SECRET);
    const merchantUpiId = cleanEnvVar(process.env.MERCHANT_UPI_ID) || "teamcctv@okhdfc";

    const noteText =
      typeof description === "string" && description.trim()
        ? description.trim().slice(0, 80)
        : `TEAM CCTV Quote ${quoteId.slice(0, 8)}`;
    const standardUpiString = `upi://pay?pa=${merchantUpiId}&pn=TEAM%20CCTV%20SOLUTIONS&am=${authoritativeAmount}&cu=INR&tn=${encodeURIComponent(noteText)}`;

    // Prefer official Razorpay dynamic single-use UPI QR
    if (key_id && key_secret) {
      try {
        const razorpay = new Razorpay({ key_id, key_secret });
        const qrResponse: any = await razorpay.qrCode.create({
          type: "upi_qr",
          name: "TEAM CCTV SOLUTIONS",
          usage: "single_use",
          fixed_amount: true,
          payment_amount: Math.round(authoritativeAmount * 100), // in paise
          description: noteText,
          notes: {
            quote_id: quoteId,
            lead_id: leadId || quoteData.lead_id || "",
            payment_type: String(paymentType),
          },
        });

        if (qrResponse && (qrResponse.image_url || qrResponse.qr_string || qrResponse.id)) {
          try {
            await resolved.ref.update({
              last_dynamic_qr_id: qrResponse.id,
              last_dynamic_qr_amount: authoritativeAmount,
              last_dynamic_qr_type: String(paymentType),
              updated_at: serverTimestamp ? serverTimestamp() : new Date().toISOString(),
            });
          } catch {}

          return NextResponse.json({
            success: true,
            amount: authoritativeAmount,
            qr_string: qrResponse.qr_string || qrResponse.image_url || standardUpiString,
            image_url: qrResponse.image_url,
            qr_id: qrResponse.id,
          });
        }
      } catch (rzpErr: any) {
        console.warn("[Razorpay QR API Fallback to standard UPI]:", rzpErr?.message || rzpErr);
      }
    }

    return NextResponse.json({
      success: true,
      amount: authoritativeAmount,
      qr_string: standardUpiString,
      is_fallback: true,
    });
  } catch (error: any) {
    console.error("[Razorpay QR Route Error]:", error);
    return NextResponse.json({ success: false, error: "Could not generate payment QR code." }, { status: 500 });
  }
}
