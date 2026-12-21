import { NextRequest, NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";

export const dynamic = "force-dynamic";

interface SearchHit {
  place_id: string;
  display_name: string;
  lat: number;
  lng: number;
  pincode?: string;
  city?: string;
  state?: string;
}

const memoryCache = new Map<string, { expiresAt: number; hits: SearchHit[] }>();
const ipBuckets = new Map<string, { count: number; resetAt: number }>();

const RATE_LIMIT_PER_MIN = 30;
const MEMORY_TTL_MS = 60 * 60 * 1000; // 1 hour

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

function normalizeQueryKey(q: string): string {
  return q.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
}

/**
 * GET /api/geo/search?q=...&limit=6
 * Single server-side geocoding search proxy replacing direct browser Nominatim calls.
 * Sends compliant User-Agent, enforces per-IP rate limiting, and caches hits permanently in Firestore.
 */
export async function GET(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "local";

    if (!checkRateLimit(ip)) {
      return NextResponse.json({ hits: [], error: "Too many search requests. Please wait a moment." }, { status: 429 });
    }

    const { searchParams } = new URL(req.url);
    const rawQ = String(searchParams.get("q") || "").trim();
    const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 6, 1), 10);

    if (rawQ.length < 3) {
      return NextResponse.json({ hits: [] });
    }

    const cacheKey = `${normalizeQueryKey(rawQ)}_${limit}`;
    const mem = memoryCache.get(cacheKey);
    if (mem && mem.expiresAt > Date.now()) {
      return NextResponse.json({ hits: mem.hits, source: "memory_cache" });
    }

    // Firestore permanent cache lookup
    try {
      const docSnap = await adminDb.collection("geo_search_cache").doc(cacheKey).get();
      if (docSnap.exists) {
        const d = docSnap.data();
        if (Array.isArray(d?.hits)) {
          memoryCache.set(cacheKey, { expiresAt: Date.now() + MEMORY_TTL_MS, hits: d.hits });
          return NextResponse.json({ hits: d.hits, source: "firestore_cache" });
        }
      }
    } catch {
      // Proceed to upstream if Firestore is unavailable
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(rawQ)}&countrycodes=in&format=jsonv2&addressdetails=1&limit=${limit}`;

    const upstream = await fetch(url, {
      headers: {
        "User-Agent": "CctvQuotationApp/2.0 (https://cctvquotation.com; support@cctvquotation.com)",
        "Accept-Language": "en-IN,en;q=0.9",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!upstream.ok) {
      return NextResponse.json({ hits: [], error: `Geocoding upstream status ${upstream.status}` }, { status: 502 });
    }

    const raw = (await upstream.json()) as any[];
    const hits: SearchHit[] = (Array.isArray(raw) ? raw : [])
      .map((item) => {
        const lat = parseFloat(item.lat);
        const lng = parseFloat(item.lon);
        if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
        const addr = item.address || {};
        const post = String(addr.postcode || "").replace(/\D/g, "");
        return {
          place_id: String(item.place_id || `${lat}_${lng}`),
          display_name: String(item.display_name || ""),
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          pincode: /^\d{6}$/.test(post) ? post : undefined,
          city: addr.city || addr.town || addr.village || addr.state_district || undefined,
          state: addr.state || undefined,
        } as SearchHit;
      })
      .filter((x): x is SearchHit => Boolean(x));

    memoryCache.set(cacheKey, { expiresAt: Date.now() + MEMORY_TTL_MS, hits });

    // Non-blocking permanent cache write
    if (hits.length > 0) {
      adminDb
        .collection("geo_search_cache")
        .doc(cacheKey)
        .set({ query: rawQ, hits, updated_at: serverTimestamp() }, { merge: true })
        .catch(() => {});
    }

    return NextResponse.json({ hits, source: "nominatim_proxy" });
  } catch (err: any) {
    console.error("GET /api/geo/search error:", err?.message || err);
    return NextResponse.json({ hits: [], error: "Search temporarily unavailable" }, { status: 500 });
  }
}
