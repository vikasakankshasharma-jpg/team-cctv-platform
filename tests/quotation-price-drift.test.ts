import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeQuotePriceDrift } from "../lib/quotation-price-drift";
import { calculateQuotationProfitBreakup } from "../lib/quotation-profit";

describe("Quotation Live Price Drift & 7-Day Lock-In Recalculation", () => {
  it("detects product & service cost/sell drift and recalculates net pocket profit within 7-day lock-in", () => {
    const quoteCreated = new Date(Date.now() - 2 * 86400000).toISOString(); // 2 days ago
    const quoteData = {
      created_at: quoteCreated,
      status: "GENERATED",
      total_payable: 10000,
      items: [
        {
          product_id: "cam-hd-2mp",
          display_name: "CP Plus 2MP HD Bullet",
          category: "cctv_camera",
          qty: 2,
          unit_price: 1500,
          line_total: 3000,
          base_cost_at_quote: 1000,
        },
        {
          product_id: "travel_fee",
          display_name: "Site Visit & Travel Fee",
          category: "service",
          qty: 1,
          unit_price: 300,
          line_total: 300,
          base_cost_at_quote: 255,
        },
      ],
    };

    const profitSettings = {
      gst_rate: 18,
      quote_validity_days: 7,
      visit_charge: 500,
      travel_fee_payout_percent: 85,
      payment_gateway_fee_percent: 2,
      warranty_reserve_percent: 2,
      logistics_consumables_per_job: 150,
    };

    const breakup = calculateQuotationProfitBreakup(quoteData, profitSettings);

    // Live catalog: camera cost increased from 1000 -> 1150 (GST paid), sell increased 1500 -> 1650
    const currentProducts = [
      {
        id: "cam-hd-2mp",
        category: "cctv_camera",
        unit_price: 1650,
        base_cost: 1150,
        price_storage_basis: "gst_paid",
      },
    ];

    const drift = computeQuotePriceDrift({
      quoteData,
      profitBreakup: breakup,
      currentProducts,
      currentAddons: [],
      currentSettings: profitSettings,
    });

    assert.equal(drift.has_any_drift, true);
    assert.equal(drift.changed_items_count, 2);
    assert.equal(drift.is_within_lock_in, true);
    assert.ok(drift.lock_in_days_remaining >= 4 && drift.lock_in_days_remaining <= 6);

    // Camera cost diff: (1150 - 1000) * 2 = +300
    // Travel fee cost diff: round(500 * 0.85) - 255 = 425 - 255 = +170
    // Total cost delta = +470
    assert.equal(drift.total_cost_delta, 470);
    assert.equal(drift.recalculated_net_profit, Math.round((drift.old_net_profit - 470) * 100) / 100);
    // Sell delta: (1650 - 1500)*2 + (500 - 300) = 300 + 200 = +500
    assert.equal(drift.total_sell_delta, 500);
  });

  it("marks lock-in as expired after 7 days", () => {
    const oldCreated = new Date(Date.now() - 10 * 86400000).toISOString();
    const quoteData = {
      created_at: oldCreated,
      status: "GENERATED",
      total_payable: 3000,
      items: [
        {
          product_id: "cam-hd-2mp",
          display_name: "CP Plus 2MP HD Bullet",
          category: "cctv_camera",
          qty: 2,
          unit_price: 1500,
          line_total: 3000,
          base_cost_at_quote: 1000,
        },
      ],
    };
    const breakup = calculateQuotationProfitBreakup(quoteData, { gst_rate: 18 });
    const drift = computeQuotePriceDrift({
      quoteData,
      profitBreakup: breakup,
      currentProducts: [{ id: "cam-hd-2mp", unit_price: 1500, base_cost: 1000 }],
      currentAddons: [],
      currentSettings: { quote_validity_days: 7 },
    });

    assert.equal(drift.is_within_lock_in, false);
    assert.equal(drift.lock_in_days_remaining, 0);
    assert.equal(drift.has_any_drift, false);
  });
});
