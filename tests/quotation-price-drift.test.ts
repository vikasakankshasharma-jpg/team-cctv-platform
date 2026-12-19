import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeQuotePriceDrift, calculateLockInExposure } from "../lib/quotation-price-drift";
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

  it("calculates total profit/loss exposure across pending 7-day locked quotes when altering product or service prices", () => {
    const recentCreated = new Date(Date.now() - 2 * 86400000).toISOString();
    const expiredCreated = new Date(Date.now() - 10 * 86400000).toISOString();
    const quotes = [
      {
        id: "q-pending-1",
        customer_name: "ArockiyaSamy",
        created_at: recentCreated,
        status: "GENERATED",
        items: [{ product_id: "cam-hd-2mp", qty: 4, unit_price: 1500, base_cost_at_quote: 1000 }],
      },
      {
        id: "q-paid-skip",
        customer_name: "Paid Customer",
        created_at: recentCreated,
        status: "PAID",
        isPaid: true,
        items: [{ product_id: "cam-hd-2mp", qty: 4, unit_price: 1500, base_cost_at_quote: 1000 }],
      },
      {
        id: "q-expired-skip",
        customer_name: "Old Customer",
        created_at: expiredCreated,
        status: "GENERATED",
        items: [{ product_id: "cam-hd-2mp", qty: 4, unit_price: 1500, base_cost_at_quote: 1000 }],
      },
    ];

    // Cost rises from 1000 -> 1200 on 4 cameras => -800 loss on q-pending-1 only
    const prodExposure = calculateLockInExposure({
      quotes,
      targetType: "product",
      productId: "cam-hd-2mp",
      newUnitCost: 1200,
      newUnitSell: 1700,
      priceStorageBasis: "gst_paid",
    });

    assert.equal(prodExposure.affected_quotes_count, 1);
    assert.equal(prodExposure.affected_units_count, 4);
    assert.equal(prodExposure.total_profit_loss_impact, -800);
    assert.equal(prodExposure.total_sell_delta, 800);
    assert.equal(prodExposure.affected_quotes[0].quote_id, "q-pending-1");

    // Service rate change: travel_fee 300 (cost 255) -> 500 (85% payout = 425) => -170 loss
    const svcExposure = calculateLockInExposure({
      quotes: [
        {
          id: "q-svc-1",
          customer_name: "Harshit",
          created_at: recentCreated,
          status: "GENERATED",
          items: [{ product_id: "travel_fee", qty: 1, unit_price: 300, base_cost_at_quote: 255 }],
        },
      ],
      targetType: "service",
      serviceUpdates: { visit_charge: 500, travel_fee_payout_percent: 85 },
    });
    assert.equal(svcExposure.affected_quotes_count, 1);
    assert.equal(svcExposure.total_profit_loss_impact, -170);
  });

  it("derives per-meter cable rates from 90m/180m/305m rolls even when per_meter_price is unset", () => {
    const recentCreated = new Date(Date.now() - 1 * 86400000).toISOString();
    const quoteData = {
      created_at: recentCreated,
      status: "GENERATED",
      total_payable: 1700,
      items: [
        {
          product_id: "CAB-3PLUS1-90M",
          display_name: "Multybyte 3+1 Pure Copper CCTV Camera Cable (Open) (~85m) @ ₹20/m",
          category: "cable",
          qty: 85,
          unit_price: 20,
          line_total: 1700,
          base_cost_at_quote: 13,
        },
      ],
    };

    const breakup = calculateQuotationProfitBreakup(quoteData, { gst_rate: 18 });

    // 90m roll at ₹1,800 sell / ₹1,170 cost => ₹20/m sell, ₹13/m cost => ZERO false drift!
    const noDrift = computeQuotePriceDrift({
      quoteData,
      profitBreakup: breakup,
      currentProducts: [
        {
          id: "CAB-3PLUS1-90M",
          display_name: "Multybyte 3+1 Pure Copper CCTV Cable 90mtr",
          category: "cable",
          unit_price: 1800,
          base_cost: 1170,
          price_storage_basis: "gst_paid",
        },
      ],
      currentAddons: [],
    });

    assert.equal(noDrift.has_any_drift, false);
    assert.equal(noDrift.items[0].new_unit_sell, 20);
    assert.equal(noDrift.items[0].new_unit_cost, 13);

    // 305m CAT6 roll rises from ₹10/m to ₹12/m cost (₹3,660 roll cost) => +₹2/m = -₹170 profit impact on 85m
    const cat6Exposure = calculateLockInExposure({
      quotes: [
        {
          id: "q-cat6-85m",
          customer_name: "ArockiyaSamy",
          created_at: recentCreated,
          status: "GENERATED",
          items: [
            {
              product_id: "CAB-CAT6-305M",
              display_name: "D-Link CAT6 Cable (Open) (~85m) @ ₹15/m",
              category: "cable",
              qty: 85,
              unit_price: 15,
              base_cost_at_quote: 10,
            },
          ],
        },
      ],
      targetType: "product",
      productId: "CAB-CAT6-305M",
      productMeta: {
        id: "CAB-CAT6-305M",
        display_name: "D-Link CAT6 Pure Copper 305mtr Box",
        category: "cable",
      },
      newUnitCost: 3660,
      newUnitSell: 4575,
      priceStorageBasis: "gst_paid",
    });

    assert.equal(cat6Exposure.affected_quotes_count, 1);
    assert.equal(cat6Exposure.total_profit_loss_impact, -170);
  });
});
