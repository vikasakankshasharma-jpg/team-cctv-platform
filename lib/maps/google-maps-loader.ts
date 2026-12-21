/**
 * @file lib/maps/google-maps-loader.ts
 * @description Lazy singleton loader for the official Google Dynamic Maps JS SDK.
 *
 * - 100% ToS-safe: loads ONLY official Google Maps JS API for live visual display.
 * - ZERO caching/scraping/storage of Google map tiles or API responses.
 * - Checks `/api/geo/map-load` (80% free-tier cap = 56,000 / 70,000 India free calls/mo).
 * - Includes a pub/sub auth-failure emitter so if Google fires `window.gm_authFailure()`
 *   asynchronously AFTER the SDK callback already resolved, every mounted map instance
 *   immediately switches to the clean free OSM / CartoDB Voyager fallback (no stuck
 *   "For development purposes only" watermark or "Do you own this website?" popup).
 */

export interface GoogleMapsLoadResult {
  ok: boolean;
  reason?: string;
}

type AuthFailureListener = (reason: string) => void;

declare global {
  interface Window {
    gm_authFailure?: () => void;
    __teamGoogleMapsPromise?: Promise<GoogleMapsLoadResult>;
    __teamGoogleMapsAuthFailed?: boolean;
    __teamGoogleMapsAuthFailureListeners?: Set<AuthFailureListener>;
    __teamGoogleMapsAuthHookInstalled?: boolean;
  }
}

const getWindowGoogle = () => (typeof window !== "undefined" ? (window as any).google : undefined);

function getFailureListeners(): Set<AuthFailureListener> {
  if (!window.__teamGoogleMapsAuthFailureListeners) {
    window.__teamGoogleMapsAuthFailureListeners = new Set();
  }
  return window.__teamGoogleMapsAuthFailureListeners;
}

export function subscribeGoogleMapsAuthFailure(listener: AuthFailureListener): () => void {
  if (typeof window === "undefined") return () => {};
  if (window.__teamGoogleMapsAuthFailed) {
    listener("gm_auth_failure");
    return () => {};
  }
  const set = getFailureListeners();
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

export function notifyGoogleMapsAuthFailure(reason: string = "gm_auth_failure"): void {
  if (typeof window === "undefined") return;
  if (window.__teamGoogleMapsAuthFailed) return;
  window.__teamGoogleMapsAuthFailed = true;
  window.__teamGoogleMapsPromise = undefined;
  const set = getFailureListeners();
  set.forEach((cb) => {
    try {
      cb(reason);
    } catch {}
  });
}

function installGlobalAuthFailureHook(): void {
  if (typeof window === "undefined" || window.__teamGoogleMapsAuthHookInstalled) return;
  window.__teamGoogleMapsAuthHookInstalled = true;
  const prevAuthFailure = window.gm_authFailure;
  window.gm_authFailure = () => {
    notifyGoogleMapsAuthFailure("gm_auth_failure");
    try {
      if (typeof prevAuthFailure === "function") prevAuthFailure();
    } catch {}
  };
}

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
    return { allowed: true };
  }
}

export function recordDynamicMapLoadOncePerWidget(widgetKey: string): void {
  if (typeof window === "undefined") return;
  // Wait briefly so auth failures don't falsely increment our quota counter
  window.setTimeout(() => {
    if (window.__teamGoogleMapsAuthFailed) return;
    try {
      const storageKey = `team_gmap_loaded_${widgetKey}`;
      if (window.sessionStorage.getItem(storageKey)) return;
      window.sessionStorage.setItem(storageKey, "1");
      fetch("/api/geo/map-load", { method: "POST", keepalive: true }).catch(() => {});
    } catch {
      // sessionStorage unavailable (private browsing)
    }
  }, 1500);
}

/**
 * Watches a Google Map DOM container for Google's injected `.gm-err-container` popup
 * in case an API key/billing error occurs without firing `gm_authFailure` first.
 */
export function observeGoogleMapErrorOverlay(
  container: HTMLElement | null,
  onError: (reason: string) => void
): () => void {
  if (!container || typeof MutationObserver === "undefined") return () => {};
  const check = () => {
    if (container.querySelector(".gm-err-container, .gm-err-content")) {
      notifyGoogleMapsAuthFailure("gm_err_container");
      onError("gm_err_container");
      return true;
    }
    return false;
  };
  if (check()) return () => {};
  const observer = new MutationObserver(() => {
    if (check()) observer.disconnect();
  });
  observer.observe(container, { childList: true, subtree: true });
  return () => observer.disconnect();
}

export function loadGoogleMapsSdk(): Promise<GoogleMapsLoadResult> {
  if (typeof window === "undefined") {
    return Promise.resolve({ ok: false, reason: "ssr" });
  }

  installGlobalAuthFailureHook();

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
      const unsub = subscribeGoogleMapsAuthFailure((reason) => {
        resolve({ ok: false, reason });
      });

      const existing = document.getElementById("team-google-maps-sdk") as HTMLScriptElement | null;
      if (existing) {
        existing.addEventListener("load", () => {
          unsub();
          if (window.__teamGoogleMapsAuthFailed) resolve({ ok: false, reason: "auth_failed" });
          else resolve({ ok: Boolean(getWindowGoogle()?.maps?.Map) });
        });
        existing.addEventListener("error", () => {
          unsub();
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
        unsub();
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
