import { format } from "date-fns";

/**
 * Safely parses any date representation (ISO string, JS Date, Firestore Timestamp, Unix ms/sec) into a Date object.
 * Returns null if the value cannot be parsed or is invalid.
 */
export function parseDateSafe(val: any): Date | null {
  if (!val) return null;
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === "object") {
    if (typeof val.toDate === "function") {
      try {
        const d = val.toDate();
        return isNaN(d.getTime()) ? null : d;
      } catch {
        return null;
      }
    }
    const sec = val._seconds ?? val.seconds;
    if (typeof sec === "number") {
      const d = new Date(sec * 1000);
      return isNaN(d.getTime()) ? null : d;
    }
  }
  try {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

/**
 * Safely converts any date value to an ISO 8601 string.
 */
export function toIsoStringSafe(val: any): string | null {
  const d = parseDateSafe(val);
  return d ? d.toISOString() : null;
}

export const DEFAULT_TIME_ZONE = "Asia/Kolkata";

/**
 * Shifts a Date by N calendar days in IST and returns YYYY-MM-DD.
 * IST (UTC+5:30) has no daylight saving time, so adding N * 86400000 ms is exact.
 */
export function getOffsetDateIST(daysOffset: number = 0, baseDate: Date = new Date()): string {
  const shifted = new Date(baseDate.getTime() + daysOffset * 86400000);
  return formatDateIST(shifted);
}

/**
 * Safely formats any date value as an IST string (Asia/Kolkata).
 * Never throws and never silently falls back to the browser/server OS timezone.
 */
export function formatDateTimeIST(
  val: any,
  options: {
    mode?: "full" | "date" | "time" | "compact";
    locale?: string;
    includeZone?: boolean;
    fallback?: string;
  } = {}
): string {
  const { mode = "full", locale = "en", includeZone = true, fallback = "—" } = options;
  const d = parseDateSafe(val);
  if (!d) return fallback;

  const intlLocale = locale ? `${locale.replace(/-IN$/i, "")}-IN` : "en-IN";
  const fmtOptions: Intl.DateTimeFormatOptions =
    mode === "date"
      ? { timeZone: DEFAULT_TIME_ZONE, day: "2-digit", month: "short", year: "numeric" }
      : mode === "time"
        ? { timeZone: DEFAULT_TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: true }
        : mode === "compact"
          ? { timeZone: DEFAULT_TIME_ZONE, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true }
          : { timeZone: DEFAULT_TIME_ZONE, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true };

  let formatted = "";
  try {
    formatted = new Intl.DateTimeFormat(intlLocale, fmtOptions).format(d);
  } catch {
    try {
      formatted = new Intl.DateTimeFormat("en-IN", fmtOptions).format(d);
    } catch {
      return fallback;
    }
  }
  return includeZone && mode !== "date" ? `${formatted} IST` : formatted;
}

/**
 * Safely formats any date value with a relative label ("Just now", "5m ago", "2h ago", "3d ago")
 * plus an exact IST string for tooltips.
 */
export function formatRelativeIST(
  val: any,
  now: Date = new Date()
): { relative: string; exactIST: string; timestampMs: number } {
  const d = parseDateSafe(val);
  if (!d) return { relative: "—", exactIST: "Not recorded", timestampMs: 0 };

  const diffMs = now.getTime() - d.getTime();
  const absMs = Math.abs(diffMs);
  const mins = Math.floor(absMs / 60000);
  const hours = Math.floor(absMs / 3600000);
  const days = Math.floor(absMs / 86400000);

  let relative: string;
  if (mins < 1) {
    relative = "Just now";
  } else if (diffMs < 0) {
    relative = mins < 60 ? `in ${mins}m` : hours < 24 ? `in ${hours}h` : `in ${days}d`;
  } else {
    relative = mins < 60 ? `${mins}m ago` : hours < 24 ? `${hours}h ago` : `${days}d ago`;
  }

  return {
    relative,
    exactIST: formatDateTimeIST(d, { mode: "full", includeZone: true }),
    timestampMs: d.getTime(),
  };
}

/**
 * Safely formats any date value with date-fns format.
 * Returns the fallback string if the date is null or invalid. Never throws RangeError: Invalid time value.
 * Note: for UI displays that must stay locked to Indian Standard Time, prefer formatDateTimeIST().
 */
export function safeFormatDate(val: any, fmt: string = "dd MMM yyyy, hh:mm a", fallback: string = "—"): string {
  const d = parseDateSafe(val);
  if (!d) return fallback;
  try {
    return format(d, fmt);
  } catch {
    return fallback;
  }
}

/**
 * Formats any Date object as YYYY-MM-DD in Indian Standard Time (Asia/Kolkata).
 */
export function formatDateIST(date: Date): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(date);
  } catch {
    const istMs = date.getTime() + (5.5 * 60 * 60 * 1000);
    return new Date(istMs).toISOString().split("T")[0];
  }
}

/**
 * Returns today's date in YYYY-MM-DD formatted specifically in Indian Standard Time (Asia/Kolkata).
 * Eliminates UTC day boundary shifts.
 */
export function getTodayIST(): string {
  return formatDateIST(new Date());
}

/**
 * Returns current hour (0-23) in Indian Standard Time (Asia/Kolkata).
 */
export function getCurrentHourIST(): number {
  try {
    const str = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }).format(new Date());
    return parseInt(str, 10);
  } catch {
    const d = new Date();
    const istMs = d.getTime() + (5.5 * 60 * 60 * 1000);
    return new Date(istMs).getUTCHours();
  }
}

/**
 * Returns tomorrow's date in YYYY-MM-DD formatted in Indian Standard Time (Asia/Kolkata).
 */
export function getTomorrowIST(): string {
  try {
    const today = new Date();
    today.setDate(today.getDate() + 1);
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(today);
  } catch {
    const d = new Date();
    const istMs = d.getTime() + (5.5 * 60 * 60 * 1000) + (24 * 60 * 60 * 1000);
    return new Date(istMs).toISOString().split("T")[0];
  }
}

/**
 * Checks whether a date string (YYYY-MM-DD or ISO) is strictly before today in IST.
 */
export function isPastDateIST(val: any): boolean {
  if (!val) return false;
  const todayStr = getTodayIST();
  let dateStr = "";
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      dateStr = trimmed;
    } else {
      const parsed = parseDateSafe(trimmed);
      if (!parsed) return false;
      dateStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(parsed);
    }
  } else {
    const parsed = parseDateSafe(val);
    if (!parsed) return false;
    dateStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(parsed);
  }
  return Boolean(dateStr && dateStr < todayStr);
}

/**
 * Formats a product's last price update timestamp into IST date/time, relative days/time ago,
 * and freshness tier ("fresh" <= 7d, "aging" 8-30d, "stale" > 30d).
 */
export function formatPriceFreshness(
  val: any,
  now: Date = new Date()
): {
  label: string;
  exactIST: string;
  daysAgo: number;
  timestampMs: number;
  tier: "fresh" | "aging" | "stale" | "unknown";
} {
  const d = parseDateSafe(val);
  if (!d) {
    return {
      label: "Unknown",
      exactIST: "Not recorded",
      daysAgo: 9999,
      timestampMs: 0,
      tier: "unknown",
    };
  }

  const diffMs = Math.max(0, now.getTime() - d.getTime());
  const minsAgo = Math.floor(diffMs / 60000);
  const hoursAgo = Math.floor(diffMs / 3600000);
  const daysAgo = Math.floor(diffMs / 86400000);

  let label = `${daysAgo}d ago`;
  if (minsAgo < 1) label = "Just now";
  else if (minsAgo < 60) label = `${minsAgo}m ago`;
  else if (hoursAgo < 24) label = `${hoursAgo}h ago`;
  else if (daysAgo === 0) label = "Today";
  else if (daysAgo === 1) label = "1d ago";

  let exactIST = "";
  try {
    exactIST =
      d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }) + " IST";
  } catch {
    exactIST = d.toISOString();
  }

  const tier: "fresh" | "aging" | "stale" =
    daysAgo <= 7 ? "fresh" : daysAgo <= 30 ? "aging" : "stale";

  return {
    label,
    exactIST,
    daysAgo,
    timestampMs: d.getTime(),
    tier,
  };
}
export function isPastSlotIST(dateStr: string, slotStr?: string): boolean {
  if (isPastDateIST(dateStr)) return true;
  if (!dateStr || dateStr !== getTodayIST() || !slotStr) return false;
  const hour = getCurrentHourIST();
  const lower = slotStr.toLowerCase();
  if (lower.includes("morning") || lower.includes("10:00 am") || lower.includes("10_1")) {
    return hour >= 13;
  }
  if (lower.includes("afternoon") || lower.includes("01:00 pm") || lower.includes("2_5")) {
    return hour >= 17;
  }
  if (lower.includes("evening") || lower.includes("05:00 pm") || lower.includes("5_7")) {
    return hour >= 20;
  }
  return false;
}
