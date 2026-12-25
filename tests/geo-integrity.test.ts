import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CORE_ACTIVE_PINCODES,
  BASELINE_GEO_HIERARCHY,
} from "../lib/geo/geoHierarchy";
import { KNOWN_PINCODE_POLYGONS } from "../lib/geo/pincodePolygons";
import { OFFICIAL_PINCODE_POLYGONS } from "../lib/geo/officialBoundaries";
import {
  resolvePincodeHierarchy,
  normalizeIndianState,
  normalizeIndianDistrict,
  formatLocationDisplay,
  extractLeadLocation,
} from "../lib/geo/pincode-resolver";
import {
  isValidServiceAreaSlug,
  resolveSafeServiceAreaDoc,
} from "../lib/geo/geo-guards";
import { calculateTravelSurcharge } from "../lib/geo/field-dispatch";

function centroid(pts: { lat: number; lng: number }[]) {
  return {
    lat: pts.reduce((a, p) => a + p.lat, 0) / pts.length,
    lng: pts.reduce((a, p) => a + p.lng, 0) / pts.length,
  };
}

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

test("CORE_ACTIVE_PINCODES and BASELINE_GEO_HIERARCHY maintain strict 1:1 parity", () => {
  const baseAll = new Set<string>();
  const baseActive = new Set<string>();

  for (const state of BASELINE_GEO_HIERARCHY) {
    for (const district of state.districts) {
      for (const tehsil of district.tehsils) {
        for (const pin of tehsil.pincodes) {
          assert.match(pin.pincode, /^\d{6}$/, `Invalid PIN format: ${pin.pincode}`);
          assert.equal(baseAll.has(pin.pincode), false, `Duplicate PIN in BASELINE_GEO_HIERARCHY: ${pin.pincode}`);
          baseAll.add(pin.pincode);
          if (pin.defaultStatus === "active") baseActive.add(pin.pincode);
        }
      }
    }
  }

  for (const pin of CORE_ACTIVE_PINCODES) {
    assert.equal(baseAll.has(pin), true, `CORE_ACTIVE PIN ${pin} is missing from BASELINE_GEO_HIERARCHY`);
    assert.equal(baseActive.has(pin), true, `CORE_ACTIVE PIN ${pin} must have defaultStatus: "active" in BASELINE_GEO_HIERARCHY`);
  }
  for (const pin of baseActive) {
    assert.equal(CORE_ACTIVE_PINCODES.has(pin), true, `Active BASELINE PIN ${pin} must be listed in CORE_ACTIVE_PINCODES`);
  }
});

test("KNOWN_PINCODE_POLYGONS centroids match OFFICIAL_PINCODE_POLYGONS within 1.5 km", () => {
  for (const [pin, pts] of Object.entries(KNOWN_PINCODE_POLYGONS)) {
    const official = OFFICIAL_PINCODE_POLYGONS[pin];
    if (!official) continue;
    const driftKm = haversineKm(centroid(pts), centroid(official));
    assert.ok(
      driftKm <= 1.5,
      `PIN ${pin} polygon drifted ${driftKm.toFixed(2)} km from officialBoundaries.ts (max 1.5 km)`
    );
  }
});

test("isValidServiceAreaSlug and resolveSafeServiceAreaDoc permanently block 'unknown' writes", () => {
  for (const bad of ["", "   ", "unknown", "Unknown", "n/a", "none", "null", "undefined", "other"]) {
    assert.equal(isValidServiceAreaSlug(bad), false, `Should reject invalid slug: ${JSON.stringify(bad)}`);
  }
  assert.equal(isValidServiceAreaSlug("jaipur"), true);
  assert.equal(isValidServiceAreaSlug("new-delhi"), true);

  // PIN-less unknown input MUST return null (skip Firestore write)
  assert.equal(
    resolveSafeServiceAreaDoc({ slug: "unknown", city: "Unknown", state: "", pincode: "" }),
    null
  );

  // Valid 6-digit PIN self-heals city & state even if caller passed "unknown"
  const healed = resolveSafeServiceAreaDoc({
    slug: "unknown",
    city: "Unknown",
    state: "",
    pincode: "508001",
  });
  assert.deepEqual(healed, {
    slug: "nalgonda",
    city: "Nalgonda",
    state: "Telangana",
  });

  // Valid active city preserves authentic state
  const jaipur = resolveSafeServiceAreaDoc({
    slug: "jaipur",
    city: "Jaipur",
    state: "",
    pincode: "302017",
  });
  assert.deepEqual(jaipur, {
    slug: "jaipur",
    city: "Jaipur",
    state: "Rajasthan",
  });
});

test("resolvePincodeHierarchy resolves all CORE_ACTIVE_PINCODES and key Indian PINs without 'Unknown'", () => {
  for (const pin of CORE_ACTIVE_PINCODES) {
    const info = resolvePincodeHierarchy(pin);
    assert.equal(info.isRecognized, true, `Active PIN ${pin} must be recognized`);
    assert.notEqual(info.city.toLowerCase(), "unknown");
    assert.notEqual(info.state.toLowerCase(), "unknown");
  }
  for (const pin of ["560076", "334003", "500055", "683105", "333026", "508001"]) {
    const info = resolvePincodeHierarchy(pin);
    assert.equal(info.isRecognized, true, `PIN ${pin} must be recognized`);
    assert.notEqual(info.city.toLowerCase(), "unknown");
    assert.notEqual(info.state.toLowerCase(), "unknown");
  }
});

test("road-equivalent free ring radius guarantees ₹0 travel surcharge inside the visual green ring", () => {
  const freeKm = 10;
  const visualFreeAirKm = Number((freeKm / 1.35).toFixed(1)); // 7.4 km
  const roadKmAtRingEdge = Number((visualFreeAirKm * 1.35).toFixed(1));
  const est = calculateTravelSurcharge(roadKmAtRingEdge, {
    free_radius_km: freeKm,
    travel_rate_per_km: 10,
  });
  assert.equal(est.in_free_ring, true);
  assert.equal(est.customer_travel_surcharge, 0);
});

test("service_areas write routes and auto-ingest protect against 'unknown' and core PIN downgrades", () => {
  const root = path.resolve(process.cwd());
  for (const rel of [
    "app/actions/lead.ts",
    "app/api/submissions/route.ts",
    "app/api/pincode/[pin]/route.ts",
  ]) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    assert.ok(
      src.includes("resolveSafeServiceAreaDoc"),
      `${rel} must guard service_areas writes with resolveSafeServiceAreaDoc`
    );
  }
  const ingestSrc = fs.readFileSync(path.join(root, "lib/geo/auto-ingest.ts"), "utf8");
  assert.ok(
    ingestSrc.includes("CORE_ACTIVE_PINCODES"),
    "lib/geo/auto-ingest.ts must check CORE_ACTIVE_PINCODES before auto-creating geo_pincodes"
  );
  const fnSrc = fs.readFileSync(path.join(root, "functions/src/updatePriorityScore.ts"), "utf8");
  assert.ok(
    fnSrc.includes("INVALID_SLUGS") && fnSrc.includes("STATE_PLACEHOLDERS"),
    "functions/src/updatePriorityScore.ts must block 'unknown' and state-placeholder service_areas"
  );
});

test("all-India PIN resolver fixes typos, avoids state-as-city for major divisions, and rejects invalid fallbacks", () => {
  assert.equal(normalizeIndianState("Chattisgarh"), "Chhattisgarh");
  assert.equal(normalizeIndianState("Orissa"), "Odisha");
  assert.equal(normalizeIndianState("Jammu and Kashmir"), "Jammu & Kashmir");
  assert.equal(normalizeIndianState("Unknown"), "");
  assert.equal(normalizeIndianDistrict("Ananthnag"), "Anantnag");
  assert.equal(normalizeIndianDistrict("Yamuna Nagar"), "Yamunanagar");
  assert.equal(normalizeIndianDistrict("Bilaspur (HP)"), "Bilaspur");

  const expectedDistricts: Record<string, [string, string]> = {
    "123401": ["Rewari", "Haryana"],
    "135001": ["Yamunanagar", "Haryana"],
    "171001": ["Shimla", "Himachal Pradesh"],
    "175121": ["Mandi", "Himachal Pradesh"],
    "180001": ["Jammu", "Jammu & Kashmir"],
    "190001": ["Srinagar", "Jammu & Kashmir"],
    "192101": ["Anantnag", "Jammu & Kashmir"],
    "194101": ["Leh", "Ladakh"],
    "360001": ["Rajkot", "Gujarat"],
    "370001": ["Kachchh", "Gujarat"],
    "410507": ["Pune", "Maharashtra"],
    "493773": ["Dhamtari", "Chhattisgarh"],
    "635109": ["Krishnagiri", "Tamil Nadu"],
    "683105": ["Ernakulam", "Kerala"],
  };
  for (const [pin, [dist, state]] of Object.entries(expectedDistricts)) {
    const res = resolvePincodeHierarchy(pin);
    assert.equal(res.isRecognized, true, `${pin} should be recognized`);
    assert.equal(res.district, dist, `${pin} district mismatch`);
    assert.equal(res.state, state, `${pin} state mismatch`);
    assert.notEqual(res.city, res.state, `${pin} must not leak state as city`);
  }

  // formatLocationDisplay must NOT leak "Jaipur, Rajasthan" on unrecognized PINs
  assert.equal(formatLocationDisplay({ pincode: "999999" }), "999999");

  // extractLeadLocation auto-heals legacy state-as-city leads
  const healed = extractLeadLocation({
    city: "Tamil Nadu",
    state: "Tamil Nadu",
    detected_pincode: "635109",
  });
  assert.equal(healed.city, "Hosur");
  assert.equal(healed.state, "Tamil Nadu");

  // resolveSafeServiceAreaDoc rejects state-name slugs when PIN gives real city
  const sa = resolveSafeServiceAreaDoc({
    slug: "tamil-nadu",
    city: "Tamil Nadu",
    state: "Tamil Nadu",
    pincode: "635109",
  });
  assert.deepEqual(sa, { slug: "hosur", city: "Hosur", state: "Tamil Nadu" });
});
