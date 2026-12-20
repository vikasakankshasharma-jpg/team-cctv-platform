"use client";

import { useEffect } from "react";

export type AdminSyncScope =
  | "all"
  | "sales"
  | "dispatch"
  | "support"
  | "inventory"
  | "finance"
  | "catalog"
  | "pricing"
  | "team"
  | "territories"
  | "staff"
  | "settings";

const SYNC_EVENT_NAME = "admin:data-sync";
const LEGACY_REFRESH_EVENT = "admin:master-refresh";

/**
 * Broadcasts a live invalidation signal across the Admin Panel (Header bell counts,
 * Sidebar pending badges, Overview queues, and active hub tabs).
 */
export function emitAdminSync(scopes: AdminSyncScope[] = ["all"]) {
  if (typeof window === "undefined") return;
  const detail = { scopes, timestamp: Date.now() };
  window.dispatchEvent(new CustomEvent(SYNC_EVENT_NAME, { detail }));
  window.dispatchEvent(new CustomEvent(LEGACY_REFRESH_EVENT, { detail }));
}

/**
 * Subscribes a client component to live invalidation signals matching any of `scopes`
 * (or `"all"` / legacy `admin:master-refresh`).
 */
export function useAdminSyncListener(
  scopes: AdminSyncScope[],
  onSync: () => void
) {
  useEffect(() => {
    const scopeKey = scopes.join(",");
    const allowed = new Set<string>(scopeKey.split(",").filter(Boolean));

    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<{ scopes?: string[] }>;
      const incoming = custom.detail?.scopes;
      if (!incoming || incoming.includes("all") || allowed.has("all")) {
        onSync();
        return;
      }
      if (incoming.some((s) => allowed.has(s))) {
        onSync();
      }
    };

    const handleLegacy = () => onSync();

    window.addEventListener(SYNC_EVENT_NAME, handleSync);
    window.addEventListener(LEGACY_REFRESH_EVENT, handleLegacy);
    return () => {
      window.removeEventListener(SYNC_EVENT_NAME, handleSync);
      window.removeEventListener(LEGACY_REFRESH_EVENT, handleLegacy);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopes.join(","), onSync]);
}
