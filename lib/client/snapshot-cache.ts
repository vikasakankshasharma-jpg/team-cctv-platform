"use client";

/**
 * @file lib/client/snapshot-cache.ts
 * @description User- and role-scoped Stale-While-Revalidate (SWR) snapshot cache
 * backed by L1 in-memory Map (0ms tab switching) + L2 IndexedDB (instant cold PWA launch).
 *
 * SECURITY CONTRACT:
 *  - Every entry is strictly keyed by `${scopeKey}::${cacheKey}` where `scopeKey` is `${role}:${uid}`.
 *  - Changing scope (another user logging in on the same browser) wipes previous snapshots automatically.
 *  - Logout and 401/403 responses call `clearAllSnapshots()` and broadcast to all open tabs.
 *  - Callers MUST NEVER store auth tokens, OTPs, PINs, PAN/bank details, or raw secrets.
 */

export interface SnapshotRecord<T = unknown> {
  storageKey: string;
  key: string;
  scopeKey: string;
  schemaVersion: number;
  savedAt: number;
  ttlMs: number;
  etag?: string | null;
  data: T;
}

export const DEFAULT_ADMIN_SNAPSHOT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const DEFAULT_FIELD_SNAPSHOT_TTL_MS = 72 * 60 * 60 * 1000; // 72 hours (low-signal sites)

const DB_NAME = "team_cctv_snapshots_v1";
const DB_VERSION = 1;
const STORE_NAME = "snapshots";
const SCOPE_STORAGE_KEY = "team_cctv_active_snapshot_scope";
const CHANNEL_NAME = "team_cctv_snapshot_sync";

const memoryCache = new Map<string, SnapshotRecord<unknown>>();
let activeScopeKey: string | null = null;
let dbPromise: Promise<IDBDatabase | null> | null = null;
let channelInstance: BroadcastChannel | null = null;

type SnapshotListener = (event: { type: "UPDATED" | "CLEAR_ALL" | "INVALIDATE"; key?: string; scopeKey?: string }) => void;
const listeners = new Set<SnapshotListener>();

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function normalizeScope(scope: string | null | undefined): string {
  const clean = String(scope || "").trim();
  return clean.length > 0 ? clean : "anon";
}

function buildStorageKey(scopeKey: string, key: string): string {
  return `${scopeKey}::${key}`;
}

function notifyListeners(event: { type: "UPDATED" | "CLEAR_ALL" | "INVALIDATE"; key?: string; scopeKey?: string }) {
  listeners.forEach((fn) => {
    try {
      fn(event);
    } catch {
      // Never break cache operations from a subscriber exception
    }
  });
}

function getChannel(): BroadcastChannel | null {
  if (!isBrowser() || !("BroadcastChannel" in window)) return null;
  if (channelInstance) return channelInstance;
  try {
    channelInstance = new BroadcastChannel(CHANNEL_NAME);
    channelInstance.onmessage = (e) => {
      const msg = e.data as { type?: string; key?: string; scopeKey?: string } | null;
      if (!msg?.type) return;
      if (msg.type === "CLEAR_ALL") {
        memoryCache.clear();
        notifyListeners({ type: "CLEAR_ALL" });
      } else if (msg.type === "UPDATED" && msg.key && msg.scopeKey === getSnapshotScope()) {
        notifyListeners({ type: "UPDATED", key: msg.key, scopeKey: msg.scopeKey });
      } else if (msg.type === "INVALIDATE" && msg.key) {
        const currentScope = getSnapshotScope();
        memoryCache.delete(buildStorageKey(currentScope, msg.key));
        notifyListeners({ type: "INVALIDATE", key: msg.key, scopeKey: currentScope });
      }
    };
    return channelInstance;
  } catch {
    return null;
  }
}

export function subscribeSnapshotEvents(listener: SnapshotListener): () => void {
  if (isBrowser()) getChannel();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function openDb(): Promise<IDBDatabase | null> {
  if (!isBrowser() || typeof indexedDB === "undefined") return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "storageKey" });
          store.createIndex("scopeKey", "scopeKey", { unique: false });
          store.createIndex("savedAt", "savedAt", { unique: false });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

/**
 * Returns the active `${role}:${uid}` scope. Reads sessionStorage fallback on cold tab init.
 */
export function getSnapshotScope(): string {
  if (activeScopeKey) return activeScopeKey;
  if (!isBrowser()) return "anon";
  try {
    const stored = window.localStorage.getItem(SCOPE_STORAGE_KEY);
    if (stored) {
      activeScopeKey = normalizeScope(stored);
      return activeScopeKey;
    }
  } catch {
    // Ignore storage access errors
  }
  return "anon";
}

/**
 * Binds the active authenticated user scope (`${role}:${uid}`).
 * If a different authenticated scope was previously stored in this browser,
 * wipes all prior snapshots immediately to prevent cross-account PII leakage.
 */
export function setSnapshotScope(nextScopeRaw: string): void {
  if (!isBrowser()) return;
  const nextScope = normalizeScope(nextScopeRaw);
  getChannel();

  let previousScope: string | null = activeScopeKey;
  if (!previousScope) {
    try {
      previousScope = window.localStorage.getItem(SCOPE_STORAGE_KEY);
    } catch {
      previousScope = null;
    }
  }

  activeScopeKey = nextScope;

  if (previousScope && previousScope !== nextScope && nextScope !== "anon") {
    // Different user/role took over this browser — hard wipe previous account snapshots.
    void clearAllSnapshots(true);
  }

  try {
    window.localStorage.setItem(SCOPE_STORAGE_KEY, nextScope);
  } catch {
    // Ignore quota/privacy mode errors
  }
}

function isRecordValid<T>(
  record: SnapshotRecord<T> | undefined | null,
  expectedScope: string,
  expectedSchemaVersion: number
): record is SnapshotRecord<T> {
  if (!record) return false;
  if (record.scopeKey !== expectedScope) return false;
  if (record.schemaVersion !== expectedSchemaVersion) return false;
  const age = Date.now() - record.savedAt;
  if (age > record.ttlMs || age < -60_000) return false;
  return true;
}

/**
 * Synchronous L1 memory read (0ms navigation between tabs inside an open PWA).
 */
export function readSnapshotSync<T>(
  key: string,
  options?: { scopeKey?: string; schemaVersion?: number }
): SnapshotRecord<T> | null {
  const scope = normalizeScope(options?.scopeKey ?? getSnapshotScope());
  if (scope === "anon") return null;
  const schemaVersion = options?.schemaVersion ?? 1;
  const storageKey = buildStorageKey(scope, key);
  const hit = memoryCache.get(storageKey) as SnapshotRecord<T> | undefined;
  return isRecordValid(hit, scope, schemaVersion) ? hit : null;
}

/**
 * Reads from L1 memory first, then falls back to L2 IndexedDB (cold PWA launch).
 * Automatically prunes expired or schema-mismatched records.
 */
export async function readSnapshot<T>(
  key: string,
  options?: { scopeKey?: string; schemaVersion?: number }
): Promise<SnapshotRecord<T> | null> {
  if (!isBrowser()) return null;
  const scope = normalizeScope(options?.scopeKey ?? getSnapshotScope());
  if (scope === "anon") return null;
  const schemaVersion = options?.schemaVersion ?? 1;

  const syncHit = readSnapshotSync<T>(key, { scopeKey: scope, schemaVersion });
  if (syncHit) return syncHit;

  const db = await openDb();
  if (!db) return null;

  const storageKey = buildStorageKey(scope, key);
  return new Promise<SnapshotRecord<T> | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(storageKey);
      req.onsuccess = () => {
        const record = req.result as SnapshotRecord<T> | undefined;
        if (isRecordValid(record, scope, schemaVersion)) {
          memoryCache.set(storageKey, record as SnapshotRecord<unknown>);
          resolve(record);
        } else {
          if (record) {
            void deleteSnapshot(key, scope);
          }
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Persists a snapshot into L1 memory and L2 IndexedDB and notifies sibling tabs.
 */
export async function writeSnapshot<T>(
  key: string,
  data: T,
  options?: {
    scopeKey?: string;
    schemaVersion?: number;
    ttlMs?: number;
    etag?: string | null;
    savedAt?: number;
  }
): Promise<SnapshotRecord<T> | null> {
  if (!isBrowser()) return null;
  const scope = normalizeScope(options?.scopeKey ?? getSnapshotScope());
  if (scope === "anon") return null;

  const record: SnapshotRecord<T> = {
    storageKey: buildStorageKey(scope, key),
    key,
    scopeKey: scope,
    schemaVersion: options?.schemaVersion ?? 1,
    savedAt: options?.savedAt ?? Date.now(),
    ttlMs: options?.ttlMs ?? DEFAULT_ADMIN_SNAPSHOT_TTL_MS,
    etag: options?.etag ?? null,
    data,
  };

  memoryCache.set(record.storageKey, record as SnapshotRecord<unknown>);

  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  getChannel()?.postMessage({ type: "UPDATED", key, scopeKey: scope });
  return record;
}

export async function deleteSnapshot(key: string, scopeKey?: string): Promise<void> {
  if (!isBrowser()) return;
  const scope = normalizeScope(scopeKey ?? getSnapshotScope());
  const storageKey = buildStorageKey(scope, key);
  memoryCache.delete(storageKey);

  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(storageKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Wipes all cached snapshots from memory and IndexedDB (called on logout,
 * account switch, and 401/403 authorization failures).
 */
export async function clearAllSnapshots(skipScopeReset = false): Promise<void> {
  memoryCache.clear();
  if (!isBrowser()) return;

  if (!skipScopeReset) {
    activeScopeKey = null;
    try {
      window.localStorage.removeItem(SCOPE_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  notifyListeners({ type: "CLEAR_ALL" });
  try {
    getChannel()?.postMessage({ type: "CLEAR_ALL" });
  } catch {
    // Ignore
  }
}

/**
 * Formats a human-readable relative age label for SyncStatusPill.
 */
export function formatRelativeAge(savedAtMs: number | null | undefined, nowMs = Date.now()): string {
  if (!savedAtMs || savedAtMs <= 0) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - savedAtMs) / 1000));
  if (diffSec < 15) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}
