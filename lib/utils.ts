import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Safely extracts a user-readable error message from any error response,
 * Error object, or unknown exception.
 * Guarantees that "[object Object]" will NEVER be returned or shown in toasts/alerts.
 */
export function extractErrorMessage(err: unknown, fallback = "An unexpected error occurred. Please try again."): string {
  if (!err) return fallback;

  if (typeof err === "string") {
    const trimmed = err.trim();
    if (!trimmed || trimmed === "[object Object]") return fallback;
    return trimmed;
  }

  if (typeof err === "object") {
    const anyErr = err as Record<string, any>;

    // 1. Nested ApiResponse.error format: { error: { message: "...", code: "..." } }
    if (anyErr.error && typeof anyErr.error === "object") {
      if (typeof anyErr.error.message === "string" && anyErr.error.message.trim() && anyErr.error.message !== "[object Object]") {
        return anyErr.error.message.trim();
      }
      if (typeof anyErr.error.error === "string" && anyErr.error.error.trim() && anyErr.error.error !== "[object Object]") {
        return anyErr.error.error.trim();
      }
    }

    // 2. Direct error property as string: { error: "Something went wrong" }
    if (typeof anyErr.error === "string" && anyErr.error.trim() && anyErr.error !== "[object Object]") {
      return anyErr.error.trim();
    }

    // 3. Direct message property: { message: "..." } or instance of Error
    if (typeof anyErr.message === "string" && anyErr.message.trim() && anyErr.message !== "[object Object]") {
      return anyErr.message.trim();
    }

    // 4. Details property (often used in validation errors): { details: "..." }
    if (typeof anyErr.details === "string" && anyErr.details.trim() && anyErr.details !== "[object Object]") {
      return anyErr.details.trim();
    }

    // 5. Array of validation errors or zod issues: { details: [ { message: "..." } ] }
    if (Array.isArray(anyErr.details) && anyErr.details.length > 0) {
      const firstDetail = anyErr.details[0];
      if (typeof firstDetail === "string" && firstDetail.trim() && firstDetail !== "[object Object]") {
        return firstDetail.trim();
      }
      if (typeof firstDetail?.message === "string" && firstDetail.message.trim() && firstDetail.message !== "[object Object]") {
        return firstDetail.message.trim();
      }
    }

    // 6. Payment gateway error descriptions (e.g. Razorpay, Cashfree)
    if (typeof anyErr.description === "string" && anyErr.description.trim() && anyErr.description !== "[object Object]") {
      return anyErr.description.trim();
    }
  }

  return fallback;
}

/**
 * Safely extracts a 6-digit/text pincode string from either a string, number,
 * or Firestore address object ({ pincode, city, district, state }).
 * Never returns "[object Object]" or throws on React rendering.
 */
export function formatPincodeSafe(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string" || typeof value === "number") {
    const cleaned = String(value).trim();
    if (!cleaned || cleaned === "[object Object]" || cleaned.toLowerCase() === "unknown") {
      return fallback;
    }
    return cleaned;
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (obj.pincode !== undefined && obj.pincode !== null) {
      return formatPincodeSafe(obj.pincode, fallback);
    }
  }
  return fallback;
}

/**
 * Safely formats any Firestore address field (string or nested object such as
 * { pincode, city, district, state } / { full_address, street, landmark1, ... })
 * into a human-readable string. Prevents React error #31 and "[object Object]".
 */
export function formatAddressSafe(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed === "[object Object]" || trimmed.toLowerCase() === "unknown") {
      return fallback;
    }
    return trimmed;
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const clean = (v: unknown): string => {
      if (typeof v !== "string" && typeof v !== "number") return "";
      const s = String(v).trim();
      if (!s || s === "[object Object]" || ["unknown", "null", "undefined"].includes(s.toLowerCase())) {
        return "";
      }
      return s;
    };

    const pin = formatPincodeSafe(obj.pincode);
    const full = clean(obj.full_address);
    if (full) {
      return pin && !full.includes(pin) ? `${full} (${pin})` : full;
    }

    const rawParts = [
      clean(obj.address_line1),
      clean(obj.address_line2),
      clean(obj.street),
      clean(obj.landmark1),
      clean(obj.area),
      clean(obj.city),
      clean(obj.district),
      clean(obj.state),
    ].filter(Boolean);

    const uniqueParts: string[] = [];
    for (const part of rawParts) {
      if (!uniqueParts.some((p) => p.toLowerCase() === part.toLowerCase())) {
        uniqueParts.push(part);
      }
    }

    if (uniqueParts.length === 0) {
      return pin || fallback;
    }
    const base = uniqueParts.join(", ");
    return pin && !base.includes(pin) ? `${base} (${pin})` : base;
  }
  return fallback;
}

/**
 * Deduplicates repeated comma-separated address segments (case-insensitive)
 * such as "Niwaru Road, Niwaru Road, Jaipur, Rajasthan, 302012, Jaipur"
 * -> "Niwaru Road, Jaipur, Rajasthan, 302012".
 */
export function dedupeAddressParts(raw?: string | null): string {
  if (!raw) return "";
  const cleanedRaw = String(raw).trim();
  if (!cleanedRaw || cleanedRaw === "[object Object]") return "";

  const seenExact = new Set<string>();
  const out: string[] = [];

  for (const part of cleanedRaw.split(",")) {
    let trimmed = part.trim().replace(/\s+/g, " ");
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (["unknown", "null", "undefined", "[object object]"].includes(lower)) continue;

    // Strip a redundant leading city token when formatted like "Jaipur - 302012" or "Jaipur 302012"
    // only if that exact city token already appeared earlier as a standalone segment.
    const cityPinMatch = trimmed.match(/^(.+?)\s*[-–]?\s*(\d{6})$/);
    if (cityPinMatch) {
      const leadToken = cityPinMatch[1].trim().toLowerCase();
      if (leadToken && seenExact.has(leadToken)) {
        trimmed = cityPinMatch[2];
      }
    }

    const finalKey = trimmed.toLowerCase();
    if (seenExact.has(finalKey)) continue;
    seenExact.add(finalKey);
    out.push(trimmed);
  }

  return out.join(", ");
}
