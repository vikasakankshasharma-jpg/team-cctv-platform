import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveLooseUnitInfo,
  computeSyncedLooseRates,
  buildLooseRateFields,
} from "../lib/vendor/loose-rate-sync";

test("derives per-meter cost & selling price for 90m, 180m, and 305m cable rolls", () => {
  // 90m roll with fallback to bundle margin_percentage (20%)
  const roll90 = computeSyncedLooseRates({
    category: "cable",
    display_name: "CP Plus 3+1 Pure Copper CCTV Cable 90m Roll",
    base_cost: 1350, // ₹15/m cost
    margin_percentage: 20,
  });
  assert.equal(roll90.kind, "cable");
  assert.equal(roll90.divisor, 90);
  assert.equal(roll90.cost_per_meter, 15);
  assert.equal(roll90.per_meter_price, 18); // 15 * 1.20 = 18

  // 180m roll with separate loose_margin_percentage (40%) vs bundle margin (15%)
  const roll180 = computeSyncedLooseRates({
    category: "cable",
    display_name: "Dahua 3+1 CCTV Cable 180mtr Roll",
    base_cost: 2700, // ₹15/m cost
    margin_percentage: 15,
    loose_margin_percentage: 40,
  });
  assert.equal(roll180.kind, "cable");
  assert.equal(roll180.divisor, 180);
  assert.equal(roll180.loose_margin_percentage, 40);
  assert.equal(roll180.cost_per_meter, 15);
  assert.equal(roll180.per_meter_price, 21); // 15 * 1.40 = 21

  // 305m CAT6 roll
  const roll305 = buildLooseRateFields({
    category: "cable",
    display_name: "D-Link CAT6 UTP Pure Copper Cable 305m Box",
    base_cost: 6100, // ₹20/m cost
    margin_percentage: 18,
    loose_margin_percentage: 50,
  });
  assert.deepEqual(roll305, {
    loose_margin_percentage: 50,
    cost_per_meter: 20,
    per_meter_price: 30, // 20 * 1.50 = 30
  });
});

test("derives per-piece cost & selling price for Pack of 100 RJ45 with separate loose margin", () => {
  const packInfo = resolveLooseUnitInfo({
    category: "accessories",
    display_name: "D-Link RJ45 Cat6 Modular Connectors (Pack of 100)",
  });
  assert.equal(packInfo.kind, "pack");
  assert.equal(packInfo.divisor, 100);
  assert.equal(packInfo.unitLabel, "/pc");

  const synced = buildLooseRateFields({
    category: "accessories",
    display_name: "D-Link RJ45 Cat6 Modular Connectors (Pack of 100)",
    base_cost: 500, // ₹5/pc cost
    margin_percentage: 20, // Pack selling margin
    loose_margin_percentage: 100, // Loose selling margin = ₹10/pc
  });
  assert.deepEqual(synced, {
    loose_margin_percentage: 100,
    per_piece_cost: 5,
    per_piece_price: 10,
  });
});

test("respects manual_loose_rate_override: true on cable rolls and packs", () => {
  const cableLocked = buildLooseRateFields({
    category: "cable",
    display_name: "Hikvision CAT6 305m Roll",
    base_cost: 7625, // ₹25/m cost
    margin_percentage: 20,
    loose_margin_percentage: 40, // would compute ₹35/m
    per_meter_price: 42, // pinned manual rate
    manual_loose_rate_override: true,
  });
  assert.deepEqual(cableLocked, {
    loose_margin_percentage: 40,
    cost_per_meter: 25,
    per_meter_price: 42, // preserved!
  });

  const packLocked = buildLooseRateFields({
    category: "accessories",
    display_name: "Copper BNC Connectors (Pack of 100)",
    base_cost: 1200, // ₹12/pc cost
    margin_percentage: 25,
    loose_margin_percentage: 50,
    per_piece_price: 25, // pinned manual rate
    manual_loose_rate_override: true,
  });
  assert.deepEqual(packLocked, {
    loose_margin_percentage: 50,
    per_piece_cost: 12,
    per_piece_price: 25, // preserved!
  });
});

test("returns empty fields for standard single-unit items", () => {
  const cam = computeSyncedLooseRates({
    category: "camera",
    display_name: "CP Plus 2MP Dome Camera",
    base_cost: 900,
    margin_percentage: 25,
  });
  assert.equal(cam.kind, "none");
  assert.deepEqual(
    buildLooseRateFields({
      category: "camera",
      display_name: "CP Plus 2MP Dome Camera",
      base_cost: 900,
      margin_percentage: 25,
    }),
    {}
  );
});
