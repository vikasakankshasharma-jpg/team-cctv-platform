import type { AppSettings, GeoPricingRule } from "@/types";
import { resolvePincodeHierarchy } from "./pincode-resolver";
import { isPincodeActiveByDefault } from "./geoHierarchy";
import { JAIPUR_PILOT_PINCODES } from "../pilot/pilot-geo-policy";

export const DEFAULT_MIN_FREE_SITE_VISIT_AMOUNT = 15000;
export const DEFAULT_SITE_VISIT_CHARGE = 500;
export const DEFAULT_PAID_SERVICE_MIN_FREE_AMOUNT = 15000;
export const DEFAULT_PAID_SERVICE_VISIT_CHARGE = 500;
export const DEFAULT_VISIT_CREDIT_VALIDITY_DAYS = 15;

export type SiteVisitPolicyMode =
  | "free_eligible"
  | "free_amc"
  | "below_min_whatsapp_or_paid"
  | "paid_service_call"
  | "paid_visit_or_whatsapp"
  | "out_of_coverage_review";

export interface SiteVisitPolicyInput {
  pincode?: string | null;
  city?: string | null;
  state?: string | null;
  quoteAmount?: number | null;
  isPaidServiceCall?: boolean;
  hasActiveAmc?: boolean;
  remainingAmcVisits?: number;
  geoRules?: GeoPricingRule[];
  settings?: Partial<AppSettings> | null;
}

export interface SiteVisitPolicyResult {
  mode: SiteVisitPolicyMode;
  in_coverage_area: boolean;
  requires_backend_review: boolean;
  eligible_free_survey: boolean;
  telephonic_whatsapp_recommended: boolean;
  visit_charge: number;
  min_amount_for_free_survey: number;
  adjust_visit_fee_on_order: boolean;
  resolved_pincode: string;
  resolved_city: string;
  resolved_state: string;
  matched_rule_level: GeoPricingRule["level"] | null;
  matched_rule_target: string | null;
  reason_hi: string;
  reason_en: string;
}

function normalizeToken(v?: string | null): string {
  return String(v || "").trim().toLowerCase();
}

function matchesRule(
  rule: GeoPricingRule,
  pincode: string,
  city: string,
  state: string,
  inDefaultCoverage: boolean
): boolean {
  if (!rule.is_active) return false;
  if (rule.valid_until && new Date(rule.valid_until as string) < new Date()) return false;

  const target = normalizeToken(rule.target_value);
  if (!target) return false;

  switch (rule.level) {
    case "pincode":
      return Boolean(pincode) && target === pincode;
    case "city":
      return Boolean(city) && target === normalizeToken(city);
    case "state":
      return Boolean(state) && target === normalizeToken(state);
    case "coverage_area": {
      if (target === "in_coverage" || target === "primary" || target === "default") {
        return inDefaultCoverage;
      }
      if (target === "out_of_coverage" || target === "outstation") {
        return !inDefaultCoverage;
      }
      return (
        (Boolean(pincode) && target.includes(pincode)) ||
        (Boolean(city) && normalizeToken(city).includes(target)) ||
        (Boolean(state) && normalizeToken(state).includes(target))
      );
    }
    case "surge":
      return true;
    default:
      return false;
  }
}

/**
 * Pure deterministic Site Visit & Paid Service Call Policy resolver.
 * Supports PINCODE-wise, City-wise, State-wise, and Coverage-Area-wise rules,
 * enforcing the ₹15,000 minimum order threshold for free site visits and ₹500
 * standard site visit / paid service call charge.
 */
export function resolveSiteVisitPolicy(input: SiteVisitPolicyInput): SiteVisitPolicyResult {
  const pincode = String(input.pincode || "").replace(/[^0-9]/g, "").slice(0, 6);
  const resolvedPin = pincode.length === 6 ? resolvePincodeHierarchy(pincode) : null;

  const resolvedCity = String(
    input.city || (resolvedPin?.isRecognized ? resolvedPin.city : "") || ""
  ).trim();
  const resolvedState = String(
    input.state || (resolvedPin?.isRecognized ? resolvedPin.state : "") || ""
  ).trim();

  const settings = input.settings || {};
  const affordablePincodes = Array.isArray(settings.affordable_pincodes) && settings.affordable_pincodes.length > 0
    ? settings.affordable_pincodes
    : JAIPUR_PILOT_PINCODES;

  const inDefaultCoverage = Boolean(
    pincode &&
      (affordablePincodes.includes(pincode) ||
        isPincodeActiveByDefault(pincode) ||
        JAIPUR_PILOT_PINCODES.includes(pincode))
  );

  const geoRules = Array.isArray(input.geoRules) ? input.geoRules : [];
  const matchingRules = geoRules
    .filter((r) => matchesRule(r, pincode, resolvedCity, resolvedState, inDefaultCoverage))
    .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));

  // Prefer explicit geo rule (non-surge first if equal, otherwise sorted by priority)
  const winnerRule = matchingRules[0] || null;

  let inCoverageArea = inDefaultCoverage;
  if (winnerRule) {
    if (winnerRule.site_visit_mode === "out_of_coverage_review") {
      inCoverageArea = false;
    } else if (
      winnerRule.level === "pincode" ||
      winnerRule.level === "city" ||
      winnerRule.level === "state" ||
      winnerRule.level === "coverage_area"
    ) {
      if (winnerRule.site_visit_mode === "always_free" || winnerRule.site_visit_mode === "free_above_min") {
        inCoverageArea = true;
      }
    }
  }

  const isPaidServiceCall = Boolean(input.isPaidServiceCall);
  const minFreeAmount = Number(
    winnerRule?.min_amount_for_free_survey ??
      (isPaidServiceCall
        ? settings.paid_service_min_free_amount ?? settings.min_amount_for_free_survey
        : settings.min_amount_for_free_survey) ??
      (isPaidServiceCall ? DEFAULT_PAID_SERVICE_MIN_FREE_AMOUNT : DEFAULT_MIN_FREE_SITE_VISIT_AMOUNT)
  );

  const configuredVisitCharge = Number(
    winnerRule?.paid_service_visit_charge ??
      (winnerRule?.flat_travel_fee && winnerRule.flat_travel_fee > 0
        ? winnerRule.flat_travel_fee
        : undefined) ??
      (isPaidServiceCall
        ? settings.paid_service_visit_charge ?? settings.visit_charge
        : settings.visit_charge) ??
      (isPaidServiceCall ? DEFAULT_PAID_SERVICE_VISIT_CHARGE : DEFAULT_SITE_VISIT_CHARGE)
  );

  const adjustVisitFeeOnOrder = settings.adjust_visit_fee_on_order ?? true;
  const quoteAmount =
    input.quoteAmount !== null && input.quoteAmount !== undefined && Number.isFinite(Number(input.quoteAmount))
      ? Number(input.quoteAmount)
      : null;

  const locationLabel = [resolvedCity, resolvedState].filter(Boolean).join(", ") || (pincode ? `PIN ${pincode}` : "आपके क्षेत्र");

  // ── Case 1: Paid Service / Repair Call ─────────────────────────────────────
  if (isPaidServiceCall) {
    if (input.hasActiveAmc && (input.remainingAmcVisits ?? 0) > 0) {
      return {
        mode: "free_amc",
        in_coverage_area: inCoverageArea,
        requires_backend_review: false,
        eligible_free_survey: true,
        telephonic_whatsapp_recommended: false,
        visit_charge: 0,
        min_amount_for_free_survey: minFreeAmount,
        adjust_visit_fee_on_order: adjustVisitFeeOnOrder,
        resolved_pincode: pincode,
        resolved_city: resolvedCity,
        resolved_state: resolvedState,
        matched_rule_level: winnerRule?.level ?? null,
        matched_rule_target: winnerRule?.target_value ?? null,
        reason_hi: "आपका AMC प्लान एक्टिव है और फ्री विज़िट बाकी है — कोई विज़िट चार्ज नहीं लगेगा।",
        reason_en: "Your AMC plan is active with remaining free visits — ₹0 visit charge.",
      };
    }

    if (quoteAmount !== null && quoteAmount >= minFreeAmount && inCoverageArea) {
      return {
        mode: "free_eligible",
        in_coverage_area: true,
        requires_backend_review: false,
        eligible_free_survey: true,
        telephonic_whatsapp_recommended: false,
        visit_charge: 0,
        min_amount_for_free_survey: minFreeAmount,
        adjust_visit_fee_on_order: adjustVisitFeeOnOrder,
        resolved_pincode: pincode,
        resolved_city: resolvedCity,
        resolved_state: resolvedState,
        matched_rule_level: winnerRule?.level ?? null,
        matched_rule_target: winnerRule?.target_value ?? null,
        reason_hi: `₹${minFreeAmount.toLocaleString("en-IN")}+ सेटअप/अपग्रेड होने के कारण सर्विस साइट विज़िट फ्री है।`,
        reason_en: `Service site visit is FREE for ₹${minFreeAmount.toLocaleString("en-IN")}+ setups within coverage area.`,
      };
    }

    if (pincode && !inCoverageArea) {
      return {
        mode: "out_of_coverage_review",
        in_coverage_area: false,
        requires_backend_review: true,
        eligible_free_survey: false,
        telephonic_whatsapp_recommended: true,
        visit_charge: configuredVisitCharge,
        min_amount_for_free_survey: minFreeAmount,
        adjust_visit_fee_on_order: adjustVisitFeeOnOrder,
        resolved_pincode: pincode,
        resolved_city: resolvedCity,
        resolved_state: resolvedState,
        matched_rule_level: winnerRule?.level ?? null,
        matched_rule_target: winnerRule?.target_value ?? null,
        reason_hi: `${locationLabel} हमारे स्टैंडर्ड फ्री कवरेज एरिया से बाहर है। हमारी बैकएंड टीम टेक्नीशियन उपलब्धता चेक करके आपको कॉल/WhatsApp पर बताएगी (स्टैंडर्ड पेड सर्विस कॉल चार्ज ₹${configuredVisitCharge})।`,
        reason_en: `${locationLabel} is outside our primary coverage area. Our backend team will check technician availability and update you (standard paid service call charge ₹${configuredVisitCharge}).`,
      };
    }

    return {
      mode: "paid_service_call",
      in_coverage_area: inCoverageArea,
      requires_backend_review: false,
      eligible_free_survey: false,
      telephonic_whatsapp_recommended: quoteAmount !== null && quoteAmount < minFreeAmount,
      visit_charge: configuredVisitCharge,
      min_amount_for_free_survey: minFreeAmount,
      adjust_visit_fee_on_order: adjustVisitFeeOnOrder,
      resolved_pincode: pincode,
      resolved_city: resolvedCity,
      resolved_state: resolvedState,
      matched_rule_level: winnerRule?.level ?? null,
      matched_rule_target: winnerRule?.target_value ?? null,
      reason_hi: `₹${minFreeAmount.toLocaleString("en-IN")} से कम या बिना एक्टिव AMC वाले सेटअप पर पेड सर्विस साइट विज़िट कॉल चार्ज ₹${configuredVisitCharge} लागू होता है। छोटे काम के लिए आप पहले फोन/WhatsApp पर फोटो-वीडियो भेजकर फ्री सलाह भी ले सकते हैं।`,
      reason_en: `Paid service site visit call charge of ₹${configuredVisitCharge} applies when free AMC visits are exhausted or order value is under ₹${minFreeAmount.toLocaleString("en-IN")}. You can also share site photos/videos on WhatsApp for quick remote guidance.`,
    };
  }

  // ── Case 2: New Setup Site Survey ──────────────────────────────────────────
  if (pincode && !inCoverageArea) {
    return {
      mode: "out_of_coverage_review",
      in_coverage_area: false,
      requires_backend_review: true,
      eligible_free_survey: false,
      telephonic_whatsapp_recommended: true,
      visit_charge: configuredVisitCharge,
      min_amount_for_free_survey: minFreeAmount,
      adjust_visit_fee_on_order: adjustVisitFeeOnOrder,
      resolved_pincode: pincode,
      resolved_city: resolvedCity,
      resolved_state: resolvedState,
      matched_rule_level: winnerRule?.level ?? null,
      matched_rule_target: winnerRule?.target_value ?? null,
      reason_hi: `${locationLabel} अभी हमारे डायरेक्ट फ्री साइट सर्वे एरिया से बाहर है। आप रिक्वेस्ट सबमिट कर सकते हैं — हमारी बैकएंड टीम चेक करके आपको फोन/WhatsApp पर बताएगी कि फ्री साइट विज़िट उपलब्ध है या नहीं। तब तक आप साइट की फोटो/वीडियो WhatsApp पर भेज सकते हैं।`,
      reason_en: `${locationLabel} is outside our direct free site survey coverage area. Submit your request and our backend team will check technician availability for a free site visit and update you via Phone/WhatsApp.`,
    };
  }

  if (winnerRule?.site_visit_mode === "always_free") {
    return {
      mode: "free_eligible",
      in_coverage_area: true,
      requires_backend_review: false,
      eligible_free_survey: true,
      telephonic_whatsapp_recommended: false,
      visit_charge: 0,
      min_amount_for_free_survey: minFreeAmount,
      adjust_visit_fee_on_order: adjustVisitFeeOnOrder,
      resolved_pincode: pincode,
      resolved_city: resolvedCity,
      resolved_state: resolvedState,
      matched_rule_level: winnerRule.level,
      matched_rule_target: winnerRule.target_value,
      reason_hi: `${winnerRule.target_value} क्षेत्र में एडमिन नियम के तहत फ्री साइट विज़िट उपलब्ध है।`,
      reason_en: `Free site visit is enabled for ${winnerRule.target_value} under admin geo rules.`,
    };
  }

  if (winnerRule?.site_visit_mode === "always_paid") {
    return {
      mode: "paid_visit_or_whatsapp",
      in_coverage_area: true,
      requires_backend_review: false,
      eligible_free_survey: false,
      telephonic_whatsapp_recommended: true,
      visit_charge: configuredVisitCharge,
      min_amount_for_free_survey: minFreeAmount,
      adjust_visit_fee_on_order: adjustVisitFeeOnOrder,
      resolved_pincode: pincode,
      resolved_city: resolvedCity,
      resolved_state: resolvedState,
      matched_rule_level: winnerRule.level,
      matched_rule_target: winnerRule.target_value,
      reason_hi: `इस क्षेत्र में साइट विज़िट चार्ज ₹${configuredVisitCharge} है (या फोन/WhatsApp पर साइट की फोटो-वीडियो भेजकर फ्री गाइडेंस पाएं)।`,
      reason_en: `Site visit charge for this area is ₹${configuredVisitCharge} (or get free remote guidance by sharing site photos/videos on WhatsApp).`,
    };
  }

  if (quoteAmount !== null && quoteAmount < minFreeAmount) {
    return {
      mode: "below_min_whatsapp_or_paid",
      in_coverage_area: inCoverageArea,
      requires_backend_review: false,
      eligible_free_survey: false,
      telephonic_whatsapp_recommended: true,
      visit_charge: configuredVisitCharge,
      min_amount_for_free_survey: minFreeAmount,
      adjust_visit_fee_on_order: adjustVisitFeeOnOrder,
      resolved_pincode: pincode,
      resolved_city: resolvedCity,
      resolved_state: resolvedState,
      matched_rule_level: winnerRule?.level ?? null,
      matched_rule_target: winnerRule?.target_value ?? null,
      reason_hi: `फ्री साइट विज़िट कम से कम ₹${minFreeAmount.toLocaleString("en-IN")} के सेटअप पर उपलब्ध है (आपका कोटेशन ₹${quoteAmount.toLocaleString("en-IN")} है)। इस सेटअप के लिए आप फोन/WhatsApp पर साइट की फोटो व वीडियो भेजकर बिल्कुल फ्री सलाह ले सकते हैं, या ₹${configuredVisitCharge} पेड विज़िट बुक कर सकते हैं${adjustVisitFeeOnOrder ? ` (₹${minFreeAmount.toLocaleString("en-IN")}+ ऑर्डर करने पर ₹${configuredVisitCharge} बिल में एडजस्ट हो जाएगा)` : ""}।`,
      reason_en: `Free site survey requires a minimum setup value of ₹${minFreeAmount.toLocaleString("en-IN")} (current quote: ₹${quoteAmount.toLocaleString("en-IN")}). We recommend free Phone/WhatsApp site photo & video assessment, or booking a ₹${configuredVisitCharge} Paid Site Visit${adjustVisitFeeOnOrder ? ` (adjustable if final order reaches ₹${minFreeAmount.toLocaleString("en-IN")}+)` : ""}.`,
    };
  }

  return {
    mode: "free_eligible",
    in_coverage_area: inCoverageArea,
    requires_backend_review: false,
    eligible_free_survey: true,
    telephonic_whatsapp_recommended: false,
    visit_charge: 0,
    min_amount_for_free_survey: minFreeAmount,
    adjust_visit_fee_on_order: adjustVisitFeeOnOrder,
    resolved_pincode: pincode,
    resolved_city: resolvedCity,
    resolved_state: resolvedState,
    matched_rule_level: winnerRule?.level ?? null,
    matched_rule_target: winnerRule?.target_value ?? null,
    reason_hi: `कवरेज एरिया में ₹${minFreeAmount.toLocaleString("en-IN")}+ सेटअप के लिए फ्री साइट सर्वे उपलब्ध है। (₹${minFreeAmount.toLocaleString("en-IN")} से कम के छोटे सेटअप पर फोन/WhatsApp गाइडेंस या ₹${configuredVisitCharge} विज़िट चार्ज लागू होता है।)`,
    reason_en: `Free site survey is available in our coverage area for setups of ₹${minFreeAmount.toLocaleString("en-IN")}+. (Setups under ₹${minFreeAmount.toLocaleString("en-IN")} qualify for free Phone/WhatsApp photo guidance or a ₹${configuredVisitCharge} paid visit.)`,
  };
}

export type SiteVisitAdjustmentMode = "discount_adjustment" | "refund_to_source";

export interface VisitFeeAdjustmentInput {
  quoteTotalPayable: number;
  paidVisitAmount?: number | null;
  minAmountForFreeSurvey?: number | null;
  adjustVisitFeeOnOrder?: boolean | null;
  adjustmentMode?: SiteVisitAdjustmentMode | null;
  visitPaidAt?: string | null;
  validityDays?: number | null;
  nowMs?: number;
}

export interface VisitFeeAdjustmentResult {
  paid_visit_amount: number;
  min_amount_for_free_survey: number;
  adjustment_mode: SiteVisitAdjustmentMode;
  eligible_for_adjustment: boolean;
  adjusted_discount_amount: number;
  refundable_visit_amount: number;
  net_customer_payable: number;
  shortfall_for_free_adjustment: number;
  validity_days: number;
  visit_credit_expires_at: string | null;
  is_credit_expired: boolean;
  days_remaining: number | null;
  reason_hi: string;
  reason_en: string;
}

/**
 * Computes whether a customer's previously paid site visit fee (₹500 or custom remote amount)
 * should be adjusted as a discount credit on the final quotation OR refunded when final setup
 * reaches the required minimum order threshold (default ₹15,000) within validity window (default 15 days).
 */
export function calculateVisitFeeAdjustment(input: VisitFeeAdjustmentInput): VisitFeeAdjustmentResult {
  const quoteTotal = Math.max(0, Math.round(Number(input.quoteTotalPayable || 0)));
  const paidVisit = Math.max(0, Math.round(Number(input.paidVisitAmount || 0)));
  const minThreshold = Math.max(
    0,
    Math.round(Number(input.minAmountForFreeSurvey ?? DEFAULT_MIN_FREE_SITE_VISIT_AMOUNT))
  );
  const allowAdjust = input.adjustVisitFeeOnOrder !== false;
  const mode: SiteVisitAdjustmentMode =
    input.adjustmentMode === "refund_to_source" ? "refund_to_source" : "discount_adjustment";
  const validityDays = Math.max(
    1,
    Math.round(Number(input.validityDays ?? DEFAULT_VISIT_CREDIT_VALIDITY_DAYS))
  );

  let expiresAtIso: string | null = null;
  let isExpired = false;
  let daysRemaining: number | null = null;
  if (input.visitPaidAt) {
    const paidMs = new Date(input.visitPaidAt).getTime();
    if (!Number.isNaN(paidMs)) {
      const expMs = paidMs + validityDays * 86_400_000;
      expiresAtIso = new Date(expMs).toISOString();
      const nowMs = input.nowMs ?? Date.now();
      isExpired = nowMs > expMs;
      daysRemaining = Math.max(0, Math.ceil((expMs - nowMs) / 86_400_000));
    }
  }

  if (paidVisit <= 0) {
    return {
      paid_visit_amount: 0,
      min_amount_for_free_survey: minThreshold,
      adjustment_mode: mode,
      eligible_for_adjustment: false,
      adjusted_discount_amount: 0,
      refundable_visit_amount: 0,
      net_customer_payable: quoteTotal,
      shortfall_for_free_adjustment: Math.max(0, minThreshold - quoteTotal),
      validity_days: validityDays,
      visit_credit_expires_at: null,
      is_credit_expired: false,
      days_remaining: null,
      reason_hi: "",
      reason_en: "",
    };
  }

  if (isExpired) {
    return {
      paid_visit_amount: paidVisit,
      min_amount_for_free_survey: minThreshold,
      adjustment_mode: mode,
      eligible_for_adjustment: false,
      adjusted_discount_amount: 0,
      refundable_visit_amount: 0,
      net_customer_payable: quoteTotal,
      shortfall_for_free_adjustment: Math.max(0, minThreshold - quoteTotal),
      validity_days: validityDays,
      visit_credit_expires_at: expiresAtIso,
      is_credit_expired: true,
      days_remaining: 0,
      reason_hi: `आपकी ₹${paidVisit.toLocaleString("en-IN")} विज़िट क्रेडिट की ${validityDays}-दिन की वैधता समाप्त हो चुकी है (एडमिन विशेष स्वीकृति से इसे बढ़ा सकते हैं)।`,
      reason_en: `Your ${validityDays}-day validity window for the ₹${paidVisit.toLocaleString("en-IN")} visit credit has expired (Admin can still override if approved).`,
    };
  }

  const eligible = allowAdjust && quoteTotal >= minThreshold;
  const adjustedDiscount = eligible && mode === "discount_adjustment" ? Math.min(paidVisit, quoteTotal) : 0;
  const refundableAmount = eligible && mode === "refund_to_source" ? paidVisit : 0;
  const netPayable = Math.max(0, quoteTotal - adjustedDiscount);
  const shortfall = Math.max(0, minThreshold - quoteTotal);
  const validitySuffixHi =
    daysRemaining !== null ? ` (${daysRemaining} दिन शेष वैधता)` : ` (${validityDays} दिन वैधता)`;

  if (eligible && mode === "discount_adjustment") {
    return {
      paid_visit_amount: paidVisit,
      min_amount_for_free_survey: minThreshold,
      adjustment_mode: mode,
      eligible_for_adjustment: true,
      adjusted_discount_amount: adjustedDiscount,
      refundable_visit_amount: 0,
      net_customer_payable: netPayable,
      shortfall_for_free_adjustment: 0,
      validity_days: validityDays,
      visit_credit_expires_at: expiresAtIso,
      is_credit_expired: false,
      days_remaining: daysRemaining,
      reason_hi: `आपने पहले ₹${paidVisit.toLocaleString("en-IN")} साइट विज़िट चार्ज दिया था। आपका सेटअप ₹${minThreshold.toLocaleString("en-IN")}+ होने के कारण पूरा ₹${adjustedDiscount.toLocaleString("en-IN")} फाइनल बिल में से घटा दिया गया है (शुद्ध देय: ₹${netPayable.toLocaleString("en-IN")})${validitySuffixHi}।`,
      reason_en: `Your previously paid ₹${paidVisit.toLocaleString("en-IN")} site visit fee has been 100% adjusted against this ₹${minThreshold.toLocaleString("en-IN")}+ setup (Net Payable: ₹${netPayable.toLocaleString("en-IN")}).`,
    };
  }

  if (eligible && mode === "refund_to_source") {
    return {
      paid_visit_amount: paidVisit,
      min_amount_for_free_survey: minThreshold,
      adjustment_mode: mode,
      eligible_for_adjustment: true,
      adjusted_discount_amount: 0,
      refundable_visit_amount: refundableAmount,
      net_customer_payable: quoteTotal,
      shortfall_for_free_adjustment: 0,
      validity_days: validityDays,
      visit_credit_expires_at: expiresAtIso,
      is_credit_expired: false,
      days_remaining: daysRemaining,
      reason_hi: `आपने पहले ₹${paidVisit.toLocaleString("en-IN")} साइट विज़िट चार्ज दिया था। आपका सेटअप ₹${minThreshold.toLocaleString("en-IN")}+ होने के कारण ऑर्डर फाइनल होते ही पूरा ₹${refundableAmount.toLocaleString("en-IN")} आपको रिफंड किया जाएगा${validitySuffixHi}।`,
      reason_en: `Your previously paid ₹${paidVisit.toLocaleString("en-IN")} site visit fee is 100% refundable upon finalizing this ₹${minThreshold.toLocaleString("en-IN")}+ setup.`,
    };
  }

  return {
    paid_visit_amount: paidVisit,
    min_amount_for_free_survey: minThreshold,
    adjustment_mode: mode,
    eligible_for_adjustment: false,
    adjusted_discount_amount: 0,
    refundable_visit_amount: 0,
    net_customer_payable: quoteTotal,
    shortfall_for_free_adjustment: shortfall,
    validity_days: validityDays,
    visit_credit_expires_at: expiresAtIso,
    is_credit_expired: false,
    days_remaining: daysRemaining,
    reason_hi: `आपने ₹${paidVisit.toLocaleString("en-IN")} पेड साइट विज़िट दी है${validitySuffixHi}। यदि आप ₹${shortfall.toLocaleString("en-IN")} का सामान/स्टोरेज और जोड़कर कोटेशन ₹${minThreshold.toLocaleString("en-IN")}+ करते हैं, तो पूरा ₹${paidVisit.toLocaleString("en-IN")} फाइनल बिल में एडजस्ट या रिफंड हो जाएगा।`,
    reason_en: `You have paid ₹${paidVisit.toLocaleString("en-IN")} for site visit. Add ₹${shortfall.toLocaleString("en-IN")} more to reach ₹${minThreshold.toLocaleString("en-IN")} and get the full ₹${paidVisit.toLocaleString("en-IN")} adjusted or refunded.`,
  };
}

export interface RemoteSetupBreakdownInput {
  baseQuotePayable: number;
  remoteInstallTravelSurcharge?: number | null;
  remoteInstallInstallerPayout?: number | null;
  paidVisitAmount?: number | null;
  minAmountForFreeSurvey?: number | null;
  adjustVisitFeeOnOrder?: boolean | null;
  adjustmentMode?: SiteVisitAdjustmentMode | null;
  sameDayInstallBonus?: boolean | null;
  visitPaidAt?: string | null;
  validityDays?: number | null;
}

export interface RemoteSetupBreakdownResult extends VisitFeeAdjustmentResult {
  base_quote_payable: number;
  remote_install_travel_surcharge: number;
  remote_install_installer_payout: number;
  same_day_install_bonus_applied: boolean;
  same_day_travel_saved: number;
  gross_with_remote_travel: number;
}

/**
 * Combines remote technician travel/time surcharge (with optional Same-Day 1-Trip Bonus waiver)
 * and paid site-visit fee adjustment/refund rules so every role sees identical GST-inclusive math.
 */
export function calculateRemoteSetupBreakdown(input: RemoteSetupBreakdownInput): RemoteSetupBreakdownResult {
  const baseQuote = Math.max(0, Math.round(Number(input.baseQuotePayable || 0)));
  const rawRemoteTravel = Math.max(0, Math.round(Number(input.remoteInstallTravelSurcharge || 0)));
  const sameDayApplied = Boolean(input.sameDayInstallBonus) && rawRemoteTravel > 0;
  const remoteTravel = sameDayApplied ? 0 : rawRemoteTravel;
  const sameDaySaved = sameDayApplied ? rawRemoteTravel : 0;

  const remotePayout =
    remoteTravel > 0
      ? Math.max(
          0,
          Math.round(
            Number(
              input.remoteInstallInstallerPayout !== undefined && input.remoteInstallInstallerPayout !== null
                ? input.remoteInstallInstallerPayout
                : remoteTravel * 0.85
            )
          )
        )
      : 0;
  const grossWithRemote = baseQuote + remoteTravel;

  const adjustment = calculateVisitFeeAdjustment({
    quoteTotalPayable: grossWithRemote,
    paidVisitAmount: input.paidVisitAmount,
    minAmountForFreeSurvey: input.minAmountForFreeSurvey,
    adjustVisitFeeOnOrder: input.adjustVisitFeeOnOrder,
    adjustmentMode: input.adjustmentMode,
    visitPaidAt: input.visitPaidAt,
    validityDays: input.validityDays,
  });

  return {
    ...adjustment,
    base_quote_payable: baseQuote,
    remote_install_travel_surcharge: remoteTravel,
    remote_install_installer_payout: remotePayout,
    same_day_install_bonus_applied: sameDayApplied,
    same_day_travel_saved: sameDaySaved,
    gross_with_remote_travel: grossWithRemote,
  };
}

/**
 * Shared helper used across /api/quotes and /api/admin/quotes/revise to enrich
 * a cleanPricing snapshot with remote technician travel allowance & paid visit
 * adjustment / refund credits without duplicating calculation logic.
 */
export function applyRemoteTravelAndVisitCreditToPricing(
  cleanPricing: Record<string, any>,
  leadData: any,
  settings?: Partial<AppSettings> | null
): Record<string, any> {
  const remoteInstallSurcharge = Number(leadData?.remote_install_travel_surcharge || 0);
  const paidVisitAmount =
    leadData?.visit_payment_status === "paid" || Number(leadData?.visit_amount_paid || 0) > 0
      ? Number(leadData?.visit_amount_paid || 0)
      : 0;
  const minFreeAmount = Number(
    leadData?.min_amount_for_free_survey ??
      settings?.min_amount_for_free_survey ??
      DEFAULT_MIN_FREE_SITE_VISIT_AMOUNT
  );
  const visitAdjMode: SiteVisitAdjustmentMode =
    leadData?.visit_adjustment_mode === "refund_to_source" ? "refund_to_source" : "discount_adjustment";

  const target: Record<string, any> = {
    ...cleanPricing,
    items: Array.isArray(cleanPricing.items) ? [...cleanPricing.items] : [],
  };

  const breakdown = calculateRemoteSetupBreakdown({
    baseQuotePayable: target.total_payable || 0,
    remoteInstallTravelSurcharge: remoteInstallSurcharge,
    remoteInstallInstallerPayout: leadData?.remote_install_installer_payout,
    paidVisitAmount,
    minAmountForFreeSurvey: minFreeAmount,
    adjustVisitFeeOnOrder: leadData?.adjust_visit_fee_on_order ?? settings?.adjust_visit_fee_on_order ?? true,
    adjustmentMode: visitAdjMode,
    sameDayInstallBonus: Boolean(leadData?.same_day_install_bonus),
    visitPaidAt: leadData?.visit_paid_at || null,
    validityDays: leadData?.visit_credit_validity_days ?? DEFAULT_VISIT_CREDIT_VALIDITY_DAYS,
  });

  if (breakdown.remote_install_travel_surcharge > 0) {
    const alreadyHasRemote = target.items.some(
      (i: any) => i.product_id === "remote_install_travel_surcharge"
    );
    if (!alreadyHasRemote) {
      target.items.push({
        product_id: "remote_install_travel_surcharge",
        display_name: "Remote Location Technician Travel & Time Allowance",
        category: "service",
        qty: 1,
        unit_price: breakdown.remote_install_travel_surcharge,
        line_total: breakdown.remote_install_travel_surcharge,
        base_cost_at_quote: breakdown.remote_install_installer_payout,
      });
      target.labor_cost = Number(target.labor_cost || 0) + breakdown.remote_install_travel_surcharge;
      target.total_payable = breakdown.gross_with_remote_travel;
      const gstRate = Number(target.gst_rate || 18);
      target.net_taxable_amount = Number((target.total_payable / (1 + gstRate / 100)).toFixed(2));
      target.gst_amount = Number((target.total_payable - target.net_taxable_amount).toFixed(2));
    }
  }

  return {
    ...target,
    remote_install_travel_surcharge: breakdown.remote_install_travel_surcharge,
    remote_install_installer_payout: breakdown.remote_install_installer_payout,
    same_day_install_bonus_applied: breakdown.same_day_install_bonus_applied,
    same_day_travel_saved: breakdown.same_day_travel_saved,
    visit_amount_paid: paidVisitAmount,
    visit_fee_adjustment_mode: visitAdjMode,
    visit_fee_credit_applied: breakdown.adjusted_discount_amount,
    visit_fee_refundable_amount: breakdown.refundable_visit_amount,
    min_amount_for_free_survey: minFreeAmount,
    visit_credit_expires_at: breakdown.visit_credit_expires_at,
    net_payable_after_visit_adjustment: breakdown.net_customer_payable,
  };
}

export function buildSiteVisitWhatsAppSummary(params: {
  customerName?: string;
  locationLabel?: string;
  pincode?: string;
  visitCharge: number;
  minAmountForFreeSurvey: number;
  adjustVisitFeeOnOrder?: boolean;
  adjustmentMode?: SiteVisitAdjustmentMode;
  remoteInstallTravelSurcharge?: number;
  sameDayInstallBonus?: boolean;
  validityDays?: number;
  quoteTotalPayable?: number;
  paidVisitAmount?: number;
  paymentUrl?: string;
  trackingUrl?: string;
  nearestTechSummary?: string;
}): string {
  const name = params.customerName?.trim() || "ग्राहक महोदय";
  const loc = [params.locationLabel, params.pincode].filter(Boolean).join(" - ") || "आपकी साइट";
  const validDays = Number(params.validityDays ?? DEFAULT_VISIT_CREDIT_VALIDITY_DAYS);
  const lines: string[] = [
    `नमस्ते ${name} जी! 🙏`,
    `TEAM CCTV की तरफ से आपकी *${loc}* साइट विज़िट व कोटेशन की पूरी और पारदर्शी जानकारी:`,
    "",
  ];

  if (params.visitCharge === 0 && !params.paidVisitAmount) {
    lines.push(`✅ *फ्री साइट विज़िट मंजूर:* हमारे नजदीकी उपलब्ध टेक्नीशियन द्वारा साइट सर्वे के लिए कोई विज़िट चार्ज नहीं लगेगा।`);
  } else if (params.paidVisitAmount && params.paidVisitAmount > 0) {
    lines.push(`🧾 *पहले भुगतान किया गया विज़िट शुल्क:* ₹${params.paidVisitAmount.toLocaleString("en-IN")} (प्राप्त)`);
  } else if (params.visitCharge > 0) {
    lines.push(`🛠️ *कस्टमर साइट विज़िट शुल्क (18% GST शामिल):* ₹${params.visitCharge.toLocaleString("en-IN")}`);
    lines.push(`_(नजदीकी उपलब्ध टेक्नीशियन से परामर्श के बाद दूरस्थ/आने-जाने व निरीक्षण खर्च के अनुसार तय)_`);
  }

  if (params.nearestTechSummary) {
    lines.push(`👷 *नजदीकी टेक्नीशियन/हब विवरण:* ${params.nearestTechSummary}`);
  }

  if (params.adjustVisitFeeOnOrder !== false && (params.visitCharge > 0 || (params.paidVisitAmount ?? 0) > 0)) {
    const modeNote =
      params.adjustmentMode === "refund_to_source"
        ? "पूरा पैसा ऑर्डर फाइनल होने पर रिफंड हो जाएगा"
        : "पूरा पैसा फाइनल बिल में से घटा दिया (Adjust) जाएगा";
    lines.push(
      `🎁 *100% भरोसा गारंटी (${validDays} दिन वैधता):* आपका यह विज़िट क्रेडिट अगले *${validDays} दिनों* तक ₹${params.minAmountForFreeSurvey.toLocaleString("en-IN")}+ के किसी भी ऑर्डर पर मान्य है — ऑर्डर फाइनल होते ही ${modeNote}!`
    );
  }

  if (params.remoteInstallTravelSurcharge && params.remoteInstallTravelSurcharge > 0) {
    if (params.sameDayInstallBonus) {
      lines.push(
        `⚡ *1-चक्कर (Same-Day) बचत लागू:* सर्वे और इंस्टॉलेशन एक ही विज़िट में तय होने के कारण ₹${params.remoteInstallTravelSurcharge.toLocaleString("en-IN")} का अतिरिक्त इंस्टॉलेशन ट्रैवल शुल्क *माफ (₹0)* कर दिया गया है!`
      );
    } else {
      lines.push(
        `🚗 *दूरस्थ लोकेशन इंस्टॉलेशन ट्रैवल व समय शुल्क:* ₹${params.remoteInstallTravelSurcharge.toLocaleString("en-IN")} _(यदि आप बाद में सेटअप बुक करते हैं, तो अलग से पारदर्शी रहेगा। 💡 **बचत टिप:** यदि सर्वे व इंस्टॉलेशन एक ही चक्कर में करवाएं तो यह ₹${params.remoteInstallTravelSurcharge.toLocaleString("en-IN")} ट्रैवल खर्च बच सकता है!)_`
      );
    }
  }

  if (params.quoteTotalPayable && params.quoteTotalPayable > 0) {
    const net = calculateVisitFeeAdjustment({
      quoteTotalPayable: params.quoteTotalPayable,
      paidVisitAmount: params.paidVisitAmount ?? 0,
      minAmountForFreeSurvey: params.minAmountForFreeSurvey,
      adjustVisitFeeOnOrder: params.adjustVisitFeeOnOrder,
      adjustmentMode: params.adjustmentMode,
      validityDays: validDays,
    });
    lines.push(`💰 *अनुमानित सेटअप कोटेशन:* ₹${params.quoteTotalPayable.toLocaleString("en-IN")} (18% GST शामिल)`);
    if (net.adjusted_discount_amount > 0) {
      lines.push(`➖ *विज़िट शुल्क एडजस्टमेंट:* -₹${net.adjusted_discount_amount.toLocaleString("en-IN")}`);
      lines.push(`✅ *फाइनल देय राशि:* ₹${net.net_customer_payable.toLocaleString("en-IN")} (केवल ₹500 टोकन से बुकिंग करें)`);
    }
  }

  if (params.paymentUrl) {
    lines.push("", `💳 *ऑनलाइन भुगतान / बुकिंग लिंक:* ${params.paymentUrl}`);
  }
  if (params.trackingUrl) {
    lines.push(`📍 *लाइव स्टेटस व बिल देखें:* ${params.trackingUrl}`);
  }

  lines.push("", `कोई भी सवाल हो तो बेझिझक रिप्लाई करें — TEAM CCTV`);
  return lines.join("\n");
}

