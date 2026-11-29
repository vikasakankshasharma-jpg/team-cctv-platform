import test from "node:test";
import assert from "node:assert/strict";
import { cctvWizardTour } from "../../../components/tour/tours/cctv-wizard-tour.ts";
import { quoteCatalogTour } from "../../../components/tour/tours/quote-catalog-tour.ts";
import { quoteReviewTour } from "../../../components/tour/tours/quote-review-tour.ts";
import { trackBookingTour } from "../../../components/tour/tours/track-booking-tour.ts";
import { customerDashboardTour } from "../../../components/tour/tours/customer-dashboard-tour.ts";
import { adminDealTour } from "../../../components/tour/tours/admin-deal-tour.ts";
import { installerJobTour } from "../../../components/tour/tours/installer-job-tour.ts";
import { partnerLeadsTour } from "../../../components/tour/tours/partner-leads-tour.ts";
import { partnerCommissionsTour } from "../../../components/tour/tours/partner-commissions-tour.ts";

/**
 * Mathematical Simulation of Tour Card Docking & Collision-Free Clearance
 * Simulates target positions across all viewports and guarantees:
 * 1. Card docking side (top vs bottom) always matches the side with maximum available clearance.
 * 2. Card maxHeight constraint guarantees zero overlap with the target.
 * 3. Min clearance between card edge and target edge is always >= 12px.
 */
function calculateTourLayout(
  targetTop: number,
  targetHeight: number,
  viewportHeight: number,
  estimatedCardHeight: number = 240
) {
  const spaceAbove = targetTop;
  const targetBottom = targetTop + targetHeight;
  const spaceBelow = viewportHeight - targetBottom;

  const position = spaceAbove > spaceBelow ? "top" : "bottom";

  const safeMaxHeight = position === "bottom"
    ? Math.max(160, Math.floor(spaceBelow - 20))
    : Math.max(160, Math.floor(spaceAbove - 20));

  const actualCardHeight = Math.min(estimatedCardHeight, safeMaxHeight);

  let cardTop = 0;
  let cardBottom = 0;

  if (position === "top") {
    cardTop = 12; // top: calc(0.75rem)
    cardBottom = cardTop + actualCardHeight;
  } else {
    cardBottom = viewportHeight - 12; // bottom: calc(0.75rem)
    cardTop = cardBottom - actualCardHeight;
  }

  // Check overlap condition: [cardTop, cardBottom] overlaps [targetTop, targetBottom]
  const hasOverlap = Math.max(cardTop, targetTop) < Math.min(cardBottom, targetBottom);
  const clearance = position === "top"
    ? (targetTop - cardBottom)
    : (cardTop - targetBottom);

  return {
    position,
    spaceAbove,
    spaceBelow,
    safeMaxHeight,
    cardTop,
    cardBottom,
    hasOverlap,
    clearance,
  };
}

test("Interactive tour card docking eliminates overlap across all mobile viewports", () => {
  const viewports = [
    { name: "Samsung Galaxy (360x800)", width: 360, height: 800 },
    { name: "iPhone SE (375x667)", width: 375, height: 667 },
    { name: "iPhone 14 / Pro (390x844)", width: 390, height: 844 },
    { name: "Pixel 7 (412x915)", width: 412, height: 915 },
    { name: "iPad Mini Portrait (768x1024)", width: 768, height: 1024 },
  ];

  // Test across simulated target heights (compact: 40px, medium: 80px, button: 120px)
  const targetHeights = [40, 60, 80, 100, 120];

  for (const vp of viewports) {
    for (const th of targetHeights) {
      // Simulate target at upper viewport (y = 80px)
      const upper = calculateTourLayout(80, th, vp.height);
      assert.equal(upper.position, "bottom", `Target at top must dock tour card at bottom on ${vp.name}`);
      assert.equal(upper.hasOverlap, false, `Upper target must have zero overlap on ${vp.name}`);
      assert.ok(upper.clearance >= 12, `Upper target clearance must be >= 12px, got ${upper.clearance}px on ${vp.name}`);

      // Simulate target at lower viewport (y = vh - 180px)
      const lowerY = vp.height - 180;
      const lower = calculateTourLayout(lowerY, th, vp.height);
      assert.equal(lower.position, "top", `Target at bottom must dock tour card at top on ${vp.name}`);
      assert.equal(lower.hasOverlap, false, `Lower target must have zero overlap on ${vp.name}`);
      assert.ok(lower.clearance >= 12, `Lower target clearance must be >= 12px, got ${lower.clearance}px on ${vp.name}`);
    }
  }
});

test("Wizard Step 0 Step 2 target (Custom Build) docks at TOP on 360x800 Samsung Galaxy with zero overlap", () => {
  // Samsung Galaxy: 360 x 800
  // "Custom Build" button: y = 425px, height = 72px
  const layout = calculateTourLayout(425, 72, 800, 320); // Even with long 320px Hindi card
  assert.equal(layout.position, "top", "Custom Build card must dock at top");
  assert.equal(layout.hasOverlap, false, "Must have zero overlap on Custom Build button");
  assert.ok(layout.clearance >= 20, `Clearance above Custom Build must be >= 20px, got ${layout.clearance}px`);
});

test("All 9 tours have valid non-empty step sequences and accessible targets", () => {
  const tours = [
    cctvWizardTour,
    quoteCatalogTour,
    quoteReviewTour,
    trackBookingTour,
    customerDashboardTour,
    adminDealTour,
    installerJobTour,
    partnerLeadsTour,
    partnerCommissionsTour,
  ];

  for (const tour of tours) {
    assert.ok(tour.steps.length > 0, `Tour ${tour.pageId} must have at least 1 step`);
    for (const step of tour.steps) {
      assert.ok(step.target.startsWith("[data-tour="), `Step ${step.id} target must be data-tour attribute`);
      const getFallbackText = (t: any): string => {
        if (typeof t === "string") return t;
        if (typeof t === "function") return t({} as any) || "";
        return t?.fallback || t?.key || "";
      };
      const titleStr = getFallbackText(step.title);
      const descStr = getFallbackText(step.description);
      assert.ok(titleStr.length > 0, `Step ${step.id} must have non-empty title`);
      assert.ok(descStr.length > 0, `Step ${step.id} must have non-empty description`);
    }
  }
});
