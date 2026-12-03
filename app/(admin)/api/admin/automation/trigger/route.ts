/**
 * @file secure-easy/app/(admin)/api/admin/automation/trigger/route.ts
 * @description Manual Admin "Run Now" proxy endpoint for all automated cron jobs.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";
import { AUTOMATION_JOB_MAP } from "@/lib/automation/cron-registry";
import { recordAutomationRun } from "@/lib/automation/schedules-store";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const session = await requireAdminApi();
    const isSuper = String(session.role || "").toLowerCase() === "super_admin";
    if (!isSuper && !session.permissions?.system?.manage_settings) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const jobId = body?.jobId;
    const def = AUTOMATION_JOB_MAP.get(jobId);

    if (!def) {
      return NextResponse.json({ success: false, error: `Unknown job ID: ${jobId}` }, { status: 400 });
    }

    const actorEmail = session.user?.email || session.uid || "admin";
    const origin = new URL(req.url).origin;
    const cronSecret = process.env.CRON_SECRET?.trim();
    const startedMs = Date.now();

    const headers: Record<string, string> = {
      "x-manual-admin-trigger": "1",
      "x-actor-email": actorEmail,
      Authorization: cronSecret ? `Bearer ${cronSecret}` : "Bearer manual-admin-trigger",
    };

    // Forward admin session cookie so routes checking verifySession also authorize cleanly
    const cookieHeader = req.headers.get("cookie");
    if (cookieHeader) {
      headers.cookie = cookieHeader;
    }

    const targetUrl =
      def.id === "vendor_cctv_sync" ? `${origin}${def.endpoint}?force=1` : `${origin}${def.endpoint}`;

    const res = await fetch(targetUrl, {
      method: def.method,
      headers,
    });

    const durationMs = Date.now() - startedMs;
    let payload: any = {};
    try {
      payload = await res.json();
    } catch {
      payload = { message: `HTTP ${res.status}` };
    }

    const msg = payload?.message || payload?.error || `HTTP ${res.status}`;
    const status: "success" | "warning" | "error" = !res.ok
      ? "error"
      : payload?.high_drift_alerts > 0
      ? "warning"
      : "success";

    await recordAutomationRun({
      jobId: def.id,
      jobName: def.name,
      triggerType: "admin_manual",
      status,
      durationMs,
      message: msg,
      actorEmail,
      httpStatus: res.status,
    });

    return NextResponse.json(
      {
        success: res.ok && payload?.success !== false,
        message: msg,
        duration_ms: durationMs,
        result: payload,
      },
      { status: res.ok ? 200 : res.status }
    );
  } catch (err: any) {
    const msg = err?.message || "Trigger failed";
    const status = msg === "Unauthorized" ? 401 : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}
