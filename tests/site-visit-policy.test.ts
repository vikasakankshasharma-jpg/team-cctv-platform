import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveSiteVisitPolicy } from "../lib/geo/site-visit-policy";
import type { GeoPricingRule } from "../types";

describe("Site Visit & Paid Service Call Policy", () => {
  it("grants free site survey in coverage area for ₹15,000+ setups", () => {
    const res = resolveSiteVisitPolicy({
      pincode: "302001",
      quoteAmount: 18500,
    });
    assert.equal(res.in_coverage_area, true);
    assert.equal(res.eligible_free_survey, true);
    assert.equal(res.requires_backend_review, false);
    assert.equal(res.visit_charge, 0);
    assert.equal(res.min_amount_for_free_survey, 15000);
    assert.equal(res.mode, "free_eligible");
  });

  it("recommends WhatsApp photo/video or ₹500 paid visit for setups below ₹15,000", () => {
    const res = resolveSiteVisitPolicy({
      pincode: "302001",
      quoteAmount: 1500,
    });
    assert.equal(res.in_coverage_area, true);
    assert.equal(res.eligible_free_survey, false);
    assert.equal(res.telephonic_whatsapp_recommended, true);
    assert.equal(res.visit_charge, 500);
    assert.equal(res.min_amount_for_free_survey, 15000);
    assert.equal(res.mode, "below_min_whatsapp_or_paid");
  });

  it("flags out-of-coverage pincode for backend availability review", () => {
    const res = resolveSiteVisitPolicy({
      pincode: "110001",
      quoteAmount: 22000,
    });
    assert.equal(res.in_coverage_area, false);
    assert.equal(res.requires_backend_review, true);
    assert.equal(res.eligible_free_survey, false);
    assert.equal(res.visit_charge, 500);
    assert.equal(res.mode, "out_of_coverage_review");
  });

  it("respects Admin Geo Rule overrides (City / State / Pincode / Coverage Area)", () => {
    const geoRules: GeoPricingRule[] = [
      {
        id: "r1",
        level: "state",
        target_value: "Delhi",
        priority: 10,
        site_visit_mode: "free_above_min",
        min_amount_for_free_survey: 15000,
        paid_service_visit_charge: 500,
        is_active: true,
      },
    ];
    const res = resolveSiteVisitPolicy({
      pincode: "110001",
      quoteAmount: 16000,
      geoRules,
    });
    assert.equal(res.in_coverage_area, true);
    assert.equal(res.eligible_free_survey, true);
    assert.equal(res.visit_charge, 0);
    assert.equal(res.matched_rule_level, "state");
  });

  it("applies ₹500 Paid Service Call Charge when AMC visits are exhausted and order < ₹15,000", () => {
    const res = resolveSiteVisitPolicy({
      pincode: "302001",
      isPaidServiceCall: true,
      hasActiveAmc: true,
      remainingAmcVisits: 0,
      quoteAmount: 2500,
    });
    assert.equal(res.mode, "paid_service_call");
    assert.equal(res.visit_charge, 500);
    assert.equal(res.min_amount_for_free_survey, 15000);
    assert.equal(res.telephonic_whatsapp_recommended, true);
  });

  it("grants ₹0 service visit when AMC has remaining free visits", () => {
    const res = resolveSiteVisitPolicy({
      pincode: "302001",
      isPaidServiceCall: true,
      hasActiveAmc: true,
      remainingAmcVisits: 2,
    });
    assert.equal(res.mode, "free_amc");
    assert.equal(res.visit_charge, 0);
    assert.equal(res.eligible_free_survey, true);
  });
});
