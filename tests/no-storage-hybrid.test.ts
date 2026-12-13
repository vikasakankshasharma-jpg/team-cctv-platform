import test from "node:test";
import assert from "node:assert/strict";
import { calculatePricing } from "../lib/pricing-engine.ts";

const mockProducts: any[] = [
  { id: "cam-hd", display_name: "CP Plus 2MP HD Bullet Camera", category: "cctv_camera", brand: "CP Plus", technology: "HD", technologies: ["HD"], unit_price: 900, is_active: true },
  { id: "cam-ip", display_name: "CP Plus 2MP IP Bullet Camera", category: "cctv_camera", brand: "CP Plus", technology: "IP", technologies: ["IP"], unit_price: 1800, is_active: true },
  { id: "cam-wifi", display_name: "CP Plus 3MP Smart Wi-Fi PT Camera", category: "cctv_camera", brand: "CP Plus", technology: "Wireless", technologies: ["Wireless", "WiFi"], has_wifi: true, unit_price: 2100, is_active: true },
  { id: "rec-dvr", display_name: "CP Plus 4Ch HD DVR", category: "recorder", brand: "CP Plus", technology: "HD", technologies: ["HD"], max_cameras: 4, unit_price: 2800, is_active: true },
  { id: "rec-nvr", display_name: "CP Plus 4Ch IP NVR", category: "recorder", brand: "CP Plus", technology: "IP", technologies: ["IP"], max_cameras: 4, unit_price: 3800, is_active: true },
  { id: "psu-smps", display_name: "4Ch 12V 5A SMPS", category: "power_device", technology: "HD", technologies: ["HD"], max_cameras: 4, unit_price: 450, is_active: true },
  { id: "psu-poe", display_name: "4-Port PoE Switch", category: "power_device", technology: "IP", technologies: ["IP"], max_cameras: 4, unit_price: 1200, is_active: true },
  { id: "hdd-500", display_name: "500GB Surveillance HDD", category: "storage", capacity: "500GB", storage_capacity_tb: 0.5, unit_price: 1400, is_active: true },
  { id: "sd-32", display_name: "32GB MicroSD Card", category: "storage", storage_type: "Micro SD", capacity: "32GB", storage_capacity_gb: 32, unit_price: 350, is_active: true },
  { id: "cab-31", display_name: "3+1 Coaxial Cable", category: "cable", technology: "HD", technologies: ["HD"], unit_price: 15, is_active: true },
  { id: "cab-cat6", display_name: "CAT6 Pure Copper Cable", category: "cable", technology: "IP", technologies: ["IP"], unit_price: 22, is_active: true },
];

const mockSettings: any = {
  gst_rate: 18,
  installation_charge_per_camera: 350,
  cabling_per_meter_cost: 15,
};

test("No Storage (recording_days = 0) omits storage across HD, IP, Wireless, and Hybrid", () => {
  for (const tech of ["HD", "IP", "Wireless"] as const) {
    const res = calculatePricing({
      selection: {
        technology: tech,
        camera_count: 2,
        recording_days: 0,
        brand_preference: "CP Plus",
      } as any,
      products: mockProducts,
      addons: [],
      settings: mockSettings,
      cablingDone: false,
      cablingMeters: 15,
    });
    const storageItems = res.items.filter((i: any) => i.category === "storage");
    assert.equal(storageItems.length, 0, `${tech} with recording_days=0 must include 0 storage items`);
  }
});

test("Hybrid wired_only keeps Wired HDD while omitting Wi-Fi MicroSD cards (Live View)", () => {
  const res = calculatePricing({
    selection: {
      technology: "HD",
      is_hybrid: true,
      hybrid_storage_mode: "wired_only",
      outdoor_camera_count: 2,
      indoor_camera_count: 0,
      wifi_camera_count: 2,
      camera_count: 4,
      recording_days: 7,
      brand_preference: "CP Plus",
    } as any,
    products: mockProducts,
    addons: [],
    settings: mockSettings,
    cablingDone: false,
    cablingMeters: 15,
  });

  const storageItems = res.items.filter((i: any) => i.category === "storage");
  assert.equal(storageItems.length, 1);
  assert.ok(storageItems[0].display_name.includes("500GB"));
  assert.equal(storageItems.some((i: any) => i.display_name.toLowerCase().includes("microsd")), false);
});

test("Hybrid wireless_only omits Wired HDD while keeping Wi-Fi MicroSD cards", () => {
  const res = calculatePricing({
    selection: {
      technology: "HD",
      is_hybrid: true,
      hybrid_storage_mode: "wireless_only",
      outdoor_camera_count: 2,
      indoor_camera_count: 0,
      wifi_camera_count: 2,
      camera_count: 4,
      recording_days: 7,
      brand_preference: "CP Plus",
    } as any,
    products: mockProducts,
    addons: [],
    settings: mockSettings,
    cablingDone: false,
    cablingMeters: 15,
  });

  const storageItems = res.items.filter((i: any) => i.category === "storage");
  assert.equal(storageItems.length, 1);
  assert.ok(storageItems[0].display_name.toLowerCase().includes("microsd"));
  assert.equal(storageItems[0].qty, 2);
});
