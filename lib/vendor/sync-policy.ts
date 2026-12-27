/**
 * @file secure-easy/lib/vendor/sync-policy.ts
 * @description Pure helpers for 3-state per-product vendor sync policy
 * (`full` | `price_only` | `manual_lock`), manual deactivation protection,
 * and deduplicating identical supplier offer chips.
 */

export type VendorSyncMode = "full" | "price_only" | "manual_lock";

export interface SyncPolicyCandidate {
  vendor_sync_mode?: unknown;
  include_in_auto_sync?: unknown;
  manually_deactivated?: unknown;
}

export function resolveVendorSyncMode(product: SyncPolicyCandidate | null | undefined): VendorSyncMode {
  const raw = String(product?.vendor_sync_mode || "").trim().toLowerCase();
  if (raw === "full" || raw === "price_only" || raw === "manual_lock") {
    return raw;
  }
  if (product?.include_in_auto_sync === false) {
    return "manual_lock";
  }
  return "full";
}

export function shouldSyncVendorPrice(mode: VendorSyncMode): boolean {
  return mode !== "manual_lock";
}

export function shouldSyncVendorStock(
  mode: VendorSyncMode,
  manuallyDeactivated?: unknown
): boolean {
  return mode === "full" && manuallyDeactivated !== true;
}

export function getVendorSyncModeLabel(mode: VendorSyncMode): string {
  if (mode === "price_only") return "Price Only";
  if (mode === "manual_lock") return "Manual Lock";
  return "Full Sync";
}

function normalizeOfferIdentity(offer: { vendor_name?: string; vendor_pid?: string; vendor_id?: string }): string {
  const name = String(offer.vendor_name || "").trim().toLowerCase().replace(/\s+/g, " ");
  const pid = String(offer.vendor_pid || "").trim().toUpperCase();
  if (name && pid) return `${name}::${pid}`;
  return `id::${String(offer.vendor_id || "").trim().toLowerCase()}`;
}

/**
 * Returns true if `existingOffers` already contains an offer with the same
 * normalized vendor name + Vendor PID under any key (prevents duplicate
 * `default_mcw` + `mega-jaipur` chips).
 */
export function hasEquivalentVendorOffer(
  existingOffers: Record<string, any> | undefined | null,
  vendorName?: string,
  vendorPid?: string
): boolean {
  if (!existingOffers) return false;
  const targetName = String(vendorName || "").trim().toLowerCase().replace(/\s+/g, " ");
  const targetPid = String(vendorPid || "").trim().toUpperCase();
  if (!targetName || !targetPid) return false;
  return Object.values(existingOffers).some((o: any) => {
    const oName = String(o?.vendor_name || "").trim().toLowerCase().replace(/\s+/g, " ");
    const oPid = String(o?.vendor_pid || "").trim().toUpperCase();
    return oName === targetName && oPid === targetPid;
  });
}

/**
 * Deduplicates `vendor_offers` for UI display while keeping the preferred
 * active supplier entry (or the most recently synced entry) when two keys
 * refer to the exact same supplier name + PID.
 */
export function dedupeVendorOffers<
  T extends {
    vendor_id?: string;
    vendor_name?: string;
    vendor_pid?: string;
    last_synced_at?: string;
  }
>(offers: Record<string, T> | undefined | null, preferredVendorId?: string | null): T[] {
  if (!offers) return [];
  const preferred = String(preferredVendorId || "").trim();
  const byKey = new Map<string, T>();

  for (const offer of Object.values(offers)) {
    if (!offer) continue;
    const identity = normalizeOfferIdentity(offer);
    const prev = byKey.get(identity);
    if (!prev) {
      byKey.set(identity, offer);
      continue;
    }
    const curIsPreferred = Boolean(preferred && offer.vendor_id === preferred);
    const prevIsPreferred = Boolean(preferred && prev.vendor_id === preferred);
    if (curIsPreferred && !prevIsPreferred) {
      byKey.set(identity, offer);
      continue;
    }
    if (!curIsPreferred && prevIsPreferred) {
      continue;
    }
    const curMs = offer.last_synced_at ? Date.parse(offer.last_synced_at) || 0 : 0;
    const prevMs = prev.last_synced_at ? Date.parse(prev.last_synced_at) || 0 : 0;
    if (curMs > prevMs) {
      byKey.set(identity, offer);
    }
  }

  return Array.from(byKey.values());
}
