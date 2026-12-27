import test from "node:test";
import assert from "node:assert/strict";
import {
  computeAuthoritativeQuoteTotals,
  resolveChargeAmountForPaymentType,
  isQuoteFullySettled,
  buildDiscountResetFields,
} from "../../lib/server/quote-payment";

test("computeAuthoritativeQuoteTotals respects negotiated_final_price, rounding, visit credit, and refund_to_source", () => {
  const base = computeAuthoritativeQuoteTotals({
    negotiated_final_price: 15000.4,
    pricingSnapshot: { total_payable: 16266 },
    visit_fee_credit_applied: 500,
    visit_fee_adjustment_mode: "discount_adjustment",
  });
  assert.equal(base.rawServerAmount, 15000);
  assert.equal(base.serverAmount, 14500);
  assert.equal(base.isPartiallyPaid, false);
  assert.equal(base.remainingDue, 14500);

  const refundMode = computeAuthoritativeQuoteTotals({
    total_payable: 16266.3,
    visit_fee_credit_applied: 500,
    visit_fee_adjustment_mode: "refund_to_source",
  });
  assert.equal(refundMode.rawServerAmount, 16266);
  assert.equal(refundMode.serverAmount, 16266);
});

test("resolveChargeAmountForPaymentType handles fresh EMI, BOOKED remaining EMI, advance block, min threshold, and disabled EMI", () => {
  // Fresh quote EMI with visit fee credit & valid tenure
  const freshEmi = resolveChargeAmountForPaymentType({
    paymentType: "emi",
    quoteData: {
      total_payable: 16266.3,
      visit_fee_credit_applied: 500,
      visit_fee_adjustment_mode: "discount_adjustment",
    },
    emiTenureMonths: 12,
  });
  assert.equal(freshEmi.ok, true);
  assert.equal(freshEmi.effectivePaymentType, "emi");
  assert.equal(freshEmi.chargeAmount, 15766);
  assert.equal(freshEmi.appliedDiscount, 0);
  assert.equal(freshEmi.emiTenureMonths, 12);
  assert.equal(freshEmi.isRemainingBalance, false);

  // Already BOOKED (₹500 paid, ₹15,766 due) -> remaining EMI never double-charges ₹500
  const remainingEmi = resolveChargeAmountForPaymentType({
    paymentType: "emi",
    quoteData: {
      status: "BOOKED",
      payment_status: "advance_paid",
      total_payable: 16266,
      amount_paid: 500,
      amount_due: 15766,
    },
    emiTenureMonths: "18",
  });
  assert.equal(remainingEmi.ok, true);
  assert.equal(remainingEmi.effectivePaymentType, "emi_remaining");
  assert.equal(remainingEmi.chargeAmount, 15766);
  assert.equal(remainingEmi.isRemainingBalance, true);
  assert.equal(remainingEmi.emiTenureMonths, 18);

  // Duplicate ₹500 advance on BOOKED quote is rejected
  const dupAdvance = resolveChargeAmountForPaymentType({
    paymentType: "advance_500",
    quoteData: {
      status: "BOOKED",
      payment_status: "advance_paid",
      total_payable: 16266,
      amount_paid: 500,
      amount_due: 15766,
    },
  });
  assert.equal(dupAdvance.ok, false);
  assert.equal(dupAdvance.status, 400);

  // Below ₹1,000 EMI rejected server-side
  const lowEmi = resolveChargeAmountForPaymentType({
    paymentType: "emi",
    quoteData: { total_payable: 999 },
  });
  assert.equal(lowEmi.ok, false);
  assert.equal(lowEmi.status, 400);

  // Disabled EMI rejected server-side
  const disabledEmi = resolveChargeAmountForPaymentType({
    paymentType: "emi",
    quoteData: { total_payable: 20000 },
    settings: { emi_enabled: false },
  });
  assert.equal(disabledEmi.ok, false);
  assert.equal(disabledEmi.status, 400);

  // Invalid tenure sanitized to null while keeping payment ok
  const badTenure = resolveChargeAmountForPaymentType({
    paymentType: "emi",
    quoteData: { total_payable: 12000 },
    emiTenureMonths: 7,
  });
  assert.equal(badTenure.ok, true);
  assert.equal(badTenure.emiTenureMonths, null);

  // Smart Pay 2% discount on fresh quote
  const smartPay = resolveChargeAmountForPaymentType({
    paymentType: "full_discount",
    quoteData: { total_payable: 16266 },
  });
  assert.equal(smartPay.ok, true);
  assert.equal(smartPay.appliedDiscount, 325);
  assert.equal(smartPay.chargeAmount, 15941);
});

test("buildDiscountResetFields sets discount for full_discount and clears stale fields for EMI", () => {
  const withDisc = buildDiscountResetFields("full_discount", 325, 15941);
  assert.equal((withDisc as any).full_payment_discount, 325);
  assert.equal((withDisc as any).total_payable_after_discount, 15941);

  const cleared = buildDiscountResetFields("emi", 0, 16266);
  assert.ok("full_payment_discount" in cleared);
  assert.ok("total_payable_after_discount" in cleared);
  assert.notEqual((cleared as any).full_payment_discount, 325);
});

test("isQuoteFullySettled distinguishes settled vs booked/partial quotes", () => {
  assert.equal(isQuoteFullySettled({ status: "PAID" }), true);
  assert.equal(isQuoteFullySettled({ status: "COMPLETED" }), true);
  assert.equal(isQuoteFullySettled({ payment_status: "captured" }), true);
  assert.equal(isQuoteFullySettled({ payment_status: "paid" }), true);
  assert.equal(isQuoteFullySettled({ amount_paid: 16266, amount_due: 0 }), true);
  assert.equal(isQuoteFullySettled({ status: "BOOKED", payment_status: "advance_paid", amount_paid: 500, amount_due: 15766 }), false);
  assert.equal(isQuoteFullySettled({ status: "pending", amount_paid: 0 }), false);
});
