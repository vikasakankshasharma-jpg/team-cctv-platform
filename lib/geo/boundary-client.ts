/**
 * @file lib/geo/boundary-client.ts
 * @description Client-side boundary loader combining zero-cost static CDN PINCODE shards
 * (`/data/pincode-boundaries/{prefix}.json`), built-in Jaipur official polygons,
 * and server-cached/auto-sensed City & PINCODE boundaries (`/api/geo/boundaries`).
 */

import { OFFICIAL_PINCODE_POLYGONS } from "./officialBoundaries";
import { KNOWN_PINCODE_POLYGONS } from "./pincodePolygons";

export interface CityBoundaryShape {
  key: string;
  name: string;
  state: string;
  source: string;
  center: { lat: number; lng: number };
  rings: [number, number][][];
}

export interface PincodeBoundaryShape {
  pincode: string;
  lat: number;
  lng: number;
  office?: string;
  rings: [number, number][][];
  source: string;
}

const shardCache = new Map<string, Record<string, any>>();
const cityCache = new Map<string, CityBoundaryShape | null>();

async function fetchCdnShard(prefix: string): Promise<Record<string, any>> {
  if (!/^\d{3}$/.test(prefix)) return {};
  if (shardCache.has(prefix)) return shardCache.get(prefix)!;
  try {
    const res = await fetch(`/data/pincode-boundaries/${prefix}.json`);
    if (res.ok) {
      const json = await res.json();
      shardCache.set(prefix, json);
      return json;
    }
  } catch (_) {}
  shardCache.set(prefix, {});
  return {};
}

export async function loadDistrictBoundaries(params: {
  city?: string;
  state?: string;
  pincodes: string[];
}): Promise<{
  cityBoundary: CityBoundaryShape | null;
  pincodeMap: Record<string, PincodeBoundaryShape>;
}> {
  const { city = "", state = "", pincodes } = params;
  const prefixes = Array.from(
    new Set(pincodes.map((p) => p.replace(/\D/g, "").substring(0, 3)).filter((s) => s.length === 3))
  );

  // Fetch CDN shards + server city/sensed boundaries in parallel
  const cityCacheKey = `${city.toLowerCase()}|${state.toLowerCase()}`;
  const [serverRes, ...shards] = await Promise.all([
    fetch(
      `/api/geo/boundaries?city=${encodeURIComponent(city)}&state=${encodeURIComponent(
        state
      )}&prefixes=${encodeURIComponent(prefixes.join(","))}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    ...prefixes.map((pref) => fetchCdnShard(pref)),
  ]);

  let cityBoundary: CityBoundaryShape | null = serverRes?.cityBoundary || null;
  if (cityBoundary) {
    cityCache.set(cityCacheKey, cityBoundary);
  } else if (cityCache.has(cityCacheKey)) {
    cityBoundary = cityCache.get(cityCacheKey) || null;
  }

  const pincodeMap: Record<string, PincodeBoundaryShape> = {};
  const mergedShards: Record<string, any> = Object.assign({}, ...shards);
  const sensedPins: Record<string, any> = serverRes?.sensedPins || {};

  for (const rawPin of pincodes) {
    const pin = rawPin.replace(/\D/g, "");
    if (pin.length !== 6) continue;

    // 1. High-precision built-in Jaipur polygons
    const localPoly = OFFICIAL_PINCODE_POLYGONS[pin] || KNOWN_PINCODE_POLYGONS[pin];
    if (localPoly && localPoly.length >= 3) {
      const ring = localPoly.map((pt) => [pt.lat, pt.lng] as [number, number]);
      const lat = +(ring.reduce((s, p) => s + p[0], 0) / ring.length).toFixed(5);
      const lng = +(ring.reduce((s, p) => s + p[1], 0) / ring.length).toFixed(5);
      pincodeMap[pin] = {
        pincode: pin,
        lat,
        lng,
        rings: [ring],
        source: OFFICIAL_PINCODE_POLYGONS[pin] ? "official_static" : "known_static",
      };
      continue;
    }

    // 2. Official data.gov.in CDN shard
    const shardEntry = mergedShards[pin];
    if (shardEntry && shardEntry.p) {
      const rings: [number, number][][] = shardEntry.m ? shardEntry.p : [shardEntry.p];
      pincodeMap[pin] = {
        pincode: pin,
        lat: shardEntry.lat,
        lng: shardEntry.lng,
        office: shardEntry.o,
        rings,
        source: "datagov_cdn_shard",
      };
      continue;
    }

    // 3. Auto-sensed Firestore polygon
    const sensed = sensedPins[pin];
    if (sensed && Array.isArray(sensed.rings) && sensed.rings.length > 0) {
      pincodeMap[pin] = {
        pincode: pin,
        lat: sensed.lat,
        lng: sensed.lng,
        rings: sensed.rings,
        source: sensed.source || "firestore_auto_sensed",
      };
    }
  }

  return { cityBoundary, pincodeMap };
}

export async function loadSinglePincodeBoundary(
  pincode: string,
  cityHint?: string,
  stateHint?: string
): Promise<PincodeBoundaryShape | null> {
  const cleanPin = pincode.replace(/\D/g, "");
  if (cleanPin.length !== 6) return null;

  const { pincodeMap } = await loadDistrictBoundaries({
    city: cityHint,
    state: stateHint,
    pincodes: [cleanPin],
  });
  if (pincodeMap[cleanPin]) return pincodeMap[cleanPin];

  try {
    const res = await fetch(
      `/api/geo/boundaries?pincode=${cleanPin}&city=${encodeURIComponent(cityHint || "")}&state=${encodeURIComponent(
        stateHint || ""
      )}`
    );
    if (res.ok) {
      const data = await res.json();
      if (data?.sensedPins?.[cleanPin]) {
        return { pincode: cleanPin, ...data.sensedPins[cleanPin] };
      }
    }
  } catch (_) {}

  return null;
}

export function isPointInBoundaryRings(
  point: { lat: number; lng: number },
  rings: [number, number][][]
): boolean {
  if (!rings || rings.length === 0) return false;
  for (const ring of rings) {
    if (ring.length < 3) continue;
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0],
        yi = ring[i][1];
      const xj = ring[j][0],
        yj = ring[j][1];
      const intersect =
        yi > point.lng !== yj > point.lng &&
        point.lat < ((xj - xi) * (point.lng - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
