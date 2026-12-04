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
