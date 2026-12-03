/**
 * @file secure-easy/lib/automation/schedule-evaluator.ts
 * @description Pure IST evaluation for Central Automation Control Plane jobs with Quiet Hours & idempotency.
 */

import { getISTClockParts, parseScheduleTime, type ISTClockParts } from "@/lib/vendor/sync-schedule";
import type { AutomationJobConfig, AutomationJobDefinition } from "./cron-registry";

export interface JobEvaluationResult {
  shouldRun: boolean;
  reason: string;
  slotKey: string;
  ist: ISTClockParts;
  blockedByQuietHours?: boolean;
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/**
 * Customer Quiet Hours in IST: 21:30 (21*60 + 30 = 1290) through 07:59 (8*60 = 480).
 * Automated customer-facing WhatsApp/SMS triggers are blocked inside this window.
 */
export function isWithinQuietHoursIST(ist: ISTClockParts): boolean {
  const mins = ist.minutesSinceMidnight;
  return mins >= 21 * 60 + 30 || mins < 8 * 60;
}

/**
 * Evaluates whether a configured automation job should run right now (`now`) in IST.
 */
export function evaluateJobSchedule(
  def: AutomationJobDefinition,
  config: AutomationJobConfig,
  now: Date = new Date(),
  isManualTrigger: boolean = false
): JobEvaluationResult {
  const ist = getISTClockParts(now);

  if (isManualTrigger) {
    return {
      shouldRun: true,
      reason: "Manual admin execution triggered.",
      slotKey: `manual:${ist.dateStr}:${ist.hour}:${ist.minute}`,
      ist,
    };
  }

  if (!config.enabled) {
    return {
      shouldRun: false,
      reason: "Paused by Admin.",
      slotKey: "",
      ist,
    };
  }

  if (config.frequency === "manual") {
    return {
      shouldRun: false,
      reason: "Configured for manual trigger only.",
      slotKey: "",
      ist,
    };
  }

  // Quiet Hours shield for automated customer messaging
  if (def.customerFacing && config.quiet_hours_enforced && isWithinQuietHoursIST(ist)) {
    return {
      shouldRun: false,
      reason: "Blocked by Customer Quiet Hours (21:30 – 08:00 IST).",
      slotKey: "",
      ist,
      blockedByQuietHours: true,
    };
  }

  // Periodic presets
  if (config.frequency === "every_30m") {
    const halfBucket = ist.minute < 30 ? 0 : 1;
    const slotKey = `${ist.dateStr}:30m:${ist.hour}:${halfBucket}`;
    if (config.last_run_slot_key === slotKey) {
      return { shouldRun: false, reason: `Already ran in current 30m slot (${slotKey}).`, slotKey, ist };
    }
    return { shouldRun: true, reason: `Matched 30m heartbeat slot (${slotKey}).`, slotKey, ist };
  }

  if (config.frequency === "hourly") {
    const slotKey = `${ist.dateStr}:hr:${String(ist.hour).padStart(2, "0")}`;
    if (config.last_run_slot_key === slotKey) {
      return { shouldRun: false, reason: `Already ran for hour ${ist.hour}:00 IST.`, slotKey, ist };
    }
    return { shouldRun: true, reason: `Matched hourly slot (${ist.hour}:00 IST).`, slotKey, ist };
  }

  if (config.frequency === "every_6h") {
    const block = Math.floor(ist.hour / 6);
    const slotKey = `${ist.dateStr}:6h:${block}`;
    if (config.last_run_slot_key === slotKey) {
      return { shouldRun: false, reason: `Already ran in 6h block #${block} today.`, slotKey, ist };
    }
    return { shouldRun: true, reason: `Matched 6h interval block #${block} (IST).`, slotKey, ist };
  }

  // Weekly day-of-week filter
  if (config.frequency === "weekly") {
    const targetDay = typeof config.schedule_day_of_week === "number" ? config.schedule_day_of_week : 0;
    if (ist.dayOfWeek !== targetDay) {
      return {
        shouldRun: false,
        reason: `Weekly schedule runs on ${DAY_NAMES[targetDay]}. Today is ${ist.dayName} (IST).`,
        slotKey: "",
        ist,
      };
    }
  }

  // Daily / Twice-Daily / Weekly time-slot matching (matches within [target, target + 59m])
  const times = (config.schedule_times && config.schedule_times.length > 0
    ? config.schedule_times
    : def.defaultTimes
  ).slice(0, config.frequency === "twice_daily" ? 2 : 1);

  for (const rawTime of times) {
    const parsed = parseScheduleTime(rawTime);
    const targetMins = parsed.hour * 60 + parsed.minute;
    const diffMins = ist.minutesSinceMidnight - targetMins;
    const slotKey =
      config.frequency === "weekly"
        ? `${ist.dateStr}:w${config.schedule_day_of_week}:${parsed.normalized}`
        : `${ist.dateStr}:d:${parsed.normalized}`;

    if (diffMins >= 0 && diffMins < 60) {
      if (config.last_run_slot_key === slotKey) {
        return {
          shouldRun: false,
          reason: `Already executed today's ${parsed.normalized} IST slot.`,
          slotKey,
          ist,
        };
      }
      return {
        shouldRun: true,
        reason: `Matched scheduled ${config.frequency} slot (${parsed.normalized} IST).`,
        slotKey,
        ist,
      };
    }
  }

  return {
    shouldRun: false,
    reason: `Next scheduled IST time(s): ${times.join(", ")}.`,
    slotKey: "",
    ist,
  };
}
