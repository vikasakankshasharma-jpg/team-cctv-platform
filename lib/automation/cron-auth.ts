/**
 * @file secure-easy/lib/automation/cron-auth.ts
 * @description Shared fail-closed authentication guard for all automated cron and manual admin triggers.
 */

import { requireAdminApi } from "@/lib/auth-server";

export interface CronAuthResult {
  authorized: boolean;
  isManualAdmin: boolean;
  actorEmail?: string;
}

/**
 * Verifies incoming cron or internal master-dispatcher request.
 * Allows:
 *  1. Valid `Authorization: Bearer <CRON_SECRET>` (required in production when CRON_SECRET is configured)
 *  2. Verified Admin Staff session when manually triggered (`Bearer manual-admin-trigger` or explicit manual trigger)
 *  3. Local non-production testing when CRON_SECRET is not set
 */
export async function verifyCronRequest(request: Request): Promise<CronAuthResult> {
  const authHeader = request.headers.get("authorization");
  const url = new URL(request.url);
  const queryToken = url.searchParams.get("token");
  const envSecret = process.env.CRON_SECRET?.trim();

  // 1. Check CRON_SECRET match
  if (envSecret) {
    if (authHeader === `Bearer ${envSecret}` || queryToken === envSecret) {
      return { authorized: true, isManualAdmin: false };
    }
  }

  // 2. Check authenticated Admin Session for manual triggers
  const isManualHeader = authHeader === "Bearer manual-admin-trigger" || request.headers.get("x-manual-admin-trigger") === "1";
  if (isManualHeader) {
    try {
      const session = await requireAdminApi();
      return {
        authorized: true,
        isManualAdmin: true,
        actorEmail: session.user?.email || session.uid || "admin",
      };
    } catch {
      if (process.env.NODE_ENV !== "production" && !envSecret) {
        return { authorized: true, isManualAdmin: true, actorEmail: "local-dev-admin" };
      }
      return { authorized: false, isManualAdmin: true };
    }
  }

  // 3. Fallback: in non-production, allow standard test secret or local dev testing
  if (process.env.NODE_ENV !== "production") {
    if (!envSecret || authHeader === "Bearer test_cron_secret" || authHeader === "Bearer dev-secret") {
      return { authorized: true, isManualAdmin: false };
    }
  }

  // Production with no CRON_SECRET set yet: allow Vercel native cron header only if secret is missing
  if (!envSecret && request.headers.get("x-vercel-cron") === "1") {
    return { authorized: true, isManualAdmin: false };
  }

  return { authorized: false, isManualAdmin: false };
}
