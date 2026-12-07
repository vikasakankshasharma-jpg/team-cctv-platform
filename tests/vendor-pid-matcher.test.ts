import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCatalogIndexMaps,
  matchCatalogProductByVendorTruth,
  extractModelCode,
  matchCatalogProductByVendorScope,
  findSuggestedProductMatchByModel,
  resolveActiveSupplierOffer,
  getCanonicalSupplierKey,
  getCanonicalSupplierLabel,
} from "../lib/vendor/pid-matcher.ts";

const catalog = [
  {
    id: "prod-1",
    vendor_product_id: "P8506",
    internal_sku: "MCW-ABC123",
    display_name: "A+ Products 3+1 Video Copper 90Y White",
    unit_price: 1042,
  },
  {
    id: "prod-2",
    vendor_product_id: "A3214",
    internal_sku: "EZ-R33T",
    display_name: "CP-PLUS 3mp 4G Smart Full Colour Bullet Camera (EZ-R33T)",
    unit_price: 2255,
  },
];

test("Vendor-PID-Only truth matches exact vendor_product_id case-insensitively", () => {
  const maps = buildCatalogIndexMaps(catalog);
  const res = matchCatalogProductByVendorTruth(
    { vendorPid: "p8506", rawTitle: "Renamed A+ Cable Title", internalSku: "DIFFERENT" },
    maps
  );
  assert.equal(res.matched?.id, "prod-1");
  assert.equal(res.matchedBy, "vendor_pid");
});

test("When vendorPid is present and does not match, NEVER fall back to title or internal_sku", () => {
  const maps = buildCatalogIndexMaps(catalog);
  const res = matchCatalogProductByVendorTruth(
    {
      vendorPid: "P9999",
      rawTitle: "A+ Products 3+1 Video Copper 90Y White",
      internalSku: "MCW-ABC123",
    },
    maps
  );
  assert.equal(res.matched, undefined);
  assert.equal(res.matchedBy, "none");
});

test("When vendorPid is absent, falls back cleanly to internalSku or title", () => {
  const maps = buildCatalogIndexMaps(catalog);
  const bySku = matchCatalogProductByVendorTruth({ internalSku: "EZ-R33T" }, maps);
  assert.equal(bySku.matched?.id, "prod-2");
  assert.equal(bySku.matchedBy, "internal_sku");

  const byTitle = matchCatalogProductByVendorTruth(
    { rawTitle: "A+ Products 3+1 Video Copper 90Y White" },
    maps
  );
  assert.equal(byTitle.matched?.id, "prod-1");
  assert.equal(byTitle.matchedBy, "title");
});

test("extractModelCode extracts hardware model numbers and ignores generic specs", () => {
  assert.equal(extractModelCode("CP-Plus 4MP IP Illumax Hybrid Bullet Camera (TA41L3C-D-LQ2)"), "TA41L3C-D-LQ2");
  assert.equal(extractModelCode("A+ Products HD Bullet Camera 5MP (5MP-STAR-B01)"), "5MP-STAR-B01");
  assert.equal(extractModelCode("Generic Camera 5MP (3.6MM)"), "");
});

test("matchCatalogProductByVendorScope isolates PIDs per vendor and matches linked vendor_offers", () => {
  const multiCatalog = [
    {
      id: "prod-mv-1",
      vendor_id: "vendor_mcw",
      vendor_product_id: "A0390",
      display_name: "A+ Products HD Bullet Camera 5MP (5MP-STAR-B01)",
      vendor_offers: {
        vendor_mcw: { vendor_id: "vendor_mcw", vendor_pid: "A0390", base_cost: 950, unit_price: 1125, in_stock: true },
        vendor_b: { vendor_id: "vendor_b", vendor_pid: "VB-501", base_cost: 910, unit_price: 1090, in_stock: true },
      },
    },
  ];
  const mcwMatch = matchCatalogProductByVendorScope({ vendorId: "vendor_mcw", vendorPid: "A0390" }, multiCatalog);
  assert.equal(mcwMatch.matched?.id, "prod-mv-1");
  assert.equal(mcwMatch.matchedBy, "vendor_offer_pid");

  const vbMatch = matchCatalogProductByVendorScope({ vendorId: "vendor_b", vendorPid: "VB-501" }, multiCatalog);
  assert.equal(vbMatch.matched?.id, "prod-mv-1");

  // Vendor C using same numeric/string PID as Vendor A must NOT auto-match Vendor A's product
  const vcCollision = matchCatalogProductByVendorScope({ vendorId: "vendor_c", vendorPid: "A0390" }, multiCatalog);
  assert.equal(vcCollision.matched, undefined);
});

test("findSuggestedProductMatchByModel suggests existing product for first-time Admin link approval", () => {
  const match = findSuggestedProductMatchByModel(
    "CP Plus 3MP 4G Bullet Cam (EZ-R33T) New Vendor Listing",
    catalog
  );
  assert.equal(match?.product.id, "prod-2");
  assert.equal(match?.modelCode, "EZ-R33T");
});

test("resolveActiveSupplierOffer picks lowest In-Stock supplier automatically or respects manual pin", () => {
  const offers = {
    v1: { vendor_id: "v1", base_cost: 950, unit_price: 1140, in_stock: true },
    v2: { vendor_id: "v2", base_cost: 880, unit_price: 1056, in_stock: false },
    v3: { vendor_id: "v3", base_cost: 910, unit_price: 1092, in_stock: true },
  };
  const auto = resolveActiveSupplierOffer(offers, "auto_lowest_in_stock");
  assert.equal(auto?.vendor_id, "v3"); // v2 is cheaper but Out of Stock

  const pinned = resolveActiveSupplierOffer(offers, "manual_pinned", "v1");
  assert.equal(pinned?.vendor_id, "v1");
});

test("getCanonicalSupplierKey merges legacy vendor aliases into a single canonical supplier option", () => {
  assert.equal(getCanonicalSupplierKey("default_mcw"), "mega_compu_world");
  assert.equal(getCanonicalSupplierKey("mega-jaipur"), "mega_compu_world");
  assert.equal(getCanonicalSupplierKey("mcw"), "mega_compu_world");
  assert.equal(getCanonicalSupplierKey("any_id", "Mega Compu World"), "mega_compu_world");
  assert.equal(getCanonicalSupplierLabel("mega-jaipur"), "Mega Compu World");
  assert.equal(getCanonicalSupplierLabel("default_mcw"), "Mega Compu World");

  // Two IDs sharing the same vendor name must collapse into one key
  assert.equal(
    getCanonicalSupplierKey("vendor-alpha", "Alpha Traders"),
    getCanonicalSupplierKey("vendor_alpha_1", "Alpha Traders")
  );
});
