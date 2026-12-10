import test from "node:test";
import assert from "node:assert/strict";
import { getISTClockParts, evaluateVendorSyncSchedule } from "../lib/vendor/sync-schedule.ts";
import { analyzePriceDrift } from "../lib/vendor/cctv-domain-filter.ts";
import type { VendorSyncSettings } from "../types/index.ts";

const baseSettings: VendorSyncSettings = {
  enabled: true,
  frequency: "weekly",
  schedule_time: "03:00",
  schedule_day_of_week: 0, // Sunday
  drift_threshold_percent: 5,
  auto_apply_safe_updates: true,
  dismissed_vendor_pids: [],
  dismissed_product_titles: [],
};

test("getISTClockParts resolves Sunday 03:00 IST cleanly even when UTC is Saturday 21:30", () => {
  // 2026-12-06 03:00 IST === 2026-12-05 21:30 UTC (Saturday in UTC, Sunday in IST)
  const utcDate = new Date("2026-12-05T21:30:00.000Z");
  const ist = getISTClockParts(utcDate);

  assert.equal(ist.dateStr, "2026-12-06");
  assert.equal(ist.dayOfWeek, 0); // Sunday in IST
  assert.equal(ist.dayName, "Sunday");
  assert.equal(ist.hour, 3);
  assert.equal(ist.minute, 0);
});

test("Weekly Sunday 03:00 IST runs at 03:00 IST (Sat 21:30 UTC) and skips Monday", () => {
  const sunday0300IST = new Date("2026-12-05T21:30:00.000Z");
  const resSun = evaluateVendorSyncSchedule(baseSettings, sunday0300IST, false);
  assert.equal(resSun.shouldRun, true);
  assert.equal(resSun.scheduleKey, "weekly:0:03:00");

  const monday0300IST = new Date("2026-12-06T21:30:00.000Z");
  const resMon = evaluateVendorSyncSchedule(baseSettings, monday0300IST, false);
  assert.equal(resMon.shouldRun, false);
  assert.match(resMon.reason, /Weekly schedule active/);
});

test("Daily 09:21 IST skips at 09:00 IST, runs at 09:30 IST, and blocks duplicate run at 10:00 IST", () => {
  const dailySettings: VendorSyncSettings = {
    ...baseSettings,
    frequency: "daily",
    schedule_time: "09:21",
  };

  // 09:00 IST (03:30 UTC) -> too early
  const ist0900 = new Date("2026-12-02T03:30:00.000Z");
  assert.equal(evaluateVendorSyncSchedule(dailySettings, ist0900, false).shouldRun, false);

  // 09:30 IST (04:00 UTC) -> inside [09:21, 10:20] window
  const ist0930 = new Date("2026-12-02T04:00:00.000Z");
  const runCheck = evaluateVendorSyncSchedule(dailySettings, ist0930, false);
  assert.equal(runCheck.shouldRun, true);

  // Second check at 10:00 IST (04:30 UTC) with last_run_at & last_run_schedule_key recorded -> skipped (idempotent)
  const ist1000 = new Date("2026-12-02T04:30:00.000Z");
  const afterRunSettings: VendorSyncSettings = {
    ...dailySettings,
    last_run_at: ist0930.toISOString(),
    last_run_schedule_key: runCheck.scheduleKey,
  };
  const dupCheck = evaluateVendorSyncSchedule(afterRunSettings, ist1000, false);
  assert.equal(dupCheck.shouldRun, false);
  assert.match(dupCheck.reason, /Already executed scheduled sync today/);
});

test("Paused setting blocks scheduled cron but allows manual admin trigger", () => {
  const paused: VendorSyncSettings = { ...baseSettings, enabled: false };
  const sunday0300IST = new Date("2026-12-05T21:30:00.000Z");

  assert.equal(evaluateVendorSyncSchedule(paused, sunday0300IST, false).shouldRun, false);
  assert.equal(evaluateVendorSyncSchedule(paused, sunday0300IST, true).shouldRun, true);
});

test("analyzePriceDrift returns accurate negative signed_drift_percent on price drops and respects admin threshold", () => {
  // CP-Plus 4ch DVR drop: ₹4267 -> ₹3824 (-10.4%)
  const dropAt5 = analyzePriceDrift(4267, 3824, false, 5);
  assert.equal(dropAt5.drift_percent, 10.4);
  assert.equal(dropAt5.signed_drift_percent, -10.4);
  assert.equal(dropAt5.status, "HIGH_DRIFT_ADMIN_APPROVAL");
  assert.equal(dropAt5.has_significant_drift, true);

  // Same drop when Admin configures ±100% threshold -> SAFE_AUTO_UPDATE
  const dropAt100 = analyzePriceDrift(4267, 3824, false, 100);
  assert.equal(dropAt100.drift_percent, 10.4);
  assert.equal(dropAt100.signed_drift_percent, -10.4);
  assert.equal(dropAt100.status, "SAFE_AUTO_UPDATE");
  assert.equal(dropAt100.has_significant_drift, false);

  // Price hike: ₹1000 -> ₹1150 (+15.0%)
  const hike = analyzePriceDrift(1000, 1150, false, 10);
  assert.equal(hike.drift_percent, 15);
  assert.equal(hike.signed_drift_percent, 15);
  assert.equal(hike.status, "HIGH_DRIFT_ADMIN_APPROVAL");
});
