import { adminDb, deleteField as adminDeleteField } from "@/lib/firebase-admin";
import { resolveEmiConfig, normalizeEmiTenure } from "@/lib/emi";
import { evaluateDiscountStackSafety } from "@/lib/quotation/margin-guard";
import type { AppSettings } from "@/types";

export interface ResolvedQuoteDoc {
  ref: FirebaseFirestore.DocumentReference;
  snap: FirebaseFirestore.DocumentSnapshot;
  data: Record<string, any>;
  isSubcollection: boolean;
}

/**
 * Resolves a quote across root `quotes`, uppercase ID, `leads/{leadId}/quotes/{quoteId}`,
 * and `collectionGroup("quotes")` so checkout, links, and webhooks never 404 on subcollection quotes.
 */
export async function resolveQuoteDocument(
  quoteId: string,
  leadId?: string | null
): Promise<ResolvedQuoteDoc | null> {
  if (!quoteId || typeof quoteId !== "string") return null;

  const rootRef = adminDb.collection("quotes").doc(quoteId);
  const rootSnap = await rootRef.get();
  if (rootSnap.exists) {
    return { ref: rootRef, snap: rootSnap, data: rootSnap.data() || {}, isSubcollection: false };
  }

  const upperId = quoteId.toUpperCase();
  if (upperId !== quoteId) {
    const upperRef = adminDb.collection("quotes").doc(upperId);
    const upperSnap = await upperRef.get();
    if (upperSnap.exists) {
      return { ref: upperRef, snap: upperSnap, data: upperSnap.data() || {}, isSubcollection: false };
    }
  }

  if (leadId && typeof leadId === "string") {
    const subRef = adminDb.collection("leads").doc(leadId).collection("quotes").doc(quoteId);
    const subSnap = await subRef.get();
    if (subSnap.exists) {
      return { ref: subRef, snap: subSnap, data: subSnap.data() || {}, isSubcollection: true };
    }
  }

  try {
    const cgSnap = await adminDb.collectionGroup("quotes").where("id", "==", quoteId).limit(1).get();
    if (!cgSnap.empty) {
      const doc = cgSnap.docs[0];
      return {
        ref: doc.ref,
        snap: doc,
        data: doc.data() || {},
        isSubcollection: Boolean(doc.ref.parent?.parent),
      };
    }
  } catch {
    // collectionGroup index may be unavailable in some test envs
  }

  return null;
}

export function isQuoteFullySettled(quoteData: Record<string, any>): boolean {
  const status = String(quoteData.status || "").toUpperCase();
  const payStatus = String(quoteData.payment_status || "").toLowerCase();
  const amountDue = typeof quoteData.amount_due === "number" ? quoteData.amount_due : null;

  if (status === "PAID" || status === "COMPLETED") return true;
  if (payStatus === "paid" || payStatus === "captured") return true;
  if (amountDue === 0 && Number(quoteData.amount_paid || 0) > 500) return true;
  return false;
}

export function computeAuthoritativeQuoteTotals(
  quoteData: Record<string, any>,
  leadData?: Record<string, any> | null
) {
  const rawServerAmount = Math.round(
    Number(
      quoteData.negotiated_final_price ??
        quoteData.pricingSnapshot?.total_payable ??
        quoteData.total_payable ??
        quoteData.total ??
        0
    )
  );
  const visitCreditApplied = Math.max(0, Math.round(Number(quoteData.visit_fee_credit_applied ?? 0)));
  const visitAdjMode =
    quoteData.visit_fee_adjustment_mode || leadData?.visit_adjustment_mode || "discount_adjustment";
  const serverAmount =
    visitCreditApplied > 0 && visitAdjMode !== "refund_to_source"
      ? Math.max(0, rawServerAmount - visitCreditApplied)
      : rawServerAmount;

  const amountPaid = Math.max(0, Math.round(Number(quoteData.amount_paid ?? quoteData.paid_amount ?? 0)));
  const status = String(quoteData.status || "").toUpperCase();
  const payStatus = String(quoteData.payment_status || "").toLowerCase();
  const isPartiallyPaid =
    amountPaid > 0 &&
    !isQuoteFullySettled(quoteData) &&
    (status === "BOOKED" ||
      status === "PARTIAL_PAID" ||
      payStatus === "advance_paid" ||
      payStatus === "delivery_paid" ||
      (typeof quoteData.amount_due === "number" && quoteData.amount_due > 0));

  const remainingDue = isPartiallyPaid
    ? Math.max(
        0,
        Math.round(
          typeof quoteData.amount_due === "number" && quoteData.amount_due >= 0
            ? quoteData.amount_due
            : Math.max(0, serverAmount - amountPaid)
        )
      )
    : serverAmount;

  return {
    rawServerAmount,
    visitCreditApplied,
    visitAdjMode,
    serverAmount,
    amountPaid,
    isPartiallyPaid,
    remainingDue,
  };
}

export function resolveChargeAmountForPaymentType(params: {
  paymentType: string;
  quoteData: Record<string, any>;
  leadData?: Record<string, any> | null;
  settings?: Partial<AppSettings> | null;
  emiTenureMonths?: unknown;
}): {
  ok: boolean;
  error?: string;
  status?: number;
  chargeAmount: number;
  appliedDiscount: number;
  serverAmount: number;
  effectivePaymentType: string;
  isRemainingBalance: boolean;
  emiTenureMonths: number | null;
} {
  const { paymentType, quoteData, leadData, settings, emiTenureMonths } = params;
  const totals = computeAuthoritativeQuoteTotals(quoteData, leadData);
  const emiConfig = resolveEmiConfig(settings);
  const validTenure = normalizeEmiTenure(emiTenureMonths);

  if (paymentType === "site_visit_fee") {
    const visitFee = Math.round(Number(quoteData.visit_charge ?? leadData?.visit_charge ?? 500));
    return {
      ok: visitFee > 0,
      error: visitFee > 0 ? undefined : "Invalid site visit fee",
      status: 400,
      chargeAmount: visitFee,
      appliedDiscount: 0,
      serverAmount: totals.serverAmount,
      effectivePaymentType: "site_visit_fee",
      isRemainingBalance: false,
      emiTenureMonths: null,
    };
  }

  if (!Number.isFinite(totals.serverAmount) || totals.serverAmount <= 0) {
    return {
      ok: false,
      error: "Invalid commercial total on quote snapshot",
      status: 400,
      chargeAmount: 0,
      appliedDiscount: 0,
      serverAmount: 0,
      effectivePaymentType: paymentType,
      isRemainingBalance: false,
      emiTenureMonths: null,
    };
  }

  const baseOrderAmount = totals.isPartiallyPaid ? totals.remainingDue : totals.serverAmount;

  if (paymentType === "full_discount" || paymentType === "full_discounted") {
    const totalCost = Number(
      quoteData.pricingSnapshot?.total_purchase_cost ??
        quoteData.total_purchase_cost ??
        0
    );
    const existingDiscountAmount = Number(
      quoteData.pricingSnapshot?.referral_discount ??
        quoteData.negotiated_discount ??
        quoteData.discount_amount ??
        0
    );
    const storedCommCost = Number(
      quoteData.pricingSnapshot?.margin_breakup?.services?.referral_commission_cost ?? 0
    );
    const hasReferral = Boolean(leadData?.referral_code || quoteData.referral_code || quoteData.promoter_id || leadData?.promoter_id);
    const inferredCommCost =
      storedCommCost > 0
        ? storedCommCost
        : hasReferral
        ? Math.round(totals.serverAmount * ((settings?.promoter_commission_percent ?? 2) / 100))
        : 0;
    const safety = evaluateDiscountStackSafety({
      totalPayable: totals.serverAmount,
      totalCost,
      existingDiscountAmount,
      referralCommissionAmount: inferredCommCost,
      settings,
    });
    if (!safety.allowSmartPayDiscount) {
      return {
        ok: false,
        error:
          safety.reason ||
          "The extra 2% Smart Pay discount cannot be stacked on this quote. Please pay the regular balance or book with ₹500 advance.",
        status: 400,
        chargeAmount: 0,
        appliedDiscount: 0,
        serverAmount: totals.serverAmount,
        effectivePaymentType: "full",
        isRemainingBalance: totals.isPartiallyPaid,
        emiTenureMonths: null,
      };
    }

    const appliedDiscount = Math.round(baseOrderAmount * 0.02);
    const chargeAmount = Math.max(0, baseOrderAmount - appliedDiscount);
    return {
      ok: chargeAmount > 0,
      chargeAmount,
      appliedDiscount,
      serverAmount: totals.serverAmount,
      effectivePaymentType: "full_discount",
      isRemainingBalance: totals.isPartiallyPaid,
      emiTenureMonths: null,
    };
  }

  if (paymentType === "emi" || paymentType === "emi_remaining") {
    if (!emiConfig.emi_enabled) {
      return {
        ok: false,
        error: "EMI checkout is currently disabled. Please pay via UPI/Card or book with ₹500 advance.",
        status: 400,
        chargeAmount: 0,
        appliedDiscount: 0,
        serverAmount: totals.serverAmount,
        effectivePaymentType: paymentType,
        isRemainingBalance: totals.isPartiallyPaid,
        emiTenureMonths: null,
      };
    }

    if (baseOrderAmount < emiConfig.emi_limited_min_amount) {
      return {
        ok: false,
        error: `EMI is available only on orders of ₹${emiConfig.emi_limited_min_amount.toLocaleString("en-IN")} or more.`,
        status: 400,
        chargeAmount: 0,
        appliedDiscount: 0,
        serverAmount: totals.serverAmount,
        effectivePaymentType: paymentType,
        isRemainingBalance: totals.isPartiallyPaid,
        emiTenureMonths: null,
      };
    }

    return {
      ok: true,
      chargeAmount: baseOrderAmount,
      appliedDiscount: 0,
      serverAmount: totals.serverAmount,
      effectivePaymentType: totals.isPartiallyPaid ? "emi_remaining" : "emi",
      isRemainingBalance: totals.isPartiallyPaid,
      emiTenureMonths: validTenure,
    };
  }

  if (
    paymentType === "advance" ||
    paymentType === "advance_500" ||
    paymentType === "advance_500_cod" ||
    paymentType === "booking"
  ) {
    if (totals.isPartiallyPaid) {
      return {
        ok: false,
        error: "Booking token has already been paid for this quote.",
        status: 400,
        chargeAmount: 0,
        appliedDiscount: 0,
        serverAmount: totals.serverAmount,
        effectivePaymentType: paymentType,
        isRemainingBalance: true,
        emiTenureMonths: null,
      };
    }
    return {
      ok: true,
      chargeAmount: Math.min(500, totals.serverAmount),
      appliedDiscount: 0,
      serverAmount: totals.serverAmount,
      effectivePaymentType: paymentType,
      isRemainingBalance: false,
      emiTenureMonths: null,
    };
  }

  if (paymentType === "delivery_90") {
    const remaining = Math.max(0, totals.serverAmount - 500);
    return {
      ok: remaining > 0,
      chargeAmount: Math.round(remaining * 0.9),
      appliedDiscount: 0,
      serverAmount: totals.serverAmount,
      effectivePaymentType: "delivery_90",
      isRemainingBalance: true,
      emiTenureMonths: null,
    };
  }

  if (paymentType === "installation_final") {
    const remaining = Math.max(0, totals.serverAmount - 500);
    return {
      ok: remaining > 0,
      chargeAmount: Math.round(remaining * 0.1),
      appliedDiscount: 0,
      serverAmount: totals.serverAmount,
      effectivePaymentType: "installation_final",
      isRemainingBalance: true,
      emiTenureMonths: null,
    };
  }

  // Default: "full"
  return {
    ok: baseOrderAmount > 0,
    chargeAmount: baseOrderAmount,
    appliedDiscount: 0,
    serverAmount: totals.serverAmount,
    effectivePaymentType: "full",
    isRemainingBalance: totals.isPartiallyPaid,
    emiTenureMonths: null,
  };
}

/**
 * Clears stale 2%-off discount fields when a customer abandons a `full_discount` checkout
 * and switches to EMI / full / advance — preventing corrupted GST invoices.
 */
export function buildDiscountResetFields(effectivePaymentType: string, appliedDiscount: number, chargeAmount: number) {
  if (appliedDiscount > 0 && effectivePaymentType === "full_discount") {
    return {
      full_payment_discount: appliedDiscount,
      total_payable_after_discount: chargeAmount,
    };
  }
  return {
    full_payment_discount: adminDeleteField(),
    total_payable_after_discount: adminDeleteField(),
  };
}

export const deleteField = () => adminDeleteField();
