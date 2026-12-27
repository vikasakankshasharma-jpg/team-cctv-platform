"use client";

/**
 * @file hooks/useCachedSnapshot.ts
 * @description Reusable Stale-While-Revalidate hook backed by `lib/client/snapshot-cache.ts`.
 *
 * - Renders L1 memory or L2 IndexedDB snapshot immediately on mount.
 * - Revalidates against a protected JSON endpoint using conditional `If-None-Match` (ETag/304).
 * - Buffers updates into `pendingUpdate` when `protectAgainstJump && isUserInteracting`
 *   so rows never shift under a user's cursor while clicking or searching.
 * - Wipes cache on 401/403 responses to prevent stale PII exposure.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearAllSnapshots,
  DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
  readSnapshot,
  readSnapshotSync,
  setSnapshotScope,
  subscribeSnapshotEvents,
  writeSnapshot,
} from "@/lib/client/snapshot-cache";
import { useAdminSyncListener, type AdminSyncScope } from "@/lib/admin/sync-bus";

export type SnapshotSource = "empty" | "cache" | "live";

export interface UseCachedSnapshotOptions<T> {
  /** Logical cache key within the user's scope, e.g. "admin:leads:pipeline". */
  key: string;
  /** Authenticated JSON API URL returning the fresh snapshot. */
  url: string;
  /** Optional explicit `${role}:${uid}` scope key (sets global scope if provided). */
  scopeKey?: string;
  /** Bump when the response shape changes incompatibly. */
  schemaVersion?: number;
  /** Maximum age of cached snapshot before discarding. */
  ttlMs?: number;
  /** Optional server-rendered seed data. */
  initialData?: T | null;
  /** Optional ETag corresponding to `initialData`. */
  initialEtag?: string | null;
  /** Listen to Admin sync-bus scopes and revalidate automatically. */
  syncScopes?: AdminSyncScope[];
  /** Enable/disable automatic network fetching. */
  enabled?: boolean;
  /** When true and `isUserInteracting` is true, buffer updates behind `pendingUpdate`. */
  protectAgainstJump?: boolean;
  /** Pass true while the user is actively typing, filtering, or scrolling a list. */
  isUserInteracting?: boolean;
  /** Optional diff counter shown on the "X updates ready · Apply" pill. */
  countChanges?: (prev: T, next: T) => number;
  /** Optional minimum age before window focus triggers revalidation. */
  focusRevalidateMs?: number;
  /** Optional callback invoked if server returns 401/403 (after cache wipe). */
  onUnauthorized?: () => void;
  /** Optional transform/selector if endpoint wraps payload. */
  selectData?: (raw: any) => T;
}

export interface PendingSnapshotUpdate<T> {
  data: T;
  etag: string | null;
  receivedAt: number;
  changeCount: number;
}

export interface UseCachedSnapshotResult<T> {
  data: T | null;
  hasSnapshot: boolean;
  source: SnapshotSource;
  isHydrating: boolean;
  isSyncing: boolean;
  isOffline: boolean;
  isStale: boolean;
  isQuotaFallback: boolean;
  lastSyncedAt: number | null;
  etag: string | null;
  error: string | null;
  pendingUpdate: PendingSnapshotUpdate<T> | null;
  applyPendingUpdate: () => void;
  refresh: (force?: boolean) => Promise<void>;
  updateLocal: (updater: (prev: T | null) => T) => Promise<void>;
}

const DEFAULT_FOCUS_REVALIDATE_MS = 30_000;

export function useCachedSnapshot<T>(
  options: UseCachedSnapshotOptions<T>
): UseCachedSnapshotResult<T> {
  const {
    key,
    url,
    scopeKey,
    schemaVersion = 1,
    ttlMs = DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
    initialData = null,
    initialEtag = null,
    syncScopes,
    enabled = true,
    protectAgainstJump = false,
    isUserInteracting = false,
    countChanges,
    focusRevalidateMs = DEFAULT_FOCUS_REVALIDATE_MS,
    onUnauthorized,
    selectData,
  } = options;

  // Bind explicit scope synchronously once before reading L1 cache so first paint is instant.
  if (scopeKey && typeof window !== "undefined") {
    setSnapshotScope(scopeKey);
  }

  const syncHit =
    typeof window !== "undefined"
      ? readSnapshotSync<T>(key, { scopeKey, schemaVersion })
      : null;

  const [data, setData] = useState<T | null>(() => syncHit?.data ?? initialData ?? null);
  const [source, setSource] = useState<SnapshotSource>(() =>
    syncHit ? "cache" : initialData !== null && initialData !== undefined ? "live" : "empty"
  );
  const [isHydrating, setIsHydrating] = useState<boolean>(() => !syncHit && initialData == null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );
  const [isQuotaFallback, setIsQuotaFallback] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() =>
    syncHit?.savedAt ?? (initialData != null ? Date.now() : null)
  );
  const [etag, setEtag] = useState<string | null>(() => syncHit?.etag ?? initialEtag ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<PendingSnapshotUpdate<T> | null>(null);

  const dataRef = useRef<T | null>(data);
  const etagRef = useRef<string | null>(etag);
  const lastSyncedRef = useRef<number | null>(lastSyncedAt);
  const interactingRef = useRef<boolean>(isUserInteracting);
  const inflightRef = useRef<AbortController | null>(null);
  const mountedRef = useRef<boolean>(true);
  const countChangesRef = useRef(countChanges);
  const selectDataRef = useRef(selectData);
  const onUnauthorizedRef = useRef(onUnauthorized);

  dataRef.current = data;
  etagRef.current = etag;
  lastSyncedRef.current = lastSyncedAt;
  interactingRef.current = isUserInteracting;
  countChangesRef.current = countChanges;
  selectDataRef.current = selectData;
  onUnauthorizedRef.current = onUnauthorized;

  // Persist initialData if server provided fresh payload
  useEffect(() => {
    if (initialData !== null && initialData !== undefined) {
      void writeSnapshot(key, initialData, {
        scopeKey,
        schemaVersion,
        ttlMs,
        etag: initialEtag ?? null,
      });
    }
  }, [initialData, initialEtag, key, scopeKey, schemaVersion, ttlMs]);

  const applyPendingUpdate = useCallback(() => {
    setPendingUpdate((pending) => {
      if (!pending) return null;
      dataRef.current = pending.data;
      etagRef.current = pending.etag;
      lastSyncedRef.current = pending.receivedAt;
      setData(pending.data);
      setEtag(pending.etag);
      setLastSyncedAt(pending.receivedAt);
      setSource("live");
      setError(null);
      void writeSnapshot(key, pending.data, {
        scopeKey,
        schemaVersion,
        ttlMs,
        etag: pending.etag,
        savedAt: pending.receivedAt,
      });
      return null;
    });
  }, [key, scopeKey, schemaVersion, ttlMs]);

  const refresh = useCallback(
    async (force = false) => {
      if (!enabled || typeof window === "undefined") return;

      if (!navigator.onLine) {
        setIsOffline(true);
        setIsSyncing(false);
        return;
      }

      if (inflightRef.current) {
        if (!force) return;
        inflightRef.current.abort();
      }

      const controller = new AbortController();
      inflightRef.current = controller;
      setIsSyncing(true);
      setError(null);

      try {
        const headers: Record<string, string> = {
          Accept: "application/json",
        };
        if (!force && etagRef.current && dataRef.current !== null) {
          headers["If-None-Match"] = etagRef.current;
        }

        const res = await fetch(url, {
          method: "GET",
          headers,
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });

        if (!mountedRef.current) return;

        // Hard security wipe on unauthorized / forbidden
        if (res.status === 401 || res.status === 403) {
          await clearAllSnapshots();
          setData(null);
          setSource("empty");
          setEtag(null);
          setLastSyncedAt(null);
          setPendingUpdate(null);
          setError("Session expired. Please sign in again.");
          onUnauthorizedRef.current?.();
          return;
        }

        if (res.status === 304) {
          const now = Date.now();
          lastSyncedRef.current = now;
          setLastSyncedAt(now);
          setSource("live");
          setIsOffline(false);
          setError(null);
          setPendingUpdate(null);
          if (dataRef.current !== null) {
            void writeSnapshot(key, dataRef.current, {
              scopeKey,
              schemaVersion,
              ttlMs,
              etag: etagRef.current,
              savedAt: now,
            });
          }
          return;
        }

        if (!res.ok) {
          let errMsg = `Sync failed (HTTP ${res.status})`;
          try {
            const errJson = await res.json();
            if (typeof errJson?.error === "string" && errJson.error.trim()) {
              errMsg = errJson.error;
            }
          } catch {
            // Keep default HTTP message
          }
          setError(errMsg);
          return;
        }

        const rawJson = await res.json();
        const quotaHeader = res.headers.get("X-Snapshot-Source") === "quota-cache";
        const nextEtag = res.headers.get("ETag") || rawJson?.etag || null;
        const nextPayload: T = selectDataRef.current ? selectDataRef.current(rawJson) : rawJson;
        const now = Date.now();

        setIsOffline(false);
        setIsQuotaFallback(Boolean(quotaHeader || (rawJson as any)?.isQuotaFallback));

        const prev = dataRef.current;
        const shouldBuffer =
          !force &&
          protectAgainstJump &&
          interactingRef.current &&
          prev !== null &&
          etagRef.current !== nextEtag;

        if (shouldBuffer) {
          const diffCount = countChangesRef.current
            ? Math.max(0, countChangesRef.current(prev, nextPayload))
            : 1;
          if (diffCount > 0) {
            setPendingUpdate({
              data: nextPayload,
              etag: nextEtag,
              receivedAt: now,
              changeCount: diffCount,
            });
            return;
          }
        }

        dataRef.current = nextPayload;
        etagRef.current = nextEtag;
        lastSyncedRef.current = now;
        setData(nextPayload);
        setEtag(nextEtag);
        setLastSyncedAt(now);
        setSource("live");
        setPendingUpdate(null);
        setError(null);

        void writeSnapshot(key, nextPayload, {
          scopeKey,
          schemaVersion,
          ttlMs,
          etag: nextEtag,
          savedAt: now,
        });
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        if (!mountedRef.current) return;
        const offlineNow = typeof navigator !== "undefined" && !navigator.onLine;
        setIsOffline(offlineNow);
        setError(offlineNow ? "Offline — showing saved snapshot" : "Could not reach server");
      } finally {
        if (inflightRef.current === controller) {
          inflightRef.current = null;
        }
        if (mountedRef.current) {
          setIsSyncing(false);
          setIsHydrating(false);
        }
      }
    },
    [enabled, key, protectAgainstJump, schemaVersion, scopeKey, ttlMs, url]
  );

  // Hydrate L2 IndexedDB first, then revalidate in background
  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    async function boot() {
      const existingSync = readSnapshotSync<T>(key, { scopeKey, schemaVersion });
      if (existingSync) {
        if (!cancelled) {
          dataRef.current = existingSync.data;
          etagRef.current = existingSync.etag ?? null;
          lastSyncedRef.current = existingSync.savedAt;
          setData(existingSync.data);
          setEtag(existingSync.etag ?? null);
          setLastSyncedAt(existingSync.savedAt);
          setSource("cache");
          setIsHydrating(false);
        }
      } else {
        const cached = await readSnapshot<T>(key, { scopeKey, schemaVersion });
        if (cancelled) return;
        if (cached) {
          dataRef.current = cached.data;
          etagRef.current = cached.etag ?? null;
          lastSyncedRef.current = cached.savedAt;
          setData(cached.data);
          setEtag(cached.etag ?? null);
          setLastSyncedAt(cached.savedAt);
          setSource("cache");
        }
        setIsHydrating(false);
      }

      if (!cancelled && enabled) {
        await refresh(false);
      }
    }

    void boot();

    return () => {
      cancelled = true;
      mountedRef.current = false;
      inflightRef.current?.abort();
    };
  }, [key, url, scopeKey, schemaVersion, enabled, refresh]);

  // Listen to online/offline, visibility return, and cross-tab clear/update
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOnline = () => {
      setIsOffline(false);
      if (enabled) void refresh(false);
    };
    const handleOffline = () => setIsOffline(true);
    const handleVisibility = () => {
      if (document.visibilityState !== "visible" || !enabled) return;
      const age = lastSyncedRef.current ? Date.now() - lastSyncedRef.current : Infinity;
      if (age >= focusRevalidateMs) {
        void refresh(false);
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibility);

    const unsubscribe = subscribeSnapshotEvents((evt) => {
      if (evt.type === "CLEAR_ALL") {
        dataRef.current = null;
        etagRef.current = null;
        lastSyncedRef.current = null;
        setData(null);
        setEtag(null);
        setLastSyncedAt(null);
        setSource("empty");
        setPendingUpdate(null);
      } else if (evt.type === "UPDATED" && evt.key === key) {
        void readSnapshot<T>(key, { scopeKey, schemaVersion }).then((rec) => {
          if (rec && mountedRef.current && rec.savedAt > (lastSyncedRef.current || 0)) {
            if (!protectAgainstJump || !interactingRef.current) {
              dataRef.current = rec.data;
              etagRef.current = rec.etag ?? null;
              lastSyncedRef.current = rec.savedAt;
              setData(rec.data);
              setEtag(rec.etag ?? null);
              setLastSyncedAt(rec.savedAt);
            }
          }
        });
      }
    });

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibility);
      unsubscribe();
    };
  }, [enabled, focusRevalidateMs, key, protectAgainstJump, refresh, schemaVersion, scopeKey]);

  // Listen to Admin sync-bus scopes
  const handleAdminBusSync = useCallback(() => {
    if (enabled) void refresh(true);
  }, [enabled, refresh]);

  useAdminSyncListener(syncScopes && syncScopes.length > 0 ? syncScopes : [], handleAdminBusSync);

  const updateLocal = useCallback(
    async (updater: (prev: T | null) => T) => {
      const next = updater(dataRef.current);
      const now = Date.now();
      dataRef.current = next;
      lastSyncedRef.current = now;
      setData(next);
      setLastSyncedAt(now);
      await writeSnapshot(key, next, {
        scopeKey,
        schemaVersion,
        ttlMs,
        etag: null, // Force server validation next sync after optimistic mutation
        savedAt: now,
      });
    },
    [key, scopeKey, schemaVersion, ttlMs]
  );

  const isStale = source === "cache" || isOffline || Boolean(error);

  return {
    data,
    hasSnapshot: data !== null,
    source,
    isHydrating,
    isSyncing,
    isOffline,
    isStale,
    isQuotaFallback,
    lastSyncedAt,
    etag,
    error,
    pendingUpdate,
    applyPendingUpdate,
    refresh,
    updateLocal,
  };
}
