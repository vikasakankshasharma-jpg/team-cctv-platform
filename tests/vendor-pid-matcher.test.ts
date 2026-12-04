import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCatalogIndexMaps,
  matchCatalogProductByVendorTruth,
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
