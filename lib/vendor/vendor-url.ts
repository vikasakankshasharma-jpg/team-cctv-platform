/**
 * @file secure-easy/lib/vendor/vendor-url.ts
 * @description Helpers for building cache-busted, real-time Vendor (MegaCompuWorld)
 * product monitoring URLs while keeping Vendor PID as the primary identity key.
 */

const MEGA_SEARCH_BASE = "https://megajaipur.com/search";

/**
 * Normalizes and validates an external HTTP(S) vendor product URL.
 * Returns `undefined` for empty or invalid URLs.
 */
export function normalizeVendorUrl(rawUrl?: string | null): string | undefined {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export interface VendorUrlCandidate {
  vendor_product_url?: string | null;
  vendor_product_id?: string | null;
  vendor_pid?: string | null;
}

/**
 * Returns true if the product has a valid direct vendor product URL saved.
 */
export function isDirectVendorProductUrl(product: VendorUrlCandidate): boolean {
  return Boolean(normalizeVendorUrl(product.vendor_product_url));
}

/**
 * Builds a cache-busted live price check URL for MegaCompuWorld:
 * 1. Uses saved `vendor_product_url` if valid.
 * 2. Otherwise falls back to `https://megajaipur.com/search?q=<PID>`.
 * 3. Appends `_cb=<timestamp>` so CDN/browser caches never serve stale prices.
 * Returns `null` if neither a direct URL nor a Vendor PID is present.
 */
export function buildVendorLiveCheckUrl(
  product: VendorUrlCandidate,
  cacheBuster?: number
): string | null {
  const direct = normalizeVendorUrl(product.vendor_product_url);
  const pid = String(product.vendor_product_id || product.vendor_pid || "").trim();

  let target: string | null = null;
  if (direct) {
    target = direct;
  } else if (pid) {
    target = `${MEGA_SEARCH_BASE}?q=${encodeURIComponent(pid)}`;
  }

  if (!target) return null;

  try {
    const url = new URL(target);
    url.searchParams.set("_cb", String(cacheBuster ?? Date.now()));
    return url.toString();
  } catch {
    return target;
  }
}
