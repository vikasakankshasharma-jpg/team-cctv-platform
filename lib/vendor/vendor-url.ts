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
  vendor_domain?: string | null;
  website_domain?: string | null;
}

/**
 * Returns true if the product has a valid direct vendor product URL saved.
 */
export function isDirectVendorProductUrl(product: VendorUrlCandidate): boolean {
  return Boolean(normalizeVendorUrl(product.vendor_product_url));
}

/**
 * Builds a cache-busted live price check URL for the product's active vendor:
 * 1. Uses saved `vendor_product_url` if valid.
 * 2. Otherwise falls back to `https://<vendor_domain>/search?q=<PID>` (defaulting to megajaipur.com).
 * 3. Appends `_cb=<timestamp>` so CDN/browser caches never serve stale prices.
 * Returns `null` if neither a direct URL nor a Vendor PID is present.
 */
export function buildVendorLiveCheckUrl(
  product: VendorUrlCandidate,
  cacheBuster?: number
): string | null {
  const direct = normalizeVendorUrl(product.vendor_product_url);
  const pid = String(product.vendor_product_id || product.vendor_pid || "").trim();
  const rawDomain = String(product.vendor_domain || product.website_domain || "").trim();
  const cleanDomain = rawDomain.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  const searchBase = cleanDomain ? `https://${cleanDomain}/search` : MEGA_SEARCH_BASE;

  let target: string | null = null;
  if (direct) {
    target = direct;
  } else if (pid) {
    target = `${searchBase}?q=${encodeURIComponent(pid)}`;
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

export type PriceSourceMode = "retail_public" | "dealer_b2b";
export type SourceGstMode = "pre_gst" | "gst_paid";
export type SourcePriceRole = "customer_selling" | "purchase_cost";

export interface ResolvedVendorSyncPrices {
  raw_vendor_price: number;
  pre_gst_source: number;
  unit_price: number;
  customer_gst_paid: number;
  base_cost: number;
}

/**
 * Converts an incoming vendor price into canonical Pre-GST `unit_price` and `base_cost`
 * based on the configured `sourceGstMode` (Pre-GST vs GST-Paid) and `sourcePriceRole`
 * (Customer Selling Price vs Our Purchase Cost).
 */
export function resolveVendorSyncPricing(params: {
  rawPrice: number;
  gstRate?: number;
  marginPercent?: number;
  sourceGstMode?: SourceGstMode;
  sourcePriceRole?: SourcePriceRole;
}): ResolvedVendorSyncPrices {
  const rawPrice = Number(params.rawPrice || 0);
  const gstRate = params.gstRate !== undefined ? Number(params.gstRate) : 18;
  const marginPercent = params.marginPercent !== undefined ? Number(params.marginPercent) : 20;
  const sourceGstMode: SourceGstMode = params.sourceGstMode === "gst_paid" ? "gst_paid" : "pre_gst";
  const sourcePriceRole: SourcePriceRole = params.sourcePriceRole === "purchase_cost" ? "purchase_cost" : "customer_selling";

  const gstFactor = 1 + gstRate / 100;
  const marginFactor = 1 + marginPercent / 100;

  const preGstSource = sourceGstMode === "gst_paid"
    ? Math.round(rawPrice / gstFactor)
    : Math.round(rawPrice);

  let unit_price = preGstSource;
  let base_cost = Math.round(preGstSource / marginFactor);

  if (sourcePriceRole === "purchase_cost") {
    base_cost = preGstSource;
    unit_price = Math.round(preGstSource * marginFactor);
  }

  const customer_gst_paid = Math.round(unit_price * gstFactor);

  return {
    raw_vendor_price: rawPrice,
    pre_gst_source: preGstSource,
    unit_price,
    customer_gst_paid,
    base_cost,
  };
}

export type MissingVendorProductAction =
  | "skip_inactive"
  | "skip_unlinked"
  | "skip_locked"
  | "keep_in_stock"
  | "increment_streak"
  | "deactivate_zero_stock";

/**
 * Evaluates whether an active product missing from a full vendor crawl should be
 * kept active (because we have stock in hand) or deactivated (after 2 consecutive
 * missing full crawls with 0 stock in hand).
 */
export function evaluateMissingVendorProduct(params: {
  hasVendorPid: boolean;
  isActive: boolean;
  isDeleted?: boolean;
  includeInAutoSync?: boolean;
  stockQuantity?: number;
  warehouseAvailableQty?: number;
  warehouseReservedQty?: number;
  currentMissingStreak?: number;
}): {
  action: MissingVendorProductAction;
  stockInHand: number;
  nextStreak: number;
} {
  if (!params.isActive || params.isDeleted) {
    return { action: "skip_inactive", stockInHand: 0, nextStreak: Number(params.currentMissingStreak || 0) };
  }
  if (!params.hasVendorPid) {
    return { action: "skip_unlinked", stockInHand: 0, nextStreak: Number(params.currentMissingStreak || 0) };
  }
  if (params.includeInAutoSync === false) {
    return { action: "skip_locked", stockInHand: 0, nextStreak: Number(params.currentMissingStreak || 0) };
  }

  const warehouseNet = Math.max(
    0,
    Number(params.warehouseAvailableQty || 0) - Number(params.warehouseReservedQty || 0)
  );
  const stockInHand = Math.max(Number(params.stockQuantity || 0), warehouseNet);
  if (stockInHand > 0) {
    return { action: "keep_in_stock", stockInHand, nextStreak: 0 };
  }

  const nextStreak = Number(params.currentMissingStreak || 0) + 1;
  return {
    action: nextStreak >= 2 ? "deactivate_zero_stock" : "increment_streak",
    stockInHand: 0,
    nextStreak,
  };
}

/**
 * Checks whether a catalog product actually belongs to the vendor currently being synced.
 * Prevents syncing Vendor B from falsely marking Vendor A's products as "Vendor Missing".
 */
export function isProductLinkedToSyncVendor(
  prod: {
    vendor_id?: string | null;
    active_supplier_vendor_id?: string | null;
    vendor_offers?: Record<string, any> | null;
  },
  syncVendorKey: string
): boolean {
  const key = String(syncVendorKey || "default_mcw").trim() || "default_mcw";
  if (prod.vendor_offers && Object.prototype.hasOwnProperty.call(prod.vendor_offers, key)) {
    return true;
  }
  if (prod.active_supplier_vendor_id && String(prod.active_supplier_vendor_id).trim() === key) {
    return true;
  }
  if (prod.vendor_id && String(prod.vendor_id).trim() === key) {
    return true;
  }
  const hasAnyOffers = Boolean(prod.vendor_offers && Object.keys(prod.vendor_offers).length > 0);
  if (!prod.vendor_id && !prod.active_supplier_vendor_id && !hasAnyOffers && key === "default_mcw") {
    return true;
  }
  return false;
}

/**
 * Strict gate before running missing-from-vendor auto-deactivation:
 * 1. Only allowed on verified `live_browser` crawls.
 * 2. Requires explicit `explicitFullCrawl === true` (never inferred from item count when false/unset).
 * 3. Aborts if the browser crawl reported network/fetch failures (`crawlHadFailures`).
 * 4. Enforces minimum coverage (>= 40% of active linked products for this vendor, min 25 items)
 *    so a partial/aborted category crawl can never deactivate the rest of the catalog.
 */
export function shouldRunMissingVendorDeactivation(params: {
  feedSource: "live_browser" | "static_snapshot";
  explicitFullCrawl?: boolean;
  autoDeactivateEnabled: boolean;
  crawlHadFailures?: boolean;
  vendorProductsCount: number;
  vendorLinkedActiveCount: number;
}): { allowed: boolean; reason: string } {
  if (params.feedSource !== "live_browser") {
    return { allowed: false, reason: "non_live_feed" };
  }
  if (!params.autoDeactivateEnabled) {
    return { allowed: false, reason: "setting_disabled" };
  }
  if (params.explicitFullCrawl !== true) {
    return { allowed: false, reason: "not_explicit_full_crawl" };
  }
  if (params.crawlHadFailures === true) {
    return { allowed: false, reason: "crawl_had_failures" };
  }
  const minRequired =
    params.vendorLinkedActiveCount > 0
      ? Math.max(25, Math.floor(params.vendorLinkedActiveCount * 0.4))
      : 25;
  if (params.vendorProductsCount < minRequired) {
    return {
      allowed: false,
      reason: `insufficient_coverage_${params.vendorProductsCount}_of_${minRequired}`,
    };
  }
  return { allowed: true, reason: "verified_full_crawl" };
}
