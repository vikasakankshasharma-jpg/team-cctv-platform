import {
  resolvePincodeHierarchy,
  normalizeIndianState,
  normalizeIndianDistrict,
  isStateNamePlaceholder,
} from "./pincode-resolver";

const INVALID_AREA_SLUGS = new Set([
  "",
  "unknown",
  "na",
  "n-a",
  "n/a",
  "none",
  "null",
  "undefined",
  "other",
  "-",
]);

/**
 * Rejects bogus/placeholder service_areas slugs so `service_areas/unknown`
 * can never be created or incremented again.
 */
export function isValidServiceAreaSlug(slug?: string | null): boolean {
  if (!slug || typeof slug !== "string") return false;
  const normalized = slug.trim().toLowerCase();
  if (INVALID_AREA_SLUGS.has(normalized)) return false;
  return /^[a-z0-9][a-z0-9-]*$/.test(normalized);
}

export function toServiceAreaSlug(cityName?: string | null): string {
  return String(cityName || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Resolves a safe, non-"Unknown" `{ slug, city, state }` payload for Firestore `service_areas`.
 * Falls back to `resolvePincodeHierarchy()` when a 6-digit PIN is available.
 * Returns `null` if no authentic city can be determined (callers MUST skip writing).
 */
export function resolveSafeServiceAreaDoc(input: {
  slug?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
}): { slug: string; city: string; state: string } | null {
  const cleanPin = String(input.pincode || "").replace(/\D/g, "").slice(0, 6);
  const resolved = cleanPin.length === 6 ? resolvePincodeHierarchy(cleanPin) : null;

  const rawCity = normalizeIndianDistrict(input.city || input.district);
  const isRawCitySpecific = rawCity.length > 0 && !isStateNamePlaceholder(rawCity);
  const resolvedCity =
    resolved && resolved.isRecognized && !INVALID_AREA_SLUGS.has(resolved.city.toLowerCase())
      ? resolved.city
      : "";
  const city = isRawCitySpecific
    ? rawCity
    : resolvedCity && !isStateNamePlaceholder(resolvedCity)
    ? resolvedCity
    : "";

  const rawState = normalizeIndianState(input.state);
  const isRawStateValid =
    rawState.length > 0 && !INVALID_AREA_SLUGS.has(rawState.toLowerCase());
  const state = isRawStateValid
    ? rawState
    : resolved && resolved.isRecognized && !INVALID_AREA_SLUGS.has(resolved.state.toLowerCase())
    ? normalizeIndianState(resolved.state)
    : "";

  const rawSlug = String(input.slug || "").trim().toLowerCase();
  const isSlugSpecificCity =
    isValidServiceAreaSlug(rawSlug) && !isStateNamePlaceholder(rawSlug.replace(/-/g, " "));
  const candidateSlug = isSlugSpecificCity
    ? rawSlug
    : toServiceAreaSlug(city);

  if (!isValidServiceAreaSlug(candidateSlug)) return null;

  return {
    slug: candidateSlug,
    city: city || candidateSlug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    state,
  };
}
