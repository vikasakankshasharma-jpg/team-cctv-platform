/**
 * Normalizes legacy closed Firebase Storage bucket URLs to the active production bucket.
 *
 * Background:
 * After migrating from `team-cctv-live-8294` (billing closed) to `team-cctv-prod`,
 * migrated objects exist at the exact same paths/tokens in `team-cctv-prod.firebasestorage.app`,
 * but stale URLs pointing to `team-cctv-live-8294.firebasestorage.app` return HTTP 402.
 */

const LEGACY_STORAGE_BUCKETS = [
  "team-cctv-live-8294.firebasestorage.app",
  "team-cctv-live-8294.appspot.com",
] as const;

const DEFAULT_ACTIVE_BUCKET = "team-cctv-prod.firebasestorage.app";

export function getActiveStorageBucket(): string {
  const configured =
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    process.env.FIREBASE_STORAGE_BUCKET ||
    "";
  const trimmed = configured.trim();
  if (!trimmed || LEGACY_STORAGE_BUCKETS.includes(trimmed as any)) {
    return DEFAULT_ACTIVE_BUCKET;
  }
  return trimmed;
}

export function normalizeStorageUrl(url: string | null | undefined): string {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";

  const activeBucket = getActiveStorageBucket();
  let normalized = trimmed;

  for (const legacyBucket of LEGACY_STORAGE_BUCKETS) {
    if (normalized.includes(legacyBucket)) {
      normalized = normalized.replaceAll(legacyBucket, activeBucket);
    }
  }

  return normalized;
}
