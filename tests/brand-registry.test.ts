import test from "node:test";
import assert from "node:assert/strict";
import {
  getCanonicalBrandKey,
  getCanonicalBrandName,
  getRegisteredCanonicalBrands,
  inferBrandFromName,
} from "../lib/brand-utils.ts";
import { guessBrand } from "../lib/vendor/ai-parser.ts";
import { classifyCCTVProduct } from "../lib/vendor/cctv-domain-filter.ts";

test("guessBrand and classifyCCTVProduct detect EVM, Secureye, and A+ Products accurately", () => {
  assert.equal(guessBrand("EVM 3+1 CCTV Cable Copper 90m"), "EVM");
  assert.equal(guessBrand("Secureye 3+1 CCTV Cable Copper Indoor 90m"), "Secureye");
  assert.equal(guessBrand("A+ Products 3+1 Video Copper 90Y White"), "A+ Products");

  const evmClass = classifyCCTVProduct("EVM 3+1 CCTV Cable Copper 90m");
  assert.equal(evmClass.is_cctv_eligible, true);
  assert.equal(evmClass.metadata.brand, "EVM");

  const secClass = classifyCCTVProduct("Secureye 3+1 CCTV Cable Copper Indoor");
  assert.equal(secClass.metadata.brand, "Secureye");
});

test("guessBrand matches custom registered brands passed from Firestore", () => {
  assert.equal(guessBrand("Vintron 4MP Bullet Camera", ["Vintron", "Honeywell"]), "Vintron");
});

test("Canonical brand registry deduplicates aliases cleanly without creating duplicates", () => {
  const registered = getRegisteredCanonicalBrands();
  assert.ok(registered.includes("EVM"));
  assert.ok(registered.includes("Hikvision"));
  assert.ok(registered.includes("CP Plus"));
  assert.ok(registered.includes("Secureye"));

  assert.equal(getCanonicalBrandKey("CP PLUS"), "cpplus");
  assert.equal(getCanonicalBrandName("cp-plus"), "CP Plus");
  assert.equal(getCanonicalBrandName("hikvision"), "Hikvision");
  assert.equal(getCanonicalBrandName("vintron tech"), "Vintron Tech");
  assert.equal(inferBrandFromName("Hikvision 5MP Hybrid HD 3K Bullet Camera"), "Hikvision");
});
