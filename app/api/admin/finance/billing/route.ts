import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-server";
import {
  getCostBudgetSettings,
  updateCostBudgetSettings,
  getServiceUsageSummary,
  checkAndNotifyThresholdBreaches,
  getBillingGuardHealth,
  runBillingSafetyGuard,
  setManualHardStopState,
  ServiceCostBudget,
} from "@/lib/billing/budget-tracker";
import { sendAdminNotification } from "@/lib/notification-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();

    const [budgetSettings, summary, guardHealth] = await Promise.all([
      getCostBudgetSettings(),
      getServiceUsageSummary(),
      getBillingGuardHealth(),
    ]);

    return NextResponse.json({
      success: true,
      budgetSettings,
      summary,
      guardHealth,
    });
  } catch (error: any) {
    console.error("Admin Billing API GET error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch cost monitoring data" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const { action, settings } = body;

    if (action === "UPDATE_BUDGETS") {
      const updated = await updateCostBudgetSettings(settings as Partial<ServiceCostBudget>);
      const summary = await getServiceUsageSummary();
      return NextResponse.json({
        success: true,
        message: "Budget limits & safety thresholds updated successfully.",
        budgetSettings: updated,
        summary,
      });
    }

    if (action === "TRIGGER_CHECK") {
      const dispatched = await checkAndNotifyThresholdBreaches(true);
      return NextResponse.json({
        success: true,
        dispatchedServices: dispatched,
        message:
          dispatched.length > 0
            ? `Alert notifications dispatched for: ${dispatched.join(", ")}`
            : "All services are currently within safe thresholds.",
      });
    }

    if (action === "RUN_BILLING_GUARD") {
      const [guardHealth, budgetSettings, summary] = await Promise.all([
        runBillingSafetyGuard("manual_admin"),
        getCostBudgetSettings(),
        getServiceUsageSummary({ includeLive: true }),
      ]);
      return NextResponse.json({
        success: true,
        guardHealth,
        budgetSettings,
        summary,
        message:
          guardHealth.status === "SAFE"
            ? "Interval Safety Guard passed: all quotas are safely within ₹0 free tier."
            : `Safety Guard status: ${guardHealth.status} (${guardHealth.warnings.length} alert(s))`,
      });
    }

    if (action === "TOGGLE_HARD_STOP") {
      const session = await requireAdmin();
      const targetActive = Boolean(body.active);
      const updated = await setManualHardStopState(targetActive, session.user?.email || undefined);
      const [guardHealth, summary] = await Promise.all([
        getBillingGuardHealth(),
        getServiceUsageSummary({ includeLive: true }),
      ]);
      return NextResponse.json({
        success: true,
        budgetSettings: updated,
        guardHealth,
        summary,
        message: targetActive
          ? "🛑 Monthly Hard Auto-Stopper ENGAGED. All paid external APIs & bulk WhatsApp are paused."
          : "✅ Hard Auto-Stopper reset for current billing cycle.",
      });
    }

    if (action === "TEST_NOTIFICATION") {
      const testMsg = `🧪 *TEAM CCTV — BUDGET ALERT TEST*\n\nThis is a verification test from your Cost & Budget Observatory.\n\nAll notification channels (WhatsApp & Email) are operational.\n\nTime: ${new Date().toLocaleString("en-IN")}`;
      await sendAdminNotification(testMsg);
      return NextResponse.json({
        success: true,
        message: "Test notification dispatched to Admin WhatsApp.",
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error: any) {
    console.error("Admin Billing API POST error:", error);
    return NextResponse.json(
      { error: error.message || "Operation failed" },
      { status: 500 }
    );
  }
}
