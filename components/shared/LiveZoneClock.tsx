"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { DEFAULT_TIME_ZONE } from "@/lib/date-utils";

interface LiveZoneClockProps {
  /** Timezone identifier (defaults to Asia/Kolkata / IST). */
  timeZone?: string;
  /** Zone short label appended to time (defaults to "IST"). */
  zoneLabel?: string;
  /** "full" shows date + time + zone; "time" shows time + zone; "date" shows date + zone. */
  variant?: "full" | "time" | "date";
  /** Optional className override for the pill container. */
  className?: string;
  /** Show subtle clock icon. */
  showIcon?: boolean;
}

function formatNow(
  now: Date,
  locale: string,
  timeZone: string,
  variant: "full" | "time" | "date"
): { display: string; fullTitle: string } {
  const intlLocale = locale ? `${locale.replace(/-IN$/i, "")}-IN` : "en-IN";
  const safeFormat = (opts: Intl.DateTimeFormatOptions) => {
    try {
      return new Intl.DateTimeFormat(intlLocale, { timeZone, ...opts }).format(now);
    } catch {
      return new Intl.DateTimeFormat("en-IN", { timeZone, ...opts }).format(now);
    }
  };

  const datePart = safeFormat({ day: "2-digit", month: "short", year: "numeric" });
  const timePart = safeFormat({ hour: "2-digit", minute: "2-digit", hour12: true });
  const fullTitle = `${datePart}, ${timePart}`;

  if (variant === "date") return { display: datePart, fullTitle };
  if (variant === "time") return { display: timePart, fullTitle };
  return { display: `${datePart} · ${timePart}`, fullTitle };
}

/**
 * Hydration-safe live timezone clock aligned to the top of each minute.
 * Uses minimal re-renders (1 tick/min) and respects Indian Standard Time by default.
 */
export function LiveZoneClock({
  timeZone = DEFAULT_TIME_ZONE,
  zoneLabel = "IST",
  variant = "full",
  className = "",
  showIcon = true,
}: LiveZoneClockProps) {
  const { locale } = useTranslation();
  const [formatted, setFormatted] = useState<{ display: string; fullTitle: string } | null>(null);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const tick = () => {
      const now = new Date();
      setFormatted(formatNow(now, locale || "en", timeZone, variant));
      // Align next tick to the start of the next minute (+200ms buffer)
      const msUntilNextMinute = 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 200;
      timeoutId = setTimeout(tick, Math.max(1000, msUntilNextMinute));
    };

    tick();
    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [locale, timeZone, variant]);

  if (!formatted) return null;

  return (
    <span
      title={`${formatted.fullTitle} ${zoneLabel} (${timeZone})`}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-[var(--border,#E2E6ED)] bg-[var(--surface2,#F4F6F9)] dark:bg-zinc-900/70 dark:border-zinc-800 text-[11px] font-medium text-[var(--muted,#64748B)] dark:text-zinc-400 font-mono tabular-nums whitespace-nowrap shrink-0 ${className}`}
    >
      {showIcon && <Clock className="w-3 h-3 shrink-0 opacity-75" />}
      <span>{formatted.display}</span>
      <span className="text-[10px] font-bold tracking-wide text-[#0057D9] dark:text-blue-400">
        {zoneLabel}
      </span>
    </span>
  );
}
