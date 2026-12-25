"use client";

import { formatDateTimeIST, formatRelativeIST, parseDateSafe } from "@/lib/date-utils";

interface TimestampProps {
  value: any;
  /**
   * - "full": "25 Dec 2026, 09:30 AM IST"
   * - "compact": "25 Dec, 09:30 AM IST"
   * - "date": "25 Dec 2026"
   * - "time": "09:30 AM IST"
   * - "relative": "2h ago" (hover tooltip shows full IST timestamp)
   * - "relative+full": "2h ago · 25 Dec, 09:30 AM IST"
   */
  mode?: "full" | "compact" | "date" | "time" | "relative" | "relative+full";
  fallback?: string;
  className?: string;
  locale?: string;
}

/**
 * Consistent IST-locked timestamp display with exact hover tooltip.
 */
export function Timestamp({
  value,
  mode = "compact",
  fallback = "—",
  className = "",
  locale = "en",
}: TimestampProps) {
  const parsed = parseDateSafe(value);
  if (!parsed) {
    return <span className={className}>{fallback}</span>;
  }

  const exactIST = formatDateTimeIST(parsed, { mode: "full", locale, includeZone: true });

  let display = exactIST;
  if (mode === "relative") {
    display = formatRelativeIST(parsed).relative;
  } else if (mode === "relative+full") {
    const rel = formatRelativeIST(parsed).relative;
    const compact = formatDateTimeIST(parsed, { mode: "compact", locale, includeZone: true });
    display = `${rel} · ${compact}`;
  } else if (mode !== "full") {
    display = formatDateTimeIST(parsed, { mode, locale, includeZone: mode !== "date" });
  }

  return (
    <time
      dateTime={parsed.toISOString()}
      title={exactIST}
      className={`tabular-nums ${className}`}
    >
      {display}
    </time>
  );
}
