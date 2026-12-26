import { NextRequest, NextResponse } from "next/server";
import { getVerifiedQuadrants } from "@/lib/geo/jaipurQuadrants";
import { getRegionalPincodeEntry } from "@/lib/geo/regional-pincodes";
import { partitionPostOffices, type ClassifiedPostOffice } from "@/lib/geo/subareas";

export const dynamic = "force-dynamic";

interface SubAreasResponse {
  pincode: string;
  source: "jaipur_quadrants" | "static_india_post" | "live_india_post" | "none";
  cost_mode: "zero_cost_deterministic";
  quadrants: Array<{
    zone: string;
    anchor: string;
    coverage: string;
    compassZone?: string;
    lat?: number;
    lng?: number;
  }>;
  post_offices: ClassifiedPostOffice[];
  noise_offices: ClassifiedPostOffice[];
}

const memoryCache = new Map<string, { expiresAt: number; data: SubAreasResponse }>();
const ipBuckets = new Map<string, { count: number; resetAt: number }>();

const RATE_LIMIT_PER_MIN = 60;
const MEMORY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours in-memory (0 Firestore reads/writes!)

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = ipBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    ipBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= RATE_LIMIT_PER_MIN) return false;
  bucket.count += 1;
  return true;
}

/**
 * GET /api/geo/subareas?pin=302012
 * Strictly ZERO-COST, ZERO-AI, ZERO-FIRESTORE sub-area lookup:
 *   1. Jaipur 38 curated 4-quadrant landmarks (jaipurQuadrants.ts)
 *   2. RJ/DL/HR 1,416 static India Post offices (rj-dl-hr-pincodes.generated.json)
 *   3. Free public India Post API fallback (api.postalpincode.in) with 24h in-memory cache
 * Never invokes Gemini/Vertex AI or writes to Firestore (100% Strict ₹0 Mode safe).
 */
export async function GET(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "local";

    if (!checkRateLimit(ip)) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const { searchParams } = new URL(req.url);
    const pin = String(searchParams.get("pin") || "").replace(/\D/g, "").slice(0, 6);
    if (pin.length !== 6) {
      return NextResponse.json({ error: "Valid 6-digit pin query parameter is required." }, { status: 400 });
    }

    const cached = memoryCache.get(pin);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json(cached.data);
    }

    // 1. Curated Jaipur 4-Quadrants (instant, human-friendly market landmarks)
    const quadrantsRaw = getVerifiedQuadrants(pin) || [];
    const quadrants = quadrantsRaw.map((q) => ({
      zone: q.zone,
      anchor: q.anchor,
      coverage: q.coverage,
      compassZone: q.compassZone,
      lat: q.lat,
      lng: q.lng,
    }));

    // 2. Static RJ / DL / HR India Post directory (1,416 PINs, 12,358 offices, < 1 ms)
    const regional = getRegionalPincodeEntry(pin);
    if (regional && Array.isArray(regional.o) && regional.o.length > 0) {
      const { clean, noise } = partitionPostOffices(
        regional.o.map((o) => ({ name: o.n, type: o.t, delivery: o.dv === 1 }))
      );
      const data: SubAreasResponse = {
        pincode: pin,
        source: quadrants.length > 0 ? "jaipur_quadrants" : "static_india_post",
        cost_mode: "zero_cost_deterministic",
        quadrants,
        post_offices: clean,
        noise_offices: noise,
      };
      memoryCache.set(pin, { expiresAt: Date.now() + MEMORY_TTL_MS, data });
      return NextResponse.json(data);
    }

    // 3. Free public India Post API fallback for rest of India (₹0, no key, no AI, no Firestore write)
    let rawOffices: Array<{ name: string; type?: string; delivery?: boolean }> = [];
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as any[];
        const offices = json?.[0]?.Status === "Success" && Array.isArray(json?.[0]?.PostOffice)
          ? json[0].PostOffice
          : [];
        rawOffices = offices.map((po: any) => ({
          name: String(po.Name || "").trim(),
          type: String(po.BranchType || "").trim(),
          delivery: String(po.DeliveryStatus || "").toLowerCase() === "delivery",
        }));
      }
    } catch {
      // Non-fatal: still return quadrants or clean empty result
    }

    const { clean, noise } = partitionPostOffices(rawOffices);
    const data: SubAreasResponse = {
      pincode: pin,
      source: quadrants.length > 0 ? "jaipur_quadrants" : clean.length > 0 || noise.length > 0 ? "live_india_post" : "none",
      cost_mode: "zero_cost_deterministic",
      quadrants,
      post_offices: clean,
      noise_offices: noise,
    };

    // Cache valid responses for 24h; transient empty failures for 5 mins
    memoryCache.set(pin, {
      expiresAt: Date.now() + (data.source === "none" ? 5 * 60 * 1000 : MEMORY_TTL_MS),
      data,
    });
    return NextResponse.json(data);
  } catch (err: any) {
    console.error("GET /api/geo/subareas error:", err?.message || err);
    return NextResponse.json({ error: "Sub-area lookup failed" }, { status: 500 });
  }
}
