import { NextRequest, NextResponse } from "next/server";
import { resolvePincodeFromCoordinates } from "@/lib/geo-utils";
import { resolvePincodeHierarchy } from "@/lib/geo/pincode-resolver";

export const dynamic = "force-dynamic";

interface ReverseResult {
  lat: number;
  lng: number;
  pincode: string | null;
  pincode_source: "official_polygon" | "nominatim" | "none";
  display_name: string;
  locality: string;
  city: string;
  district: string;
  state: string;
}

const memoryCache = new Map<string, { expiresAt: number; result: ReverseResult }>();
const ipBuckets = new Map<string, { count: number; resetAt: number }>();

const RATE_LIMIT_PER_MIN = 45;
const MEMORY_TTL_MS = 2 * 60 * 60 * 1000;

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
 * GET /api/geo/reverse?lat=...&lng=...
 * Single server-side reverse geocoding proxy with authoritative polygon-first PIN locking
 * (never flips Jhotwara 302012 -> 302001!).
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
    const lat = parseFloat(searchParams.get("lat") || "");
    const lng = parseFloat(searchParams.get("lng") || "");

    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return NextResponse.json({ error: "Valid lat and lng query parameters are required." }, { status: 400 });
    }

    // Round to 4 decimals (~11m) for smart caching
    const cacheKey = `${lat.toFixed(4)}_${lng.toFixed(4)}`;
    const cached = memoryCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json({ ...cached.result, source: "memory_cache" });
    }

    // 1. Authoritative local polygon match FIRST
    const polygonPin = resolvePincodeFromCoordinates({ lat, lng });

    let displayName = "";
    let locality = "";
    let city = "";
    let district = "";
    let state = "";
    let nominatimPin: string | null = null;

    // 2. Fetch human-readable street/colony label from Nominatim (server-side User-Agent compliant)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}&addressdetails=1`;
      const upstream = await fetch(url, {
        headers: {
          "User-Agent": "CctvQuotationApp/2.0 (https://cctvquotation.com; support@cctvquotation.com)",
          "Accept-Language": "en-IN,en;q=0.9",
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (upstream.ok) {
        const data = await upstream.json();
        const addr = data?.address || {};
        displayName = String(data?.display_name || "");
        locality = addr.suburb || addr.neighbourhood || addr.quarter || addr.road || addr.residential || "";
        city = addr.city || addr.town || addr.village || "";
        district = addr.state_district || addr.county || city || "";
        state = addr.state || "";
        const rawPost = String(addr.postcode || "").replace(/\D/g, "");
        if (/^\d{6}$/.test(rawPost)) nominatimPin = rawPost;
      }
    } catch {
      // Upstream timeout is non-fatal — polygonPin + static hierarchy still succeed!
    }

    const finalPin = polygonPin || nominatimPin || null;
    if (finalPin) {
      const h = resolvePincodeHierarchy(finalPin);
      if (h.isRecognized) {
        city = city || h.city;
        district = district || h.district;
        state = state || h.state;
      }
    }

    const result: ReverseResult = {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      pincode: finalPin,
      pincode_source: polygonPin ? "official_polygon" : nominatimPin ? "nominatim" : "none",
      display_name: displayName || [locality, city, state].filter(Boolean).join(", "),
      locality,
      city,
      district,
      state,
    };

    memoryCache.set(cacheKey, { expiresAt: Date.now() + MEMORY_TTL_MS, result });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error("GET /api/geo/reverse error:", err?.message || err);
    return NextResponse.json({ error: "Reverse geocoding failed" }, { status: 500 });
  }
}
