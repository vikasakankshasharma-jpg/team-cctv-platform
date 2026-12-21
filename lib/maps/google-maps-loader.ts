/**
 * @file lib/maps/google-maps-loader.ts
 * @description Lazy singleton loader for the official Google Dynamic Maps JS SDK.
 *
 * - 100% ToS-safe: loads ONLY official Google Maps JS API for live visual display.
 * - ZERO caching/scraping/storage of Google map tiles or API responses.
 * - Checks `/api/geo/map-load` (80% free-tier cap = 56,000 / 70,000 India free calls/mo)
 *   and gracefully returns `{ ok: false }` on cap breach, missing key, or `gm_authFailure`
 *   so callers immediately fall back to free OSM / CartoDB Voyager tiles.
 */

export interface GoogleMapsLoadResult {
  ok: boolean;
  reason?: string;
}

declare global {
  interface Window {
    gm_authFailure?: () => void;
    __teamGoogleMapsPromise?: Promise<GoogleMapsLoadResult>;
    __teamGoogleMapsAuthFailed?: boolean;
    __teamGoogleMapsSessionLogged?: boolean;
  }
}

const getWindowGoogle = () => (typeof window !== "undefined" ? (window as any).google : undefined);

let cachedQuotaDecision: { allowed: boolean; checkedAt: number; reason?: string } | null = null;
const QUOTA_CLIENT_TTL_MS = 5 * 60 * 1000;

async function checkClientQuota(): Promise<{ allowed: boolean; reason?: string }> {
  if (cachedQuotaDecision && Date.now() - cachedQuotaDecision.checkedAt < QUOTA_CLIENT_TTL_MS) {
    return cachedQuotaDecision;
  }
  try {
    const res = await fetch("/api/geo/map-load", { cache: "no-store" });
    if (!res.ok) return { allowed: true };
    const data = await res.json();
    cachedQuotaDecision = {
      allowed: Boolean(data?.allowed),
      checkedAt: Date.now(),
      reason: data?.reason,
    };
    return cachedQuotaDecision;
  } catch {
    // Allow attempt; SDK error handler still falls back cleanly to OSM
    return { allowed: true };
  }
}

export function recordDynamicMapLoadOncePerWidget(widgetKey: string): void {
  if (typeof window === "undefined") return;
  try {
    const storageKey = `team_gmap_loaded_${widgetKey}`;
    if (window.sessionStorage.getItem(storageKey)) return;
    window.sessionStorage.setItem(storageKey, "1");
    fetch("/api/geo/map-load", { method: "POST", keepalive: true }).catch(() => {});
  } catch {
    // sessionStorage unavailable (private browsing)
  }
}

export function loadGoogleMapsSdk(): Promise<GoogleMapsLoadResult> {
  if (typeof window === "undefined") {
    return Promise.resolve({ ok: false, reason: "ssr" });
  }

  const rawKey = (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "").trim().replace(/^['"]|['"]$/g, "");
  if (!rawKey || !rawKey.startsWith("AIza")) {
    return Promise.resolve({ ok: false, reason: "missing_api_key" });
  }

  if (window.__teamGoogleMapsAuthFailed) {
    return Promise.resolve({ ok: false, reason: "auth_failed" });
  }

  if (getWindowGoogle()?.maps?.Map) {
    return Promise.resolve({ ok: true });
  }

  if (window.__teamGoogleMapsPromise) {
    return window.__teamGoogleMapsPromise;
  }

  window.__teamGoogleMapsPromise = (async () => {
    const quota = await checkClientQuota();
    if (!quota.allowed) {
      window.__teamGoogleMapsPromise = undefined;
      return { ok: false, reason: quota.reason || "quota_cap_reached" };
    }

    return new Promise<GoogleMapsLoadResult>((resolve) => {
      const prevAuthFailure = window.gm_authFailure;
      window.gm_authFailure = () => {
        window.__teamGoogleMapsAuthFailed = true;
        window.__teamGoogleMapsPromise = undefined;
        try {
          if (typeof prevAuthFailure === "function") prevAuthFailure();
        } catch {}
        resolve({ ok: false, reason: "gm_auth_failure" });
      };

      const existing = document.getElementById("team-google-maps-sdk") as HTMLScriptElement | null;
      if (existing) {
        existing.addEventListener("load", () => {
          if (window.__teamGoogleMapsAuthFailed) resolve({ ok: false, reason: "auth_failed" });
          else resolve({ ok: Boolean(getWindowGoogle()?.maps?.Map) });
        });
        existing.addEventListener("error", () => {
          window.__teamGoogleMapsPromise = undefined;
          resolve({ ok: false, reason: "script_error" });
        });
        return;
      }

      const callbackName = "__teamGoogleMapsReady";
      let settled = false;
      const finish = (res: GoogleMapsLoadResult) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        resolve(res);
      };

      const timeoutId = setTimeout(() => {
        if (!getWindowGoogle()?.maps?.Map) {
          window.__teamGoogleMapsPromise = undefined;
          finish({ ok: false, reason: "timeout" });
        }
      }, 9000);

      (window as any)[callbackName] = () => {
        if (window.__teamGoogleMapsAuthFailed || !getWindowGoogle()?.maps?.Map) {
          window.__teamGoogleMapsPromise = undefined;
          finish({ ok: false, reason: "auth_failed" });
          return;
        }
        finish({ ok: true });
      };

      const script = document.createElement("script");
      script.id = "team-google-maps-sdk";
      script.async = true;
      script.defer = true;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
        rawKey
      )}&v=weekly&region=IN&language=en&callback=${callbackName}`;
      script.onerror = () => {
        window.__teamGoogleMapsPromise = undefined;
        finish({ ok: false, reason: "network_error" });
      };
      document.head.appendChild(script);
    });
  })();

  return window.__teamGoogleMapsPromise;
}
