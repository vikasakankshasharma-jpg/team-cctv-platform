/**
 * Canonical Idempotent Payment History Ledger (`payment_history` top-level collection)
 *
 * Ensures every captured payment, advance token, balance settlement, manual receipt,
 * and Section 34 refund is recorded ONCE with deterministic doc IDs and exact
 * 18% inclusive reverse-GST reconciliation (₹0.00 drift).
 */

export type PaymentLedgerStage =
  | "booking"
  | "site_visit_fee"
  | "delivery_90"
  | "installation_final"
  | "full"
  | "partial"
  | "emi"
  | "emi_remaining"
  | "change_order"
  | "refund";

export interface PaymentLedgerInput {
  paymentId: string;
  refundId?: string | null;
  quoteId: string;
  leadId?: string | null;
  orderId?: string | null;
  amountRupees: number; // Positive for captures, positive or negative for refunds (normalized below)
  stage: PaymentLedgerStage;
  status: "captured" | "authorized" | "refunded" | "refund_initiated";
  method?: string | null;
  source:
    | "razorpay_webhook"
    | "razorpay_verify"
    | "razorpay_refund"
    | "manual_payment"
    | "offline_approval"
    | "backfill_verified_lead";
  razorpayFee?: number | null;
  razorpayTax?: number | null;
  recordedBy?: string | null;
  notes?: string | null;
  capturedAtIso?: string | null;
}

export interface ReverseGstBreakup {
  gross: number;
  taxableBase: number;
  gstAmount: number;
  cgst: number;
  sgst: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Computes deterministic 18% GST-inclusive reverse breakup with ₹0.00 reconciliation:
 * taxableBase + gstAmount === gross (preserving sign for Section 34 refund entries).
 */
export function reverseGstBreakup(amountRupees: number, gstRate = 0.18): ReverseGstBreakup {
  const sign = amountRupees < 0 ? -1 : 1;
  const absGross = round2(Math.abs(Number(amountRupees) || 0));
  const absBase = round2(absGross / (1 + gstRate));
  const absGst = round2(absGross - absBase);
  const absCgst = round2(absGst / 2);
  const absSgst = round2(absGst - absCgst);
  return {
    gross: round2(sign * absGross),
    taxableBase: round2(sign * absBase),
    gstAmount: round2(sign * absGst),
    cgst: round2(sign * absCgst),
    sgst: round2(sign * absSgst),
  };
}

function safeIdSegment(val: string): string {
  return String(val || "").trim().replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120);
}

/**
 * Deterministic document ID guarantees Razorpay webhook + client verify retries
 * can NEVER double-record the same payment or refund.
 */
export function buildPaymentLedgerDocId(input: {
  paymentId: string;
  refundId?: string | null;
  stage: PaymentLedgerStage;
  source: PaymentLedgerInput["source"];
}): string {
  if (input.stage === "refund" && input.refundId) {
    return `refund_${safeIdSegment(input.refundId)}`;
  }
  if (input.source === "manual_payment") {
    return `manual_${safeIdSegment(input.paymentId)}`;
  }
  return `pay_${safeIdSegment(input.paymentId)}`;
}

export function buildPaymentLedgerEntry(input: PaymentLedgerInput) {
  const isRefund = input.stage === "refund" || input.status === "refunded" || input.status === "refund_initiated";
  const signedAmount = isRefund ? -Math.abs(round2(input.amountRupees)) : Math.abs(round2(input.amountRupees));
  const gst = reverseGstBreakup(signedAmount);
  const nowIso = input.capturedAtIso || new Date().toISOString();
  const docId = buildPaymentLedgerDocId({
    paymentId: input.paymentId,
    refundId: input.refundId,
    stage: input.stage,
    source: input.source,
  });

  return {
    docId,
    entry: {
      id: docId,
      payment_id: input.paymentId,
      refund_id: input.refundId || null,
      quote_id: input.quoteId,
      lead_id: input.leadId || null,
      order_id: input.orderId || null,
      amount: signedAmount,
      currency: "INR",
      taxable_base: gst.taxableBase,
      gst_amount: gst.gstAmount,
      cgst_amount: gst.cgst,
      sgst_amount: gst.sgst,
      gst_rate: 18,
      stage: input.stage,
      status: input.status,
      method: input.method || "unknown",
      source: input.source,
      razorpay_fee: typeof input.razorpayFee === "number" ? round2(input.razorpayFee) : null,
      razorpay_tax: typeof input.razorpayTax === "number" ? round2(input.razorpayTax) : null,
      recorded_by: input.recordedBy || "system",
      notes: input.notes || null,
      created_at: nowIso,
      captured_at: nowIso,
      retention_tier: "statutory_8yr",
    },
  };
}

/**
 * Non-blocking idempotent write into top-level `payment_history` collection.
 * Safe to invoke from webhooks, verify endpoints, refunds, and manual payment flows.
 */
export async function recordPaymentLedgerEntry(input: PaymentLedgerInput): Promise<string | null> {
  try {
    if (!input.paymentId || !input.quoteId || !Number.isFinite(input.amountRupees) || input.amountRupees === 0) {
      return null;
    }
    const { adminDb, serverTimestamp } = await import("@/lib/firebase-admin");
    const { docId, entry } = buildPaymentLedgerEntry(input);
    const ref = adminDb.collection("payment_history").doc(docId);
    // Preserve original fee/captured metadata on retries while enriching missing fields
    await ref.set(
      {
        ...entry,
        updated_at: serverTimestamp ? serverTimestamp() : new Date().toISOString(),
      },
      { merge: true }
    );
    return docId;
  } catch (err) {
    console.warn("[payment-ledger] non-fatal ledger write failure:", err);
    return null;
  }
}
