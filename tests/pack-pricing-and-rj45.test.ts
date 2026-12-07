import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  extractPackSize,
  resolvePackLoosePricing,
  solvePackOrLooseKnapsack,
  calculateRequiredRj45Count,
} from "../lib/vendor/pack-pricing";
import { calculatePricing } from "../lib/pricing-engine";
import type { AppSettings, Product } from "../types";

describe("Pack-of-N Pricing & Unified RJ45 Calculation", () => {
  it("extractPackSize detects pack counts across naming conventions", () => {
    assert.equal(extractPackSize("CAT6 RJ45 Gold-Plated Modular Connectors (Pack of 100)"), 100);
    assert.equal(extractPackSize("A+ Products RJ45 Connector Pass Through (Pack Of 100)"), 100);
    assert.equal(extractPackSize("CAT7 RJ45 Connector (Pack of 20)"), 20);
    assert.equal(extractPackSize({ display_name: "RJ45", technical_name: "RJ45-CAT6-8P8C-100PK" }), 100);
    assert.equal(extractPackSize("Copper BNC Video Connector"), undefined);
  });

  it("resolvePackLoosePricing derives per-piece price from Pack of 100 and respects per_piece_cost override", () => {
    const packProd = {
      display_name: "CAT6 RJ45 Gold-Plated Modular Connectors (Pack of 100)",
      pack_size: 100,
      base_cost: 258,
      unit_price: 336,
      margin_percentage: 30,
    };
    const auto = resolvePackLoosePricing(packProd);
    assert.equal(auto.isPack, true);
    assert.equal(auto.packSize, 100);
    assert.equal(auto.looseBaseCost, 2.58);
    assert.equal(auto.looseUnitPrice, 4); // ceil(336 / 100) so loose never undercuts full pack

    const overridden = resolvePackLoosePricing({ ...packProd, per_piece_cost: 6 });
    assert.equal(overridden.looseBaseCost, 6);
    assert.equal(overridden.looseUnitPrice, 8); // 6 * 1.3 = 7.8 -> 8
  });

  it("solvePackOrLooseKnapsack picks loose pieces for small jobs and Pack + Loose for large jobs", () => {
    const packProd = {
      display_name: "RJ45 Pack of 100",
      pack_size: 100,
      base_cost: 258,
      unit_price: 336,
    };
    const small = solvePackOrLooseKnapsack(packProd, 12);
    assert.equal(small.packCount, 0);
    assert.equal(small.looseQty, 12);
    assert.equal(small.totalRetail, 48);

    const large = solvePackOrLooseKnapsack(packProd, 105);
    assert.equal(large.packCount, 1);
    assert.equal(large.looseQty, 5);
    assert.equal(large.totalRetail, 336 + 20);
  });

  it("calculateRequiredRj45Count covers IP cams, PoE switch, NVR, 4G Router, Repeater, P2P, and Online HD DVR", () => {
    // 4 IP + 1 PoE + NVR connectivity = 8 + 2 + 2 = 12
    assert.equal(
      calculateRequiredRj45Count({ ipCameraCount: 4, poeSwitchCount: 1, hasNvr: true }),
      12
    );

    // 4 IP + 1 PoE + NVR + 4G Router + Wi-Fi Repeater + P2P Pair = 12 + 2 + 2 + 4 = 20
    assert.equal(
      calculateRequiredRj45Count({
        ipCameraCount: 4,
        poeSwitchCount: 1,
        hasNvr: true,
        broadbandStatus: "sim_router",
        networkAddonItems: [
          { display_name: "Wi-Fi Range Repeater", category: "network", qty: 1 },
          { display_name: "Outdoor P2P Wireless Bridge Pair", category: "network", qty: 1 },
        ],
      }),
      20
    );

    // Online HD DVR + 4G Router = 2 (DVR) + 2 (4G Router) = 4 RJ45 pcs
    assert.equal(
      calculateRequiredRj45Count({
        ipCameraCount: 0,
        hasOnlineDvr: true,
        broadbandStatus: "sim_router",
      }),
      4
    );
  });

  it("calculatePricing uses per-piece rate from Pack of 100 RJ45 and counts NVR + 4G Router connectors", () => {
    const settings: AppSettings = {
      id: "global",
      gst_rate: 18,
      labor_hd_per_camera: 400,
      labor_ip_per_camera: 500,
      cable_copper_coated_ip: 15,
      connector_rj45_cost: 5,
      margin_connectors: 50,
    } as AppSettings;

    const products: Product[] = [
      {
        id: "cam-ip-4",
        display_name: "CP Plus 4MP IP Bullet Camera",
        technical_name: "CP-UNC-TA41L3C",
        category: "cctv_camera",
        brand: "CP Plus",
        technology: "IP",
        technologies: ["IP"],
        form_factor: "bullet",
        resolution_mp: 4,
        unit_price: 2000,
        base_cost: 1600,
        is_active: true,
      },
      {
        id: "nvr-4ch",
        display_name: "CP Plus 4Ch NVR",
        technical_name: "CP-UNR-4K1041",
        category: "recorder",
        brand: "CP Plus",
        technology: "IP",
        technologies: ["IP"],
        channels: 4,
        resolution_mp: 8,
        unit_price: 4000,
        base_cost: 3200,
        is_active: true,
      },
      {
        id: "hdd-1tb",
        display_name: "WD Purple 1TB HDD",
        technical_name: "WD10PURZ",
        category: "storage",
        brand: "WD",
        storage_capacity_tb: 1,
        unit_price: 4500,
        base_cost: 3900,
        is_active: true,
      },
      {
        id: "poe-4ch",
        display_name: "4-Port PoE Switch",
        technical_name: "POE-4",
        category: "power_device",
        brand: "CP Plus",
        technology: "IP",
        technologies: ["IP"],
        channels: 4,
        max_cameras: 4,
        unit_price: 1500,
        base_cost: 1200,
        is_active: true,
      },
      {
        id: "connector_rj45_cat6",
        display_name: "CAT6 RJ45 Gold-Plated Modular Connectors (Pack of 100)",
        technical_name: "RJ45-CAT6-8P8C-100PK",
        category: "connector",
        brand: "A+ Products",
        technology: "IP",
        technologies: ["IP"],
        pack_size: 100,
        unit_price: 336,
        base_cost: 258,
        margin_percentage: 30,
        is_active: true,
      },
    ];

    const res = calculatePricing({
      selection: {
        camera_count: 4,
        outdoor_camera_count: 4,
        technology: "IP",
        brand_preference: "CP Plus",
        resolution_preference: "4MP",
        recording_days: 15,
        broadband_status: "sim_router",
        wants_remote_viewing: true,
      } as any,
      products,
      addons: [],
      settings,
      cablingDone: false,
    });

    const rj45Line = res.items.find((i) => i.product_id === "connector_rj45_cat6");
    assert.ok(rj45Line, "RJ45 line should be present");
    // 4 IP cams (8) + 1 PoE (2) + NVR connectivity (2) + 4G Router (2) = 14 pcs
    assert.equal(rj45Line.qty, 14);
    // Must use ₹4/pc (ceil(336/100)), NOT ₹336/pc!
    assert.equal(rj45Line.unit_price, 4);
    assert.equal(rj45Line.line_total, 56);
  });
});
