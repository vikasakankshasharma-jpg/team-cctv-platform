import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  resolveSiteVisitPolicy,
  calculateVisitFeeAdjustment,
  calculateRemoteSetupBreakdown,
  buildSiteVisitWhatsAppSummary,
  applyRemoteTravelAndVisitCreditToPricing,
} from "../lib/geo/site-visit-policy";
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

  it("adjusts previously paid ₹500 visit fee as discount when final order reaches ₹15,000+", () => {
    const res = calculateVisitFeeAdjustment({
      quoteTotalPayable: 18000,
      paidVisitAmount: 500,
      minAmountForFreeSurvey: 15000,
      adjustVisitFeeOnOrder: true,
      adjustmentMode: "discount_adjustment",
    });
    assert.equal(res.eligible_for_adjustment, true);
    assert.equal(res.adjusted_discount_amount, 500);
    assert.equal(res.refundable_visit_amount, 0);
    assert.equal(res.net_customer_payable, 17500);
  });

  it("marks custom ₹800 paid visit fee as 100% refundable when refund_to_source mode is used on ₹15,000+ order", () => {
    const res = calculateVisitFeeAdjustment({
      quoteTotalPayable: 21000,
      paidVisitAmount: 800,
      minAmountForFreeSurvey: 15000,
      adjustVisitFeeOnOrder: true,
      adjustmentMode: "refund_to_source",
    });
    assert.equal(res.eligible_for_adjustment, true);
    assert.equal(res.adjusted_discount_amount, 0);
    assert.equal(res.refundable_visit_amount, 800);
    assert.equal(res.net_customer_payable, 21000);
  });

  it("retains shortfall guidance when paid visit order stays below ₹15,000 threshold", () => {
    const res = calculateVisitFeeAdjustment({
      quoteTotalPayable: 11500,
      paidVisitAmount: 500,
      minAmountForFreeSurvey: 15000,
    });
    assert.equal(res.eligible_for_adjustment, false);
    assert.equal(res.adjusted_discount_amount, 0);
    assert.equal(res.shortfall_for_free_adjustment, 3500);
  });

  it("adds remote technician travel allowance cleanly and enriches quote pricing via shared helper", () => {
    const enriched = applyRemoteTravelAndVisitCreditToPricing(
      { total_payable: 14500, net_taxable_amount: 12288.14, gst_amount: 2211.86, gst_rate: 18, labor_cost: 1600, items: [] },
      {
        remote_install_travel_surcharge: 900,
        remote_install_installer_payout: 750,
        visit_amount_paid: 600,
        visit_payment_status: "paid",
        min_amount_for_free_survey: 15000,
        adjust_visit_fee_on_order: true,
        visit_adjustment_mode: "discount_adjustment",
      }
    );
    assert.equal(enriched.total_payable, 15400); // 14500 + 900 reaches >= 15000!
    assert.equal(enriched.visit_fee_credit_applied, 600);
    assert.equal(enriched.net_payable_after_visit_adjustment, 14800);
    assert.equal(enriched.remote_install_installer_payout, 750);
    assert.equal(enriched.items.length, 1);
    assert.equal(enriched.items[0].product_id, "remote_install_travel_surcharge");

    const msg = buildSiteVisitWhatsAppSummary({
      customerName: "Ramesh",
      locationLabel: "Dausa",
      pincode: "303303",
      visitCharge: 800,
      minAmountForFreeSurvey: 15000,
      remoteInstallTravelSurcharge: 900,
      quoteTotalPayable: 15400,
      paidVisitAmount: 600,
    });
    assert.ok(msg.includes("900") && msg.includes("15,000") && msg.includes("15") && !msg.includes("undefined"));
  });

  it("enforces 15-day visit credit validity window accurately", () => {
    const paidAt = "2026-12-01T10:00:00.000Z";
    const day10 = calculateVisitFeeAdjustment({
      quoteTotalPayable: 18000,
      paidVisitAmount: 500,
      minAmountForFreeSurvey: 15000,
      visitPaidAt: paidAt,
      validityDays: 15,
      nowMs: new Date("2026-12-11T10:00:00.000Z").getTime(),
    });
    assert.equal(day10.is_credit_expired, false);
    assert.equal(day10.eligible_for_adjustment, true);
    assert.equal(day10.days_remaining, 5);
    assert.equal(day10.adjusted_discount_amount, 500);

    const day16 = calculateVisitFeeAdjustment({
      quoteTotalPayable: 18000,
      paidVisitAmount: 500,
      minAmountForFreeSurvey: 15000,
      visitPaidAt: paidAt,
      validityDays: 15,
      nowMs: new Date("2026-12-17T10:00:00.000Z").getTime(),
    });
    assert.equal(day16.is_credit_expired, true);
    assert.equal(day16.eligible_for_adjustment, false);
    assert.equal(day16.adjusted_discount_amount, 0);
  });

  it("waives double remote travel surcharge when Same-Day 1-Trip Survey + Install bonus is active", () => {
    const res = calculateRemoteSetupBreakdown({
      baseQuotePayable: 18000,
      remoteInstallTravelSurcharge: 900,
      remoteInstallInstallerPayout: 750,
      paidVisitAmount: 800,
      sameDayInstallBonus: true,
    });
    assert.equal(res.same_day_install_bonus_applied, true);
    assert.equal(res.same_day_travel_saved, 900);
    assert.equal(res.remote_install_travel_surcharge, 0);
    assert.equal(res.gross_with_remote_travel, 18000);
    assert.equal(res.adjusted_discount_amount, 800);
    assert.equal(res.net_customer_payable, 17200);
  });
});
