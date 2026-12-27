"use client";

import { useState, useEffect, useCallback } from "react";
import { useAdminSyncListener } from "./sync-bus";
import {
  DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
  readSnapshot,
  readSnapshotSync,
  subscribeSnapshotEvents,
  writeSnapshot,
} from "@/lib/client/snapshot-cache";

export interface AdminBadgeCounts {
  sales: number;
  dispatch: number;
  support: number;
  inventory: number;
  finance: number;
  team: number;
  total: number;
}

const BADGE_CACHE_KEY = "admin:badges:counts";
const BADGE_SCHEMA_VERSION = 1;

const EMPTY_COUNTS: AdminBadgeCounts = {
  sales: 0,
  dispatch: 0,
  support: 0,
  inventory: 0,
  finance: 0,
  team: 0,
  total: 0,
};

let cachedCounts: AdminBadgeCounts | null = null;
let lastFetchAt = 0;
let inflight: Promise<AdminBadgeCounts> | null = null;

async function fetchCounts(force = false): Promise<AdminBadgeCounts> {
  const now = Date.now();
  if (!force && cachedCounts && now - lastFetchAt < 15_000) {
    return cachedCounts;
  }
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const qs = force ? "?force=1" : "";
      const [cashRes, actionRes] = await Promise.all([
        fetch(`/api/admin/pending-cash${qs}`, { cache: "no-store" }).catch(() => null),
        fetch(`/api/admin/action-center${qs}`, { cache: "no-store" }).catch(() => null),
      ]);
      const cashData = cashRes ? await cashRes.json().catch(() => ({})) : {};
      const actionData = actionRes ? await actionRes.json().catch(() => ({})) : {};

      const finance =
        (cashData?.pendingCashQuotes?.length || 0) +
        (actionData?.finance?.offline?.length || 0) +
        (actionData?.finance?.commissions?.length || 0) +
        (actionData?.finance?.pendingCash?.length || 0);
      const dispatch =
        (actionData?.operations?.stalledDispatches?.length || 0) +
        (actionData?.operations?.pendingDeliveries?.length || 0);
      const inventory = actionData?.operations?.lowStock?.length || 0;
      const sales =
        (actionData?.sales?.priceMatches?.length || 0) +
        (actionData?.sales?.staleLeads?.length || 0) +
        (actionData?.sales?.escalatedLeads?.length || 0);
      const support = 0;
      const team = 0;

      const next: AdminBadgeCounts = {
        sales,
        dispatch,
        support,
        inventory,
        finance,
        team,
        total: sales + dispatch + inventory + finance + support + team,
      };
      cachedCounts = next;
      lastFetchAt = Date.now();
      void writeSnapshot(BADGE_CACHE_KEY, next, {
        schemaVersion: BADGE_SCHEMA_VERSION,
        ttlMs: DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
      });
      return next;
    } catch {
      return cachedCounts || EMPTY_COUNTS;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

/**
 * Shared, deduplicated live queue counter hook for AdminHeader, Sidebar, and Mobile Bottom Nav.
 * Hydrates immediately from IndexedDB so badges don't flash 0 -> N on cold PWA launch,
 * then silently revalidates and updates on `emitAdminSync(...)` events.
 */
export function useAdminBadges(): AdminBadgeCounts {
  const [counts, setCounts] = useState<AdminBadgeCounts>(() => {
    if (cachedCounts) return cachedCounts;
    const hit = readSnapshotSync<AdminBadgeCounts>(BADGE_CACHE_KEY, {
      schemaVersion: BADGE_SCHEMA_VERSION,
    });
    return hit?.data ?? EMPTY_COUNTS;
  });

  const load = useCallback((force = false) => {
    fetchCounts(force).then((next) => setCounts(next));
  }, []);

  useEffect(() => {
    let active = true;
    void readSnapshot<AdminBadgeCounts>(BADGE_CACHE_KEY, {
      schemaVersion: BADGE_SCHEMA_VERSION,
    }).then((hit) => {
      if (active && hit?.data && !cachedCounts) {
        cachedCounts = hit.data;
        setCounts(hit.data);
      }
    });
    load(false);

    const unsubscribe = subscribeSnapshotEvents((evt) => {
      if (evt.type === "CLEAR_ALL") {
        cachedCounts = null;
        lastFetchAt = 0;
        if (active) setCounts(EMPTY_COUNTS);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [load]);

  const forceReload = useCallback(() => {
    load(true);
  }, [load]);

  useAdminSyncListener(["all"], forceReload);

  return counts;
}
