import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateReducingBalanceEmi,
  calculateEmiPlans,
  getHeadlineEmi,
  getEmiEligibilityTier,
  resolveEmiConfig,
  normalizeEmiTenure,
  buildRazorpayEmiConfig,
  parseRazorpayMethodsPayload,
  DEFAULT_EMI_CONFIG,
} from "../../lib/emi";

test("normalizeEmiTenure accepts only supported tenures", () => {
  assert.equal(normalizeEmiTenure(3), 3);
  assert.equal(normalizeEmiTenure("6"), 6);
  assert.equal(normalizeEmiTenure(9), 9);
  assert.equal(normalizeEmiTenure(12), 12);
  assert.equal(normalizeEmiTenure(18), 18);
  assert.equal(normalizeEmiTenure(24), 24);
  assert.equal(normalizeEmiTenure(5), null);
  assert.equal(normalizeEmiTenure(0), null);
  assert.equal(normalizeEmiTenure("invalid"), null);
  assert.equal(normalizeEmiTenure(null), null);
});

test("calculateReducingBalanceEmi rounds fractional principal & matches Indian bank math", () => {
  // Eliminates ₹16,266.3 decimal leaks
  const res12 = calculateReducingBalanceEmi(16266.3, 14, 12);
  assert.equal(res12.monthly, 1460);
  assert.equal(res12.totalCost, res12.monthly * 12);
  assert.equal(res12.interest, res12.totalCost - 16266);
  assert.equal(res12.estimatedGstOnInterest, Math.round(res12.interest * 0.18));

  // Verify 2-camera baseline ₹11,499 at 18 months @ 14% p.a. = ₹712/mo
  const res18 = calculateReducingBalanceEmi(11499, 14, 18);
  assert.equal(res18.monthly, 712);

  // Zero-rate No-Cost EMI
  const zeroCost = calculateReducingBalanceEmi(16266, 0, 3);
  assert.equal(zeroCost.monthly, 5422);
  assert.equal(zeroCost.totalCost, 16266);
  assert.equal(zeroCost.interest, 0);
  assert.equal(zeroCost.estimatedGstOnInterest, 0);

  // Edge cases: 0, negative, NaN
  assert.deepEqual(calculateReducingBalanceEmi(0, 14, 12), {
    monthly: 0,
    totalCost: 0,
    interest: 0,
    estimatedGstOnInterest: 0,
  });
  assert.equal(calculateReducingBalanceEmi(-5000, 14, 12).monthly, 0);
  assert.equal(calculateReducingBalanceEmi(Number.NaN, 14, 12).monthly, 0);
});

test("Eligibility tiers accurately gate ₹0, ₹500, ₹999, ₹1,000, ₹2,999, ₹3,000, ₹4,999, ₹5,000, ₹7,000+", () => {
  assert.equal(getEmiEligibilityTier(0), "ineligible");
  assert.equal(getEmiEligibilityTier(500), "ineligible");
  assert.equal(getEmiEligibilityTier(999), "ineligible");
  assert.equal(getEmiEligibilityTier(1000), "limited");
  assert.equal(getEmiEligibilityTier(1500), "limited");
  assert.equal(getEmiEligibilityTier(2999), "limited");
  assert.equal(getEmiEligibilityTier(3000), "standard");
  assert.equal(getEmiEligibilityTier(4999), "standard");
  assert.equal(getEmiEligibilityTier(5000), "full");
  assert.equal(getEmiEligibilityTier(16266), "full");
  assert.equal(getEmiEligibilityTier(150000), "full");

  // Disabled via Admin Settings
  assert.equal(getEmiEligibilityTier(20000, { emi_enabled: false }), "disabled");
});

test("Below-minimum orders expose zero misleading monthly EMI & mark banks ineligible", () => {
  const low = calculateEmiPlans(750);
  assert.equal(low.eligible, false);
  assert.equal(low.tier, "ineligible");
  assert.equal(low.headlinePlan, null);
  assert.equal(low.hasNoCostOffer, false);
  assert.ok(low.plans.every((p) => !p.eligible));
  assert.ok(low.banks.every((b) => !b.eligible));
});

test("Limited tier (₹1,500) enables only HDFC/ICICI/Axio and disables 18m tenure", () => {
  const limited = calculateEmiPlans(1500);
  assert.equal(limited.tier, "limited");
  assert.equal(limited.eligible, true);
  assert.equal(limited.cardlessEligible, false);

  const byCode = new Map(limited.banks.map((b) => [b.code, b.eligible]));
  assert.equal(byCode.get("HDFC"), true);
  assert.equal(byCode.get("ICIC"), true);
  assert.equal(byCode.get("AXIO"), true);
  assert.equal(byCode.get("SBIN"), false);
  assert.equal(byCode.get("UTIB"), false);
  assert.equal(byCode.get("KKBK"), false);
  assert.equal(byCode.get("CARDLESS"), false);

  const p18 = limited.plans.find((p) => p.months === 18);
  assert.equal(p18?.eligible, false);
  assert.equal(limited.headlinePlan?.months, 12);
});

test("Full tier defaults to honest Standard Bank EMI (no_cost_emi_enabled = false)", () => {
  const full = calculateEmiPlans(16266.3);
  assert.equal(full.principal, 16266);
  assert.equal(full.tier, "full");
  assert.equal(full.hasNoCostOffer, false);
  assert.ok(full.plans.every((p) => !p.isNoCost && p.eligible));

  // Monthly payment strictly decreases as tenure increases
  for (let i = 1; i < full.plans.length; i++) {
    assert.ok(full.plans[i].monthly < full.plans[i - 1].monthly);
  }
  assert.equal(full.headlinePlan?.months, 18);
});

test("Admin-enabled No-Cost EMI applies ONLY to configured tenures and min amount", () => {
  const cfg = resolveEmiConfig({
    no_cost_emi_enabled: true,
    no_cost_emi_tenures: [3, 6],
    no_cost_emi_min_amount: 5000,
    emi_annual_interest_rate: 15,
  });
  assert.equal(cfg.no_cost_emi_enabled, true);

  // Below ₹5,000 -> NO No-Cost badge even though enabled
  const belowMin = calculateEmiPlans(4500, cfg);
  assert.equal(belowMin.hasNoCostOffer, false);

  // Above ₹5,000 -> ONLY 3m & 6m are No-Cost, 9/12/18 carry 15% p.a.
  const aboveMin = calculateEmiPlans(16266, cfg);
  assert.equal(aboveMin.hasNoCostOffer, true);
  assert.equal(aboveMin.plans.find((p) => p.months === 3)?.isNoCost, true);
  assert.equal(aboveMin.plans.find((p) => p.months === 6)?.isNoCost, true);
  assert.equal(aboveMin.plans.find((p) => p.months === 9)?.isNoCost, false);
  assert.equal(aboveMin.plans.find((p) => p.months === 12)?.isNoCost, false);
  assert.equal(aboveMin.plans.find((p) => p.months === 18)?.isNoCost, false);
});

test("High-value B2B order (₹2,50,000) computes exact positive integers with all banks eligible", () => {
  const big = calculateEmiPlans(250000);
  assert.equal(big.eligible, true);
  assert.equal(big.tier, "full");
  assert.ok(big.banks.every((b) => b.eligible));
  assert.ok(big.plans.every((p) => Number.isInteger(p.monthly) && p.monthly > 0));
});

test("getHeadlineEmi matches calculateEmiPlans headlinePlan and Razorpay config preserves fallback blocks", () => {
  const headline = getHeadlineEmi(16266);
  const full = calculateEmiPlans(16266);
  assert.equal(headline.monthly, full.headlinePlan?.monthly);
  assert.equal(headline.tenureMonths, full.headlinePlan?.months);

  const rzpCfg = buildRazorpayEmiConfig();
  assert.equal(rzpCfg.display.preferences.show_default_blocks, true);
  assert.deepEqual(rzpCfg.display.sequence, ["block.preferred_emi"]);
  assert.equal(rzpCfg.display.blocks.preferred_emi.instruments[0].method, "emi");

  assert.equal(DEFAULT_EMI_CONFIG.no_cost_emi_enabled, false);
});

test("parseRazorpayMethodsPayload parses live bank rates, cardless, Pay Later, debit flag & fee labels", () => {
  const samplePayload = {
    emi: true,
    emi_types: { credit: true, debit: false },
    paylater: { lazypay: true, amazonpay: true, simpl: false },
    cardless_emi: { hdfc: true, icic: true, earlysalary: true, disabled_one: false },
    emi_plans: {
      SCBL: { min_amount: 250000, plans: { "3": 11.88, "6": 13, "9": 14, "12": 14 } },
      ICIC: { min_amount: 150000, plans: { "3": 15.99, "6": 15.99, "12": 15.99, "18": 15.99, "24": 15.99 } },
      AUBL: { min_amount: 200000, plans: { "3": 14, "6": 14, "12": 14, "18": 14, "24": 14 } },
    },
    emi_options: {
      SCBL: [{ duration: 3, processing_fee_plan: { type: "percentage", percentage: 1 } }],
      AUBL: [{ duration: 6, processing_fee_plan: { type: "fixed", amount: 19900 } }],
    },
  };

  const snap = parseRazorpayMethodsPayload(samplePayload, "test", "2026-12-28T00:00:00Z");
  assert.equal(snap.source, "razorpay_methods");
  assert.equal(snap.mode, "test");
  assert.equal(snap.emiEnabled, true);
  assert.equal(snap.debitEmiEnabled, false);
  assert.equal(snap.lowestMinAmount, 1500);
  assert.equal(snap.banks.length, 3);
  assert.equal(snap.banks[0].code, "ICIC");
  assert.equal(snap.banks[0].minAmount, 1500);
  assert.equal(snap.banks.find((b) => b.code === "SCBL")?.processingFeeLabel, "1% bank fee");
  assert.equal(snap.banks.find((b) => b.code === "AUBL")?.processingFeeLabel, "₹199 bank fee");
  assert.equal(snap.cardlessProviders.length, 3);
  assert.equal(snap.paylaterProviders.length, 2);

  // Order ₹1,200 is below Razorpay live min ₹1,500 -> honestly ineligible
  const tooLow = calculateEmiPlans(1200, null, snap);
  assert.equal(tooLow.eligible, false);
  assert.equal(tooLow.dataSource, "razorpay_methods");
  assert.equal(tooLow.config.emi_limited_min_amount, 1500);

  // Order ₹18,526 uses lowest live bank rate per tenure & includes 24m
  const live = calculateEmiPlans(18526, null, snap);
  assert.equal(live.eligible, true);
  assert.equal(live.dataSource, "razorpay_methods");
  assert.equal(live.dataMode, "test");
  assert.equal(live.debitEmiEnabled, false);
  assert.equal(live.plans.find((p) => p.months === 3)?.lowestRateBankName, "Standard Chartered");
  assert.equal(live.plans.find((p) => p.months === 3)?.annualRatePct, 11.88);
  assert.equal(live.plans.find((p) => p.months === 18)?.lowestRateBankName, "AU Small Finance Bank");
  assert.equal(live.plans.find((p) => p.months === 18)?.annualRatePct, 14);
  assert.equal(live.plans.find((p) => p.months === 24)?.eligible, true);
  assert.equal(live.headlinePlan?.months, 24);
  assert.equal(live.headlinePlan?.monthly, calculateReducingBalanceEmi(18526, 14, 24).monthly);

  const headline = getHeadlineEmi(18526, null, snap);
  assert.equal(headline.tenureMonths, 24);
  assert.equal(headline.monthly, live.headlinePlan?.monthly);
  assert.equal(headline.dataSource, "razorpay_methods");
  assert.equal(headline.annualRatePct, 14);
  assert.equal(headline.paylaterCount, 2);
});
