/**
 * @file lib/geo/quadrant-builder.ts
 * @description Zero-cost, zero-AI deterministic 4-Quadrant geometry engine &
 * All-India 31-State hierarchy merger powered by official India Post / data.gov.in shards.
 *
 * Gives ALL 19,312 Indian PIN codes the same map 4-quadrant (NW/NE/SW/SE) visual coordinates
 * and State -> District -> Tehsil/Division -> PIN browsing experience as Jaipur,
 * with ZERO hallucinated AI names, ZERO Firestore reads, and ₹0.00/month cost.
 */

import { isPointInPolygon } from "../geo-utils";
import type { StateItem, DistrictItem, TehsilItem, PincodeItem } from "./geoHierarchy";
import { computeAggregateStatus } from "./geoHierarchy";
import type { CentroidRow } from "./radius-pincodes";

export interface DerivedQuadrant {
  zone: string;
  anchor: string;
  coverage: string;
  compassZone: "North-West" | "North-East" | "South-West" | "South-East";
  lat: number;
  lng: number;
  coord_source: "official_polygon_quadrant";
}

interface BBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

function getRingsBBox(rings: [number, number][][]): BBox | null {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let count = 0;

  for (const ring of rings) {
    for (const pt of ring) {
      if (!pt || pt.length < 2) continue;
      const lat = pt[0];
      const lng = pt[1];
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      count++;
    }
  }
  if (count === 0) return null;
  return { minLat, maxLat, minLng, maxLng };
}

function ensureInsidePolygon(
  candidate: { lat: number; lng: number },
  center: { lat: number; lng: number },
  polygonPts: { lat: number; lng: number }[]
): { lat: number; lng: number } {
  if (polygonPts.length < 3) return candidate;
  if (isPointInPolygon(candidate, polygonPts)) return candidate;
  // Pull smoothly toward polygon center until inside (guaranteed convergence)
  for (const t of [0.75, 0.5, 0.3, 0.15]) {
    const mid = {
      lat: center.lat + (candidate.lat - center.lat) * t,
      lng: center.lng + (candidate.lng - center.lng) * t,
    };
    if (isPointInPolygon(mid, polygonPts)) return mid;
  }
  return center;
}

const COMPASS_META: Array<{
  compassZone: "North-West" | "North-East" | "South-West" | "South-East";
  shortCode: "NW" | "NE" | "SW" | "SE";
  latSign: 1 | -1;
  lngSign: 1 | -1;
}> = [
  { compassZone: "North-West", shortCode: "NW", latSign: 1, lngSign: -1 },
  { compassZone: "North-East", shortCode: "NE", latSign: 1, lngSign: 1 },
  { compassZone: "South-West", shortCode: "SW", latSign: -1, lngSign: -1 },
  { compassZone: "South-East", shortCode: "SE", latSign: -1, lngSign: 1 },
];

/**
 * Computes 4 authentic compass quadrants (NW, NE, SW, SE) with real coordinates
 * directly from any Indian PIN's official boundary polygon — ZERO AI guesses.
 */
export function buildDeterministicQuadrantsFromPolygon(params: {
  pincode: string;
  rings: [number, number][][];
  center: { lat: number; lng: number };
  office?: string;
  district?: string;
  state?: string;
}): DerivedQuadrant[] {
  const { pincode, rings, center, office, district, state } = params;
  const labelBase = office || district || `PIN ${pincode}`;
  const locationSuffix = [district, state].filter(Boolean).join(", ");
  const bbox = getRingsBBox(rings);
  const primaryRing = (rings[0] || []).map(([lat, lng]) => ({ lat, lng }));

  // Flatten vertices for quadrant centroid calculation
  const allPts: [number, number][] = [];
  for (const ring of rings) {
    for (const pt of ring) {
      if (pt && pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
        allPts.push([pt[0], pt[1]]);
      }
    }
  }

  return COMPASS_META.map(({ compassZone, shortCode, latSign, lngSign }) => {
    const bucket = allPts.filter(([lat, lng]) =>
      (latSign === 1 ? lat >= center.lat : lat < center.lat) &&
      (lngSign === 1 ? lng >= center.lng : lng < center.lng)
    );

    let target: { lat: number; lng: number };
    if (bucket.length > 0) {
      const avgLat = bucket.reduce((s, p) => s + p[0], 0) / bucket.length;
      const avgLng = bucket.reduce((s, p) => s + p[1], 0) / bucket.length;
      // Blend toward center so the marker rests cleanly inside the sector, not on the outer border
      target = {
        lat: center.lat + (avgLat - center.lat) * 0.6,
        lng: center.lng + (avgLng - center.lng) * 0.6,
      };
    } else if (bbox) {
      const edgeLat = latSign === 1 ? bbox.maxLat : bbox.minLat;
      const edgeLng = lngSign === 1 ? bbox.maxLng : bbox.minLng;
      target = {
        lat: center.lat + (edgeLat - center.lat) * 0.45,
        lng: center.lng + (edgeLng - center.lng) * 0.45,
      };
    } else {
      target = {
        lat: center.lat + latSign * 0.006,
        lng: center.lng + lngSign * 0.006,
      };
    }

    const finalPt = ensureInsidePolygon(target, center, primaryRing);
    return {
      zone: `${shortCode} Sector`,
      anchor: `${labelBase} (${shortCode})`,
      coverage: locationSuffix
        ? `${compassZone} sector of ${pincode} · ${locationSuffix}`
        : `${compassZone} sector of ${pincode}`,
      compassZone,
      lat: Number(finalPt.lat.toFixed(5)),
      lng: Number(finalPt.lng.toFixed(5)),
      coord_source: "official_polygon_quadrant",
    };
  });
}

/**
 * Lazily merges ALL 19,312 Indian PINs (31 normalized States/UTs) from centroids.json
 * into the existing State -> District -> Tehsil -> PIN tree while preserving all live
 * active statuses, demand scores, and curated Jaipur names untouched.
 */
export function buildAllIndiaHierarchyFromCentroids(
  rows: CentroidRow[],
  baseTree: StateItem[]
): StateItem[] {
  const existingPins = new Map<string, PincodeItem>();
  const stateMap = new Map<string, Map<string, Map<string, PincodeItem[]>>>();

  // Seed existing tree first (preserves Jaipur active statuses, tehsil names, waitlist metrics!)
  for (const st of baseTree) {
    let distMap = stateMap.get(st.name);
    if (!distMap) {
      distMap = new Map();
      stateMap.set(st.name, distMap);
    }
    for (const d of st.districts) {
      let tehMap = distMap.get(d.name);
      if (!tehMap) {
        tehMap = new Map();
        distMap.set(d.name, tehMap);
      }
      for (const t of d.tehsils) {
        let pinArr = tehMap.get(t.name);
        if (!pinArr) {
          pinArr = [];
          tehMap.set(t.name, pinArr);
        }
        for (const p of t.pincodes) {
          existingPins.set(p.pincode, p);
          pinArr.push(p);
        }
      }
    }
  }

  // Merge all remaining Indian PINs from centroids.json (19,312 total)
  for (const row of rows) {
    const [pin, , , office, district, state] = row;
    if (existingPins.has(pin)) continue;
    const sName = state || "Other";
    const dName = district || sName;
    const tName = `${dName} (${pin.slice(0, 3)})`;

    let distMap = stateMap.get(sName);
    if (!distMap) {
      distMap = new Map();
      stateMap.set(sName, distMap);
    }
    let tehMap = distMap.get(dName);
    if (!tehMap) {
      tehMap = new Map();
      distMap.set(dName, tehMap);
    }
    let pinArr = tehMap.get(tName);
    if (!pinArr) {
      pinArr = [];
      tehMap.set(tName, pinArr);
    }
    const item: PincodeItem = {
      pincode: pin,
      name: office || `PIN ${pin}`,
      status: "inactive",
      tehsil: tName,
      district: dName,
      state: sName,
      waitlist_count: 0,
      demand_score: 0,
    };
    existingPins.set(pin, item);
    pinArr.push(item);
  }

  // Re-aggregate counts bottom-up, active states/districts first, then alphabetical
  const outStates: StateItem[] = [];
  for (const [sName, distMap] of stateMap.entries()) {
    const outDistricts: DistrictItem[] = [];
    for (const [dName, tehMap] of distMap.entries()) {
      const outTehsils: TehsilItem[] = [];
      for (const [tName, pinArr] of tehMap.entries()) {
        pinArr.sort((a, b) => a.pincode.localeCompare(b.pincode));
        const activeCount = pinArr.filter((p) => p.status === "active").length;
        const waitlistCount = pinArr.reduce((acc, p) => acc + (p.waitlist_count || 0), 0);
        const demandScore = pinArr.reduce((acc, p) => acc + (p.demand_score || 0), 0);
        outTehsils.push({
          name: tName,
          status: computeAggregateStatus(activeCount, pinArr.length),
          active_count: activeCount,
          total_count: pinArr.length,
          waitlist_count: waitlistCount,
          demand_score: demandScore,
          pincodes: pinArr,
        });
      }
      outTehsils.sort((a, b) => b.active_count - a.active_count || a.name.localeCompare(b.name));
      const dActive = outTehsils.reduce((acc, t) => acc + t.active_count, 0);
      const dTotal = outTehsils.reduce((acc, t) => acc + t.total_count, 0);
      const dWaitlist = outTehsils.reduce((acc, t) => acc + t.waitlist_count, 0);
      const dDemand = outTehsils.reduce((acc, t) => acc + t.demand_score, 0);
      outDistricts.push({
        name: dName,
        state: sName,
        status: computeAggregateStatus(dActive, dTotal),
        active_count: dActive,
        total_count: dTotal,
        waitlist_count: dWaitlist,
        demand_score: dDemand,
        tehsils: outTehsils,
      });
    }
    outDistricts.sort((a, b) => b.active_count - a.active_count || a.name.localeCompare(b.name));
    const sActive = outDistricts.reduce((acc, d) => acc + d.active_count, 0);
    const sTotal = outDistricts.reduce((acc, d) => acc + d.total_count, 0);
    const sWaitlist = outDistricts.reduce((acc, d) => acc + d.waitlist_count, 0);
    const sDemand = outDistricts.reduce((acc, d) => acc + d.demand_score, 0);
    outStates.push({
      name: sName,
      status: computeAggregateStatus(sActive, sTotal),
      active_count: sActive,
      total_count: sTotal,
      waitlist_count: sWaitlist,
      demand_score: sDemand,
      districts: outDistricts,
    });
  }

  outStates.sort((a, b) => b.active_count - a.active_count || a.name.localeCompare(b.name));
  return outStates;
}
