/**
 * @file lib/geo/regional-pincodes.ts
 * @description Server-only zero-cost static pincode directory for Rajasthan, Delhi, and Haryana (1,416 pincodes).
 * Uses official India Post + OpenStreetMap open datasets to provide instant <1ms resolution
 * without Google Maps API calls or extra Firestore cache writes.
 */

import regionalData from "@/data/rj-dl-hr-pincodes.generated.json";

export interface RegionalPincodeOffice {
  n: string;
  t: string;
  dv?: 1;
}

export interface RegionalPincodeEntry {
  s: string; // State
  d: string; // District
  b: string; // Block / Division
  lat?: number;
  lng?: number;
  o: RegionalPincodeOffice[];
}

const PINCODE_MAP = regionalData as Record<string, RegionalPincodeEntry>;

export function getRegionalPincodeEntry(pin: string): RegionalPincodeEntry | null {
  const clean = String(pin || "").trim();
  if (!/^\d{6}$/.test(clean)) return null;
  return PINCODE_MAP[clean] || null;
}
