/**
 * @file lib/geo/types.ts
 * @description Canonical Geolocation & Scheduling Contract (v2) — portable across
 * TEAM CCTV and sister applications (e.g. DoDo).
 *
 * Zero framework or Firebase imports so this file can be reused verbatim anywhere.
 */

export type CoordSource =
  | "gps_gate"
  | "whatsapp_pin"
  | "hub_landmark"
  | "polygon_centroid"
  | "auto_sensed"
  | "postal_fallback";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface CanonicalLocation {
  pincode: string;
  sub_office?: string;
  hub_id?: string;
  locality?: string;
  tehsil: string;
  district: string;
  state: string;
  lat: number;
  lng: number;
  coord_source: CoordSource;
  map_url: string;
  served: boolean;
  eta_bucket?: "24-48h" | "waitlist";
}

export type ScheduleSlot = "morning" | "afternoon" | "evening";

export interface CanonicalSchedule {
  scheduled_date: string; // YYYY-MM-DD in Asia/Kolkata (IST)
  time_slot: ScheduleSlot;
  route_order: number;
}

export function buildGoogleNavUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function buildGooglePinUrl(lat: number, lng: number): string {
  return `https://maps.google.com/?q=${lat},${lng}`;
}

/**
 * Normalizes any legacy lead/quote/address record into a safe CanonicalLocation.
 */
export function extractCanonicalCoords(record: any): GeoPoint | null {
  if (!record) return null;
  if (typeof record.location?.lat === "number" && typeof record.location?.lng === "number") {
    return { lat: record.location.lat, lng: record.location.lng };
  }
  const candidates = [
    record.shipping_address?.coordinates,
    record.address?.coordinates,
    record.billing_details?.coordinates,
    record.coordinates,
  ];
  for (const c of candidates) {
    if (c && typeof c.lat === "number" && typeof c.lng === "number" && !Number.isNaN(c.lat) && !Number.isNaN(c.lng)) {
      return { lat: c.lat, lng: c.lng };
    }
  }
  return null;
}

export function extractCanonicalPincode(record: any): string {
  if (!record) return "";
  const raw =
    record.location?.pincode ||
    record.shipping_address?.pincode ||
    record.address?.pincode ||
    record.billing_details?.pincode ||
    record.detected_pincode ||
    record.lead_pincode ||
    record.pincode ||
    "";
  const digits = String(raw).replace(/\D/g, "");
  return digits.length === 6 ? digits : "";
}

export function isValidJaipurCoords(lat: number, lng: number): boolean {
  return lat >= 26.5 && lat <= 27.5 && lng >= 75.4 && lng <= 76.2;
}

export function isValidIndiaCoords(lat: number, lng: number): boolean {
  return lat >= 6.0 && lat <= 37.5 && lng >= 68.0 && lng <= 97.5;
}
