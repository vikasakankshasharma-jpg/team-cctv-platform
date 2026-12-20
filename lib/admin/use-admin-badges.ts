"use client";

import { useState, useEffect, useCallback } from "react";
import { useAdminSyncListener } from "./sync-bus";

export interface AdminBadgeCounts {
  sales: number;
  dispatch: number;
  support: number;
  inventory: number;
  finance: number;
  team: number;
  total: number;
}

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
      const [cashRes, actionRes] = await Promise.all([
        fetch("/api/admin/pending-cash").catch(() => null),
        fetch("/api/admin/action-center").catch(() => null),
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
 * Automatically updates whenever any module emits an `emitAdminSync(...)` event.
 */
export function useAdminBadges(): AdminBadgeCounts {
  const [counts, setCounts] = useState<AdminBadgeCounts>(cachedCounts || EMPTY_COUNTS);

  const load = useCallback((force = false) => {
    fetchCounts(force).then((next) => setCounts(next));
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const forceReload = useCallback(() => {
    load(true);
  }, [load]);

  useAdminSyncListener(["all"], forceReload);

  return counts;
}
