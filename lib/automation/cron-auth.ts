/**
 * @file secure-easy/lib/automation/cron-auth.ts
 * @description Shared fail-closed authentication guard for all automated cron and manual admin triggers.
 */

import crypto from "node:crypto";
import { requireAdminApi } from "@/lib/auth-server";
import { cleanEnvVar } from "@/lib/env-utils";

export interface CronAuthResult {
  authorized: boolean;
  isManualAdmin: boolean;
  actorEmail?: string;
}

function safeSecretEqual(provided: string | null | undefined, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Verifies incoming cron or internal master-dispatcher request.
 * Strictly fail-closed:
 *  1. Valid `Authorization: Bearer <CRON_SECRET>` using constant-time comparison
 *  2. Verified Admin Staff session when manually triggered
 */
export async function verifyCronRequest(request: Request): Promise<CronAuthResult> {
  const authHeader = request.headers.get("authorization") || "";
  const envSecret = cleanEnvVar(process.env.CRON_SECRET);

  // 1. Check CRON_SECRET match via constant-time Bearer header check (never query string)
  if (envSecret && authHeader.startsWith("Bearer ")) {
    const providedToken = authHeader.slice("Bearer ".length).trim();
    if (safeSecretEqual(providedToken, envSecret)) {
      return { authorized: true, isManualAdmin: false };
    }
  }

  // 2. Check authenticated Admin Session for manual triggers
  const isManualHeader =
    authHeader === "Bearer manual-admin-trigger" ||
    request.headers.get("x-manual-admin-trigger") === "1";
  if (isManualHeader) {
    try {
      const session = await requireAdminApi({ strictRevocation: true });
      return {
        authorized: true,
        isManualAdmin: true,
        actorEmail: session.user?.email || session.uid || "admin",
      };
    } catch {
      return { authorized: false, isManualAdmin: true };
    }
  }

  return { authorized: false, isManualAdmin: false };
}
