/**
 * One-time FREE OSM Overpass + Nominatim seeder for Jaipur Delivery Hub landmarks.
 * Strictly bounded to Jaipur geofence: [26.50, 27.50]°N, [75.40, 76.20]°E.
 *
 * Writes verified real-world landmark coordinates into `data/jaipur-hub-coords.json`,
 * permanently eliminating the fake ±0.012° compass offset (which placed Pink Square Mall
 * inside Jhalana Leopard Safari Reserve).
 *
 * Usage: node scripts/seed-jaipur-hub-coords.mjs
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const QUADRANTS_FILE = path.join(ROOT, "lib", "geo", "jaipurQuadrants.ts");
const OUT_FILE = path.join(ROOT, "data", "jaipur-hub-coords.json");

const JAIPUR_BOUNDS = { minLat: 26.5, maxLat: 27.5, minLng: 75.4, maxLng: 76.2 };
const inBounds = (lat, lng) =>
  lat >= JAIPUR_BOUNDS.minLat &&
  lat <= JAIPUR_BOUNDS.maxLat &&
  lng >= JAIPUR_BOUNDS.minLng &&
  lng <= JAIPUR_BOUNDS.maxLng;

// Verified key landmark anchors (instant zero-API truth)
const VERIFIED_MANUAL = {
  "302004:Pink Square Mall": { lat: 26.89948, lng: 75.83363, source: "verified_manual" },
  "302004:Raja Park Main Market": { lat: 26.89425, lng: 75.82914, source: "verified_manual" },
  "302004:Tilak Nagar / LBS College": { lat: 26.89198, lng: 75.82265, source: "verified_manual" },
  "302004:Jawahar Nagar Sectors": { lat: 26.88573, lng: 75.83908, source: "verified_manual" },
  "302012:Niwaru Road": { lat: 26.96883, lng: 75.73307, source: "verified_manual" },
  "302012:Lata Circle": { lat: 26.95322, lng: 75.74704, source: "verified_manual" },
  "302012:Khatipura Tiraha": { lat: 26.92964, lng: 75.75214, source: "verified_manual" },
  "302012:Jhotwara Industrial Area": { lat: 26.94473, lng: 75.76063, source: "verified_manual" },
  "302017:Gaurav Tower (GT)": { lat: 26.85485, lng: 75.80533, source: "verified_manual" },
  "302017:World Trade Park (WTP)": { lat: 26.85296, lng: 75.80477, source: "verified_manual" },
  "302017:Calgiri Road / Fortis": { lat: 26.84735, lng: 75.81686, source: "verified_manual" },
  "302017:Apex Circle / Malviya Industrial": { lat: 26.85686, lng: 75.81801, source: "verified_manual" },
  "302020:VT Road / Metro Station": { lat: 26.87948, lng: 75.75013, source: "verified_manual" },
  "302020:Patel Marg / Mansarovar Stadium": { lat: 26.85889, lng: 75.76524, source: "verified_manual" },
  "302020:Madhyam Marg / Thadi Market": { lat: 26.85012, lng: 75.76895, source: "verified_manual" },
  "302020:Shipra Path / Dhanwantri": { lat: 26.85595, lng: 75.75684, source: "verified_manual" },
  "302021:Nursery Circle / Rangoli": { lat: 26.91285, lng: 75.73669, source: "verified_manual" },
  "302021:Amrapali Circle / Queens Road": { lat: 26.90892, lng: 75.74451, source: "verified_manual" },
  "302021:Gandhi Path West / Akshardham": { lat: 26.90167, lng: 75.72943, source: "verified_manual" },
  "302021:Chitrakoot / DCM Border": { lat: 26.89811, lng: 75.74587, source: "verified_manual" },
};

function parseHubsFromTs(src) {
  const hubs = [];
  let currentPin = null;
  for (const line of src.split(/\r?\n/)) {
    const pinMatch = line.match(/^\s*"(302\d{3})":\s*\[/);
    if (pinMatch) {
      currentPin = pinMatch[1];
      continue;
    }
    if (currentPin) {
      const hubMatch = line.match(/zone:\s*"([^"]+)",\s*anchor:\s*"([^"]+)"/);
      if (hubMatch) {
        hubs.push({ pin: currentPin, zone: hubMatch[1], anchor: hubMatch[2] });
      }
      if (/^\s*\],?/.test(line)) currentPin = null;
    }
  }
  return hubs;
}

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

async function fetchOverpassLandmarks() {
  const query = `
    [out:json][timeout:25];
    (
      node["name"](26.70,75.55,27.15,76.05);
      way["name"]["shop"="mall"](26.70,75.55,27.15,76.05);
      way["name"]["amenity"~"hospital|college|university|bus_station|marketplace"](26.70,75.55,27.15,76.05);
      way["name"]["landuse"="industrial"](26.70,75.55,27.15,76.05);
      way["name"]["historic"](26.70,75.55,27.15,76.05);
    );
    out center tags;
  `;
  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];
  for (const ep of endpoints) {
    try {
      const res = await fetch(ep, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "CctvQuotationApp-HubSeeder/1.0",
        },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (Array.isArray(json.elements) && json.elements.length > 50) {
        return json.elements
          .map((el) => {
            const lat = el.lat ?? el.center?.lat;
            const lng = el.lon ?? el.center?.lon;
            const name = el.tags?.name;
            if (!name || typeof lat !== "number" || typeof lng !== "number") return null;
            if (!inBounds(lat, lng)) return null;
            return { name, normName: norm(name), lat, lng };
          })
          .filter(Boolean);
      }
    } catch (e) {
      console.warn(`Overpass endpoint ${ep} failed:`, e.message);
    }
  }
  return [];
}

async function nominatimLookup(query) {
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      query
    )}&viewbox=75.40,27.50,76.20,26.50&bounded=1&countrycodes=in&format=jsonv2&limit=1`;
    const res = await fetch(url, {
      headers: { "User-Agent": "CctvQuotationApp-HubSeeder/1.0 (https://cctvquotation.com)" },
    });
    if (!res.ok) return null;
    const arr = await res.json();
    if (Array.isArray(arr) && arr[0]) {
      const lat = parseFloat(arr[0].lat);
      const lng = parseFloat(arr[0].lon);
      if (inBounds(lat, lng)) {
        return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)), source: "osm_landmark" };
      }
    }
  } catch {}
  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const existing = fs.existsSync(OUT_FILE) ? JSON.parse(fs.readFileSync(OUT_FILE, "utf8")) : {};
  const result = { ...existing, ...VERIFIED_MANUAL };

  const hubs = parseHubsFromTs(fs.readFileSync(QUADRANTS_FILE, "utf8"));
  console.log(`Parsed ${hubs.length} Jaipur hubs from jaipurQuadrants.ts`);

  const osmItems = await fetchOverpassLandmarks();
  console.log(`Fetched ${osmItems.length} named OSM elements inside Jaipur bbox`);

  let osmHits = 0;
  let manualHits = Object.keys(VERIFIED_MANUAL).length;
  const unresolved = [];

  for (const hub of hubs) {
    const key = `${hub.pin}:${hub.zone}`;
    if (result[key]) continue;

    // Try matching primary token segments against Overpass index
    const candidates = hub.anchor
      .split(/\s*\/\s*/)
      .map((c) => norm(c))
      .filter((c) => c.length >= 4);

    let match = null;
    for (const c of candidates) {
      match =
        osmItems.find((i) => i.normName === c) ||
        osmItems.find((i) => i.normName.includes(c) || c.includes(i.normName) && i.normName.length >= 6);
      if (match) break;
    }

    if (match) {
      result[key] = {
        lat: Number(match.lat.toFixed(5)),
        lng: Number(match.lng.toFixed(5)),
        source: "osm_landmark",
      };
      osmHits++;
    } else {
      unresolved.push(hub);
    }
  }

  console.log(`After Overpass match: manual=${manualHits}, osm=${osmHits}, remaining=${unresolved.length}`);

  // Gentle rate-limited Nominatim fallback for unresolved hubs (max 40 per run so it completes quickly)
  let nomHits = 0;
  const limit = Math.min(unresolved.length, 40);
  for (let i = 0; i < limit; i++) {
    const hub = unresolved[i];
    const key = `${hub.pin}:${hub.zone}`;
    const firstPart = hub.anchor.split("/")[0].trim();
    const hit = await nominatimLookup(`${firstPart}, Jaipur, Rajasthan`);
    if (hit) {
      result[key] = hit;
      nomHits++;
    }
    await sleep(1100);
  }

  const sorted = {};
  Object.keys(result)
    .sort()
    .forEach((k) => {
      sorted[k] = result[k];
    });

  fs.writeFileSync(OUT_FILE, JSON.stringify(sorted, null, 2) + "\n", "utf8");
  console.log(`Saved ${Object.keys(sorted).length} total hub coords (nominatim=${nomHits}) to data/jaipur-hub-coords.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
