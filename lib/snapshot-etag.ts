/**
 * @file lib/snapshot-etag.ts
 * @description Universal (server + client safe) deterministic weak ETag generator,
 * conditional request matcher, and Firestore-safe plain JSON serializer.
 */

function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * Computes a fast weak ETag from any JSON-serializable payload.
 * Used to return HTTP 304 Not Modified on unchanged dashboard snapshots.
 */
export function computeSnapshotEtag(payload: unknown): string {
  try {
    const serialized = typeof payload === "string" ? payload : JSON.stringify(payload) ?? "null";
    return `W/"${serialized.length.toString(36)}-${fnv1aHash(serialized)}"`;
  } catch {
    return `W/"0-${Date.now().toString(36)}"`;
  }
}

/**
 * Returns true when the incoming If-None-Match header matches the current ETag.
 */
export function etagMatches(ifNoneMatch: string | null | undefined, currentEtag: string): boolean {
  if (!ifNoneMatch || !currentEtag) return false;
  const normalizedCurrent = currentEtag.replace(/^W\//, "").trim();
  const candidates = ifNoneMatch.split(",").map((s) => s.trim());
  return candidates.some((c) => c === "*" || c === currentEtag || c.replace(/^W\//, "") === normalizedCurrent);
}

/**
 * Safely converts Firestore Timestamps, Dates, and nested objects into plain JSON-serializable values.
 */
export function toPlainJson<T = unknown>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value !== "object") return value;

  const v = value as Record<string, unknown>;
  if (typeof v.toDate === "function") {
    try {
      return (v.toDate as () => Date)().toISOString() as unknown as T;
    } catch {
      return null as unknown as T;
    }
  }
  if (value instanceof Date) {
    return (Number.isNaN(value.getTime()) ? null : value.toISOString()) as unknown as T;
  }
  if (typeof v._seconds === "number" && typeof v._nanoseconds === "number") {
    return new Date(v._seconds * 1000 + Math.floor(v._nanoseconds / 1e6)).toISOString() as unknown as T;
  }
  if (
    typeof v.seconds === "number" &&
    typeof v.nanoseconds === "number" &&
    Object.keys(v).length <= 3
  ) {
    return new Date(v.seconds * 1000 + Math.floor(v.nanoseconds / 1e6)).toISOString() as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => toPlainJson(item)) as unknown as T;
  }

  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v)) {
    if (typeof val === "function" || typeof val === "symbol") continue;
    out[k] = toPlainJson(val);
  }
  return out as T;
}
