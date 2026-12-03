/**
 * @file secure-easy/lib/automation/schedules-store.ts
 * @description Firestore persistence and bidirectional sync with legacy settings/vendor_sync.
 */

import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import {
  AUTOMATION_JOBS,
  AUTOMATION_JOB_MAP,
  buildDefaultJobConfig,
  type AutomationJobConfig,
} from "./cron-registry";
import { parseScheduleTime } from "@/lib/vendor/sync-schedule";
import type { VendorSyncSettings } from "@/types";

export interface AutomationScheduleBundle {
  jobs: Record<string, AutomationJobConfig>;
  last_heartbeat_at?: string;
  last_heartbeat_summary?: {
    evaluated: number;
    executed: number;
    skipped: number;
    failed: number;
  };
}

/**
 * Loads all 8 automation job schedules merged with defaults and settings/vendor_sync.
 */
export async function loadAllAutomationSchedules(): Promise<AutomationScheduleBundle> {
  if (!adminDb) {
    const fallback: Record<string, AutomationJobConfig> = {};
    for (const def of AUTOMATION_JOBS) fallback[def.id] = buildDefaultJobConfig(def);
    return { jobs: fallback };
  }

  const [autoDoc, vendorDoc] = await Promise.all([
    adminDb.collection("settings").doc("automation_schedules").get(),
    adminDb.collection("settings").doc("vendor_sync").get(),
  ]);

  const rawData = autoDoc.exists ? (autoDoc.data() as any) : {};
  const savedJobs: Record<string, Partial<AutomationJobConfig>> = rawData.jobs || {};
  const jobs: Record<string, AutomationJobConfig> = {};

  for (const def of AUTOMATION_JOBS) {
    const base = buildDefaultJobConfig(def);
    const saved = savedJobs[def.id] || {};
    jobs[def.id] = {
      ...base,
      ...saved,
      id: def.id,
      schedule_times:
        Array.isArray(saved.schedule_times) && saved.schedule_times.length > 0
          ? saved.schedule_times.map((t) => parseScheduleTime(t).normalized)
          : base.schedule_times,
      schedule_day_of_week:
        typeof saved.schedule_day_of_week === "number"
          ? saved.schedule_day_of_week
          : base.schedule_day_of_week,
      quiet_hours_enforced:
        typeof saved.quiet_hours_enforced === "boolean"
          ? saved.quiet_hours_enforced
          : def.customerFacing,
    };
  }

  // Authoritative sync for vendor_cctv_sync from settings/vendor_sync if present
  if (vendorDoc.exists) {
    const v = vendorDoc.data() as VendorSyncSettings;
    const vsJob = jobs.vendor_cctv_sync;
    jobs.vendor_cctv_sync = {
      ...vsJob,
      enabled: typeof v.enabled === "boolean" ? v.enabled : vsJob.enabled,
      frequency:
        v.frequency === "daily" || v.frequency === "weekly" || v.frequency === "manual"
          ? v.frequency
          : vsJob.frequency,
      schedule_times: [parseScheduleTime(v.schedule_time || vsJob.schedule_times[0]).normalized],
      schedule_day_of_week:
        typeof v.schedule_day_of_week === "number"
          ? v.schedule_day_of_week
          : vsJob.schedule_day_of_week,
      last_run_at: v.last_run_at || vsJob.last_run_at,
      last_run_status: v.last_run_status || vsJob.last_run_status,
    };
  }

  return {
    jobs,
    last_heartbeat_at: rawData.last_heartbeat_at,
    last_heartbeat_summary: rawData.last_heartbeat_summary,
  };
}

/**
 * Updates one automation job configuration, writes an audit log, and mirrors vendor_cctv_sync to settings/vendor_sync.
 */
export async function updateAutomationJobConfig(
  jobId: string,
  patch: Partial<AutomationJobConfig>,
  actorEmail: string
): Promise<{ updated: AutomationJobConfig; previous: AutomationJobConfig }> {
  const def = AUTOMATION_JOB_MAP.get(jobId);
  if (!def) {
    throw new Error(`Unknown automation job: ${jobId}`);
  }
  if (!adminDb) {
    throw new Error("Database not initialized");
  }

  const bundle = await loadAllAutomationSchedules();
  const previous = bundle.jobs[jobId];

  const nextFreq =
    patch.frequency && def.allowedFrequencies.includes(patch.frequency)
      ? patch.frequency
      : previous.frequency;

  const rawTimes =
    Array.isArray(patch.schedule_times) && patch.schedule_times.length > 0
      ? patch.schedule_times
      : previous.schedule_times;
  const maxSlots = nextFreq === "twice_daily" ? 2 : 1;
  const normalizedTimes = rawTimes
    .slice(0, maxSlots)
    .map((t) => parseScheduleTime(t).normalized);
  if (nextFreq === "twice_daily" && normalizedTimes.length < 2) {
    normalizedTimes.push("19:30");
  }

  const rawDay =
    typeof patch.schedule_day_of_week === "number"
      ? patch.schedule_day_of_week
      : previous.schedule_day_of_week;
  const clampedDay = Math.max(0, Math.min(6, Math.trunc(rawDay)));

  const updated: AutomationJobConfig = {
    ...previous,
    enabled: typeof patch.enabled === "boolean" ? patch.enabled : previous.enabled,
    frequency: nextFreq,
    schedule_times: normalizedTimes,
    schedule_day_of_week: clampedDay,
    quiet_hours_enforced: def.customerFacing
      ? typeof patch.quiet_hours_enforced === "boolean"
        ? patch.quiet_hours_enforced
        : previous.quiet_hours_enforced
      : false,
    updated_at: new Date().toISOString(),
    updated_by: actorEmail,
  };

  // Persist into central registry
  await adminDb.collection("settings").doc("automation_schedules").set(
    {
      jobs: {
        ...bundle.jobs,
        [jobId]: updated,
      },
      updated_at: serverTimestamp(),
    },
    { merge: true }
  );

  // Mirror vendor_cctv_sync to settings/vendor_sync
  if (jobId === "vendor_cctv_sync") {
    const vFreq =
      updated.frequency === "daily" || updated.frequency === "weekly" || updated.frequency === "manual"
        ? updated.frequency
        : "weekly";
    await adminDb.collection("settings").doc("vendor_sync").set(
      {
        enabled: updated.enabled,
        frequency: vFreq,
        schedule_time: updated.schedule_times[0] || "03:00",
        schedule_day_of_week: updated.schedule_day_of_week,
      },
      { merge: true }
    );
  }

  // Record audit trail entry
  await adminDb.collection("automation_audit_logs").add({
    job_id: jobId,
    job_name: def.name,
    actor_email: actorEmail,
    changed_at: new Date().toISOString(),
    previous_config: {
      enabled: previous.enabled,
      frequency: previous.frequency,
      schedule_times: previous.schedule_times,
      schedule_day_of_week: previous.schedule_day_of_week,
      quiet_hours_enforced: previous.quiet_hours_enforced,
    },
    new_config: {
      enabled: updated.enabled,
      frequency: updated.frequency,
      schedule_times: updated.schedule_times,
      schedule_day_of_week: updated.schedule_day_of_week,
      quiet_hours_enforced: updated.quiet_hours_enforced,
    },
  });

  return { updated, previous };
}

/**
 * Persists runtime execution telemetry for one job and appends to automation_run_logs.
 */
export async function recordAutomationRun(params: {
  jobId: string;
  jobName: string;
  triggerType: "master_heartbeat" | "admin_manual" | "direct_cron";
  status: "success" | "warning" | "error";
  durationMs: number;
  message: string;
  slotKey?: string;
  actorEmail?: string;
  httpStatus?: number;
}) {
  if (!adminDb) return;
  const nowIso = new Date().toISOString();

  await adminDb.collection("automation_run_logs").add({
    job_id: params.jobId,
    job_name: params.jobName,
    trigger_type: params.triggerType,
    status: params.status,
    duration_ms: params.durationMs,
    message: params.message,
    slot_key: params.slotKey || null,
    actor_email: params.actorEmail || null,
    http_status: params.httpStatus ?? null,
    executed_at: nowIso,
  });

  const bundle = await loadAllAutomationSchedules();
  const prevJob = bundle.jobs[params.jobId];
  if (prevJob) {
    const nextJob: AutomationJobConfig = {
      ...prevJob,
      last_run_at: nowIso,
      last_run_status: params.status,
      last_run_message: params.message,
      last_duration_ms: params.durationMs,
      ...(params.triggerType === "master_heartbeat" && params.slotKey && params.status !== "error"
        ? { last_run_slot_key: params.slotKey }
        : {}),
    };

    await adminDb.collection("settings").doc("automation_schedules").set(
      {
        jobs: {
          [params.jobId]: nextJob,
        },
      },
      { merge: true }
    );
  }
}
