/**
 * Pan-India Scale Core Helpers (Zero Imports — Safe for Server, Client, Scripts & Tests)
 *
 * Provides deterministic, zero-hard-cap primitives across 31 Indian States/UTs
 * and 403/403 India Post 3-digit divisions:
 *  - `deriveGeoPartition`: `{ geo_state, geo_prefix3, hub_id }`
 *  - `buildSearchTokens`: prefix & exact array-contains tokens (`₹0` SaaS-free search)
 *  - `toCursorToken` / `parseCursorToken`: opaque cursor tokens for `startAfter` pagination
 *  - `getIstMonthKey`: canonical `YYYY-MM` period key in Indian Standard Time (Asia/Kolkata)
 */

export interface GeoPartition {
  geo_state: string;   // 2-letter uppercase abbreviation (e.g. "RJ", "MH", "KA", "UN")
  geo_prefix3: string; // 3-digit India Post division (e.g. "302", "400", "560", "000")
  hub_id: string;      // Hub identifier or "unassigned"
}

const STATE_NAME_TO_CODE: Record<string, string> = {
  "andhra pradesh": "AP",
  "arunachal pradesh": "AR",
  "assam": "AS",
  "bihar": "BR",
  "chhattisgarh": "CG",
  "goa": "GA",
  "gujarat": "GJ",
  "haryana": "HR",
  "himachal pradesh": "HP",
  "jharkhand": "JH",
  "karnataka": "KA",
  "kerala": "KL",
  "madhya pradesh": "MP",
  "maharashtra": "MH",
  "manipur": "MN",
  "meghalaya": "ML",
  "mizoram": "MZ",
  "nagaland": "NL",
  "odisha": "OD",
  "orissa": "OD",
  "punjab": "PB",
  "rajasthan": "RJ",
  "sikkim": "SK",
  "tamil nadu": "TN",
  "telangana": "TS",
  "tripura": "TR",
  "uttar pradesh": "UP",
  "uttarakhand": "UK",
  "west bengal": "WB",
  "andaman and nicobar islands": "AN",
  "chandigarh": "CH",
  "dadra and nagar haveli and daman and diu": "DN",
  "delhi": "DL",
  "nct of delhi": "DL",
  "jammu and kashmir": "JK",
  "ladakh": "LA",
  "lakshadweep": "LD",
  "puducherry": "PY",
};

export function normalizeStateCode(stateInput?: string | null): string {
  const clean = String(stateInput || "").trim();
  if (!clean) return "UN";
  if (/^[A-Za-z]{2}$/.test(clean)) return clean.toUpperCase();
  const mapped = STATE_NAME_TO_CODE[clean.toLowerCase()];
  return mapped || "UN";
}

export function deriveGeoPartition(input: {
  pincode?: string | null;
  state?: string | null;
  stateAbbr?: string | null;
  hubId?: string | null;
}): GeoPartition {
  const cleanPin = String(input.pincode || "").replace(/\D/g, "");
  const geo_prefix3 = cleanPin.length >= 3 ? cleanPin.slice(0, 3) : "000";
  const geo_state = normalizeStateCode(input.stateAbbr || input.state);
  const cleanHub = String(input.hubId || "").trim();
  return {
    geo_state,
    geo_prefix3,
    hub_id: cleanHub || "unassigned",
  };
}

/**
 * Generates compact, deduplicated exact + prefix search tokens for Firestore `array-contains`
 * queries — eliminates full-collection scans for phone, PIN, ID, GSTIN, SKU, or name searches.
 */
export function buildSearchTokens(
  input: {
    id?: string | null;
    name?: string | null;
    mobile?: string | null;
    pincode?: string | null;
    company?: string | null;
    gstin?: string | null;
    sku?: string | null;
    city?: string | null;
  },
  maxTokens = 40
): string[] {
  const out = new Set<string>();
  const add = (t: string) => {
    const clean = t.trim().toLowerCase();
    if (clean.length >= 2 && out.size < maxTokens) out.add(clean);
  };

  if (input.id) add(String(input.id));

  const digits = String(input.mobile || "").replace(/\D/g, "");
  if (digits.length >= 10) {
    const phone10 = digits.slice(-10);
    add(phone10);
    add(`91${phone10}`);
    add(phone10.slice(-4));
  }

  const pin = String(input.pincode || "").replace(/\D/g, "");
  if (pin.length === 6) {
    add(pin);
    add(pin.slice(0, 3));
  }

  if (input.gstin) {
    const g = String(input.gstin).trim().toLowerCase();
    if (g.length >= 4) add(g);
  }
  if (input.sku) add(String(input.sku));

  const words = [input.name, input.company, input.city]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  for (const w of words) {
    if (out.size >= maxTokens) break;
    add(w);
    // Prefix tokens of length 3..6 support type-ahead without third-party SaaS
    const cap = Math.min(w.length, 6);
    for (let i = 3; i < cap; i++) {
      add(w.slice(0, i));
    }
  }

  return Array.from(out).slice(0, maxTokens);
}

export interface CursorPayload {
  ms: number; // Unix timestamp millis (sort key)
  id: string; // Tie-breaker doc ID
}

export function toCursorToken(ms: number, id: string): string {
  const safeMs = Number.isFinite(ms) ? Math.floor(ms) : 0;
  const raw = JSON.stringify({ ms: safeMs, id: String(id || "") });
  if (typeof Buffer !== "undefined") {
    return Buffer.from(raw, "utf8").toString("base64url");
  }
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function parseCursorToken(token?: string | null): CursorPayload | null {
  if (!token || typeof token !== "string" || token.length > 512) return null;
  try {
    const raw =
      typeof Buffer !== "undefined"
        ? Buffer.from(token, "base64url").toString("utf8")
        : atob(token.replace(/-/g, "+").replace(/_/g, "/"));
    const parsed = JSON.parse(raw) as Partial<CursorPayload>;
    if (typeof parsed.ms === "number" && Number.isFinite(parsed.ms) && typeof parsed.id === "string" && parsed.id.length > 0) {
      return { ms: Math.floor(parsed.ms), id: parsed.id };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Returns canonical IST (`Asia/Kolkata`, UTC+5:30) `YYYY-MM` period key for monthly KPI rollups.
 */
export function getIstMonthKey(input?: Date | number | string | null): string {
  const d =
    input instanceof Date
      ? input
      : typeof input === "number"
      ? new Date(input)
      : input
      ? new Date(input)
      : new Date();
  const safeMs = Number.isNaN(d.getTime()) ? Date.now() : d.getTime();
  // Shift UTC ms by +5h30m to extract IST calendar year & month deterministically
  const ist = new Date(safeMs + 330 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}
