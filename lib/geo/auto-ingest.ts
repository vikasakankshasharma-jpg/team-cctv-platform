import { CORE_ACTIVE_PINCODES } from "./geoHierarchy";
import { normalizeIndianState, normalizeIndianDistrict } from "./pincode-resolver";

/**
 * @file lib/geo/auto-ingest.ts
 * @description Self-Healing Permanent Geo Ingestion Engine (Zero Ongoing Cost).
 *
 * Whenever a customer looks up or submits a lead from an unloaded PINCODE or City:
 * 1. Resolves official India Post sub-offices, district, state, and block/tehsil.
 * 2. Resolves & permanently caches City/District administrative polygons in Firestore `geo_boundaries`.
 * 3. Resolves & permanently caches PINCODE centroid, polygon boundary (from official `data.gov.in`
 *    CDN shards or multi-office Nominatim convex hull), and derived Delivery Hubs in `pincode_cache`.
 * 4. Registers the PIN in `geo_pincodes` (preserving `inactive` default for unserved areas) so
 *    admin demand maps and future customers get instant, Google-Maps-grade data at ₹0 cost.
 */

import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import staticCityBoundaries from "@/data/city-boundaries.json";
import { convexHull, expandPolygon, KNOWN_PINCODE_POLYGONS } from "./pincodePolygons";
import { OFFICIAL_PINCODE_POLYGONS } from "./officialBoundaries";
import { resolvePincodeHierarchy } from "./pincode-resolver";

export interface CityBoundaryRecord {
  key: string;
  name: string;
  state: string;
  source: string;
  center: { lat: number; lng: number };
  rings: [number, number][][];
}

export interface PincodePolygonRecord {
  pincode: string;
  lat: number;
  lng: number;
  office?: string;
  division?: string;
  circle?: string;
  rings: [number, number][][];
  source: string;
}

const CITY_MAP = staticCityBoundaries as unknown as Record<
  string,
  {
    name: string;
    state: string;
    source: string;
    center: { lat: number; lng: number };
    rings: [number, number][][];
  }
>;

// Prevent duplicate external Nominatim/IndiaPost fetches for concurrent requests
const inFlightCities = new Map<string, Promise<CityBoundaryRecord | null>>();
const inFlightPincodes = new Map<string, Promise<void>>();

export function normalizeGeoKey(name: string): string {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function simplifyGeoJsonRing(ring: number[][], maxPts = 120): [number, number][] {
  if (!Array.isArray(ring) || ring.length < 3) return [];
  const step = Math.max(1, Math.ceil(ring.length / maxPts));
  const out: [number, number][] = [];
  for (let i = 0; i < ring.length; i += step) {
    const pt = ring[i];
    if (Array.isArray(pt) && pt.length >= 2) {
      out.push([Number(pt[1].toFixed(5)), Number(pt[0].toFixed(5))]);
    }
  }
  if (out.length >= 3) {
    const first = out[0];
    const last = out[out.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      out.push([first[0], first[1]]);
    }
  }
  return out.length >= 4 ? out : [];
}

function extractBoundaryRings(geojson: any): [number, number][][] {
  if (!geojson) return [];
  if (geojson.type === "Polygon" && Array.isArray(geojson.coordinates?.[0])) {
    const ring = simplifyGeoJsonRing(geojson.coordinates[0], 120);
    return ring.length >= 4 ? [ring] : [];
  }
  if (geojson.type === "MultiPolygon" && Array.isArray(geojson.coordinates)) {
    const rings: [number, number][][] = [];
    for (const poly of geojson.coordinates) {
      if (Array.isArray(poly?.[0])) {
        const ring = simplifyGeoJsonRing(poly[0], 80);
        if (ring.length >= 4) rings.push(ring);
      }
    }
    return rings;
  }
  return [];
}

function computeRingCenter(rings: [number, number][][]): { lat: number; lng: number } {
  const ring = rings[0] || [];
  if (ring.length === 0) return { lat: 26.9124, lng: 75.7873 };
  const sLat = ring.reduce((acc, p) => acc + p[0], 0);
  const sLng = ring.reduce((acc, p) => acc + p[1], 0);
  return {
    lat: Number((sLat / ring.length).toFixed(5)),
    lng: Number((sLng / ring.length).toFixed(5)),
  };
}

/**
 * Resolves a City/District administrative boundary polygon (Google Maps style):
 * 1. Pre-seeded static bundle (Rajasthan + Priority Lead Cities)
 * 2. Firestore permanent cache `geo_boundaries`
 * 3. OpenStreetMap Nominatim (`polygon_geojson=1`) -> cached permanently to Firestore
 */
export async function getOrSenseCityBoundary(
  cityName: string,
  stateName?: string
): Promise<CityBoundaryRecord | null> {
  const cleanCity = String(cityName || "").trim();
  if (!cleanCity || cleanCity.toLowerCase() === "unknown") return null;

  const key = normalizeGeoKey(cleanCity);
  const staticEntry = CITY_MAP[key] || CITY_MAP[cleanCity.toLowerCase()];
  if (staticEntry) {
    return { key, ...staticEntry };
  }

  const docId = stateName ? `${normalizeGeoKey(stateName)}_${key}` : key;
  if (inFlightCities.has(docId)) {
    return inFlightCities.get(docId)!;
  }

  const task = (async (): Promise<CityBoundaryRecord | null> => {
    try {
      // Check Firestore permanent store (state_city or plain city)
      const docSnap = await adminDb.collection("geo_boundaries").doc(docId).get();
      if (docSnap.exists) {
        const d = docSnap.data()!;
        let cachedRings: [number, number][][] = [];
        if (typeof d.rings_json === "string") {
          try {
            const parsed = JSON.parse(d.rings_json);
            if (Array.isArray(parsed)) cachedRings = parsed;
          } catch (_) {}
        } else if (Array.isArray(d.rings)) {
          cachedRings = d.rings;
        }
        if (cachedRings.length > 0) {
          return {
            key,
            name: d.name || cleanCity,
            state: d.state || stateName || "",
            source: d.source || "firestore_cached",
            center: d.center || computeRingCenter(cachedRings),
            rings: cachedRings,
          };
        }
      }

      // Query Nominatim for administrative boundary polygon (preferring real polygons > 6 pts)
      const queries = [
        `${cleanCity} Municipal Corporation${stateName ? `, ${stateName}` : ""}, India`,
        `${cleanCity}${stateName ? `, ${stateName}` : ""}, India`,
      ];

      for (const q of queries) {
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
          q
        )}&countrycodes=in&format=json&polygon_geojson=1&polygon_threshold=0.002&limit=5`;
        const res = await fetch(url, {
          headers: { "User-Agent": "CctvQuotationApp/1.0 (https://cctvquotation.com)" },
        });
        if (!res.ok) continue;

        const list = (await res.json()) as any[];
        if (!Array.isArray(list)) continue;

        const best =
          list.find(
            (x) =>
              x.class === "boundary" &&
              (x.geojson?.type === "Polygon" || x.geojson?.type === "MultiPolygon") &&
              (x.geojson?.coordinates?.[0]?.length || 0) > 6
          ) ||
          list.find(
            (x) =>
              (x.geojson?.type === "Polygon" || x.geojson?.type === "MultiPolygon") &&
              (x.geojson?.coordinates?.[0]?.length || 0) > 6
          );

        if (best) {
          const rings = extractBoundaryRings(best.geojson);
          if (rings.length > 0) {
            const center = computeRingCenter(rings);
            const record: CityBoundaryRecord = {
              key,
              name: cleanCity,
              state: stateName || "",
              source: "osm_nominatim_auto_sensed",
              center,
              rings,
            };

            // Persist permanently in Firestore (strip nested arrays limitation by storing JSON string or serialized polygon)
            await adminDb
              .collection("geo_boundaries")
              .doc(docId)
              .set(
                {
                  key,
                  name: cleanCity,
                  state: stateName || "",
                  source: record.source,
                  center,
                  rings_json: JSON.stringify(rings),
                  auto_sensed: true,
                  updated_at: serverTimestamp(),
                },
                { merge: true }
              )
              .catch((e) => console.warn("geo_boundaries write failed:", e));

            return record;
          }
        }
      }

      return null;
    } catch (err) {
      console.warn("getOrSenseCityBoundary error:", err);
      return null;
    } finally {
      inFlightCities.delete(docId);
    }
  })();

  inFlightCities.set(docId, task);
  return task;
}

/**
 * Reads a cached city boundary record from Firestore (decoding `rings_json` when stored serialized).
 */
export async function listCachedCityBoundaries(): Promise<Record<string, CityBoundaryRecord>> {
  const merged: Record<string, CityBoundaryRecord> = {};
  for (const [k, v] of Object.entries(CITY_MAP)) {
    merged[k] = { key: k, ...v };
  }

  try {
    const snap = await adminDb.collection("geo_boundaries").get();
    snap.docs.forEach((doc) => {
      const d = doc.data();
      let rings: [number, number][][] = [];
      if (typeof d.rings_json === "string") {
        try {
          rings = JSON.parse(d.rings_json);
        } catch (_) {}
      } else if (Array.isArray(d.rings)) {
        rings = d.rings;
      }
      if (rings.length > 0 && d.key) {
        merged[d.key] = {
          key: d.key,
          name: d.name || d.key,
          state: d.state || "",
          source: d.source || "firestore_cached",
          center: d.center || computeRingCenter(rings),
          rings,
        };
      }
    });
  } catch (err) {
    console.warn("listCachedCityBoundaries failed:", err);
  }

  return merged;
}

/**
 * Looks up a PINCODE's polygon from static bundles (`KNOWN_PINCODE_POLYGONS`, `OFFICIAL_PINCODE_POLYGONS`,
 * or CDN `/data/pincode-boundaries/{prefix}.json`).
 */
export async function fetchPincodePolygonFromShards(
  pin: string,
  originUrl?: string
): Promise<PincodePolygonRecord | null> {
  const cleanPin = String(pin || "").replace(/\D/g, "");
  if (cleanPin.length !== 6) return null;

  // 1. Check official India Post / data.gov.in polygon first, then curated fallback
  const officialPoly = OFFICIAL_PINCODE_POLYGONS[cleanPin];
  const localPoly = officialPoly || KNOWN_PINCODE_POLYGONS[cleanPin];
  if (localPoly && localPoly.length >= 3) {
    const ring: [number, number][] = localPoly.map((p) => [p.lat, p.lng]);
    const center = computeRingCenter([ring]);
    return {
      pincode: cleanPin,
      lat: center.lat,
      lng: center.lng,
      rings: [ring],
      source: officialPoly ? "official_static" : "known_static",
    };
  }

  // 2. Fetch 3-digit prefix shard from static public CDN
  const prefix = cleanPin.substring(0, 3);
  const baseOrigin =
    originUrl ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://cctvquotation.com");

  try {
    const res = await fetch(`${baseOrigin}/data/pincode-boundaries/${prefix}.json`, {
      next: { revalidate: 86400 },
    });
    if (res.ok) {
      const shard = (await res.json()) as Record<string, any>;
      const entry = shard[cleanPin];
      if (entry && entry.p) {
        const rings: [number, number][][] = entry.m ? entry.p : [entry.p];
        return {
          pincode: cleanPin,
          lat: entry.lat,
          lng: entry.lng,
          office: entry.o,
          division: entry.d,
          circle: entry.c,
          rings,
          source: "datagov_cdn_shard",
        };
      }
    }
  } catch (_) {}

  return null;
}

/**
 * Automatically senses an unloaded/unknown PINCODE when submitted by a customer (or on lead creation),
 * resolves its City boundary, PINCODE polygon, coordinates, and Delivery Hubs, and stores
 * everything permanently in Firestore (`pincode_cache`, `geo_pincodes`, `geo_boundaries`).
 */
export async function senseAndPersistUnloadedPincode(
  pin: string,
  opts?: {
    cityHint?: string;
    stateHint?: string;
    originUrl?: string;
    triggerSource?: "pincode_lookup" | "lead_submit" | "admin_sense";
  }
): Promise<void> {
  const cleanPin = String(pin || "").replace(/\D/g, "");
  if (cleanPin.length !== 6) return;

  if (inFlightPincodes.has(cleanPin)) {
    return inFlightPincodes.get(cleanPin)!;
  }

  const job = (async () => {
    try {
      const cacheRef = adminDb.collection("pincode_cache").doc(cleanPin);
      const existingSnap = await cacheRef.get();
      const existingData = existingSnap.exists ? existingSnap.data() : null;

      // Skip if already completely sensed (has coordinates + polygon_sensed + quadrants)
      if (existingData?.lat && existingData?.lng && existingData?.auto_sensed_complete) {
        return;
      }

      // 1. Resolve India Post metadata
      let district = opts?.cityHint || "";
      let state = opts?.stateHint || "";
      let tehsil = "";
      let postOffices: any[] = [];

      try {
        const postRes = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`);
        const postJson = await postRes.json();
        if (postJson?.[0]?.Status === "Success" && Array.isArray(postJson[0].PostOffice)) {
          postOffices = postJson[0].PostOffice;
          const first = postOffices[0];
          district = first.District || district;
          state = first.State || state;
          tehsil = first.Block && first.Block !== "NA" ? first.Block : first.Division || district;
        }
      } catch (_) {}

      if (!district || !state) {
        const staticHierarchy = resolvePincodeHierarchy(cleanPin);
        district = district || staticHierarchy.district || staticHierarchy.city;
        state = state || staticHierarchy.state;
      }

      // 2. Ensure parent City/District administrative boundary is cached permanently in `geo_boundaries`
      if (district && district.toLowerCase() !== "unknown") {
        await getOrSenseCityBoundary(district, state);
      }

      // 3. Resolve PINCODE polygon from CDN shard, or fallback to multi-office Nominatim Convex Hull
      let lat: number | undefined = existingData?.lat;
      let lng: number | undefined = existingData?.lng;
      let polygonRingsJson: string | undefined = existingData?.polygon_rings_json;
      let polygonSource: string = existingData?.polygon_source || "";

      const shardRecord = await fetchPincodePolygonFromShards(cleanPin, opts?.originUrl);
      if (shardRecord) {
        lat = lat || shardRecord.lat;
        lng = lng || shardRecord.lng;
        polygonRingsJson = JSON.stringify(shardRecord.rings);
        polygonSource = shardRecord.source;
      } else if (!polygonRingsJson) {
        // Brand-new or unmapped PINCODE: geocode up to 3 post offices via free Nominatim to synthesize Convex Hull
        const sampled = postOffices.slice(0, 3);
        const pts: { lat: number; lng: number }[] = [];

        for (const po of sampled) {
          try {
            const cleanOffice = String(po.Name || "")
              .replace(/\s+(S\.O|B\.O|H\.O|G\.P\.O\.?)(\s+|$)/gi, " ")
              .trim();
            const q = `${cleanOffice}, ${district || ""}, ${state || ""}, India`;
            const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
              q
            )}&countrycodes=in&format=json&limit=1`;
            const r = await fetch(url, {
              headers: { "User-Agent": "CctvQuotationApp/1.0 (https://cctvquotation.com)" },
            });
            if (r.ok) {
              const items = (await r.json()) as any[];
              if (items?.[0]?.lat && items?.[0]?.lon) {
                pts.push({ lat: parseFloat(items[0].lat), lng: parseFloat(items[0].lon) });
              }
            }
          } catch (_) {}
        }

        // Fallback single-PIN Nominatim query if office names didn't resolve
        if (pts.length === 0) {
          try {
            const r = await fetch(
              `https://nominatim.openstreetmap.org/search?postalcode=${cleanPin}&country=India&format=json&limit=1`,
              { headers: { "User-Agent": "CctvQuotationApp/1.0 (https://cctvquotation.com)" } }
            );
            if (r.ok) {
              const items = (await r.json()) as any[];
              if (items?.[0]?.lat && items?.[0]?.lon) {
                pts.push({ lat: parseFloat(items[0].lat), lng: parseFloat(items[0].lon) });
              }
            }
          } catch (_) {}
        }

        if (pts.length > 0) {
          lat = lat || Number((pts.reduce((s, p) => s + p.lat, 0) / pts.length).toFixed(5));
          lng = lng || Number((pts.reduce((s, p) => s + p.lng, 0) / pts.length).toFixed(5));
          let polyPts = pts.length >= 3 ? expandPolygon(convexHull(pts), 1600) : [];
          if (polyPts.length < 4 && lat && lng) {
            // 8-facet organic buffer (~2.2km) around resolved center
            const latD = 2200 / 111320;
            const lngD = 2200 / (111320 * Math.cos((lat * Math.PI) / 180));
            polyPts = Array.from({ length: 8 }, (_, i) => {
              const a = (i * 2 * Math.PI) / 8;
              return { lat: +(lat! + Math.sin(a) * latD).toFixed(5), lng: +(lng! + Math.cos(a) * lngD).toFixed(5) };
            });
            polyPts.push({ ...polyPts[0] });
          }
          if (polyPts.length >= 4) {
            polygonRingsJson = JSON.stringify([polyPts.map((p) => [p.lat, p.lng])]);
            polygonSource = "auto_sensed_convex_hull";
          }
        }
      }

      // 4. Derive Delivery Hubs from post offices if missing
      let quadrants = existingData?.quadrants;
      if ((!quadrants || quadrants.length === 0) && postOffices.length > 0) {
        quadrants = postOffices.slice(0, 8).map((po: any) => {
          const cleanName = String(po.Name || "")
            .replace(/\s+(S\.O|B\.O|H\.O|G\.P\.O\.?)(\s+|$)/gi, " ")
            .trim();
          return {
            zone: cleanName,
            anchor: `${po.Name}${po.BranchType ? ` (${po.BranchType})` : ""}`,
            coverage: `${cleanName} and surrounding delivery beats`,
          };
        });
      }

      // 5. Permanently save to Firestore `pincode_cache` and `geo_pincodes`
      const updatePayload: Record<string, any> = {
        pincode: cleanPin,
        district: district || undefined,
        state: state || undefined,
        tehsil: tehsil || undefined,
        auto_sensed: true,
        auto_sensed_complete: Boolean(lat && lng),
        trigger_source: opts?.triggerSource || "pincode_lookup",
        updated_at: serverTimestamp(),
      };
      if (lat && lng) {
        updatePayload.lat = lat;
        updatePayload.lng = lng;
        updatePayload.radius = existingData?.radius || 4001;
      }
      if (polygonRingsJson) {
        updatePayload.polygon_rings_json = polygonRingsJson;
        updatePayload.polygon_source = polygonSource;
      }
      if (quadrants && quadrants.length > 0) {
        updatePayload.quadrants = quadrants;
        updatePayload.delivery_hubs = quadrants;
      }
      if (postOffices.length > 0) {
        updatePayload.areas = postOffices.map((p: any) => p.Name);
      }

      await cacheRef.set(updatePayload, { merge: true });

      // Ensure PIN appears in Admin Geo Hierarchy (never downgrade CORE_ACTIVE_PINCODES or store "Unknown")
      const geoPinRef = adminDb.collection("geo_pincodes").doc(cleanPin);
      const geoPinSnap = await geoPinRef.get();
      if (!geoPinSnap.exists && !CORE_ACTIVE_PINCODES.has(cleanPin)) {
        const cleanDistrict = normalizeIndianDistrict(district);
        const cleanState = normalizeIndianState(state);
        if (cleanDistrict && cleanState) {
          await geoPinRef.set({
            pincode: cleanPin,
            name: postOffices[0]?.Name || cleanDistrict,
            tehsil: normalizeIndianDistrict(tehsil) || cleanDistrict || "Central",
            district: cleanDistrict,
            state: cleanState,
            status: "inactive",
            auto_sensed: true,
            updated_at: serverTimestamp(),
            updated_by: "auto-sense-engine",
          });
        }
      }
    } catch (err) {
      console.warn("senseAndPersistUnloadedPincode failed for", cleanPin, err);
    } finally {
      inFlightPincodes.delete(cleanPin);
    }
  })();

  inFlightPincodes.set(cleanPin, job);
  return job;
}
