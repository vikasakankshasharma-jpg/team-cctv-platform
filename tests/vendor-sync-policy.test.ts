import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  dedupeVendorOffers,
  hasEquivalentVendorOffer,
  resolveVendorSyncMode,
  shouldSyncVendorPrice,
  shouldSyncVendorStock,
} from "../lib/vendor/sync-policy";

describe("Vendor 3-state sync policy & duplicate offer guard", () => {
  it("resolves explicit vendor_sync_mode and falls back safely for legacy include_in_auto_sync", () => {
    assert.equal(resolveVendorSyncMode({}), "full");
    assert.equal(resolveVendorSyncMode({ include_in_auto_sync: true }), "full");
    assert.equal(resolveVendorSyncMode({ include_in_auto_sync: false }), "manual_lock");
    assert.equal(resolveVendorSyncMode({ vendor_sync_mode: "price_only", include_in_auto_sync: false }), "price_only");
    assert.equal(resolveVendorSyncMode({ vendor_sync_mode: "full" }), "full");
    assert.equal(resolveVendorSyncMode({ vendor_sync_mode: "manual_lock" }), "manual_lock");
  });

  it("decouples price sync from stock/listing sync and blocks auto-revive on manual deactivate", () => {
    assert.equal(shouldSyncVendorPrice("full"), true);
    assert.equal(shouldSyncVendorPrice("price_only"), true);
    assert.equal(shouldSyncVendorPrice("manual_lock"), false);

    assert.equal(shouldSyncVendorStock("full", false), true);
    assert.equal(shouldSyncVendorStock("full", true), false);
    assert.equal(shouldSyncVendorStock("price_only", false), false);
    assert.equal(shouldSyncVendorStock("manual_lock", false), false);
  });

  it("detects equivalent vendor offers and deduplicates duplicate MCW chips preferring active supplier", () => {
    const offers = {
      default_mcw: {
        vendor_id: "default_mcw",
        vendor_name: "Mega Compu World",
        vendor_pid: "P8762",
        base_cost: 630,
        last_synced_at: "2026-12-20T00:00:00Z",
      },
      "mega-jaipur": {
        vendor_id: "mega-jaipur",
        vendor_name: "Mega Compu World",
        vendor_pid: "P8762",
        base_cost: 630,
        last_synced_at: "2026-12-27T12:00:00Z",
      },
      other_vendor: {
        vendor_id: "other_vendor",
        vendor_name: "Jaipur Security",
        vendor_pid: "JS991",
        base_cost: 615,
        last_synced_at: "2026-12-27T10:00:00Z",
      },
    };

    assert.equal(hasEquivalentVendorOffer(offers, "mega compu world", "p8762"), true);
    assert.equal(hasEquivalentVendorOffer(offers, "Another Vendor", "P8762"), false);

    const deduped = dedupeVendorOffers(offers, "default_mcw");
    assert.equal(deduped.length, 2);
    assert.equal(deduped[0].vendor_id, "default_mcw");
    assert.equal(deduped[1].vendor_id, "other_vendor");
  });
});
