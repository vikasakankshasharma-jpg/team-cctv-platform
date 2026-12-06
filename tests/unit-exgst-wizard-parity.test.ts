import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculatePricing } from "../lib/pricing-engine";
import { resolveVendorSyncPricing } from "../lib/vendor/vendor-url";
import type { Product, AppSettings, ConfiguratorSelection } from "../types";

const BASE_SETTINGS: AppSettings = {
  id: "global",
  gst_rate: 18,
  labor_hd_per_camera: 400,
  labor_ip_per_camera: 500,
  labor_site_visit_charge: 500,
  cable_copper_per_meter: 18,
  cable_cat6_per_meter: 22,
  connector_bnc_price: 25,
  connector_dc_price: 15,
  connector_rj45_price: 15,
  amc_1yr_percent: 10,
  amc_2yr_percent: 18,
  amc_3yr_percent: 25,
} as AppSettings;

describe("Milestone 66 + Wizard Ex-GST -> GST-Paid Parity", () => {
  it("resolves megajaipur public GST-Paid price ₹1,328 into Ex-GST ₹1,125 (Pro Builder & Product Master) and quotes ₹1,328 per cam in Wizard", () => {
    const resolved = resolveVendorSyncPricing({
      rawPrice: 1328,
      gstRate: 18,
      marginPercent: 20,
      sourceGstMode: "gst_paid",
      sourcePriceRole: "customer_selling",
    });

    assert.equal(resolved.unit_price, 1125);
    assert.equal(resolved.customer_gst_paid, 1328);
    assert.equal(resolved.base_cost, 938);

    const exGstProducts: Product[] = [
      {
        id: "CAM-APL-HD-5MP-STAR-B01",
        display_name: "A+ Products HD Bullet Camera 5MP (A0390)",
        technical_name: "5MP-STAR-B01",
        category: "cctv_camera",
        brand: "A+ Products",
        technology: "HD",
        technologies: ["HD"],
        form_factor: "bullet",
        resolution_mp: 5,
        unit_price: 1125,
        base_cost: 938,
        gst_rate: 18,
        price_storage_basis: "ex_gst",
        is_active: true,
      },
      {
        id: "REC-APL-DVR-4CH",
        display_name: "A+ Products 4Ch HD DVR 5MP",
        technical_name: "APL-DVR-4CH",
        category: "recorder",
        brand: "A+ Products",
        technology: "HD",
        technologies: ["HD"],
        channels: 4,
        resolution_mp: 5,
        unit_price: 3000,
        base_cost: 2500,
        gst_rate: 18,
        price_storage_basis: "ex_gst",
        is_active: true,
      },
      {
        id: "HDD-1TB",
        display_name: "WD Purple 1TB HDD",
        technical_name: "WD10PURZ",
        category: "storage",
        brand: "WD",
        storage_capacity: "1TB",
        unit_price: 4000,
        base_cost: 3500,
        gst_rate: 18,
        price_storage_basis: "ex_gst",
        is_active: true,
      },
      {
        id: "PSU-4CH",
        display_name: "4Ch SMPS",
        technical_name: "SMPS-4CH",
        category: "power_device",
        brand: "Generic",
        technology: "HD",
        technologies: ["HD"],
        channels: 4,
        max_cameras: 4,
        unit_price: 500,
        base_cost: 400,
        gst_rate: 18,
        price_storage_basis: "ex_gst",
        is_active: true,
      },
    ];

    const gstPaidCopyProducts: Product[] = exGstProducts.map((p) => ({
      ...p,
      unit_price: Math.round((p.unit_price || 0) * 1.18),
      base_cost: Math.round((p.base_cost || 0) * 1.18),
      price_storage_basis: undefined,
    }));

    const selection: ConfiguratorSelection = {
      plan_type: "recommended",
      technology: "HD",
      camera_count: 4,
      outdoor_camera_count: 4,
      indoor_camera_count: 0,
      recording_days: 15,
      cabling_done: true,
      brand_preference: "A+ Products",
      resolution_preference: "5MP",
    };

    const resExGst = calculatePricing({
      selection,
      products: exGstProducts,
      addons: [],
      settings: BASE_SETTINGS,
      cablingDone: true,
    });

    const resGstPaid = calculatePricing({
      selection,
      products: gstPaidCopyProducts,
      addons: [],
      settings: BASE_SETTINGS,
      cablingDone: true,
    });

    assert.equal(resExGst.total_payable, resGstPaid.total_payable);
    const camLine = resExGst.items.find((i) => i.product_id === "CAM-APL-HD-5MP-STAR-B01");
    assert.ok(camLine);
    assert.equal(camLine.unit_price, 1328);
  });
});
