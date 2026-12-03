/**
 * @file secure-easy/app/api/cron/master-dispatch/route.ts
 * @description Single Central Heartbeat Dispatcher.
 * Invoked every 15 minutes via GitHub Actions / External Scheduler.
 * Evaluates all 8 automation schedules in Asia/Kolkata (IST) with Quiet Hours & idempotency.
 */

import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { verifyCronRequest } from "@/lib/automation/cron-auth";
import { AUTOMATION_JOBS } from "@/lib/automation/cron-registry";
import { evaluateJobSchedule } from "@/lib/automation/schedule-evaluator";
import { loadAllAutomationSchedules, recordAutomationRun } from "@/lib/automation/schedules-store";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

async function handleDispatch(request: Request) {
  const auth = await verifyCronRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const origin = new URL(request.url).origin;
  const cronSecret = process.env.CRON_SECRET?.trim();
  const bundle = await loadAllAutomationSchedules();
  const now = new Date();

  const results: Array<{
    job_id: string;
    name: string;
    action: "executed" | "skipped" | "failed";
    reason: string;
    duration_ms?: number;
    http_status?: number;
  }> = [];

  let executed = 0;
  let skipped = 0;
  let failed = 0;

  for (const def of AUTOMATION_JOBS) {
    const config = bundle.jobs[def.id];
    const evalRes = evaluateJobSchedule(def, config, now, false);

    if (!evalRes.shouldRun) {
      skipped++;
      results.push({
        job_id: def.id,
        name: def.name,
        action: "skipped",
        reason: evalRes.reason,
      });
      continue;
    }

    const jobStart = Date.now();
    try {
      const headers: Record<string, string> = {
        "x-master-dispatch": "1",
      };
      if (cronSecret) {
        headers.Authorization = `Bearer ${cronSecret}`;
      } else {
        headers.Authorization = "Bearer manual-admin-trigger";
        headers["x-vercel-cron"] = "1";
      }

      // Vendor sync evaluates its own schedule if called directly; master dispatch signals pre-validated slot
      const targetUrl =
        def.id === "vendor_cctv_sync"
          ? `${origin}${def.endpoint}?slot=${encodeURIComponent(evalRes.slotKey)}`
          : `${origin}${def.endpoint}`;

      const res = await fetch(targetUrl, {
        method: def.method,
        headers,
      });

      const durationMs = Date.now() - jobStart;
      let msg = `HTTP ${res.status}`;
      try {
        const payload = await res.json();
        msg = payload.message || payload.status || msg;
      } catch {
        // Non-JSON response body
      }

      if (res.ok) {
        executed++;
        await recordAutomationRun({
          jobId: def.id,
          jobName: def.name,
          triggerType: "master_heartbeat",
          status: "success",
          durationMs,
          message: msg,
          slotKey: evalRes.slotKey,
          httpStatus: res.status,
        });
        results.push({
          job_id: def.id,
          name: def.name,
          action: "executed",
          reason: msg,
          duration_ms: durationMs,
          http_status: res.status,
        });
      } else {
        failed++;
        await recordAutomationRun({
          jobId: def.id,
          jobName: def.name,
          triggerType: "master_heartbeat",
          status: "error",
          durationMs,
          message: msg,
          slotKey: evalRes.slotKey,
          httpStatus: res.status,
        });
        results.push({
          job_id: def.id,
          name: def.name,
          action: "failed",
          reason: msg,
          duration_ms: durationMs,
          http_status: res.status,
        });
      }
    } catch (err: any) {
      failed++;
      const durationMs = Date.now() - jobStart;
      const errMsg = err?.message || "Dispatch network failure";
      await recordAutomationRun({
        jobId: def.id,
        jobName: def.name,
        triggerType: "master_heartbeat",
        status: "error",
        durationMs,
        message: errMsg,
        slotKey: evalRes.slotKey,
      });
      results.push({
        job_id: def.id,
        name: def.name,
        action: "failed",
        reason: errMsg,
        duration_ms: durationMs,
      });
    }
  }

  if (adminDb) {
    await adminDb.collection("settings").doc("automation_schedules").set(
      {
        last_heartbeat_at: new Date().toISOString(),
        last_heartbeat_summary: {
          evaluated: AUTOMATION_JOBS.length,
          executed,
          skipped,
          failed,
        },
      },
      { merge: true }
    );
  }

  return NextResponse.json({
    success: failed === 0,
    dispatched_at_ist: evalDateSummaryIST(),
    summary: {
      evaluated: AUTOMATION_JOBS.length,
      executed,
      skipped,
      failed,
    },
    results,
  });
}

function evalDateSummaryIST(): string {
  try {
    return new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST";
  } catch {
    return new Date().toISOString();
  }
}

export async function GET(request: Request) {
  return handleDispatch(request);
}

export async function POST(request: Request) {
  return handleDispatch(request);
}
