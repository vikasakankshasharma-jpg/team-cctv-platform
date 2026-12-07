/**
 * @file secure-easy/lib/vendor/pid-matcher.ts
 * @description Single Source of Truth for Vendor Product Identity.
 * Rule: When a vendor item carries its own Vendor Product ID (PID), matching MUST use
 * that Vendor PID exclusively—never falling back to internal_sku or title.
 */

export interface VendorCatalogMatchInput {
  vendorPid?: string | null;
  rawTitle?: string | null;
  internalSku?: string | null;
}

export interface CatalogIndexMaps<T> {
  byVendorPid: Map<string, T>;
  byInternalSku?: Map<string, T>;
  byTitle?: Map<string, T>;
}

export function normalizeVendorPid(pid?: string | null): string {
  return String(pid || "").trim().toUpperCase();
}

/**
 * Builds strict lookup maps for a catalog collection.
 * `byVendorPid` indexes ONLY explicit vendor product IDs (`vendor_product_id`, `vendor_pid`, `mega_pid`).
 */
export function buildCatalogIndexMaps<T extends Record<string, any>>(items: T[]): CatalogIndexMaps<T> {
  const byVendorPid = new Map<string, T>();
  const byInternalSku = new Map<string, T>();
  const byTitle = new Map<string, T>();

  for (const item of items) {
    const pids = [item.vendor_product_id, item.vendor_pid, item.mega_pid];
    for (const rawPid of pids) {
      const pid = normalizeVendorPid(rawPid);
      if (pid && !byVendorPid.has(pid)) {
        byVendorPid.set(pid, item);
      }
    }

    const sku = normalizeVendorPid(item.internal_sku);
    if (sku && !byInternalSku.has(sku)) {
      byInternalSku.set(sku, item);
    }

    const titleKey = String(item.display_name || item.title || "").trim().toLowerCase();
    if (titleKey && !byTitle.has(titleKey)) {
      byTitle.set(titleKey, item);
    }
  }

  return { byVendorPid, byInternalSku, byTitle };
}

/**
 * Resolves an existing catalog product using Vendor-PID-Only truth:
 * - If `vendorPid` is present: matches ONLY `byVendorPid` (returns undefined if absent).
 * - If `vendorPid` is absent: optionally falls back to `byInternalSku` or `byTitle`.
 */
export function matchCatalogProductByVendorTruth<T>(
  input: VendorCatalogMatchInput,
  maps: CatalogIndexMaps<T>
): { matched: T | undefined; matchedBy: "vendor_pid" | "internal_sku" | "title" | "none" } {
  const pid = normalizeVendorPid(input.vendorPid);
  if (pid) {
    const exact = maps.byVendorPid.get(pid);
    return exact
      ? { matched: exact, matchedBy: "vendor_pid" }
      : { matched: undefined, matchedBy: "none" };
  }

  const sku = normalizeVendorPid(input.internalSku);
  if (sku && maps.byInternalSku) {
    const bySku = maps.byInternalSku.get(sku);
    if (bySku) return { matched: bySku, matchedBy: "internal_sku" };
  }

  const titleKey = String(input.rawTitle || "").trim().toLowerCase();
  if (titleKey && maps.byTitle) {
    const byTitle = maps.byTitle.get(titleKey);
    if (byTitle) return { matched: byTitle, matchedBy: "title" };
  }

  return { matched: undefined, matchedBy: "none" };
}

const GENERIC_SPEC_TOKENS = new Set([
  "2MP", "3MP", "4MP", "5MP", "8MP", "4K", "1080P", "720P",
  "4CH", "8CH", "16CH", "32CH", "1TB", "2TB", "4TB", "6TB", "8TB", "10TB",
  "64GB", "128GB", "256GB", "500GB", "3.6MM", "2.8MM", "12V", "24V",
  "IP67", "IP66", "CAT6", "3+1", "WIFI", "WI-FI", "4G-SIM", "HD-DVR", "NVR-POE",
]);

/**
 * Extracts a manufacturer model code from a product title (e.g. "(5MP-STAR-B01)", "(TA41L3C-D-LQ2)", "DS-2CE16D0T-ITPFS").
 * Used ONLY to suggest possible multi-vendor links for explicit Admin approval.
 */
export function extractModelCode(title?: string | null): string {
  const raw = String(title || "").trim();
  if (!raw) return "";

  // 1. Check parenthesized tokens first (common in Indian distributor titles)
  const parenMatches = Array.from(raw.matchAll(/\(([A-Za-z0-9][A-Za-z0-9\-/_.]{3,})\)/g));
  for (let i = parenMatches.length - 1; i >= 0; i--) {
    const tok = parenMatches[i][1].trim().toUpperCase();
    if (!GENERIC_SPEC_TOKENS.has(tok) && /[A-Z]/.test(tok) && /[0-9]/.test(tok)) {
      return tok;
    }
  }

  // 2. Fallback: hyphenated alphanumeric model token in title body
  const hyphenMatches = Array.from(raw.matchAll(/\b([A-Za-z]{1,6}-[A-Za-z0-9-]{3,})\b/g));
  for (const m of hyphenMatches) {
    const tok = m[1].toUpperCase();
    if (!GENERIC_SPEC_TOKENS.has(tok) && /[0-9]/.test(tok)) {
      return tok;
    }
  }

  return "";
}

/**
 * Vendor-scoped exact matching for multi-vendor procurement:
 * - Matches `vendor_offers[vendorId].vendor_pid` first.
 * - Falls back to legacy `vendor_product_id` ONLY when the product belongs to that same vendor (or has no vendor_id yet).
 * - Never matches across different vendors by PID alone.
 */
export function matchCatalogProductByVendorScope<T extends Record<string, any>>(
  input: { vendorId?: string | null; vendorPid?: string | null; rawTitle?: string | null; internalSku?: string | null },
  items: T[]
): { matched: T | undefined; matchedBy: "vendor_offer_pid" | "legacy_vendor_pid" | "internal_sku" | "title" | "none" } {
  const vendorId = String(input.vendorId || "").trim();
  const pid = normalizeVendorPid(input.vendorPid);

  if (pid) {
    if (vendorId) {
      for (const item of items) {
        const offerPid = normalizeVendorPid(item.vendor_offers?.[vendorId]?.vendor_pid);
        if (offerPid && offerPid === pid) {
          return { matched: item, matchedBy: "vendor_offer_pid" };
        }
      }
      for (const item of items) {
        const itemVendorId = String(item.vendor_id || "").trim();
        const legacyPid = normalizeVendorPid(item.vendor_product_id || item.vendor_pid || item.mega_pid);
        if (legacyPid && legacyPid === pid && (!itemVendorId || itemVendorId === vendorId)) {
          return { matched: item, matchedBy: "legacy_vendor_pid" };
        }
      }
      return { matched: undefined, matchedBy: "none" };
    }

    // Legacy single-vendor fallback when no vendorId provided
    const maps = buildCatalogIndexMaps(items);
    const res = matchCatalogProductByVendorTruth({ vendorPid: pid }, maps);
    return {
      matched: res.matched,
      matchedBy: res.matchedBy === "vendor_pid" ? "legacy_vendor_pid" : "none",
    };
  }

  const maps = buildCatalogIndexMaps(items);
  const res = matchCatalogProductByVendorTruth({ rawTitle: input.rawTitle, internalSku: input.internalSku }, maps);
  return {
    matched: res.matched,
    matchedBy: res.matchedBy === "vendor_pid" ? "legacy_vendor_pid" : res.matchedBy,
  };
}

/**
 * Finds a candidate existing Product Master item sharing the same Model Code for first-time Admin link approval.
 */
export function findSuggestedProductMatchByModel<T extends Record<string, any>>(
  rawTitle: string,
  catalogItems: T[]
): { product: T; modelCode: string; reason: string } | null {
  const incomingModel = extractModelCode(rawTitle);
  if (!incomingModel) return null;

  for (const item of catalogItems) {
    const existingModel =
      normalizeVendorPid(item.model_code) ||
      extractModelCode(item.display_name || item.technical_name || item.title);
    if (existingModel && existingModel === incomingModel) {
      return {
        product: item,
        modelCode: incomingModel,
        reason: `Model Match: ${incomingModel}`,
      };
    }
  }
  return null;
}

/**
 * Selects the active supplier offer for a multi-vendor product:
 * - `manual_pinned`: uses `pinnedVendorId` offer if present.
 * - `auto_lowest_in_stock`: selects the cheapest `base_cost` among in-stock offers (or cheapest overall if all are out of stock).
 */
export function resolveActiveSupplierOffer<T extends { vendor_id: string; vendor_pid?: string; vendor_url?: string; base_cost: number; unit_price: number; in_stock: boolean }>(
  offers: Record<string, T> | undefined,
  mode: "auto_lowest_in_stock" | "manual_pinned" = "auto_lowest_in_stock",
  pinnedVendorId?: string | null
): T | null {
  if (!offers) return null;
  const list = Object.values(offers).filter((o) => o && (o.base_cost > 0 || o.unit_price > 0));
  if (list.length === 0) return null;

  if (mode === "manual_pinned" && pinnedVendorId && offers[pinnedVendorId]) {
    return offers[pinnedVendorId];
  }

  const inStock = list.filter((o) => o.in_stock !== false);
  const pool = inStock.length > 0 ? inStock : list;
  return pool.slice().sort((a, b) => a.base_cost - b.base_cost || a.unit_price - b.unit_price)[0];
}

const MCW_ALIASES = new Set([
  "default_mcw",
  "mcw",
  "mega-jaipur",
  "megajaipur",
  "mega_jaipur",
  "megacompuworld",
  "mega_compu_world",
  "mega-compu-world",
  "mega compu world",
]);

/**
 * Normalizes any vendor ID / alias / vendor name into a single canonical supplier key
 * so legacy IDs (e.g. `default_mcw`, `mega-jaipur`) and display names never create
 * duplicate filter options for the same supplier.
 */
export function getCanonicalSupplierKey(vendorId?: string | null, vendorName?: string | null): string {
  const rawId = String(vendorId || "").trim().toLowerCase();
  const rawName = String(vendorName || "").trim().toLowerCase();
  const compactId = rawId.replace(/[^a-z0-9]+/g, "");
  const compactName = rawName.replace(/[^a-z0-9]+/g, "");

  if (
    MCW_ALIASES.has(rawId) ||
    MCW_ALIASES.has(rawName) ||
    compactId === "mcw" ||
    compactId === "defaultmcw" ||
    compactId === "megajaipur" ||
    compactId === "megacompuworld" ||
    compactName === "megacompuworld" ||
    compactName === "megajaipur"
  ) {
    return "mega_compu_world";
  }

  if (rawName) {
    return rawName.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || rawId;
  }
  return rawId.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function getCanonicalSupplierLabel(vendorId?: string | null, vendorName?: string | null): string {
  const key = getCanonicalSupplierKey(vendorId, vendorName);
  if (key === "mega_compu_world") return "Mega Compu World";
  if (vendorName && vendorName.trim() && vendorName.trim() !== vendorId) return vendorName.trim();
  return String(vendorId || key).trim();
}
