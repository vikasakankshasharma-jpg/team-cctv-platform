import { DEFAULT_TIME_ZONE, formatDateIST, parseDateSafe } from "@/lib/date-utils";

export type TimeRangePreset =
  | "all"
  | "overdue"
  | "1h"
  | "4h"
  | "6h"
  | "24h"
  | "today"
  | "yesterday"
  | "tomorrow"
  | "7d"
  | "30d"
  | "next_7d"
  | "this_week"
  | "last_week"
  | "next_week"
  | "this_month"
  | "last_month"
  | "next_month"
  | "this_quarter"
  | "last_quarter"
  | "this_fy"
  | "last_fy"
  | "custom";

export type TimeFilterMode =
  | "analytics"
  | "leads"
  | "followup"
  | "inbox"
  | "schedule"
  | "support"
  | "amc"
  | "finance";

export interface TimeRangeValue {
  preset: TimeRangePreset;
  /** Inclusive IST start date (YYYY-MM-DD) or datetime-local (YYYY-MM-DDTHH:mm) for custom range */
  customFrom?: string;
  /** Inclusive IST end date (YYYY-MM-DD) or datetime-local (YYYY-MM-DDTHH:mm) for custom range */
  customTo?: string;
}

export interface PresetOption {
  id: TimeRangePreset;
  label: string;
  shortLabel: string;
  group: "quick" | "live" | "past" | "upcoming" | "financial";
}

export const ALL_PRESETS: Record<TimeRangePreset, PresetOption> = {
  all: { id: "all", label: "All Time", shortLabel: "All", group: "quick" },
  overdue: { id: "overdue", label: "Overdue", shortLabel: "Overdue", group: "upcoming" },
  "1h": { id: "1h", label: "Last 1 Hour", shortLabel: "1h", group: "live" },
  "4h": { id: "4h", label: "Last 4 Hours", shortLabel: "4h", group: "live" },
  "6h": { id: "6h", label: "Last 6 Hours", shortLabel: "6h", group: "live" },
  "24h": { id: "24h", label: "Last 24 Hours", shortLabel: "24h", group: "live" },
  today: { id: "today", label: "Today (IST)", shortLabel: "Today", group: "quick" },
  yesterday: { id: "yesterday", label: "Yesterday", shortLabel: "Yesterday", group: "past" },
  tomorrow: { id: "tomorrow", label: "Tomorrow", shortLabel: "Tomorrow", group: "upcoming" },
  "7d": { id: "7d", label: "Last 7 Days", shortLabel: "7D", group: "past" },
  "30d": { id: "30d", label: "Last 30 Days", shortLabel: "30D", group: "past" },
  next_7d: { id: "next_7d", label: "Next 7 Days", shortLabel: "Next 7D", group: "upcoming" },
  this_week: { id: "this_week", label: "This Week (Mon–Sun)", shortLabel: "This Wk", group: "past" },
  last_week: { id: "last_week", label: "Last Week", shortLabel: "Last Wk", group: "past" },
  next_week: { id: "next_week", label: "Next Week", shortLabel: "Next Wk", group: "upcoming" },
  this_month: { id: "this_month", label: "This Month", shortLabel: "This Mo", group: "past" },
  last_month: { id: "last_month", label: "Last Month", shortLabel: "Last Mo", group: "past" },
  next_month: { id: "next_month", label: "Next Month", shortLabel: "Next Mo", group: "upcoming" },
  this_quarter: { id: "this_quarter", label: "This Quarter (FY)", shortLabel: "This Qtr", group: "financial" },
  last_quarter: { id: "last_quarter", label: "Last Quarter (FY)", shortLabel: "Last Qtr", group: "financial" },
  this_fy: { id: "this_fy", label: "This FY (Apr–Mar)", shortLabel: "This FY", group: "financial" },
  last_fy: { id: "last_fy", label: "Last FY (Apr–Mar)", shortLabel: "Last FY", group: "financial" },
  custom: { id: "custom", label: "Custom Range", shortLabel: "Custom", group: "quick" },
};

export const MODE_CONFIG: Record<
  TimeFilterMode,
  { quick: TimeRangePreset[]; more: TimeRangePreset[] }
> = {
  analytics: {
    quick: ["all", "today", "7d", "30d", "this_month"],
    more: ["1h", "6h", "24h", "yesterday", "this_week", "last_week", "last_month", "this_quarter", "last_quarter", "this_fy", "last_fy"],
  },
  leads: {
    quick: ["all", "today", "yesterday", "7d", "30d"],
    more: ["1h", "4h", "24h", "this_week", "last_week", "this_month", "last_month", "this_quarter", "this_fy"],
  },
  followup: {
    quick: ["all", "overdue", "today", "tomorrow", "next_7d"],
    more: ["this_week", "next_week", "this_month", "next_month", "yesterday", "7d"],
  },
  inbox: {
    quick: ["all", "1h", "4h", "24h", "today"],
    more: ["6h", "yesterday", "7d", "30d"],
  },
  schedule: {
    quick: ["all", "overdue", "today", "tomorrow", "next_7d"],
    more: ["this_week", "next_week", "this_month", "next_month", "yesterday", "7d"],
  },
  support: {
    quick: ["all", "today", "yesterday", "7d", "30d"],
    more: ["4h", "24h", "this_week", "last_week", "this_month", "last_month"],
  },
  amc: {
    quick: ["all", "overdue", "next_7d", "next_month", "this_quarter"],
    more: ["today", "tomorrow", "next_week", "this_month", "last_month"],
  },
  finance: {
    quick: ["all", "this_month", "last_month", "this_quarter", "this_fy"],
    more: ["today", "yesterday", "7d", "30d", "last_quarter", "last_fy"],
  },
};

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Returns year, month (1-12), day (1-31), and weekday (0=Sun..6=Sat) in IST. */
export function getISTParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  weekday: number;
} {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
  };
}

/** Converts an IST calendar date (year, month 1-12, day 1-31) + optional time to UTC epoch ms. */
function istToUtcMs(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  ms = 0
): number {
  return Date.UTC(year, month - 1, day, hour, minute, second, ms) - IST_OFFSET_MS;
}

function parseISTDateInput(val?: string, endOfDayIfDateOnly = false): number | null {
  if (!val) return null;
  const trimmed = val.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return endOfDayIfDateOnly
      ? istToUtcMs(Number(y), Number(m), Number(d), 23, 59, 59, 999)
      : istToUtcMs(Number(y), Number(m), Number(d), 0, 0, 0, 0);
  }
  const dtMatch = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(trimmed);
  if (dtMatch) {
    const [, y, m, d, hh, mm] = dtMatch;
    return endOfDayIfDateOnly
      ? istToUtcMs(Number(y), Number(m), Number(d), Number(hh), Number(mm), 59, 999)
      : istToUtcMs(Number(y), Number(m), Number(d), Number(hh), Number(mm), 0, 0);
  }
  const parsed = parseDateSafe(trimmed);
  return parsed ? parsed.getTime() : null;
}

export interface ResolvedTimeBounds {
  startMs: number | null;
  endMs: number | null;
  label: string;
}

/** Resolves any preset (or custom range) into exact UTC millisecond bounds aligned to IST (Asia/Kolkata). */
export function resolveTimeRangeIST(
  value: TimeRangeValue,
  now: Date = new Date()
): ResolvedTimeBounds {
  const { preset, customFrom, customTo } = value;
  const { year, month, day, weekday } = getISTParts(now);
  const startOfToday = istToUtcMs(year, month, day, 0, 0, 0, 0);
  const endOfToday = istToUtcMs(year, month, day, 23, 59, 59, 999);
  const DAY = 86400000;
  const HOUR = 3600000;
  // Monday=0 .. Sunday=6
  const monOffset = (weekday + 6) % 7;

  // Indian Financial Year starts April 1
  const fyStartYear = month >= 4 ? year : year - 1;
  // Indian Fiscal Quarter: Q1 Apr-Jun (4-6), Q2 Jul-Sep (7-9), Q3 Oct-Dec (10-12), Q4 Jan-Mar (1-3)
  const fyQtrStartMonth = month >= 4 && month <= 6 ? 4 : month >= 7 && month <= 9 ? 7 : month >= 10 ? 10 : 1;
  const fyQtrStartYear = fyQtrStartMonth === 1 ? year : year;
  const fyQtrNum = fyQtrStartMonth === 4 ? 1 : fyQtrStartMonth === 7 ? 2 : fyQtrStartMonth === 10 ? 3 : 4;

  switch (preset) {
    case "all":
      return { startMs: null, endMs: null, label: "All Time" };
    case "overdue":
      return { startMs: null, endMs: startOfToday - 1, label: "Overdue (Before Today IST)" };
    case "1h":
      return { startMs: now.getTime() - HOUR, endMs: now.getTime(), label: "Last 1 Hour" };
    case "4h":
      return { startMs: now.getTime() - 4 * HOUR, endMs: now.getTime(), label: "Last 4 Hours" };
    case "6h":
      return { startMs: now.getTime() - 6 * HOUR, endMs: now.getTime(), label: "Last 6 Hours" };
    case "24h":
      return { startMs: now.getTime() - 24 * HOUR, endMs: now.getTime(), label: "Last 24 Hours" };
    case "today":
      return { startMs: startOfToday, endMs: endOfToday, label: `Today (${formatDateIST(now)})` };
    case "yesterday":
      return {
        startMs: startOfToday - DAY,
        endMs: startOfToday - 1,
        label: "Yesterday",
      };
    case "tomorrow":
      return {
        startMs: endOfToday + 1,
        endMs: endOfToday + DAY,
        label: "Tomorrow",
      };
    case "7d":
      return {
        startMs: startOfToday - 6 * DAY,
        endMs: endOfToday,
        label: "Last 7 Days",
      };
    case "30d":
      return {
        startMs: startOfToday - 29 * DAY,
        endMs: endOfToday,
        label: "Last 30 Days",
      };
    case "next_7d":
      return {
        startMs: startOfToday,
        endMs: endOfToday + 6 * DAY,
        label: "Next 7 Days",
      };
    case "this_week":
      return {
        startMs: startOfToday - monOffset * DAY,
        endMs: startOfToday + (6 - monOffset) * DAY + (DAY - 1),
        label: "This Week (Mon–Sun)",
      };
    case "last_week":
      return {
        startMs: startOfToday - (monOffset + 7) * DAY,
        endMs: startOfToday - monOffset * DAY - 1,
        label: "Last Week",
      };
    case "next_week":
      return {
        startMs: startOfToday + (7 - monOffset) * DAY,
        endMs: startOfToday + (13 - monOffset) * DAY + (DAY - 1),
        label: "Next Week",
      };
    case "this_month":
      return {
        startMs: istToUtcMs(year, month, 1, 0, 0, 0, 0),
        endMs: istToUtcMs(year, month + 1, 0, 23, 59, 59, 999),
        label: new Intl.DateTimeFormat("en-IN", { timeZone: DEFAULT_TIME_ZONE, month: "short", year: "numeric" }).format(now),
      };
    case "last_month": {
      const startMs = istToUtcMs(year, month - 1, 1, 0, 0, 0, 0);
      const endMs = istToUtcMs(year, month, 0, 23, 59, 59, 999);
      const ref = new Date(startMs + IST_OFFSET_MS);
      const label = new Intl.DateTimeFormat("en-IN", { timeZone: DEFAULT_TIME_ZONE, month: "short", year: "numeric" }).format(ref);
      return { startMs, endMs, label };
    }
    case "next_month": {
      const startMs = istToUtcMs(year, month + 1, 1, 0, 0, 0, 0);
      const endMs = istToUtcMs(year, month + 2, 0, 23, 59, 59, 999);
      const ref = new Date(startMs + IST_OFFSET_MS);
      const label = new Intl.DateTimeFormat("en-IN", { timeZone: DEFAULT_TIME_ZONE, month: "short", year: "numeric" }).format(ref);
      return { startMs, endMs, label };
    }
    case "this_quarter":
      return {
        startMs: istToUtcMs(fyQtrStartYear, fyQtrStartMonth, 1, 0, 0, 0, 0),
        endMs: istToUtcMs(fyQtrStartYear, fyQtrStartMonth + 3, 0, 23, 59, 59, 999),
        label: `Q${fyQtrNum} FY${String(fyStartYear).slice(-2)}-${String(fyStartYear + 1).slice(-2)}`,
      };
    case "last_quarter": {
      const prevStartMonth = fyQtrStartMonth - 3;
      const startMs = istToUtcMs(fyQtrStartYear, prevStartMonth, 1, 0, 0, 0, 0);
      const endMs = istToUtcMs(fyQtrStartYear, prevStartMonth + 3, 0, 23, 59, 59, 999);
      const prevQtr = fyQtrNum === 1 ? 4 : fyQtrNum - 1;
      const prevFyStart = fyQtrNum === 1 ? fyStartYear - 1 : fyStartYear;
      return {
        startMs,
        endMs,
        label: `Q${prevQtr} FY${String(prevFyStart).slice(-2)}-${String(prevFyStart + 1).slice(-2)}`,
      };
    }
    case "this_fy":
      return {
        startMs: istToUtcMs(fyStartYear, 4, 1, 0, 0, 0, 0),
        endMs: istToUtcMs(fyStartYear + 1, 3, 31, 23, 59, 59, 999),
        label: `FY ${fyStartYear}-${String(fyStartYear + 1).slice(-2)}`,
      };
    case "last_fy":
      return {
        startMs: istToUtcMs(fyStartYear - 1, 4, 1, 0, 0, 0, 0),
        endMs: istToUtcMs(fyStartYear, 3, 31, 23, 59, 59, 999),
        label: `FY ${fyStartYear - 1}-${String(fyStartYear).slice(-2)}`,
      };
    case "custom": {
      const startMs = parseISTDateInput(customFrom, false);
      const endMs = parseISTDateInput(customTo, true);
      const shortFrom = customFrom ? customFrom.replace("T", " ") : "Start";
      const shortTo = customTo ? customTo.replace("T", " ") : "Now";
      return {
        startMs,
        endMs,
        label: customFrom || customTo ? `${shortFrom} → ${shortTo}` : "Custom Range",
      };
    }
    default:
      return { startMs: null, endMs: null, label: "All Time" };
  }
}

/**
 * Checks whether a timestamp or YYYY-MM-DD date falls within the active IST time range.
 * For date-only strings ("YYYY-MM-DD"), parses as IST midnight so date boundaries never drift.
 */
export function matchesTimeRange(
  val: any,
  range: TimeRangeValue,
  now: Date = new Date()
): boolean {
  if (!range || range.preset === "all") return true;
  const { startMs, endMs } = resolveTimeRangeIST(range, now);
  if (startMs === null && endMs === null) return true;

  if (!val) return false;
  let ts: number | null = null;
  if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    ts = parseISTDateInput(val, false);
  } else {
    const parsed = parseDateSafe(val);
    ts = parsed ? parsed.getTime() : null;
  }
  if (ts === null || Number.isNaN(ts)) return false;

  if (startMs !== null && ts < startMs) return false;
  if (endMs !== null && ts > endMs) return false;
  return true;
}

export function isValidPreset(p: string | null | undefined): p is TimeRangePreset {
  return Boolean(p && p in ALL_PRESETS);
}

export function parseTimeRangeFromParams(
  params: { get: (key: string) => string | null } | null | undefined,
  defaultPreset: TimeRangePreset = "all"
): TimeRangeValue {
  if (!params) return { preset: defaultPreset };
  const rawPreset = params.get("range");
  const preset: TimeRangePreset = isValidPreset(rawPreset) ? rawPreset : defaultPreset;
  return {
    preset,
    customFrom: params.get("from") || undefined,
    customTo: params.get("to") || undefined,
  };
}
