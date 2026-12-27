/**
 * @file lib/admin/alert-cache.ts
 * @description Tiny zero-cost in-process RAM micro-cache (15s TTL) for Admin alert
 * endpoints (`/api/admin/action-center` and `/api/admin/pending-cash`).
 *
 * Cuts duplicate 11-query Firestore bursts when multiple tabs or header components
 * refresh within seconds, while keeping cost at ₹0 (no Redis/external store).
 * Cleared immediately whenever an admin settles cash or approves/rejects a payment.
 */

interface CacheSlot<T> {
  payload: T;
  etag: string;
  expiresAt: number;
}

export const ADMIN_ALERT_CACHE_TTL_MS = 15_000;

let actionCenterSlot: CacheSlot<any> | null = null;
let pendingCashSlot: CacheSlot<any> | null = null;

export function getCachedActionCenter(): CacheSlot<any> | null {
  if (!actionCenterSlot) return null;
  if (Date.now() > actionCenterSlot.expiresAt) {
    actionCenterSlot = null;
    return null;
  }
  return actionCenterSlot;
}

export function setCachedActionCenter(payload: any, etag: string): void {
  actionCenterSlot = {
    payload,
    etag,
    expiresAt: Date.now() + ADMIN_ALERT_CACHE_TTL_MS,
  };
}

export function getCachedPendingCash(): CacheSlot<any> | null {
  if (!pendingCashSlot) return null;
  if (Date.now() > pendingCashSlot.expiresAt) {
    pendingCashSlot = null;
    return null;
  }
  return pendingCashSlot;
}

export function setCachedPendingCash(payload: any, etag: string): void {
  pendingCashSlot = {
    payload,
    etag,
    expiresAt: Date.now() + ADMIN_ALERT_CACHE_TTL_MS,
  };
}

export function invalidateAdminAlertCache(): void {
  actionCenterSlot = null;
  pendingCashSlot = null;
}
