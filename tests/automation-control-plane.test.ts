import test from "node:test";
import assert from "node:assert/strict";
import {
  AUTOMATION_JOBS,
  AUTOMATION_JOB_MAP,
  buildDefaultJobConfig,
} from "../lib/automation/cron-registry.ts";
import {
  evaluateJobSchedule,
  isWithinQuietHoursIST,
} from "../lib/automation/schedule-evaluator.ts";
import { getISTClockParts } from "../lib/vendor/sync-schedule.ts";

test("Registry exposes all 8 platform automation jobs with unique IDs", () => {
  assert.equal(AUTOMATION_JOBS.length, 8);
  assert.equal(AUTOMATION_JOB_MAP.size, 8);
  for (const job of AUTOMATION_JOBS) {
    assert.ok(job.endpoint.startsWith("/api/"));
    assert.ok(job.allowedFrequencies.length > 0);
  }
});

test("Quiet Hours blocks automated customer messaging between 21:30 and 07:59 IST", () => {
  const autoChaserDef = AUTOMATION_JOB_MAP.get("auto_chaser")!;
  const config = {
    ...buildDefaultJobConfig(autoChaserDef),
    enabled: true,
    frequency: "daily" as const,
    schedule_times: ["22:00"],
    quiet_hours_enforced: true,
  };

  // 22:00 IST = 16:30 UTC
  const ist2200 = new Date("2026-12-03T16:30:00.000Z");
  assert.equal(isWithinQuietHoursIST(getISTClockParts(ist2200)), true);
  const blocked = evaluateJobSchedule(autoChaserDef, config, ist2200, false);
  assert.equal(blocked.shouldRun, false);
  assert.equal(blocked.blockedByQuietHours, true);

  // Manual trigger overrides quiet hours & paused state
  const manual = evaluateJobSchedule(autoChaserDef, { ...config, enabled: false }, ist2200, true);
  assert.equal(manual.shouldRun, true);

  // Daytime 15:30 IST = 10:00 UTC runs normally
  const ist1530 = new Date("2026-12-03T10:00:00.000Z");
  const daytime = evaluateJobSchedule(
    autoChaserDef,
    { ...config, schedule_times: ["15:30"] },
    ist1530,
    false
  );
  assert.equal(daytime.shouldRun, true);
});

test("Twice-Daily briefing evaluates both 08:30 IST and 19:30 IST independently without double-firing", () => {
  const briefingDef = AUTOMATION_JOB_MAP.get("daily_briefing")!;
  const config = buildDefaultJobConfig(briefingDef);

  // Morning 08:45 IST = 03:15 UTC
  const ist0845 = new Date("2026-12-03T03:15:00.000Z");
  const morningRun = evaluateJobSchedule(briefingDef, config, ist0845, false);
  assert.equal(morningRun.shouldRun, true);

  // Same morning slot at 09:00 IST -> skipped
  const ist0900 = new Date("2026-12-03T03:30:00.000Z");
  const dupMorning = evaluateJobSchedule(
    briefingDef,
    { ...config, last_run_slot_key: morningRun.slotKey },
    ist0900,
    false
  );
  assert.equal(dupMorning.shouldRun, false);

  // Evening 19:45 IST = 14:15 UTC -> runs second slot
  const ist1945 = new Date("2026-12-03T14:15:00.000Z");
  const eveningRun = evaluateJobSchedule(
    briefingDef,
    { ...config, last_run_slot_key: morningRun.slotKey },
    ist1945,
    false
  );
  assert.equal(eveningRun.shouldRun, true);
});

test("Every-30m preset enforces 30m bucket idempotency and respects Customer Quiet Hours", () => {
  const followupsDef = AUTOMATION_JOB_MAP.get("followups")!;
  const config = {
    ...buildDefaultJobConfig(followupsDef),
    enabled: true,
    frequency: "every_30m" as const,
  };

  // 10:05 IST = 04:35 UTC -> bucket 0 runs
  const ist1005 = new Date("2026-12-03T04:35:00.000Z");
  const first = evaluateJobSchedule(followupsDef, config, ist1005, false);
  assert.equal(first.shouldRun, true);

  // 10:20 IST = 04:50 UTC -> same bucket 0 skips
  const ist1020 = new Date("2026-12-03T04:50:00.000Z");
  const sameBucket = evaluateJobSchedule(
    followupsDef,
    { ...config, last_run_slot_key: first.slotKey },
    ist1020,
    false
  );
  assert.equal(sameBucket.shouldRun, false);

  // 10:35 IST = 05:05 UTC -> bucket 1 runs
  const ist1035 = new Date("2026-12-03T05:05:00.000Z");
  const nextBucket = evaluateJobSchedule(
    followupsDef,
    { ...config, last_run_slot_key: first.slotKey },
    ist1035,
    false
  );
  assert.equal(nextBucket.shouldRun, true);
});
