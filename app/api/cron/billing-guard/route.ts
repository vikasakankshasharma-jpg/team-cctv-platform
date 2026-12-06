import { NextRequest, NextResponse } from "next/server";
import { verifyCronRequest } from "@/lib/automation/cron-auth";
import { runBillingSafetyGuard } from "@/lib/billing/budget-tracker";

export const dynamic = "force-dynamic";

async function executeGuard(request: NextRequest) {
  const auth = await verifyCronRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const isMaster = request.headers.get("x-master-dispatch") === "1";
    const health = await runBillingSafetyGuard(isMaster ? "master_dispatch_6h" : "cron_endpoint");
    return NextResponse.json({
      success: true,
      status: health.status,
      auto_locked: health.auto_locked,
      warnings: health.warnings,
      checked_at: health.checked_at,
      message: `Billing Safety Guard: ${health.status} (Reads today: ${health.metrics.reads_today}, Writes today: ${health.metrics.writes_today})`,
    });
  } catch (error: unknown) {
    console.error("🔥 [Billing Guard Cron Error]:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Billing safety check failed" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return executeGuard(request);
}

export async function POST(request: NextRequest) {
  return executeGuard(request);
}
