import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { assertPaidFeatureAllowed, recordServiceUsage } from "@/lib/billing/budget-tracker";

export const dynamic = "force-dynamic";

/**
 * Safety guard at 80% of Google Maps Platform's India Dynamic Maps FREE tier (70,000 loads/month).
 * When reached, clients automatically fall back to free OSM/CartoDB tiles with ₹0 surprise billing.
 */
const INDIA_FREE_DYNAMIC_MAP_CAP = 70_000;
const AUTO_FALLBACK_THRESHOLD = Math.floor(INDIA_FREE_DYNAMIC_MAP_CAP * 0.8); // 56,000 / month
const CACHE_TTL_MS = 60_000;

let cachedStatus: {
  period: string;
  checkedAt: number;
  allowed: boolean;
  used: number;
  limit: number;
  reason?: string;
} | null = null;

function getCurrentPeriod(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function computeQuotaStatus(force = false) {
  const period = getCurrentPeriod();
  if (!force && cachedStatus && cachedStatus.period === period && Date.now() - cachedStatus.checkedAt < CACHE_TTL_MS) {
    return cachedStatus;
  }

  let used = 0;
  try {
    const snap = await adminDb.collection("service_usage_monthly").doc(period).get();
    used = Number(snap.data()?.google_maps_api || 0);
  } catch {
    // Allow fallback on Firestore hiccup
  }

  const guard = await assertPaidFeatureAllowed("maps");
  if (!guard.allowed) {
    cachedStatus = {
      period,
      checkedAt: Date.now(),
      allowed: false,
      used,
      limit: AUTO_FALLBACK_THRESHOLD,
      reason: guard.reason || "Monthly hard cap stopper is active.",
    };
    return cachedStatus;
  }

  if (used >= AUTO_FALLBACK_THRESHOLD) {
    cachedStatus = {
      period,
      checkedAt: Date.now(),
      allowed: false,
      used,
      limit: AUTO_FALLBACK_THRESHOLD,
      reason: `Reached 80% free-tier safety cap (${used}/${AUTO_FALLBACK_THRESHOLD}). Auto-switched to OSM.`,
    };
    return cachedStatus;
  }

  cachedStatus = {
    period,
    checkedAt: Date.now(),
    allowed: true,
    used,
    limit: AUTO_FALLBACK_THRESHOLD,
  };
  return cachedStatus;
}

/**
 * GET /api/geo/map-load — lightweight quota check before initializing Google Dynamic Maps JS SDK.
 */
export async function GET() {
  const status = await computeQuotaStatus(false);
  return NextResponse.json(status, {
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * POST /api/geo/map-load — records 1 Dynamic Map widget initialization (called once per map widget load,
 * NOT per pan/zoom/tile). Never stores Google map content or tiles.
 */
export async function POST() {
  try {
    const status = await computeQuotaStatus(false);
    if (!status.allowed) {
      return NextResponse.json(status, { status: 200 });
    }
    await recordServiceUsage("google_maps_api", 1);
    if (cachedStatus) {
      cachedStatus = { ...cachedStatus, used: cachedStatus.used + 1 };
    }
    return NextResponse.json({
      allowed: true,
      used: (status.used || 0) + 1,
      limit: status.limit,
    });
  } catch {
    return NextResponse.json({ allowed: true, used: 0, limit: AUTO_FALLBACK_THRESHOLD });
  }
}
