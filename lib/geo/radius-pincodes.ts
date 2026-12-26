/**
 * @file lib/geo/radius-pincodes.ts
 * @description Zero-cost all-India (19,312 PINs) radius-to-PIN matching helper.
 * Consumes lazy-loaded static CDN index `/data/pincode-boundaries/centroids.json`
 * and optional shard polygons (`/data/pincode-boundaries/{prefix}.json`) with
 * zero Firestore reads and zero paid Google API calls.
 */

import { calculateHaversineKm, ROAD_DETOUR_FACTOR, type LatLng } from "../routing/optimizer";
import { calculateTravelSurcharge } from "./field-dispatch";

/** Compact tuple stored in /data/pincode-boundaries/centroids.json */
export type CentroidRow = [
  pincode: string,
  lat: number,
  lng: number,
  office: string,
  district: string,
  state: string
];

export type PinRingZone = "free" | "extended" | "outside";

export interface RadiusPinMatch {
  pincode: string;
  lat: number;
  lng: number;
  office: string;
  district: string;
  state: string;
  air_km: number;
  road_km: number;
  zone: PinRingZone;
  surcharge: number;
  ring_overlap: "centroid" | "border";
}

export interface PinZoneStatus {
  pincode: string;
  zone: PinRingZone;
  air_km: number;
  road_km: number;
  surcharge: number;
  office?: string;
  district?: string;
  state?: string;
}

export interface ShardBoundaryEntry {
  o?: string;
  d?: string;
  c?: string;
  lat?: number;
  lng?: number;
  m?: boolean | number;
  p?: [number, number][] | [number, number][][];
}

export interface RadiusQueryOptions {
  center: LatLng;
  freeRoadKm: number;
  maxAirKm: number;
  travelRatePerKm?: number;
}

/**
 * Classifies a PIN against the member's 2-ring territory using the exact same math
 * as field-dispatch.ts (`evaluateGeoMatch` & `calculateTravelSurcharge`).
 */
export function classifyDistanceToRing(
  airKm: number,
  freeRoadKm: number,
  maxAirKm: number,
  travelRatePerKm: number = 10
): { road_km: number; zone: PinRingZone; surcharge: number } {
  const cleanAir = Math.max(0, Number(airKm.toFixed(1)));
  const roadKm = Math.max(0, Number((airKm * ROAD_DETOUR_FACTOR).toFixed(1)));
  const travel = calculateTravelSurcharge(roadKm, {
    free_radius_km: freeRoadKm,
    travel_rate_per_km: travelRatePerKm,
  });

  if (roadKm <= freeRoadKm) {
    return { road_km: roadKm, zone: "free", surcharge: 0 };
  }
  if (cleanAir <= maxAirKm || airKm <= maxAirKm) {
    return { road_km: roadKm, zone: "extended", surcharge: travel.customer_travel_surcharge };
  }
  return { road_km: roadKm, zone: "outside", surcharge: travel.customer_travel_surcharge };
}

/**
 * Normalizes a shard polygon entry (`p`) into GeoJSON-style rings `[lat, lng][][]`.
 */
export function normalizeShardRings(entry?: ShardBoundaryEntry | null): [number, number][][] {
  if (!entry || !Array.isArray(entry.p) || entry.p.length === 0) return [];
  const first = entry.p[0];
  if (Array.isArray(first) && Array.isArray(first[0])) {
    return (entry.p as [number, number][][]).filter((r) => Array.isArray(r) && r.length >= 3);
  }
  const ring = entry.p as [number, number][];
  return ring.length >= 3 ? [ring] : [];
}

/**
 * Computes minimum haversine air distance from `center` to any vertex of the polygon rings.
 * Used as a lightweight border-overlap signal for large suburban/rural PIN polygons.
 */
export function nearestVertexDistanceKm(center: LatLng, rings: [number, number][][]): number | null {
  let minKm: number | null = null;
  for (const ring of rings) {
    const step = ring.length > 60 ? 3 : 1;
    for (let i = 0; i < ring.length; i += step) {
      const pt = ring[i];
      if (!pt || pt.length < 2) continue;
      const d = calculateHaversineKm(center, { lat: pt[0], lng: pt[1] });
      if (minKm === null || d < minKm) minKm = d;
    }
  }
  return minKm;
}

/**
 * Finds all PINs inside the outer coverage ring (and categorizes them into free/extended),
 * sorted closest-first. Uses a fast lat/lng bounding box prefilter so 19,312 rows finish in < 3 ms.
 */
export function findPincodesInRadius(
  rows: CentroidRow[],
  options: RadiusQueryOptions
): RadiusPinMatch[] {
  const { center, freeRoadKm, maxAirKm, travelRatePerKm = 10 } = options;
  if (!center || !Number.isFinite(center.lat) || !Number.isFinite(center.lng) || maxAirKm <= 0) {
    return [];
  }

  const effectiveMaxKm = Math.max(maxAirKm, freeRoadKm / ROAD_DETOUR_FACTOR);
  // Bounding box with generous 1.15× margin for meridian curvature
  const latDelta = (effectiveMaxKm * 1.15) / 111.0;
  const cosLat = Math.max(0.2, Math.cos((center.lat * Math.PI) / 180));
  const lngDelta = (effectiveMaxKm * 1.15) / (111.0 * cosLat);

  const minLat = center.lat - latDelta;
  const maxLat = center.lat + latDelta;
  const minLng = center.lng - lngDelta;
  const maxLng = center.lng + lngDelta;

  const matches: RadiusPinMatch[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const lat = row[1];
    const lng = row[2];
    if (lat < minLat || lat > maxLat || lng < minLng || lng > maxLng) continue;

    const airKm = calculateHaversineKm(center, { lat, lng });
    if (airKm > effectiveMaxKm) continue;

    const classified = classifyDistanceToRing(airKm, freeRoadKm, effectiveMaxKm, travelRatePerKm);
    if (classified.zone === "outside") continue;

    matches.push({
      pincode: row[0],
      lat,
      lng,
      office: row[3] || "",
      district: row[4] || "",
      state: row[5] || "",
      air_km: Number(airKm.toFixed(1)),
      road_km: classified.road_km,
      zone: classified.zone,
      surcharge: classified.surcharge,
      ring_overlap: "centroid",
    });
  }

  matches.sort((a, b) => a.air_km - b.air_km);
  return matches;
}

/**
 * Evaluates an arbitrary list of assigned PINCODEs against the member's 2-ring territory
 * so Admin immediately sees Free / Extended / Outside Ring warnings on every chip.
 */
export function evaluateAssignedPinsAgainstRings(
  assignedPincodes: string[],
  rows: CentroidRow[],
  options: RadiusQueryOptions
): Record<string, PinZoneStatus> {
  const result: Record<string, PinZoneStatus> = {};
  if (!assignedPincodes.length || !rows.length) return result;

  const needed = new Set(assignedPincodes.map((p) => String(p).replace(/\D/g, "")).filter((p) => p.length === 6));
  if (needed.size === 0) return result;

  const effectiveMaxKm = Math.max(options.maxAirKm, options.freeRoadKm / ROAD_DETOUR_FACTOR);

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const pin = row[0];
    if (!needed.has(pin)) continue;

    const airKm = calculateHaversineKm(options.center, { lat: row[1], lng: row[2] });
    const classified = classifyDistanceToRing(
      airKm,
      options.freeRoadKm,
      effectiveMaxKm,
      options.travelRatePerKm ?? 10
    );

    result[pin] = {
      pincode: pin,
      zone: classified.zone,
      air_km: Number(airKm.toFixed(1)),
      road_km: classified.road_km,
      surcharge: classified.surcharge,
      office: row[3] || undefined,
      district: row[4] || undefined,
      state: row[5] || undefined,
    };
  }

  return result;
}

/**
 * Collects unique 3-digit shard prefixes for a list of PINs (capped safely for smooth map rendering).
 */
export function collectShardPrefixes(pincodes: string[], maxPrefixes: number = 6): string[] {
  const counts = new Map<string, number>();
  for (const raw of pincodes) {
    const pref = String(raw || "").replace(/\D/g, "").slice(0, 3);
    if (pref.length === 3) {
      counts.set(pref, (counts.get(pref) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxPrefixes)
    .map(([pref]) => pref);
}

let cachedCentroidsPromise: Promise<CentroidRow[]> | null = null;
const shardJsonCache = new Map<string, Promise<Record<string, ShardBoundaryEntry>>>();

/**
 * Lazily loads `/data/pincode-boundaries/centroids.json` once per browser session.
 */
export function loadAllIndiaCentroids(): Promise<CentroidRow[]> {
  if (typeof window === "undefined") return Promise.resolve([]);
  if (!cachedCentroidsPromise) {
    cachedCentroidsPromise = fetch("/data/pincode-boundaries/centroids.json")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => (Array.isArray(data) ? (data as CentroidRow[]) : []))
      .catch(() => {
        cachedCentroidsPromise = null;
        return [];
      });
  }
  return cachedCentroidsPromise;
}

/**
 * Lazily fetches a single 3-digit shard (`/data/pincode-boundaries/{prefix}.json`) with caching.
 */
export function loadBoundaryShard(prefix: string): Promise<Record<string, ShardBoundaryEntry>> {
  if (typeof window === "undefined" || !/^\d{3}$/.test(prefix)) return Promise.resolve({});
  const existing = shardJsonCache.get(prefix);
  if (existing) return existing;
  const p = fetch(`/data/pincode-boundaries/${prefix}.json`)
    .then((res) => (res.ok ? res.json() : {}))
    .catch(() => {
      shardJsonCache.delete(prefix);
      return {};
    });
  shardJsonCache.set(prefix, p);
  return p;
}
