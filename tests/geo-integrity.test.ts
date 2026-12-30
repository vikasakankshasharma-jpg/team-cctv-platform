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
import {
  findPincodesInRadius,
  evaluateAssignedPinsAgainstRings,
  collectShardPrefixes,
  type CentroidRow,
} from "../lib/geo/radius-pincodes";
import { partitionPostOffices } from "../lib/geo/subareas";
import { collectMissingParentLeadIds } from "../lib/admin/lead-quote-join";
import {
  buildDeterministicQuadrantsFromPolygon,
  buildAllIndiaHierarchyFromCentroids,
} from "../lib/geo/quadrant-builder";
import { normalizeShardRings, type ShardBoundaryEntry } from "../lib/geo/radius-pincodes";
import { validateQuoteUnlockIdentity, isValidCustomerName, isValidIndianPincode } from "../lib/lead-gate";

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

test("all-India centroids.json & ring-to-PIN matcher work across metros, Ladakh, TN, and detect outside overrides", () => {
  const centroidsPath = path.join(process.cwd(), "public", "data", "pincode-boundaries", "centroids.json");
  assert.equal(fs.existsSync(centroidsPath), true, "centroids.json must exist");
  const rows = JSON.parse(fs.readFileSync(centroidsPath, "utf8")) as CentroidRow[];
  assert.ok(rows.length >= 19000, `Expected >= 19000 centroids, got ${rows.length}`);

  for (const r of rows) {
    assert.match(r[0], /^\d{6}$/, `Invalid PIN ${r[0]}`);
    assert.ok(r[1] >= 6 && r[1] <= 38, `Out-of-India lat for ${r[0]}: ${r[1]}`);
    assert.ok(r[2] >= 68 && r[2] <= 98, `Out-of-India lng for ${r[0]}: ${r[2]}`);
  }

  // Jaipur Vaishali Nagar base: 10 km road free ring, 20 km air max ring
  const jaipurMatches = findPincodesInRadius(rows, {
    center: { lat: 26.9154, lng: 75.7341 },
    freeRoadKm: 10,
    maxAirKm: 20,
    travelRatePerKm: 10,
  });
  assert.ok(jaipurMatches.length >= 10, "Jaipur 20 km ring should return multiple PINs");
  assert.ok(jaipurMatches.some((m) => m.pincode === "302021" && m.zone === "free" && m.surcharge === 0));
  assert.ok(jaipurMatches.some((m) => m.zone === "extended" && m.surcharge > 0));

  // Verify pan-India coverage (Delhi, Bengaluru, Leh, Hosur)
  for (const [label, center] of [
    ["Delhi", { lat: 28.6199, lng: 77.2129 }],
    ["Bengaluru", { lat: 12.9716, lng: 77.5946 }],
    ["Leh", { lat: 34.1526, lng: 77.5771 }],
    ["Hosur", { lat: 12.7409, lng: 77.8253 }],
  ] as const) {
    const res = findPincodesInRadius(rows, { center, freeRoadKm: 10, maxAirKm: 25, travelRatePerKm: 10 });
    assert.ok(res.length >= 1, `${label} 25 km ring should return at least 1 PIN`);
  }

  // Manual override outside Max Ring (e.g. Dausa 303303 assigned to a Jaipur 20 km tech)
  const statuses = evaluateAssignedPinsAgainstRings(["302021", "303303"], rows, {
    center: { lat: 26.9154, lng: 75.7341 },
    freeRoadKm: 10,
    maxAirKm: 20,
    travelRatePerKm: 10,
  });
  assert.equal(statuses["302021"]?.zone, "free");
  assert.equal(statuses["303303"]?.zone, "outside");
  assert.ok((statuses["303303"]?.surcharge || 0) > 0, "Outside override must show travel surcharge");

  const prefixes = collectShardPrefixes(["302021", "302012", "303303"]);
  assert.deepEqual(prefixes, ["302", "303"]);
});

test("map components enforce escaped tooltips, ring click-through, and Overview free-ring parity", () => {
  const gmapSrc = fs.readFileSync(
    path.join(process.cwd(), "components", "maps", "GoogleUnifiedMap.tsx"),
    "utf8"
  );
  assert.ok(gmapSrc.includes("escapeHtml(poly.tooltip"), "GoogleUnifiedMap must escape tooltip HTML");
  assert.ok(gmapSrc.includes("onMapClickRef.current(e.latLng.lat(), e.latLng.lng())"), "GoogleUnifiedMap must let decorative rings pass clicks through");

  const overviewSrc = fs.readFileSync(
    path.join(process.cwd(), "components", "admin", "team", "TeamCoverageOverviewMap.tsx"),
    "utf8"
  );
  assert.ok(overviewSrc.includes("freeKm / 1.35"), "TeamCoverageOverviewMap free ring must align with road-distance billing");

  // Guard all Leaflet fallback maps against API-key-walled CARTO & HTTP-418-blocked OSM volunteer tile servers
  for (const rel of [
    ["components", "admin", "CoverageMapCanvas.tsx"],
    ["components", "maps", "LeafletMapFallback.tsx"],
    ["components", "maps", "UnifiedMap.tsx"],
  ]) {
    const src = fs.readFileSync(path.join(process.cwd(), ...rel), "utf8");
    const name = rel.join("/");
    assert.ok(!src.includes("basemaps.cartocdn.com"), `${name} must not use CARTO tiles (now requires API key)`);
    assert.ok(!src.includes("tile.openstreetmap.org/"), `${name} must not use blocked OSM volunteer tile server (HTTP 418)`);
    assert.ok(src.includes("World_Street_Map"), `${name} must use Esri World_Street_Map for ₹0 zero-key street tiles`);
    assert.ok(src.includes("maxNativeZoom"), `${name} must set maxNativeZoom so zoom >17 never renders blank gray tiles`);
  }
});

test("zero-cost sub-areas classifier filters building noise & API enforces strict zero-AI/zero-Firestore isolation", () => {
  const { clean, noise } = partitionPostOffices([
    { name: "Hathoj B.O", type: "Branch Post Office", delivery: true },
    { name: "Rojda B.O", type: "Branch Post Office", delivery: true },
    { name: "Jhotwara S.O", type: "Branch Post Office", delivery: false },
    { name: "New Delhi Gpo", type: "Head Post Office", delivery: true },
    { name: "Training Center Mansarowar So", type: "Branch Post Office", delivery: false },
    { name: "Supreme Court So", type: "Branch Post Office", delivery: false },
    { name: "Rml Extn Counter Ndho", type: "Branch Post Office", delivery: false },
    { name: "Election Commission So", type: "Branch Post Office", delivery: false },
  ]);

  assert.equal(clean.length, 4, "Should keep 4 genuine area/village/head offices");
  assert.equal(noise.length, 4, "Should isolate 4 single-building/extension counters");
  assert.equal(clean.find((o) => o.name === "Hathoj B.O")?.kind, "village");
  assert.equal(clean.find((o) => o.name === "Jhotwara S.O")?.kind, "area");
  assert.equal(clean.find((o) => o.name === "New Delhi Gpo")?.kind, "head");

  const apiSrc = fs.readFileSync(
    path.join(process.cwd(), "app", "api", "geo", "subareas", "route.ts"),
    "utf8"
  );
  const apiCodeOnly = apiSrc
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
  assert.equal(/AIGateway|@google\/genai|vertexai|adminDb|firebase-admin/i.test(apiCodeOnly), false, "subareas API code must be 100% zero-AI and zero-Firestore");
  assert.ok(apiSrc.includes("api.postalpincode.in"), "subareas API must fall back to free official India Post API");
});

test("ALL 19,312 Indian PINs (403/403 active 3-digit divisions) resolve without typos, Unknown, or state-as-city", () => {
  const centroidsPath = path.join(process.cwd(), "public", "data", "pincode-boundaries", "centroids.json");
  const rows = JSON.parse(fs.readFileSync(centroidsPath, "utf8")) as CentroidRow[];

  // Verify zero raw typo states in centroids.json
  const states = new Set(rows.map((r) => r[5]));
  for (const banned of ["Chattisgarh", "Jammukashmir", "Tamilnadu", "North Eastern", "Orissa"]) {
    assert.equal(states.has(banned), false, `centroids.json must not contain typo state "${banned}"`);
  }
  assert.equal(states.has("Ladakh"), true);
  assert.equal(states.has("Sikkim"), true);
  assert.equal(states.has("Andaman & Nicobar Islands"), true);

  // Verify ALL 19,312 PINs resolve cleanly via resolvePincodeHierarchy()
  const CITY_UTS = new Set(["Chandigarh", "Puducherry", "Delhi"]);
  for (const row of rows) {
    const res = resolvePincodeHierarchy(row[0]);
    assert.equal(res.isRecognized, true, `PIN ${row[0]} must be recognized`);
    assert.ok(res.city && res.city !== "Unknown", `PIN ${row[0]} missing city`);
    assert.ok(res.district && res.district !== "Unknown", `PIN ${row[0]} missing district`);
    assert.ok(res.state && res.state !== "Unknown", `PIN ${row[0]} missing state`);
    if (!CITY_UTS.has(res.state)) {
      assert.notEqual(res.city, res.state, `PIN ${row[0]} must not return state as city (${res.city})`);
    }
  }

  // Verify Aurangabad disambiguation: Bihar stays Aurangabad, Maharashtra maps to Chhatrapati Sambhajinagar
  assert.equal(normalizeIndianDistrict("Aurangabad", "Bihar"), "Aurangabad");
  assert.equal(normalizeIndianDistrict("Aurangabad", "Maharashtra"), "Chhatrapati Sambhajinagar");
  assert.equal(resolvePincodeHierarchy("824101").district, "Aurangabad");
  assert.equal(resolvePincodeHierarchy("824101").state, "Bihar");
  assert.equal(resolvePincodeHierarchy("737101").state, "Sikkim");
  assert.equal(resolvePincodeHierarchy("744101").state, "Andaman & Nicobar Islands");
  assert.equal(resolvePincodeHierarchy("790001").state, "Arunachal Pradesh");
  assert.equal(resolvePincodeHierarchy("794001").state, "Meghalaya");
  assert.equal(resolvePincodeHierarchy("798601").state, "Nagaland");
  assert.equal(resolvePincodeHierarchy("855107").district, "Kishanganj");
});

test("all-India deterministic 4-quadrants & 31-state hierarchy mirror Jaipur parity at zero cost", () => {
  const shardsDir = path.join(process.cwd(), "public", "data", "pincode-boundaries");
  const samplePins = ["400001", "560001", "110001", "194101", "635109", "737101"];
  for (const pin of samplePins) {
    const shard = JSON.parse(
      fs.readFileSync(path.join(shardsDir, `${pin.slice(0, 3)}.json`), "utf8")
    ) as Record<string, ShardBoundaryEntry>;
    const entry = shard[pin];
    assert.ok(entry && typeof entry.lat === "number" && typeof entry.lng === "number", `Missing shard entry for ${pin}`);
    const rings = normalizeShardRings(entry);
    const quads = buildDeterministicQuadrantsFromPolygon({
      pincode: pin,
      rings,
      center: { lat: entry.lat!, lng: entry.lng! },
      office: entry.o,
      district: entry.d,
      state: entry.c,
    });
    assert.equal(quads.length, 4, `${pin} must yield 4 compass quadrants`);
    assert.deepEqual(
      quads.map((q) => q.compassZone),
      ["North-West", "North-East", "South-West", "South-East"]
    );
    for (const q of quads) {
      assert.ok(q.lat >= 6 && q.lat <= 38 && q.lng >= 68 && q.lng <= 98, `Out-of-India quadrant coord for ${pin}: ${q.lat},${q.lng}`);
      assert.equal(q.coord_source, "official_polygon_quadrant");
    }
  }

  // Merge all 19,312 centroids onto Jaipur baseline tree
  const rows = JSON.parse(fs.readFileSync(path.join(shardsDir, "centroids.json"), "utf8")) as CentroidRow[];
  const baseTree = BASELINE_GEO_HIERARCHY.map((s) => ({
    name: s.name,
    status: "partial" as const,
    active_count: 22,
    total_count: 36,
    waitlist_count: 0,
    demand_score: 0,
    districts: s.districts.map((d) => ({
      name: d.name,
      state: s.name,
      status: "partial" as const,
      active_count: 22,
      total_count: 36,
      waitlist_count: 0,
      demand_score: 0,
      tehsils: d.tehsils.map((t) => ({
        name: t.name,
        status: "partial" as const,
        active_count: t.pincodes.filter((p) => p.defaultStatus === "active").length,
        total_count: t.pincodes.length,
        waitlist_count: 0,
        demand_score: 0,
        pincodes: t.pincodes.map((p) => ({
          pincode: p.pincode,
          name: p.name,
          status: p.defaultStatus,
          tehsil: t.name,
          district: d.name,
          state: s.name,
          waitlist_count: 0,
          demand_score: 0,
        })),
      })),
    })),
  }));

  const merged = buildAllIndiaHierarchyFromCentroids(rows, baseTree);
  assert.equal(merged.length, 31, `Expected 31 normalized states/UTs, got ${merged.length}`);
  const totalMergedPins = merged.reduce((s, st) => s + st.total_count, 0);
  assert.ok(totalMergedPins >= 19312, `Expected >= 19312 merged PINs, got ${totalMergedPins}`);
  const rajasthan = merged.find((st) => st.name === "Rajasthan");
  assert.ok(rajasthan && rajasthan.active_count === 22, "Rajasthan must preserve 22 core active Jaipur PINs");
  assert.equal(merged[0].name, "Rajasthan", "Active states must sort first");
});

test("quote unlock gate strictly enforces real Name + 10-digit Mobile + 6-digit PIN across Web, Server & WhatsApp", () => {
  // Reject non-name filler words like "mobiles" caught in live leads
  assert.equal(isValidCustomerName("mobiles"), false);
  assert.equal(isValidCustomerName("rate"), false);
  assert.equal(isValidCustomerName("12345"), false);
  assert.equal(isValidCustomerName("Vikas Sharma"), true);
  assert.equal(isValidCustomerName("विकास"), true);

  // Reject missing/invalid PINs
  assert.equal(isValidIndianPincode(""), false);
  assert.equal(isValidIndianPincode("30201"), false);
  assert.equal(isValidIndianPincode("000000"), false);
  assert.equal(isValidIndianPincode("999999"), false);
  assert.equal(isValidIndianPincode("302012"), true);
  assert.equal(isValidIndianPincode("194101"), true);

  const missingPin = validateQuoteUnlockIdentity({
    customer_name: "Vikas Sharma",
    mobile_number: "9876543210",
    pincode: "",
  });
  assert.equal(missingPin.ok, false);
  assert.deepEqual(missingPin.missing, ["pincode"]);

  const okGate = validateQuoteUnlockIdentity({
    customer_name: "Vikas Sharma",
    mobile_number: "+91 9876543210",
    pincode: "302012",
  });
  assert.equal(okGate.ok, true);
  assert.equal(okGate.mobile, "9876543210");
  assert.equal(okGate.pincode, "302012");

  // Source guards: quote-dispatch.ts must NEVER silently fall back to "302012"
  const dispatchSrc = fs.readFileSync(
    path.join(process.cwd(), "lib", "whatsapp", "quote-dispatch.ts"),
    "utf8"
  );
  assert.equal(dispatchSrc.includes('lead_pincode || "302012"'), false, "quote-dispatch must not default missing PIN to 302012");

  // bot-engine.ts must sync all 4 PIN fields atomically
  const botSrc = fs.readFileSync(
    path.join(process.cwd(), "lib", "whatsapp", "bot-engine.ts"),
    "utf8"
  );
  assert.ok(botSrc.includes("detected_pincode: pincode"), "bot-engine must sync detected_pincode");
  assert.ok(botSrc.includes('"wizard_answers.customer_pincode": pincode'), "bot-engine must sync wizard_answers.customer_pincode");

  // LeadPipelineTableClient must label PIN-missing rows clearly as Locked (No PIN)
  const tableSrc = fs.readFileSync(
    path.join(process.cwd(), "components", "admin", "leads", "LeadPipelineTableClient.tsx"),
    "utf8"
  );
  assert.ok(tableSrc.includes("Locked (No PIN)"), "Leads table must distinguish Locked (No PIN) quotes from unlocked GST Incl. quotes");
});

test("extractLeadLocation reads customer_pincode and leads-loader hydrates parent leads for revised quotes", () => {
  const fromLeadCustomerPin = extractLeadLocation({
    wizard_answers: { customer_pincode: "302012" },
  });
  assert.equal(fromLeadCustomerPin.pincode, "302012");
  assert.equal(fromLeadCustomerPin.city, "Jaipur");

  const fromQuoteCustomerPin = extractLeadLocation({}, {
    wizard_answers: { customer_pincode: "331024" },
  });
  assert.equal(fromQuoteCustomerPin.pincode, "331024");
  assert.equal(fromQuoteCustomerPin.city, "Churu");

  const withExplicitDistrict = extractLeadLocation(
    { city: "Sikar" },
    { wizard_answers: { customer_pincode: "331024" } }
  );
  assert.equal(withExplicitDistrict.pincode, "331024");
  assert.equal(withExplicitDistrict.city, "Sikar");

  const fromQuoteLeadPin = extractLeadLocation({}, {
    wizard_answers: { lead_pincode: "302004" },
  });
  assert.equal(fromQuoteLeadPin.pincode, "302004");

  const { parentLeadIds, newestQuoteByParentLeadId } = collectMissingParentLeadIds(
    [
      { id: "TlAFKr3gJGvDg3onlhsK", data: () => ({ lead_id: "pcqda2rdEu0dhOHsUBkM", total_payable: 26348 }) },
      { id: "QBkentwzqFSR2Pv2irjC", data: () => ({ leadId: "oNA7vtShcfsQJ1ILdWWZ", total_payable: 28774 }) },
      { id: "QBk_OLD", data: () => ({ lead_id: "oNA7vtShcfsQJ1ILdWWZ", total_payable: 31674 }) },
      { id: "SELF_DANGLING", data: () => ({ lead_id: "SELF_DANGLING" }) },
      { id: "ALREADY_LOADED", data: () => ({ lead_id: "LEAD_IN_TOP_50" }) },
      { id: "ALREADY_HANDLED", data: () => ({ lead_id: "OLD_LEAD_2" }) },
    ],
    new Set(["LEAD_IN_TOP_50"]),
    new Set(["ALREADY_HANDLED"])
  );

  assert.deepEqual(parentLeadIds, ["pcqda2rdEu0dhOHsUBkM", "oNA7vtShcfsQJ1ILdWWZ"]);
  assert.equal(newestQuoteByParentLeadId.get("oNA7vtShcfsQJ1ILdWWZ")?.id, "QBkentwzqFSR2Pv2irjC");

  const loaderSrc = fs.readFileSync(
    path.join(process.cwd(), "lib", "admin", "leads-loader.ts"),
    "utf8"
  );
  assert.ok(loaderSrc.includes("collectMissingParentLeadIds"), "leads-loader must batch-hydrate parent leads for revised quotes");
});
