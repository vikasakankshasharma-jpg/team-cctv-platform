import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculatePricing } from "../lib/pricing-engine";
import { evaluateDiscountStackSafety } from "../lib/quotation/margin-guard";
import { getIndianStateCode } from "../lib/gst-state-codes";
import type { AppSettings, Product } from "../types";

const BASE_SETTINGS: AppSettings = {
  gst_rate: 18,
  default_cable_length_per_camera: 15,
  labor_hd_per_camera: 400,
  labor_ip_per_camera: 500,
  labor_wireless_pro_per_camera: 349,
  cost_labor_hd_per_camera: 250,
  cost_labor_ip_per_camera: 300,
  cost_labor_wireless_per_camera: 200,
  visit_charge: 500,
  min_amount_for_free_survey: 15000,
  small_order_surcharge_enabled: true,
  cap_surcharge_at_shortfall: true,
  waive_surcharge_for_wireless_diy: true,
  payment_gateway_fee_percent: 2.36,
  warranty_reserve_percent: 2,
  logistics_consumables_per_job: 150,
  travel_fee_payout_percent: 85,
  max_supported_cameras: 16,
  minimum_margin_threshold: 15,
} as AppSettings;

const BASE_PRODUCTS: Product[] = [
  {
    id: "cam_cp_hd_dome",
    display_name: "CP Plus 2MP HD Indoor Dome Camera",
    brand: "CP PLUS",
    category: "cctv_camera",
    technology: "HD",
    technologies: ["HD"],
    resolution_tier: "2MP",
    resolution: "2MP",
    unit_price: 1200,
    base_cost: 900,
    is_active: true,
    is_quotation_eligible: true,
    stock_status: "in_stock",
    is_outdoor: false,
    has_mic: false,
    has_color_night: false,
    has_ptz: false,
  } as any,
  {
    id: "cam_cp_hd_bullet",
    display_name: "CP Plus 2MP HD Outdoor Bullet Camera",
    brand: "CP PLUS",
    category: "cctv_camera",
    technology: "HD",
    technologies: ["HD"],
    resolution_tier: "2MP",
    resolution: "2MP",
    unit_price: 1350,
    base_cost: 1000,
    is_active: true,
    is_quotation_eligible: true,
    stock_status: "in_stock",
    is_outdoor: true,
    has_mic: false,
    has_color_night: false,
    has_ptz: false,
  } as any,
  {
    id: "cam_cp_wifi_pt",
    display_name: "CP Plus 2MP Smart Wi-Fi Camera",
    brand: "CP PLUS",
    category: "cctv_camera",
    technology: "Wireless",
    technologies: ["Wireless", "WiFi"],
    resolution_tier: "2MP",
    resolution: "2MP",
    unit_price: 2257,
    base_cost: 1700,
    is_active: true,
    is_quotation_eligible: true,
    stock_status: "in_stock",
    has_wifi: true,
    has_ptz: true,
  } as any,
  {
    id: "dvr_cp_4ch",
    display_name: "CP Plus 4-Ch HD DVR",
    brand: "CP PLUS",
    category: "recorder",
    technology: "HD",
    technologies: ["HD"],
    channels: 4,
    max_cameras: 4,
    unit_price: 3800,
    base_cost: 3000,
    is_active: true,
    is_quotation_eligible: true,
    stock_status: "in_stock",
  } as any,
  {
    id: "smps_4ch",
    display_name: "4-Ch 12V SMPS Power Supply",
    brand: "CP PLUS",
    category: "power_device",
    technology: "HD",
    technologies: ["HD"],
    max_cameras: 4,
    unit_price: 650,
    base_cost: 420,
    is_active: true,
    is_quotation_eligible: true,
    stock_status: "in_stock",
  } as any,
  {
    id: "hdd_2tb_toshiba",
    display_name: "Toshiba S300 2TB Surveillance HDD",
    brand: "Toshiba",
    category: "storage",
    storage_type: "Surveillance HDD",
    storage_capacity_tb: 2,
    storage_tb: 2,
    technologies: ["Common", "HD", "IP"],
    technology: "Common",
    unit_price: 11429,
    base_cost: 10583,
    is_active: true,
    is_quotation_eligible: true,
    stock_status: "in_stock",
  } as any,
  {
    id: "sd_128gb",
    display_name: "SanDisk High Endurance 128GB MicroSD Card",
    brand: "SanDisk",
    category: "storage",
    storage_type: "Micro SD",
    storage_capacity_tb: 0.128,
    capacity: "128GB",
    technologies: ["Wireless", "WiFi"],
    technology: "Wireless",
    unit_price: 1800,
    base_cost: 1450,
    is_active: true,
    is_quotation_eligible: true,
    stock_status: "in_stock",
  } as any,
  {
    id: "cab_3plus1_pm",
    display_name: "3+1 Coaxial CCTV Cable per meter",
    brand: "CP PLUS",
    category: "cable",
    technology: "HD",
    technologies: ["HD"],
    per_meter_price: 20,
    unit_price: 20,
    base_cost: 13.42,
    is_active: true,
    is_quotation_eligible: true,
    stock_status: "in_stock",
  } as any,
  {
    id: "acc_bnc",
    display_name: "BNC Video Connector",
    brand: "CP PLUS",
    category: "connector",
    technology: "HD",
    technologies: ["HD"],
    unit_price: 25,
    base_cost: 12,
    is_active: true,
    is_quotation_eligible: true,
    stock_status: "in_stock",
  } as any,
  {
    id: "acc_dc",
    display_name: "12V DC Power Pin",
    brand: "CP PLUS",
    category: "connector",
    technology: "HD",
    technologies: ["HD"],
    unit_price: 15,
    base_cost: 6,
    is_active: true,
    is_quotation_eligible: true,
    stock_status: "in_stock",
  } as any,
  {
    id: "acc_box",
    display_name: "PVC Weatherproof Junction Box",
    brand: "Budget Brand",
    category: "junction_box",
    technology: "Common",
    technologies: ["Common", "HD", "IP"],
    unit_price: 60,
    base_cost: 25,
    is_active: true,
    is_quotation_eligible: true,
    stock_status: "in_stock",
  } as any,
];

describe("Batch 1 & Batch 2 Quotation Gap Regression Suite", () => {
  it("Hybrid 4 wired + 2 Wi-Fi does NOT double-subtract cable, BNC, DC, or junction boxes (S10)", () => {
    const res = calculatePricing({
      selection: {
        plan_type: "recommended",
        technology: "HD",
        camera_count: 6,
        indoor_camera_count: 2,
        outdoor_camera_count: 2,
        wifi_camera_count: 2,
        recording_days: 15,
        brand_preference: "CP PLUS",
      } as any,
      products: BASE_PRODUCTS,
      addons: [],
      settings: {
        ...BASE_SETTINGS,
        default_cable_length_per_camera: 15,
      },
      cablingDone: false,
    });

    assert.equal(res.error, false, res.error_message);
    const cable = res.items.find((i) => i.category === "cable" || /cable/i.test(i.display_name));
    const bnc = res.items.find((i) => /bnc/i.test(i.display_name));
    const dc = res.items.find((i) => /dc/i.test(i.display_name) && /pin/i.test(i.display_name));
    const box = res.items.find((i) => /junction box/i.test(i.display_name));

    // 4 wired cameras × 15m = 60m (old bug produced 30m / 2×!)
    assert.ok(cable, "Expected wired cable item");
    assert.equal(cable.qty, 60, `Expected 60m cable for 4 wired cameras, got ${cable.qty}`);
    assert.ok(bnc, "Expected BNC connector item");
    assert.equal(bnc.qty, 8, `Expected 8 BNC connectors for 4 wired cameras, got ${bnc.qty}`);
    assert.ok(dc, "Expected DC pin item");
    assert.equal(dc.qty, 4, `Expected 4 DC pins for 4 wired cameras, got ${dc.qty}`);
    assert.ok(box, "Expected junction box item");
    assert.equal(box.qty, 4, `Expected 4 junction boxes for 4 wired cameras, got ${box.qty}`);
  });

  it("Explicit zero storage (storage_days=0, recording_days=0, live_only) skips ALL HDD & SD items (S12/S21)", () => {
    for (const patch of [
      { storage_days: 0 },
      { recording_days: 0 },
      { recording_mode: "live_only" },
    ]) {
      const res = calculatePricing({
        selection: {
          plan_type: "recommended",
          technology: "HD",
          camera_count: 4,
          indoor_camera_count: 2,
          outdoor_camera_count: 2,
          brand_preference: "CP PLUS",
          ...patch,
        } as any,
        products: BASE_PRODUCTS,
        addons: [],
        settings: BASE_SETTINGS,
        cablingDone: false,
      });

      assert.equal(res.error, false, res.error_message);
      const storageItems = res.items.filter(
        (i) => i.category === "storage" || /\b(hdd|hard disk|microsd|sd card)\b/i.test(i.display_name)
      );
      assert.equal(
        storageItems.length,
        0,
        `Expected 0 storage items for ${JSON.stringify(patch)}, found: ${storageItems.map((x) => x.display_name).join(", ")}`
      );
    }
  });

  it("Margin Floor Guard blocks thin-margin Smart Pay stacking (S14/S15) and allows healthy deals", () => {
    // S14-like: ₹23,067 total, ₹20,700 cost, 2% partner commission (~₹461)
    const s14 = evaluateDiscountStackSafety({
      totalPayable: 23067,
      totalCost: 20700,
      existingDiscountAmount: 713,
      referralCommissionAmount: 461,
      settings: {
        payment_gateway_fee_percent: 2.36,
        warranty_reserve_percent: 2,
        logistics_consumables_per_job: 150,
      },
    });
    assert.equal(s14.evaluated, true);
    assert.equal(s14.allowSmartPayDiscount, false);
    assert.ok(s14.netProfitWithSmartPay < 500 || s14.netMarginPercentWithSmartPay < 5);

    // S15-like: ₹23,280 total, ₹20,660 cost, ₹500 B2C referral payout
    const s15 = evaluateDiscountStackSafety({
      totalPayable: 23280,
      totalCost: 20660,
      existingDiscountAmount: 500,
      referralCommissionAmount: 500,
      settings: {
        payment_gateway_fee_percent: 2.36,
        warranty_reserve_percent: 2,
        logistics_consumables_per_job: 150,
      },
    });
    assert.equal(s15.allowSmartPayDiscount, false);

    // Healthy quote: ₹30,000 sell, ₹22,000 cost, ₹0 commission
    const healthy = evaluateDiscountStackSafety({
      totalPayable: 30000,
      totalCost: 22000,
      existingDiscountAmount: 0,
      referralCommissionAmount: 0,
      settings: {
        payment_gateway_fee_percent: 2.36,
        warranty_reserve_percent: 2,
        logistics_consumables_per_job: 150,
      },
    });
    assert.equal(healthy.allowSmartPayDiscount, true);
    assert.ok(healthy.netProfitWithSmartPay > 5000);
    assert.ok(healthy.netMarginPercentWithSmartPay > 15);

    // Legacy quote lacking purchase cost metadata stays allowed (evaluated: false)
    const legacy = evaluateDiscountStackSafety({
      totalPayable: 18000,
      totalCost: 0,
    });
    assert.equal(legacy.allowSmartPayDiscount, true);
    assert.equal(legacy.evaluated, false);
  });

  it("Resolves inter-state Maharashtra state code (27) distinct from Rajasthan seller (08)", () => {
    const sellerCode = getIndianStateCode("Rajasthan", "08CRVPS7390M1ZF", "08");
    const buyerCode = getIndianStateCode("Maharashtra", "", sellerCode);
    assert.equal(sellerCode, "08");
    assert.equal(buyerCode, "27");
    assert.notEqual(buyerCode, sellerCode);
  });

  it("Sahaptheen 6-cam HD existing-CAT6 + recording_days=0 skips HDD and resolves Tamil Nadu (33) inter-state", () => {
    const res = calculatePricing({
      selection: {
        plan_type: "recommended",
        technology: "HD",
        camera_count: 6,
        indoor_camera_count: 3,
        outdoor_camera_count: 3,
        storage_days: 0,
        recording_days: 0,
        recording_mode: "live_only",
        existing_cabling: "cat6",
        brand_preference: "CP PLUS",
      } as any,
      products: [
        ...BASE_PRODUCTS,
        {
          id: "dvr_cp_8ch",
          display_name: "CP Plus 8-Ch HD DVR",
          brand: "CP PLUS",
          category: "recorder",
          technology: "HD",
          technologies: ["HD"],
          channels: 8,
          max_cameras: 8,
          unit_price: 4660,
          base_cost: 4052,
          is_active: true,
          is_quotation_eligible: true,
          stock_status: "in_stock",
        } as any,
        {
          id: "smps_8ch",
          display_name: "CP Plus 8-Ch 12V SMPS",
          brand: "CP PLUS",
          category: "power_device",
          technology: "HD",
          technologies: ["HD"],
          max_cameras: 8,
          unit_price: 730,
          base_cost: 609,
          is_active: true,
          is_quotation_eligible: true,
          stock_status: "in_stock",
        } as any,
      ],
      addons: [],
      settings: BASE_SETTINGS,
      cablingDone: true,
    });

    assert.equal(res.error, false, res.error_message);
    const storageItems = res.items.filter(
      (i) => i.category === "storage" || /\b(hdd|hard disk|microsd|sd card)\b/i.test(i.display_name)
    );
    assert.equal(storageItems.length, 0);
    assert.equal(getIndianStateCode("Tamil Nadu", "", "08"), "33");
  });

  it("Negative cable length (-50m) never subtracts from quote total and falls back to default 15m/cam (N32)", () => {
    const res = calculatePricing({
      selection: {
        plan_type: "recommended",
        technology: "HD",
        camera_count: 4,
        indoor_camera_count: 2,
        outdoor_camera_count: 2,
        total_cable_length_meters: -50,
        recording_days: 15,
        brand_preference: "CP PLUS",
      } as any,
      products: BASE_PRODUCTS,
      addons: [],
      settings: BASE_SETTINGS,
      cablingDone: false,
    });

    assert.equal(res.error, false, res.error_message);
    const cable = res.items.find((i) => i.category === "cable");
    assert.ok(cable, "Expected default cable item on negative meter input");
    assert.equal(cable.qty, 60, `Expected default 60m cable (4×15m), got ${cable.qty}`);
    assert.ok(res.gross_profit_value > 0, `Expected positive profit, got ${res.gross_profit_value}`);
  });

  it("Huge flat discount clamps negatives and pushes CRITICAL LOSS ALERT warning (N21)", () => {
    const negDisc = calculatePricing({
      selection: {
        plan_type: "recommended",
        technology: "HD",
        camera_count: 4,
        indoor_camera_count: 2,
        outdoor_camera_count: 2,
        recording_days: 15,
        brand_preference: "CP PLUS",
      } as any,
      products: BASE_PRODUCTS,
      addons: [],
      settings: BASE_SETTINGS,
      cablingDone: false,
      referralDiscountFlat: -1000,
    });
    assert.equal(negDisc.referral_discount, 0);

    const hugeDisc = calculatePricing({
      selection: {
        plan_type: "recommended",
        technology: "HD",
        camera_count: 4,
        indoor_camera_count: 2,
        outdoor_camera_count: 2,
        recording_days: 15,
        brand_preference: "CP PLUS",
      } as any,
      products: BASE_PRODUCTS,
      addons: [],
      settings: BASE_SETTINGS,
      cablingDone: false,
      referralDiscountFlat: 10000,
    });
    assert.ok(hugeDisc.gross_profit_value < 0);
    assert.ok(
      (hugeDisc.margin_warnings || []).some((w) => /CRITICAL LOSS ALERT/i.test(w)),
      `Expected CRITICAL LOSS ALERT warning, got: ${JSON.stringify(hugeDisc.margin_warnings)}`
    );
  });

  it("HD + 8MP/4K without 8MP DVR returns clear actionable guidance error (N19)", () => {
    const res = calculatePricing({
      selection: {
        plan_type: "recommended",
        technology: "HD",
        camera_count: 4,
        indoor_camera_count: 2,
        outdoor_camera_count: 2,
        resolution_preference: "8MP",
        recording_days: 15,
        brand_preference: "CP PLUS",
      } as any,
      products: BASE_PRODUCTS.filter((p) => p.category !== "recorder"),
      addons: [],
      settings: BASE_SETTINGS,
      cablingDone: false,
    });
    assert.equal(res.error, true);
    assert.match(String(res.error_message || ""), /8MP|4K/i);
    assert.match(String(res.error_message || ""), /IP/i);
  });

  it("Total cable meters (7 cams @ 105m & 4 cams @ 170m) never multiply by cam count and charge exact excess labor", () => {
    const cableProducts = [
      ...BASE_PRODUCTS.filter((p) => p.category !== "cable"),
      {
        id: "dvr_cp_8ch",
        display_name: "CP Plus 8-Ch HD DVR",
        brand: "CP PLUS",
        category: "recorder",
        technology: "HD",
        technologies: ["HD"],
        channels: 8,
        max_cameras: 8,
        unit_price: 4660,
        base_cost: 3700,
        is_active: true,
        is_quotation_eligible: true,
        stock_status: "in_stock",
      } as any,
      {
        id: "smps_8ch",
        display_name: "8-Ch 12V SMPS Power Supply",
        brand: "CP PLUS",
        category: "power_device",
        technology: "HD",
        technologies: ["HD"],
        max_cameras: 8,
        unit_price: 730,
        base_cost: 500,
        is_active: true,
        is_quotation_eligible: true,
        stock_status: "in_stock",
      } as any,
      {
        id: "cab_hd_90m",
        display_name: "Multybyte 3+1 Pure Copper CCTV Cable (90m Bundle)",
        brand: "Multybyte",
        category: "cable",
        technology: "HD",
        technologies: ["HD"],
        cable_length_m: 90,
        unit_price: 1450,
        base_cost: 1050,
        is_active: true,
        is_quotation_eligible: true,
        stock_status: "in_stock",
      } as any,
      {
        id: "cab_hd_open",
        display_name: "Multybyte 3+1 Pure Copper CCTV Cable per meter",
        brand: "Multybyte",
        category: "cable",
        technology: "HD",
        technologies: ["HD"],
        per_meter_price: 20,
        unit_price: 20,
        base_cost: 13.33,
        is_active: true,
        is_quotation_eligible: true,
        stock_status: "in_stock",
      } as any,
    ];

    // Case 1: Ranjith-like 7 cameras, 105m total (NOT 105m × 7 = 735m!)
    const ranjith = calculatePricing({
      selection: {
        plan_type: "recommended",
        technology: "HD",
        camera_count: 7,
        outdoor_camera_count: 4,
        indoor_camera_count: 3,
        recording_days: 15,
        brand_preference: "CP PLUS",
        total_cable_length_meters: 105,
      } as any,
      products: cableProducts,
      addons: [],
      settings: BASE_SETTINGS,
      cablingDone: false,
      cablingMeters: undefined,
    });
    assert.equal(ranjith.error, false, ranjith.error_message);
    const rjCableItems = ranjith.items.filter((i) => i.category === "cable" || /multybyte|3\+1/i.test(i.display_name));
    assert.ok(rjCableItems.length > 0, `Expected cable items, got: ${ranjith.items.map((x) => `${x.product_id}:${x.display_name}`).join(", ")}`);
    const rjTotalMeters = rjCableItems.reduce(
      (s, i) => s + Number(i.qty) * (/90m|bundle/i.test(i.display_name) ? 90 : 1),
      0
    );
    assert.equal(rjTotalMeters, 105, `Expected 105m total cable (1×90m + 15m), got ${rjTotalMeters}m from ${JSON.stringify(rjCableItems)}`);
    assert.equal(
      ranjith.items.find((i) => i.product_id === "labor_cabling_excess"),
      undefined,
      "Expected zero excess cabling labor for 105m on 7 cameras (free limit 105m)"
    );

    // Case 2: 4 cameras, 170m total -> free 60m, excess labor = 110m × ₹15 = ₹1,650, cheapest material = 2×90m (₹2,900 < ₹1,450 + 80×20 = ₹3,050)
    const c170 = calculatePricing({
      selection: {
        plan_type: "recommended",
        technology: "HD",
        camera_count: 4,
        outdoor_camera_count: 2,
        indoor_camera_count: 2,
        recording_days: 15,
        brand_preference: "CP PLUS",
        total_cable_length_meters: 170,
      } as any,
      products: cableProducts,
      addons: [],
      settings: BASE_SETTINGS,
      cablingDone: false,
      cablingMeters: undefined,
    });
    assert.equal(c170.error, false, c170.error_message);
    const excessItem = c170.items.find((i) => i.product_id === "labor_cabling_excess");
    assert.ok(excessItem, "Expected excess cabling installation labor line item");
    assert.equal(excessItem.qty, 110, `Expected 110m excess labor (170 - 4×15), got ${excessItem.qty}`);
    assert.equal(excessItem.unit_price, 15, "Expected default ₹15/m excess cabling labor");
    assert.equal(excessItem.line_total, 1650, "Expected ₹1,650 excess cabling labor total");
    const c170Cost = c170.items
      .filter((i) => i.category === "cable" || /cable/i.test(i.display_name))
      .reduce((s, i) => s + Number(i.line_total), 0);
    assert.equal(c170Cost, 2900, "Optimizer should pick cheapest option (2×90m = ₹2,900 over 1×90m + 80m loose = ₹3,050)");

    // Case 3: Admin override settings.labor_excess_cabling_per_meter = 20
    const c170CustomRate = calculatePricing({
      selection: {
        plan_type: "recommended",
        technology: "HD",
        camera_count: 4,
        outdoor_camera_count: 2,
        indoor_camera_count: 2,
        recording_days: 15,
        brand_preference: "CP PLUS",
        total_cable_length_meters: 170,
      } as any,
      products: cableProducts,
      addons: [],
      settings: { ...BASE_SETTINGS, labor_excess_cabling_per_meter: 20 },
      cablingDone: false,
      cablingMeters: undefined,
    });
    const customExcess = c170CustomRate.items.find((i) => i.product_id === "labor_cabling_excess");
    assert.equal(customExcess?.unit_price, 20);
    assert.equal(customExcess?.line_total, 2200);

    // Case 4: Geo labor_multiplier scales excess cabling installation labor (e.g. 1.2x -> ₹18/m)
    const c170Geo = calculatePricing({
      selection: {
        plan_type: "recommended",
        technology: "HD",
        camera_count: 4,
        outdoor_camera_count: 2,
        indoor_camera_count: 2,
        recording_days: 15,
        brand_preference: "CP PLUS",
        total_cable_length_meters: 170,
      } as any,
      products: cableProducts,
      addons: [],
      settings: BASE_SETTINGS,
      cablingDone: false,
      cablingMeters: undefined,
      geoRules: [
        {
          id: "geo_test_mumbai",
          name: "Test Metro 1.2x",
          is_active: true,
          priority: 1,
          level: "pincode",
          target_value: "400001",
          labor_multiplier: 1.2,
        } as any,
      ],
      locationParams: { pincode: "400001" },
    });
    const geoExcess = c170Geo.items.find((i) => i.product_id === "labor_cabling_excess");
    assert.equal(geoExcess?.unit_price, 18, `Expected ₹18/m at 1.2x labor_multiplier, got ${geoExcess?.unit_price}`);
    assert.equal(geoExcess?.line_total, 1980, `Expected ₹1,980 (110 × ₹18), got ${geoExcess?.line_total}`);
    assert.match(String(geoExcess?.display_name || ""), /×1\.2 local rate/);

    // Case 5: Explicit 0m cable must NOT be treated as falsy default
    const c0 = calculatePricing({
      selection: {
        plan_type: "recommended",
        technology: "HD",
        camera_count: 4,
        outdoor_camera_count: 2,
        indoor_camera_count: 2,
        recording_days: 15,
        brand_preference: "CP PLUS",
        total_cable_length_meters: 0,
      } as any,
      products: cableProducts,
      addons: [],
      settings: BASE_SETTINGS,
      cablingDone: false,
      cablingMeters: undefined,
    });
    assert.equal(c0.items.find((i) => i.product_id === "labor_cabling_excess"), undefined);
  });

  it("Pure Wi-Fi counts (tech=HD, camera_count=8, wifi_camera_count=8) never bill a SATA HDD", () => {
    const res = calculatePricing({
      selection: {
        plan_type: "recommended",
        technology: "HD",
        camera_count: 8,
        wifi_camera_count: 8,
        recording_days: 30,
        brand_preference: "CP PLUS",
      } as any,
      products: BASE_PRODUCTS,
      addons: [],
      settings: BASE_SETTINGS,
      cablingDone: false,
    });
    assert.equal(res.error, false, res.error_message);
    const hdd = res.items.find((i) => /hdd|hard disk|skyhawk|purple|s300/i.test(i.display_name));
    assert.equal(hdd, undefined, `Expected 0 SATA HDD items for pure Wi-Fi, got: ${hdd?.display_name}`);
    const sd = res.items.find((i) => /microsd|sd card/i.test(i.display_name));
    assert.ok(sd, "Expected MicroSD card for pure Wi-Fi");
    assert.equal(sd.qty, 8, `Expected 8 MicroSD cards, got ${sd.qty}`);
  });
});
