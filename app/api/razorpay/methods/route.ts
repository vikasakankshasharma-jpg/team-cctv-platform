import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { cleanEnvVar } from "@/lib/env-utils";
import { parseRazorpayMethodsPayload, type RazorpayLiveEmiSnapshot } from "@/lib/emi";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

interface CachedEntry {
  cacheKey: string;
  expiresAt: number;
  etag: string;
  snapshot: RazorpayLiveEmiSnapshot;
}

let memoryCache: CachedEntry | null = null;

/**
 * Public read-only endpoint returning live EMI bank rules, minimum order amounts,
 * annual reducing interest rates, cardless providers, and Pay Later providers
 * directly from Razorpay `GET /v1/methods`.
 *
 * Security:
 *  - Uses ONLY the public Key ID (Basic Auth `${KEY_ID}:`). Never reads or sends KEY_SECRET.
 *  - Never returns the Key ID to clients.
 *  - Cache key hashes the Key ID so switching `rzp_test_` -> `rzp_live_` refreshes immediately.
 */
export async function GET(request: Request) {
  const keyId = cleanEnvVar(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID);

  if (!keyId || (!keyId.startsWith("rzp_test_") && !keyId.startsWith("rzp_live_"))) {
    return NextResponse.json(
      { ok: false, snapshot: null, reason: "razorpay_key_not_configured" },
      {
        status: 200,
        headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
      }
    );
  }

  const mode: "test" | "live" = keyId.startsWith("rzp_live_") ? "live" : "test";
  const cacheKey = `${mode}:${crypto.createHash("sha256").update(keyId).digest("hex").slice(0, 12)}`;
  const now = Date.now();

  if (memoryCache && memoryCache.cacheKey === cacheKey && memoryCache.expiresAt > now) {
    if (request.headers.get("if-none-match") === memoryCache.etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: memoryCache.etag,
          "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
        },
      });
    }
    return NextResponse.json(
      { ok: true, cached: true, snapshot: memoryCache.snapshot },
      {
        status: 200,
        headers: {
          ETag: memoryCache.etag,
          "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
        },
      }
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);

  try {
    const basicAuth = Buffer.from(`${keyId}:`).toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/methods", {
      method: "GET",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        Accept: "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Razorpay methods HTTP ${res.status}`);
    }

    const payload = await res.json();
    const snapshot = parseRazorpayMethodsPayload(payload, mode, new Date().toISOString());
    const etag = `W/"${crypto.createHash("sha1").update(JSON.stringify(snapshot)).digest("hex").slice(0, 16)}"`;

    memoryCache = {
      cacheKey,
      expiresAt: now + CACHE_TTL_MS,
      etag,
      snapshot,
    };

    return NextResponse.json(
      { ok: true, cached: false, snapshot },
      {
        status: 200,
        headers: {
          ETag: etag,
          "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
        },
      }
    );
  } catch (err) {
    // Serve stale cache if Razorpay is momentarily unreachable
    if (memoryCache && memoryCache.cacheKey === cacheKey) {
      return NextResponse.json(
        { ok: true, cached: true, stale: true, snapshot: memoryCache.snapshot },
        {
          status: 200,
          headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" },
        }
      );
    }

    console.warn("[razorpay/methods] Fallback to indicative EMI rules:", err instanceof Error ? err.message : String(err));
    return NextResponse.json(
      { ok: false, snapshot: null, reason: "razorpay_methods_unavailable" },
      {
        status: 200,
        headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
      }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
