import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateMissingVendorProduct,
  isProductLinkedToSyncVendor,
  shouldRunMissingVendorDeactivation,
} from "../lib/vendor/vendor-url";

test("shouldRunMissingVendorDeactivation blocks partial, failed, non-live, or low-coverage crawls", () => {
  // 1. Blocks static_snapshot
  assert.equal(
    shouldRunMissingVendorDeactivation({
      feedSource: "static_snapshot",
      explicitFullCrawl: true,
      autoDeactivateEnabled: true,
      vendorProductsCount: 300,
      vendorLinkedActiveCount: 200,
    }).allowed,
    false
  );

  // 2. Blocks partial sync (explicitFullCrawl: false) even when >= 25 items are sent (e.g. Known PIDs Only)
  const partialPids = shouldRunMissingVendorDeactivation({
    feedSource: "live_browser",
    explicitFullCrawl: false,
    autoDeactivateEnabled: true,
    vendorProductsCount: 80,
    vendorLinkedActiveCount: 200,
  });
  assert.equal(partialPids.allowed, false);
  assert.equal(partialPids.reason, "not_explicit_full_crawl");

  // 3. Blocks when browser crawl had failed HTTP requests
  const failedCrawl = shouldRunMissingVendorDeactivation({
    feedSource: "live_browser",
    explicitFullCrawl: true,
    autoDeactivateEnabled: true,
    crawlHadFailures: true,
    vendorProductsCount: 220,
    vendorLinkedActiveCount: 200,
  });
  assert.equal(failedCrawl.allowed, false);
  assert.equal(failedCrawl.reason, "crawl_had_failures");

  // 4. Blocks incomplete crawl (< 40% of vendor's active linked products)
  const lowCoverage = shouldRunMissingVendorDeactivation({
    feedSource: "live_browser",
    explicitFullCrawl: true,
    autoDeactivateEnabled: true,
    crawlHadFailures: false,
    vendorProductsCount: 40,
    vendorLinkedActiveCount: 250,
  });
  assert.equal(lowCoverage.allowed, false);
  assert.match(lowCoverage.reason, /^insufficient_coverage_/);

  // 5. Allows verified full live crawl with healthy coverage
  const validFull = shouldRunMissingVendorDeactivation({
    feedSource: "live_browser",
    explicitFullCrawl: true,
    autoDeactivateEnabled: true,
    crawlHadFailures: false,
    vendorProductsCount: 260,
    vendorLinkedActiveCount: 250,
  });
  assert.equal(validFull.allowed, true);
});

test("isProductLinkedToSyncVendor prevents cross-vendor false deactivation", () => {
  const mcwProduct = {
    vendor_id: "default_mcw",
    active_supplier_vendor_id: "default_mcw",
    vendor_offers: {
      default_mcw: { vendor_pid: "P8756" },
    },
  };
  assert.equal(isProductLinkedToSyncVendor(mcwProduct, "default_mcw"), true);
  assert.equal(isProductLinkedToSyncVendor(mcwProduct, "vendor_secondary"), false);

  const legacyProduct = { vendor_id: null, active_supplier_vendor_id: null, vendor_offers: null };
  assert.equal(isProductLinkedToSyncVendor(legacyProduct, "default_mcw"), true);
  assert.equal(isProductLinkedToSyncVendor(legacyProduct, "vendor_secondary"), false);
});

test("evaluateMissingVendorProduct protects in-stock and manual-locked SKUs and uses 2-strike rule", () => {
  assert.equal(
    evaluateMissingVendorProduct({
      hasVendorPid: true,
      isActive: true,
      includeInAutoSync: false,
      stockQuantity: 0,
    }).action,
    "skip_locked"
  );

  assert.equal(
    evaluateMissingVendorProduct({
      hasVendorPid: true,
      isActive: true,
      stockQuantity: 0,
      warehouseAvailableQty: 3,
      warehouseReservedQty: 1,
    }).action,
    "keep_in_stock"
  );

  const firstMiss = evaluateMissingVendorProduct({
    hasVendorPid: true,
    isActive: true,
    stockQuantity: 0,
    currentMissingStreak: 0,
  });
  assert.equal(firstMiss.action, "increment_streak");
  assert.equal(firstMiss.nextStreak, 1);

  const secondMiss = evaluateMissingVendorProduct({
    hasVendorPid: true,
    isActive: true,
    stockQuantity: 0,
    currentMissingStreak: 1,
  });
  assert.equal(secondMiss.action, "deactivate_zero_stock");
  assert.equal(secondMiss.nextStreak, 2);
});
