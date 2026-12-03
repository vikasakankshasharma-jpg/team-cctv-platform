/**
 * @file secure-easy/app/(admin)/api/admin/automation/schedules/route.ts
 * @description Admin Control API to view and update all scheduled automation jobs & audit trail.
 */

import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";
import { AUTOMATION_JOBS } from "@/lib/automation/cron-registry";
import {
  loadAllAutomationSchedules,
  updateAutomationJobConfig,
} from "@/lib/automation/schedules-store";

export const dynamic = "force-dynamic";

async function authorizeScheduleManager() {
  const session = await requireAdminApi();
  const isSuper = String(session.role || "").toLowerCase() === "super_admin";
  if (!isSuper && !session.permissions?.system?.manage_settings) {
    throw new Error("Forbidden");
  }
  return session;
}

export async function GET() {
  try {
    await authorizeScheduleManager();
    const bundle = await loadAllAutomationSchedules();

    let runLogs: any[] = [];
    let auditLogs: any[] = [];

    if (adminDb) {
      const [runsSnap, auditSnap] = await Promise.all([
        adminDb.collection("automation_run_logs").orderBy("executed_at", "desc").limit(30).get(),
        adminDb.collection("automation_audit_logs").orderBy("changed_at", "desc").limit(25).get(),
      ]);
      runLogs = runsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      auditLogs = auditSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }

    return NextResponse.json({
      success: true,
      definitions: AUTOMATION_JOBS,
      jobs: bundle.jobs,
      last_heartbeat_at: bundle.last_heartbeat_at || null,
      last_heartbeat_summary: bundle.last_heartbeat_summary || null,
      run_logs: runLogs,
      audit_logs: auditLogs,
    });
  } catch (err: any) {
    const msg = err?.message || "Unauthorized";
    const status = msg === "Forbidden" ? 403 : msg === "Unauthorized" ? 401 : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await authorizeScheduleManager();
    const body = await req.json();
    const { jobId, patch } = body || {};

    if (!jobId || typeof patch !== "object") {
      return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    }

    const actorEmail = session.user?.email || session.uid || "admin";
    const { updated } = await updateAutomationJobConfig(jobId, patch, actorEmail);

    return NextResponse.json({
      success: true,
      message: updated.enabled
        ? `Schedule updated (${updated.frequency.replace("_", " ")} at ${updated.schedule_times.join(", ")} IST)`
        : "Automation paused (OFF).",
      job: updated,
    });
  } catch (err: any) {
    const msg = err?.message || "Failed to update schedule";
    const status = msg === "Forbidden" ? 403 : msg === "Unauthorized" ? 401 : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}
