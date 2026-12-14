import type { AppSettings, GeoPricingRule } from "@/types";
import { resolvePincodeHierarchy } from "./pincode-resolver";
import { isPincodeActiveByDefault } from "./geoHierarchy";
import { JAIPUR_PILOT_PINCODES } from "../pilot/pilot-geo-policy";

export const DEFAULT_MIN_FREE_SITE_VISIT_AMOUNT = 15000;
export const DEFAULT_SITE_VISIT_CHARGE = 500;
export const DEFAULT_PAID_SERVICE_MIN_FREE_AMOUNT = 15000;
export const DEFAULT_PAID_SERVICE_VISIT_CHARGE = 500;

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
