import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildTechnicalAdvisories,
  hasConsentRequiredAdvisories,
} from "../lib/quotation/technical-advisories";

describe("Technical Advisories & Recorder-vs-Standalone App Rule", () => {
  it("flags Alanmario-style standalone Wi-Fi quote with all real-world risks and requires consent", () => {
    const advisories = buildTechnicalAdvisories({
      items: [
        {
          product_id: "CAM-CP-WIFI-E28Q",
          display_name: "Indoor Fixed Dome Camera (Wi-Fi): CP-Plus 2MP Smart Wi-Fi PT Camera",
          brand: "CP PLUS",
          category: "camera",
          qty: 2,
        },
        {
          product_id: "CAM-TV-WIFI-BULLET-T18295S",
          display_name: "Outdoor Weatherproof Bullet Camera (Wi-Fi): Trueview 3MP Bullet Camera",
          brand: "TRUEVIEW",
          category: "camera",
          qty: 5,
        },
        {
          product_id: "CAM-TV-WIFI-PT-T18290S",
          display_name: "Outdoor 360° Pan-Tilt PTZ Camera (Wi-Fi): Trueview 3MP Mini PT",
          brand: "TRUEVIEW",
          category: "camera",
          qty: 1,
        },
        {
          product_id: "SD-SANDISK-128GB-HE",
          display_name: "SanDisk High Endurance 128GB MicroSD Card (~28 Days Backup per Camera · Motion)",
          brand: "SanDisk",
          category: "storage",
          qty: 8,
        },
      ],
      technologyPreference: "Wireless",
      broadbandStatus: "wifi_extender",
      requestedRecordingDays: 60,
      powerWiringOption: "site_survey",
      cablingDone: true,
      serviceStatus: "waitlist",
      cityLabel: "Pune",
      pincode: "412101",
    });

    const ids = advisories.map((a) => a.id);
    assert.ok(ids.includes("out_of_coverage_waitlist"));
    assert.ok(ids.includes("wifi_high_density_outdoor"));
    assert.ok(ids.includes("mixed_brand_standalone_apps"));
    assert.ok(ids.includes("storage_days_shortfall"));
    assert.ok(ids.includes("wireless_power_points_required"));
    assert.ok(!ids.includes("existing_cabling_condition"));
    assert.equal(advisories[0].severity, "critical");
    assert.equal(hasConsentRequiredAdvisories(advisories), true);
  });

  it("NEVER warns about multiple apps on a wired DVR/NVR setup even with mixed camera brands", () => {
    const advisories = buildTechnicalAdvisories({
      items: [
        { product_id: "CAM-CP-2MP", display_name: "CP Plus 2MP HD Dome Camera", brand: "CP PLUS", category: "camera", qty: 2 },
        { product_id: "CAM-HK-2MP", display_name: "Hikvision 2MP HD Bullet Camera", brand: "HIKVISION", category: "camera", qty: 2 },
        { product_id: "DVR-CP-4CH", display_name: "CP Plus 4-Ch HD DVR", brand: "CP PLUS", category: "recorder", qty: 1 },
        { product_id: "HDD-1TB", display_name: "WD Purple 1TB HDD (~30 Days Backup)", brand: "WD", category: "storage", qty: 1 },
      ],
      technologyPreference: "HD",
      requestedRecordingDays: 30,
      cablingDone: false,
      serviceStatus: "active",
    });

    assert.ok(!advisories.some((a) => a.id === "mixed_brand_standalone_apps"));
    assert.ok(!advisories.some((a) => a.id === "wifi_high_density_outdoor"));
    assert.equal(advisories.length, 0);
    assert.equal(hasConsentRequiredAdvisories(advisories), false);
  });

  it("does NOT warn about multiple apps for single-brand standalone Wi-Fi cameras", () => {
    const advisories = buildTechnicalAdvisories({
      items: [
        { product_id: "CAM-TV-WIFI-1", display_name: "Trueview 3MP Wi-Fi Indoor Dome", brand: "TRUEVIEW", category: "camera", qty: 2 },
        { product_id: "SD-128", display_name: "SanDisk 128GB (~28 Days Backup)", brand: "SanDisk", category: "storage", qty: 2 },
      ],
      technologyPreference: "Wireless",
      requestedRecordingDays: 30,
      cablingDone: true,
      serviceStatus: "active",
    });

    assert.ok(!advisories.some((a) => a.id === "mixed_brand_standalone_apps"));
    assert.ok(!advisories.some((a) => a.id === "wifi_high_density_outdoor"));
    assert.ok(!advisories.some((a) => a.id === "storage_days_shortfall"));
    assert.ok(advisories.some((a) => a.id === "wireless_power_points_required"));
    assert.equal(hasConsentRequiredAdvisories(advisories), false);
  });

  it("adds informational existing cabling check for wired pre-cabled setups without forcing consent", () => {
    const advisories = buildTechnicalAdvisories({
      items: [
        { product_id: "CAM-CP-2MP", display_name: "CP Plus 2MP HD Bullet Camera", brand: "CP PLUS", category: "camera", qty: 4 },
        { product_id: "DVR-CP-4CH", display_name: "CP Plus 4-Ch HD DVR", brand: "CP PLUS", category: "recorder", qty: 1 },
      ],
      technologyPreference: "HD",
      cablingDone: true,
      serviceStatus: "active",
    });

    assert.deepEqual(advisories.map((a) => a.id), ["existing_cabling_condition"]);
    assert.equal(advisories[0].requires_consent, false);
    assert.equal(hasConsentRequiredAdvisories(advisories), false);
  });

  it("warns with critical consent when non-4G Wi-Fi cameras are quoted with NO broadband, and mentions courier at actuals on waitlist", () => {
    const advisories = buildTechnicalAdvisories({
      items: [
        { product_id: "CAM-TV-WIFI-1", display_name: "Trueview 3MP Wi-Fi Bullet", brand: "TRUEVIEW", category: "camera", qty: 2 },
      ],
      technologyPreference: "Wireless",
      broadbandStatus: "no",
      serviceStatus: "waitlist",
      cityLabel: "Nagpur",
      pincode: "440001",
    });

    const ids = advisories.map((a) => a.id);
    assert.ok(ids.includes("wifi_no_broadband_needs_4g"));
    assert.ok(ids.includes("out_of_coverage_waitlist"));
    const noBb = advisories.find((a) => a.id === "wifi_no_broadband_needs_4g")!;
    assert.equal(noBb.severity, "critical");
    assert.equal(noBb.requires_consent, true);
    const wl = advisories.find((a) => a.id === "out_of_coverage_waitlist")!;
    assert.match(wl.recommendation, /actuals/i);
  });

  it("does NOT trigger wifi_no_broadband_needs_4g for built-in 4G SIM cameras", () => {
    const advisories = buildTechnicalAdvisories({
      items: [
        { product_id: "CAM-TV-4G-1", display_name: "Trueview 3MP 4G SIM Solar Camera", brand: "TRUEVIEW", category: "camera", qty: 2 },
      ],
      technologyPreference: "Wireless",
      broadbandStatus: "no",
      serviceStatus: "active",
    });

    assert.ok(!advisories.some((a) => a.id === "wifi_no_broadband_needs_4g"));
  });

  it("adds informational brownfield_3plus1_hd_only advisory when IP was requested on existing 3+1 coax", () => {
    const advisories = buildTechnicalAdvisories({
      items: [
        { product_id: "CAM-CP-2MP", display_name: "CP Plus 2MP HD Bullet Camera", brand: "CP PLUS", category: "camera", qty: 4 },
        { product_id: "DVR-CP-4CH", display_name: "CP Plus 4-Ch HD DVR", brand: "CP PLUS", category: "recorder", qty: 1 },
      ],
      technologyPreference: "HD",
      requestedTechnologyPreference: "IP",
      existingCabling: "3+1",
      cablingDone: true,
      serviceStatus: "active",
    });

    const adv = advisories.find((a) => a.id === "brownfield_3plus1_hd_only");
    assert.ok(adv);
    assert.equal(adv.severity, "info");
    assert.equal(adv.requires_consent, false);
  });

  it("adds critical commercial_project_advisory requiring consent for 16+ cameras", () => {
    const advisories = buildTechnicalAdvisories({
      items: [
        { product_id: "CAM-HK-IP-4MP", display_name: "Hikvision 4MP IP Bullet Camera", brand: "HIKVISION", category: "camera", qty: 24 },
        { product_id: "NVR-HK-32CH", display_name: "Hikvision 32-Ch NVR", brand: "HIKVISION", category: "recorder", qty: 1 },
      ],
      technologyPreference: "IP",
      serviceStatus: "active",
    });

    const adv = advisories.find((a) => a.id === "commercial_project_advisory");
    assert.ok(adv);
    assert.equal(adv.severity, "critical");
    assert.equal(adv.requires_consent, true);
    assert.equal(hasConsentRequiredAdvisories(advisories), true);
  });

  it("warns on >90m/cam IP PoE cable runs and >120m/cam HD cable runs, skips normal 15m/cam runs", () => {
    const longIp = buildTechnicalAdvisories({
      items: [
        { product_id: "CAM-HK-IP-4MP", display_name: "Hikvision 4MP IP Bullet", brand: "HIKVISION", category: "camera", qty: 8 },
        { product_id: "NVR-HK-8CH", display_name: "Hikvision 8-Ch NVR", brand: "HIKVISION", category: "recorder", qty: 1 },
        { product_id: "CABLE-PRA-CAT6-100M", display_name: "Prama CAT6 Lan Cable 100m (Bundle)", category: "cable", qty: 12 },
      ],
      technologyPreference: "IP",
      cablingDone: false,
      serviceStatus: "active",
    });
    const ipWarn = longIp.find((a) => a.id === "cable_run_distance_warning");
    assert.ok(ipWarn);
    assert.equal(ipWarn.requires_consent, true);
    assert.match(ipWarn.title, /150m/);

    const normalIp = buildTechnicalAdvisories({
      items: [
        { product_id: "CAM-HK-IP-4MP", display_name: "Hikvision 4MP IP Bullet", brand: "HIKVISION", category: "camera", qty: 4 },
        { product_id: "NVR-HK-4CH", display_name: "Hikvision 4-Ch NVR", brand: "HIKVISION", category: "recorder", qty: 1 },
        { product_id: "CABLE-PRA-CAT6-100M", display_name: "Prama CAT6 Lan Cable (Open)", category: "cable", qty: 60 },
      ],
      technologyPreference: "IP",
      cablingDone: false,
      serviceStatus: "active",
    });
    assert.ok(!normalIp.some((a) => a.id === "cable_run_distance_warning"));
  });

  it("emits outstation_diy_shipping_notice only on waitlist orders below ₹15,000", () => {
    const small = buildTechnicalAdvisories({
      items: [{ product_id: "CAM-TV-WIFI-1", display_name: "Trueview Wi-Fi Camera", brand: "TRUEVIEW", category: "camera", qty: 1 }],
      technologyPreference: "Wireless",
      serviceStatus: "waitlist",
      cityLabel: "Thoothukudi",
      pincode: "628501",
      totalPayable: 5955,
    });
    assert.ok(small.some((a) => a.id === "outstation_diy_shipping_notice"));

    const large = buildTechnicalAdvisories({
      items: [{ product_id: "CAM-TV-WIFI-1", display_name: "Trueview Wi-Fi Camera", brand: "TRUEVIEW", category: "camera", qty: 6 }],
      technologyPreference: "Wireless",
      serviceStatus: "waitlist",
      cityLabel: "Thoothukudi",
      pincode: "628501",
      totalPayable: 25411,
    });
    assert.ok(!large.some((a) => a.id === "outstation_diy_shipping_notice"));
  });
});
