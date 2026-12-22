import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculatePricing } from "../lib/pricing-engine";
import { dedupeAddressParts } from "../lib/utils";
import type { AppSettings, Product } from "../types";

const BASE_PRODUCTS: Product[] = [
  {
    id: "cam-hd-2mp-out",
    display_name: "CP Plus 2MP HD Bullet Camera",
    category: "cctv_camera",
    brand: "CP Plus",
    technology: "HD",
    resolution_mp: 2,
    form_factor: "bullet",
    placement: "outdoor",
    unit_price: 1500,
    base_cost: 1000,
    is_active: true,
    has_ip67: true,
  } as Product,
  {
    id: "cam-hd-5mp-out",
    display_name: "CP Plus 5MP HD Bullet Camera",
    category: "cctv_camera",
    brand: "CP Plus",
    technology: "HD",
    resolution_mp: 5,
    form_factor: "bullet",
    placement: "outdoor",
    unit_price: 4500,
    base_cost: 3200,
    is_active: true,
    has_ip67: true,
  } as Product,
  {
    id: "dvr-hd-4ch",
    display_name: "CP Plus 4CH HD DVR",
    category: "recorder",
    brand: "CP Plus",
    technology: "HD",
    channels: 4,
    unit_price: 3500,
    base_cost: 2500,
    is_active: true,
  } as Product,
  {
    id: "hdd-500gb",
    display_name: "500GB Surveillance Hard Disk",
    category: "storage",
    brand: "Seagate",
    storage_tb: 0.5,
    unit_price: 1800,
    base_cost: 1300,
    is_active: true,
  } as Product,
  {
    id: "smps-4ch",
    display_name: "4CH 12V Power Supply SMPS",
    category: "power_supply",
    brand: "CP Plus",
    channels: 4,
    unit_price: 600,
    base_cost: 400,
    is_active: true,
  } as Product,
];

const LIVE_SETTINGS: AppSettings = {
  gst_rate: 18,
  visit_charge: 500,
  min_amount_for_free_survey: 15000,
  travel_fee_payout_percent: 85,
  affordable_pincodes: ["302001", "302002", "302003", "302004", "302005", "302006", "302015", "302016"],
  labor_hd_per_camera: 400,
  cost_labor_hd_per_camera: 250,
  cable_copper_coated_hd: 12,
  connector_bnc_dc_cost: 20,
} as AppSettings;

describe("Small-order surcharge & address deduplication", () => {
  it("applies ₹500 small_order_surcharge on live new-cabling orders below ₹15,000 (including pilot PIN 302012)", () => {
    const res = calculatePricing({
      selection: {
        camera_count: 4,
        outdoor_camera_count: 4,
        indoor_camera_count: 0,
        technology: "HD",
        plan_type: "budget",
        recording_days: 7,
        lead_pincode: "302012",
      } as any,
      products: BASE_PRODUCTS,
      addons: [],
      settings: LIVE_SETTINGS,
      cablingDone: false,
      cablingMeters: 10,
      locationParams: { pincode: "302012", city: "Jaipur", state: "Rajasthan" },
    });

    const surcharge = res.items.find((i) => i.product_id === "small_order_surcharge");
    const travel = res.items.find((i) => i.product_id === "travel_fee");
    assert.ok(surcharge, `Expected small_order_surcharge line item; got total=${res.total_payable}, items=${res.items.map(i => i.product_id).join(",")}`);
    assert.equal(surcharge?.line_total, 500);
    assert.equal(surcharge?.base_cost_at_quote, 425);
    assert.equal(travel, undefined, "Should not also emit travel_fee");
    assert.equal(Math.round((res.net_taxable_amount + res.gst_amount) * 100), Math.round(res.total_payable * 100));
  });

  it("does not double-charge small_order_surcharge when labor_small_job_minimum already covers site visit", () => {
    const res = calculatePricing({
      selection: {
        camera_count: 2,
        outdoor_camera_count: 2,
        indoor_camera_count: 0,
        technology: "HD",
        plan_type: "budget",
        recording_days: 7,
        lead_pincode: "302012",
      } as any,
      products: BASE_PRODUCTS,
      addons: [],
      settings: LIVE_SETTINGS,
      cablingDone: true,
      cablingMeters: 0,
      locationParams: { pincode: "302012", city: "Jaipur", state: "Rajasthan" },
    });

    assert.ok(res.items.find((i) => i.product_id === "labor_small_job_minimum"));
    assert.equal(res.items.find((i) => i.product_id === "small_order_surcharge"), undefined);
  });

  it("waives small_order_surcharge and travel_fee on ₹15,000+ orders in PIN 302012", () => {
    const res = calculatePricing({
      selection: {
        camera_count: 4,
        outdoor_camera_count: 4,
        indoor_camera_count: 0,
        technology: "HD",
        plan_type: "budget",
        recording_days: 7,
        selected_camera_id: "cam-hd-5mp-out",
        lead_pincode: "302012",
      } as any,
      products: BASE_PRODUCTS,
      addons: [],
      settings: LIVE_SETTINGS,
      cablingDone: false,
      cablingMeters: 10,
      locationParams: { pincode: "302012", city: "Jaipur", state: "Rajasthan" },
    });

    assert.ok(res.total_payable >= 15000, `Expected >= 15000, got ${res.total_payable}`);
    assert.equal(res.items.find((i) => i.product_id === "small_order_surcharge"), undefined);
    assert.equal(res.items.find((i) => i.product_id === "travel_fee"), undefined);
  });

  it("does not double-charge small_order_surcharge when an explicit geoRule flat_travel_fee applies", () => {
    const res = calculatePricing({
      selection: {
        camera_count: 4,
        outdoor_camera_count: 4,
        indoor_camera_count: 0,
        technology: "HD",
        plan_type: "budget",
        recording_days: 7,
        lead_pincode: "999999",
      } as any,
      products: BASE_PRODUCTS,
      addons: [],
      settings: LIVE_SETTINGS,
      cablingDone: false,
      cablingMeters: 10,
      geoRules: [{ level: "pincode", target_value: "999999", flat_travel_fee: 1000, priority: 0, is_active: true }] as any,
      locationParams: { pincode: "999999" },
    });

    assert.equal(res.items.find((i) => i.product_id === "travel_fee")?.line_total, 1000);
    assert.equal(res.items.find((i) => i.product_id === "small_order_surcharge"), undefined);
  });

  it("skips small_order_surcharge when min_amount_for_free_survey is undefined (cert snapshot compatibility)", () => {
    const certLikeSettings = { ...LIVE_SETTINGS, min_amount_for_free_survey: undefined } as AppSettings;
    const res = calculatePricing({
      selection: {
        camera_count: 4,
        outdoor_camera_count: 4,
        indoor_camera_count: 0,
        technology: "HD",
        plan_type: "budget",
        recording_days: 7,
        lead_pincode: "302012",
      } as any,
      products: BASE_PRODUCTS,
      addons: [],
      settings: certLikeSettings,
      cablingDone: false,
      cablingMeters: 10,
      locationParams: { pincode: "302012" },
    });

    assert.equal(res.items.find((i) => i.product_id === "small_order_surcharge"), undefined);
    assert.equal(res.items.find((i) => i.product_id === "travel_fee"), undefined);
  });

  it("deduplicates repeated address segments cleanly", () => {
    assert.equal(
      dedupeAddressParts("Niwaru Road, Niwaru Road, Jaipur, Rajasthan, 302012, Jaipur"),
      "Niwaru Road, Jaipur, Rajasthan, 302012"
    );
    assert.equal(
      dedupeAddressParts("Plot 12, Jaipur Road, Jaipur, Jaipur - 302012"),
      "Plot 12, Jaipur Road, Jaipur, 302012"
    );
  });

  it("caps small_order_surcharge at exact shortfall so total never exceeds ₹15,000 due to the fee", () => {
    const res = calculatePricing({
      selection: {
        camera_count: 4,
        outdoor_camera_count: 4,
        indoor_camera_count: 0,
        technology: "HD",
        plan_type: "budget",
        recording_days: 7,
        lead_pincode: "302012",
      } as any,
      products: BASE_PRODUCTS.map((p) => (p.id === "dvr-hd-4ch" ? { ...p, unit_price: 3840 } : p)),
      addons: [],
      settings: { ...LIVE_SETTINGS, cap_surcharge_at_shortfall: true },
      cablingDone: false,
      cablingMeters: 10,
      locationParams: { pincode: "302012" },
    });

    const surcharge = res.items.find((i) => i.product_id === "small_order_surcharge");
    assert.ok(surcharge, "Expected capped small_order_surcharge line item");
    const preSurcharge = res.total_payable - surcharge!.line_total;
    assert.ok(preSurcharge > 14500 && preSurcharge < 15000, `Expected preSurcharge in (14500,15000), got ${preSurcharge}`);
    assert.equal(surcharge!.line_total, 15000 - preSurcharge);
    assert.equal(res.total_payable, 15000);
    assert.ok(surcharge!.display_name.toLowerCase().includes("capped"));
    assert.equal(res.margin_breakup?.services.small_order_surcharge_revenue, surcharge!.line_total);
  });

  it("disables surcharge when admin sets small_order_surcharge_enabled = false", () => {
    const res = calculatePricing({
      selection: {
        camera_count: 4,
        outdoor_camera_count: 4,
        indoor_camera_count: 0,
        technology: "HD",
        plan_type: "budget",
        recording_days: 7,
        lead_pincode: "302012",
      } as any,
      products: BASE_PRODUCTS,
      addons: [],
      settings: { ...LIVE_SETTINGS, small_order_surcharge_enabled: false },
      cablingDone: false,
      cablingMeters: 10,
      locationParams: { pincode: "302012" },
    });

    assert.equal(res.items.find((i) => i.product_id === "small_order_surcharge"), undefined);
  });

  it("waives surcharge for pure Wireless DIY self-install orders when waive_surcharge_for_wireless_diy = true", () => {
    const wifiProducts: Product[] = [
      {
        id: "cam-wifi-2mp",
        display_name: "CP Plus 2MP Smart Wi-Fi Camera",
        category: "cctv_camera",
        brand: "CP Plus",
        technology: "Wireless",
        technologies: ["Wireless", "WiFi"],
        has_wifi: true,
        resolution_mp: 2,
        placement: "indoor",
        unit_price: 2200,
        base_cost: 1500,
        is_active: true,
      } as Product,
      {
        id: "sd-128gb",
        display_name: "128GB Surveillance MicroSD Card",
        category: "storage",
        brand: "SanDisk",
        storage_type: "sd_card",
        unit_price: 900,
        base_cost: 650,
        is_active: true,
      } as Product,
    ];
    const res = calculatePricing({
      selection: {
        camera_count: 2,
        indoor_camera_count: 2,
        outdoor_camera_count: 0,
        technology: "Wireless",
        installation_preference: "diy",
        plan_type: "budget",
        recording_days: 7,
        lead_pincode: "302012",
      } as any,
      products: wifiProducts,
      addons: [],
      settings: { ...LIVE_SETTINGS, waive_surcharge_for_wireless_diy: true },
      cablingDone: false,
      cablingMeters: 0,
      locationParams: { pincode: "302012" },
    });

    assert.ok(res.total_payable < 15000);
    assert.equal(res.items.find((i) => i.product_id === "small_order_surcharge"), undefined);
  });
});
