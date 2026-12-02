/**
 * @file secure-easy/lib/vendor/sync-schedule.ts
 * @description Pure IST schedule evaluation & idempotency helper for Automated Vendor Sync.
 * Evaluates frequency (daily/weekly), IST day-of-week, and IST HH:MM timing window.
 */

import type { VendorSyncSettings } from "@/types";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export interface ISTClockParts {
  dateStr: string;
  dayOfWeek: number;
  dayName: string;
  hour: number;
  minute: number;
  minutesSinceMidnight: number;
}

export interface ScheduleEvaluationResult {
  shouldRun: boolean;
  reason: string;
  ist: ISTClockParts;
  scheduleKey: string;
}

/**
 * Returns deterministic Indian Standard Time (UTC+05:30, no DST) calendar and clock components.
 */
export function getISTClockParts(date: Date = new Date()): ISTClockParts {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");
  const dayOfWeek = ist.getUTCDay();
  const hour = ist.getUTCHours();
  const minute = ist.getUTCMinutes();

  return {
    dateStr: `${year}-${month}-${day}`,
    dayOfWeek,
    dayName: DAY_NAMES[dayOfWeek] || "Sunday",
    hour,
    minute,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

/**
 * Parses HH:MM schedule string safely, defaulting to 03:00 on invalid input.
 */
export function parseScheduleTime(scheduleTime?: string): { hour: number; minute: number; normalized: string } {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((scheduleTime || "").trim());
  const hour = match ? parseInt(match[1], 10) : 3;
  const minute = match ? parseInt(match[2], 10) : 0;
  return {
    hour,
    minute,
    normalized: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
  };
}

/**
 * Evaluates whether the scheduled vendor sync should execute at `now` in IST.
 * Manual triggers bypass enabled/day/time guards; scheduled runs match within a 60-minute window
 * after `schedule_time` IST and enforce once-per-schedule-per-day idempotency.
 */
export function evaluateVendorSyncSchedule(
  settings: VendorSyncSettings,
  now: Date = new Date(),
  isManualTrigger: boolean = false
): ScheduleEvaluationResult {
  const ist = getISTClockParts(now);
  const { hour: schedHour, minute: schedMinute, normalized: normalizedTime } = parseScheduleTime(settings.schedule_time);
  const scheduledDay = typeof settings.schedule_day_of_week === "number" ? settings.schedule_day_of_week : 0;
  const scheduleKey = `${settings.frequency}:${scheduledDay}:${normalizedTime}`;

  if (isManualTrigger) {
    return {
      shouldRun: true,
      reason: "Manual admin sync triggered.",
      ist,
      scheduleKey,
    };
  }

  if (!settings.enabled) {
    return {
      shouldRun: false,
      reason: "Automated vendor sync is paused by Admin in Settings.",
      ist,
      scheduleKey,
    };
  }

  if (settings.frequency === "manual") {
    return {
      shouldRun: false,
      reason: "Sync frequency is set to manual only.",
      ist,
      scheduleKey,
    };
  }

  if (settings.frequency === "weekly" && ist.dayOfWeek !== scheduledDay) {
    const scheduledDayName = DAY_NAMES[scheduledDay] || `day ${scheduledDay}`;
    return {
      shouldRun: false,
      reason: `Weekly schedule active (runs every ${scheduledDayName}). Today is ${ist.dayName} (IST).`,
      ist,
      scheduleKey,
    };
  }

  const schedMinutes = schedHour * 60 + schedMinute;

  if (settings.last_run_at) {
    const lastDate = new Date(settings.last_run_at);
    if (!isNaN(lastDate.getTime())) {
      const lastIst = getISTClockParts(lastDate);
      if (lastIst.dateStr === ist.dateStr) {
        if (
          settings.last_run_schedule_key === scheduleKey ||
          (!settings.last_run_schedule_key && lastIst.minutesSinceMidnight >= schedMinutes)
        ) {
          return {
            shouldRun: false,
            reason: `Already executed scheduled sync today (${ist.dateStr} IST) for ${normalizedTime}.`,
            ist,
            scheduleKey,
          };
        }
      }
    }
  }

  const diffMinutes = ist.minutesSinceMidnight - schedMinutes;
  if (diffMinutes < 0) {
    return {
      shouldRun: false,
      reason: `Scheduled for ${normalizedTime} IST; current IST time is ${String(ist.hour).padStart(2, "0")}:${String(ist.minute).padStart(2, "0")}.`,
      ist,
      scheduleKey,
    };
  }

  if (diffMinutes >= 60) {
    return {
      shouldRun: false,
      reason: `Scheduled window (${normalizedTime} IST + 59m) has elapsed for today.`,
      ist,
      scheduleKey,
    };
  }

  return {
    shouldRun: true,
    reason: `Matched scheduled ${settings.frequency} window (${normalizedTime} IST).`,
    ist,
    scheduleKey,
  };
}
