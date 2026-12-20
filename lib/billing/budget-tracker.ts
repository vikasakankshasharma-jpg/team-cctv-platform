import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { sendAdminNotification } from "@/lib/notification-service";
import { Resend } from "resend";
import { cleanEnvVar, cleanPhoneEnvVar } from "@/lib/env-utils";
import {
  fetchLiveBillingTelemetry,
  LiveDatabasePulse,
  LiveGcpTelemetry,
  LiveMsg91Telemetry,
} from "@/lib/billing/live-telemetry";

export interface ServiceCostBudget {
  // Budget Limits
  monthly_hard_cap_inr: number; // Hard Auto-Stopper ceiling (Default ₹1,000 INR)
  gcp_monthly_limit_inr: number;
  maps_monthly_requests_limit: number;
  resend_monthly_emails_limit: number;
  resend_hard_stop_limit: number; // Auto-pause non-critical email before 3,000 free ceiling
  firestore_daily_reads_alert_limit: number; // Default 40,000 / 50,000 daily free
  firestore_daily_writes_alert_limit: number; // Default 16,000 / 20,000 daily free
  msg91_wallet_min_inr: number;
  msg91_unit_cost_inr: number; // Avg INR per MSG91 WhatsApp dispatch (default ₹0.15)
  gemini_monthly_uncredited_calls_limit: number;

  // Safeguards & Hard Auto-Stopper
  strict_zero_cost_mode: boolean;
  allow_critical_auth_otp_during_stop: boolean;
  hard_stop_active?: boolean;
  hard_stop_period?: string | null;
  hard_stop_reason?: string | null;
  hard_stop_triggered_at?: string | null;
  notifications_enabled: boolean;
  admin_alert_whatsapp: string;
  admin_alert_email: string;

  // Cooldown & Status tracking
  last_alerts: Record<string, string>; // service -> ISO timestamp of last alert
  updated_at?: string;
}

export interface CostFactorItem {
  id: string;
  label: string;
  usage_label: string;
  free_tier_label: string;
  cost_inr: number;
  status: "FREE_TIER" | "BILLABLE" | "LOCKED" | "STOPPED";
  note: string;
}

export interface MonthlyCostBreakdown {
  firestore_inr: number;
  cloud_functions_storage_inr: number;
  google_maps_inr: number;
  gemini_ai_inr: number;
  msg91_whatsapp_inr: number;
  resend_email_inr: number;
  total_cloud_and_api_inr: number;
  monthly_hard_cap_inr: number;
  remaining_to_hard_cap_inr: number;
  utilization_percent: number;
  hard_stop_active: boolean;
  hard_stop_reason: string | null;
  razorpay_mdr_inr: number;
  factors: CostFactorItem[];
}

export interface ServiceUsageSummary {
  period: string; // YYYY-MM
  synced_at: string;
  services: {
    gcp_genai_credits: {
      name: string;
      total_allocated_inr: number;
      used_inr: number;
      remaining_inr: number;
      expiry_date: string;
      days_remaining: number;
      status: "DECOUPLED_ZERO_COST" | "ACTIVE" | "EXPIRED" | "BILLING_SUSPENDED";
      project_id?: string;
    };
    gcp_uncredited_spend: {
      name: "Google Cloud Pay-As-You-Go Spend";
      current_month_inr: number;
      limit_inr: number;
      is_breached: boolean;
    };
    google_maps_api: {
      name: "Google Maps Geocoding & Routing API";
      requests_count: number;
      free_tier_allowance: number;
      limit_requests: number;
      is_breached: boolean;
    };
    resend_email: {
      name: "Resend Quotation & Alert Emails";
      sent_count: number;
      monthly_free_tier: number;
      limit_emails: number;
      is_breached: boolean;
    };
    msg91_sms: {
      name: "MSG91 & Fast2SMS / WhatsApp Credits";
      estimated_balance_inr: number;
      min_threshold_inr: number;
      is_low: boolean;
      messages_sent_mtd: number;
      estimated_spend_inr: number;
      live_connected: boolean;
      plan_status?: string | null;
    };
    gemini_ai_calls: {
      name: "Uncredited Gemini Direct API Calls";
      calls_count: number;
      limit_calls: number;
      is_breached: boolean;
      local_brain_hits_mtd: number;
    };
  };
  cost_breakdown: MonthlyCostBreakdown;
  live_gcp?: LiveGcpTelemetry;
  live_msg91?: LiveMsg91Telemetry;
  live_db?: LiveDatabasePulse;
  strict_zero_cost_mode: boolean;
}

export const DEFAULT_BUDGET_CONFIG: ServiceCostBudget = {
  monthly_hard_cap_inr: 1000,
  gcp_monthly_limit_inr: 1000,
  maps_monthly_requests_limit: 20000,
  resend_monthly_emails_limit: 2400, // 80% of 3,000 free tier
  resend_hard_stop_limit: 2950,
  firestore_daily_reads_alert_limit: 40000,
  firestore_daily_writes_alert_limit: 16000,
  msg91_wallet_min_inr: 100,
  msg91_unit_cost_inr: 0.15,
  gemini_monthly_uncredited_calls_limit: 50,
  strict_zero_cost_mode: true, // Default to strict safety
  allow_critical_auth_otp_during_stop: true,
  hard_stop_active: false,
  hard_stop_period: null,
  hard_stop_reason: null,
  hard_stop_triggered_at: null,
  notifications_enabled: true,
  admin_alert_whatsapp: cleanPhoneEnvVar(process.env.ADMIN_WHATSAPP_NUMBER, "919772699395"),
  admin_alert_email: cleanEnvVar(process.env.ADMIN_ALERT_EMAIL) || "sales@teamcctv.com",
  last_alerts: {},
};

const BUDGET_DOC_ID = "cost_budgets";
const GUARD_HEALTH_DOC_ID = "billing_guard_health";
const USAGE_COLLECTION = "service_usage_monthly";
const TRIAL_TOTAL_INR = 27732;
const TRIAL_EXPIRY_DATE = "2027-03-04";
const INR_PER_GEMINI_FALLBACK_CALL = 0.25;

export interface BillingGuardHealth {
  checked_at: string;
  status: "SAFE" | "WARNING" | "AUTO_LOCKED";
  strict_zero_cost_mode: boolean;
  hard_stop_active: boolean;
  auto_locked: boolean;
  trigger_source: string;
  warnings: string[];
  dispatched_alerts: string[];
  metrics: {
    reads_today: number;
    writes_today: number;
    deletes_today: number;
    maps_mtd: number;
    cf_mtd: number;
    resend_mtd: number;
    whatsapp_mtd: number;
    gemini_calls_mtd: number;
    total_mtd_cost_inr: number;
    monthly_hard_cap_inr: number;
    trial_days_remaining: number;
  };
}

export type TrackedServiceKey =
  | "gcp_uncredited_spend"
  | "google_maps_api"
  | "resend_email"
  | "msg91_sms"
  | "whatsapp_messages"
  | "local_brain_hits"
  | "gemini_ai_calls";

export type GuardedFeature = "maps" | "ai" | "whatsapp_bulk" | "email_noncritical";

export function getCurrentPeriod(): string {
  const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const year = istNow.getUTCFullYear();
  const month = String(istNow.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function getTrialDaysRemaining(expiryIsoDate: string): number {
  const expiryMs = new Date(`${expiryIsoDate}T23:59:59+05:30`).getTime();
  if (Number.isNaN(expiryMs)) return 0;
  return Math.max(0, Math.ceil((expiryMs - Date.now()) / (24 * 60 * 60 * 1000)));
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Retrieves the current Cost Budget & Alert configuration from Firestore.
 */
export async function getCostBudgetSettings(): Promise<ServiceCostBudget> {
  try {
    const doc = await adminDb.collection("settings").doc(BUDGET_DOC_ID).get();
    if (doc.exists) {
      const merged = { ...DEFAULT_BUDGET_CONFIG, ...(doc.data() as Partial<ServiceCostBudget>) };
      if (merged.monthly_hard_cap_inr == null || Number.isNaN(Number(merged.monthly_hard_cap_inr)) || merged.monthly_hard_cap_inr < 0) {
        merged.monthly_hard_cap_inr = merged.gcp_monthly_limit_inr ?? 1000;
      }
      if (merged.msg91_unit_cost_inr == null || merged.msg91_unit_cost_inr < 0) {
        merged.msg91_unit_cost_inr = DEFAULT_BUDGET_CONFIG.msg91_unit_cost_inr;
      }
      if (!merged.firestore_daily_reads_alert_limit || merged.firestore_daily_reads_alert_limit <= 0) {
        merged.firestore_daily_reads_alert_limit = DEFAULT_BUDGET_CONFIG.firestore_daily_reads_alert_limit;
      }
      if (!merged.firestore_daily_writes_alert_limit || merged.firestore_daily_writes_alert_limit <= 0) {
        merged.firestore_daily_writes_alert_limit = DEFAULT_BUDGET_CONFIG.firestore_daily_writes_alert_limit;
      }
      if (!merged.resend_hard_stop_limit || merged.resend_hard_stop_limit <= 0) {
        merged.resend_hard_stop_limit = DEFAULT_BUDGET_CONFIG.resend_hard_stop_limit;
      }
      if (merged.allow_critical_auth_otp_during_stop === undefined) {
        merged.allow_critical_auth_otp_during_stop = true;
      }
      return merged;
    }
  } catch (err) {
    console.warn("⚠️ Failed to load cost budgets from Firestore, using defaults:", err);
  }
  return DEFAULT_BUDGET_CONFIG;
}

/**
 * Updates the Cost Budget & Alert configuration in Firestore.
 */
export async function updateCostBudgetSettings(
  partial: Partial<ServiceCostBudget>
): Promise<ServiceCostBudget> {
  const current = await getCostBudgetSettings();
  const updated: ServiceCostBudget = {
    ...current,
    ...partial,
    updated_at: new Date().toISOString(),
  };

  try {
    await adminDb.collection("settings").doc(BUDGET_DOC_ID).set(updated, { merge: true });
  } catch (err) {
    console.error("🔥 Failed to persist cost budgets:", err);
  }

  return updated;
}

/**
 * Checks if the ₹1,000 monthly hard auto-stopper is currently engaged for this billing period.
 */
export async function isHardStopActiveForCurrentPeriod(options?: { isAuthOtp?: boolean }): Promise<{
  active: boolean;
  reason?: string;
  capInr: number;
}> {
  const budget = await getCostBudgetSettings();
  const capInr = Number(budget.monthly_hard_cap_inr ?? 1000);
  const period = getCurrentPeriod();

  if (budget.hard_stop_active && budget.hard_stop_period === period) {
    if (options?.isAuthOtp && budget.allow_critical_auth_otp_during_stop !== false) {
      return { active: false, capInr };
    }
    return {
      active: true,
      reason: budget.hard_stop_reason || `Monthly hard cost limit ₹${capInr} reached.`,
      capInr,
    };
  }
  return { active: false, capInr };
}

/**
 * Records usage event for a specific chargeable service using atomic FieldValue.increment.
 */
export async function recordServiceUsage(
  service: TrackedServiceKey,
  units: number = 1
): Promise<void> {
  if (!units || units <= 0) return;
  const period = getCurrentPeriod();
  const ref = adminDb.collection(USAGE_COLLECTION).doc(period);

  try {
    await ref.set(
      {
        [service]: FieldValue.increment(units),
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    );

    if (
      service === "gcp_uncredited_spend" ||
      service === "google_maps_api" ||
      service === "resend_email" ||
      service === "whatsapp_messages" ||
      service === "msg91_sms" ||
      service === "gemini_ai_calls"
    ) {
      checkAndNotifyThresholdBreaches().catch((e) =>
        console.error("Threshold check error:", e)
      );
      enforceMonthlyHardStop(undefined, `usage_${service}`).catch((e) =>
        console.error("Hard stop check error:", e)
      );
    }
  } catch (err) {
    console.error(`Failed to record usage for ${service}:`, err);
  }
}

/**
 * Retrieves aggregated service usage & real-time INR cost breakdown across every factor.
 */
export async function getServiceUsageSummary(
  options: { includeLive?: boolean } = {}
): Promise<ServiceUsageSummary> {
  const includeLive = options.includeLive !== false;
  const period = getCurrentPeriod();
  const budget = await getCostBudgetSettings();

  let usageData: Record<string, number> = {};
  try {
    const doc = await adminDb.collection(USAGE_COLLECTION).doc(period).get();
    if (doc.exists) {
      usageData = (doc.data() as Record<string, number>) || {};
    }
  } catch (err) {
    console.warn("Failed to fetch monthly usage:", err);
  }

  const liveBundle = includeLive ? await fetchLiveBillingTelemetry().catch(() => null) : null;

  const appGcpSpend = Number(usageData.gcp_uncredited_spend || 0);
  const appMapsReqs = Number(usageData.google_maps_api || 0);
  const mapsReqs = Math.max(appMapsReqs, liveBundle?.gcp.maps_requests_mtd || 0);
  const resendEmails = Number(usageData.resend_email || 0);
  const msg91DirectSpend = Number(usageData.msg91_sms || 0);
  const whatsappMessagesMtd = Number(usageData.whatsapp_messages || 0);
  const localBrainHitsMtd = Number(usageData.local_brain_hits || 0);
  const geminiCalls = Number(usageData.gemini_ai_calls || 0);

  // Per-factor real INR calculation
  const firestoreInr = liveBundle?.gcp.status === "connected" ? liveBundle.gcp.firestore_computed_cost_inr : 0;
  const cfStorageInr =
    liveBundle?.gcp.status === "connected"
      ? round2(liveBundle.gcp.cloud_functions_cost_inr + liveBundle.gcp.storage_cost_inr)
      : 0;
  const mapsInr =
    liveBundle?.gcp.status === "connected"
      ? liveBundle.gcp.maps_computed_cost_inr
      : round2(Math.max(0, mapsReqs - 10_000) * 0.425);
  const geminiInr = round2(
    Math.max(
      appGcpSpend,
      (liveBundle?.db.ai_ledger_cost_mtd_inr || 0) + geminiCalls * INR_PER_GEMINI_FALLBACK_CALL
    )
  );
  const msg91UnitCost = Number(budget.msg91_unit_cost_inr ?? 0.15);
  const msg91Inr = round2(Math.max(msg91DirectSpend, whatsappMessagesMtd * msg91UnitCost));
  const resendInr = resendEmails > 3000 ? 1700 : 0;

  const gcpComputedInr = round2(firestoreInr + cfStorageInr + mapsInr + Math.max(appGcpSpend, geminiInr));
  const totalBillableInr = round2(firestoreInr + cfStorageInr + mapsInr + geminiInr + msg91Inr + resendInr);

  const hardCapInr = Number(budget.monthly_hard_cap_inr ?? 1000);
  const remainingToCapInr = round2(Math.max(0, hardCapInr - totalBillableInr));
  const utilizationPct = round2(Math.min(100, (totalBillableInr / Math.max(1, hardCapInr)) * 100));
  const hardStopActive = Boolean(budget.hard_stop_active && budget.hard_stop_period === period);

  const liveMsg91Balance = liveBundle?.msg91.connected ? liveBundle.msg91.prepaid_balance_inr : null;
  const effectiveMsg91Balance =
    liveMsg91Balance !== null ? liveMsg91Balance : Math.max(0, 500 - msg91Inr);

  const projectId =
    cleanEnvVar(process.env.FIREBASE_PROJECT_ID) ||
    cleanEnvVar(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) ||
    "team-cctv-prod";

  const factors: CostFactorItem[] = [
    {
      id: "firestore",
      label: "Firestore Reads, Writes & Deletes",
      usage_label: liveBundle?.gcp.status === "connected"
        ? `${liveBundle.gcp.firestore_reads_mtd.toLocaleString("en-IN")} reads • ${liveBundle.gcp.firestore_writes_mtd.toLocaleString("en-IN")} writes MTD`
        : "App telemetry active",
      free_tier_label: "50K reads / 20K writes / 20K deletes daily",
      cost_inr: firestoreInr,
      status: firestoreInr > 0 ? "BILLABLE" : "FREE_TIER",
      note:
        liveBundle?.gcp.status === "connected" && (liveBundle.gcp.firestore_writes_overage_mtd > 0 || liveBundle.gcp.firestore_reads_overage_mtd > 0)
          ? `Overages MTD: ${liveBundle.gcp.firestore_reads_overage_mtd.toLocaleString("en-IN")}R / ${liveBundle.gcp.firestore_writes_overage_mtd.toLocaleString("en-IN")}W (covered by trial)`
          : "All daily operations inside Always-Free tier",
    },
    {
      id: "functions_storage",
      label: "Cloud Functions & Storage",
      usage_label: liveBundle?.gcp.status === "connected"
        ? `${liveBundle.gcp.cloud_functions_mtd.toLocaleString("en-IN")} invocations • ${(liveBundle.gcp.storage_bytes / (1024 * 1024)).toFixed(1)} MB`
        : "Serverless + Storage",
      free_tier_label: "2M calls/mo • 5 GB storage free",
      cost_inr: cfStorageInr,
      status: cfStorageInr > 0 ? "BILLABLE" : "FREE_TIER",
      note: "us-central1 triggers & static asset buckets",
    },
    {
      id: "google_maps",
      label: "Google Maps & Pincode Geocoding",
      usage_label: `${mapsReqs.toLocaleString("en-IN")} requests MTD`,
      free_tier_label: "10,000+ free/mo + Nominatim + Cache",
      cost_inr: mapsInr,
      status: hardStopActive ? "STOPPED" : mapsInr > 0 ? "BILLABLE" : "FREE_TIER",
      note: hardStopActive ? "Auto-Stopped -> Nominatim/Static ₹0 fallback" : "Cached in pincode_cache (134+ pins)",
    },
    {
      id: "gemini_ai",
      label: "Gemini / Vertex AI APIs",
      usage_label: `${geminiCalls} paid calls (${localBrainHitsMtd} free Local Brain)`,
      free_tier_label: "Local CCTV Brain ₹0 unlimited",
      cost_inr: geminiInr,
      status: budget.strict_zero_cost_mode || hardStopActive ? "LOCKED" : geminiInr > 0 ? "BILLABLE" : "FREE_TIER",
      note: budget.strict_zero_cost_mode ? "AI APIs physically disabled on GCP" : "Pay-As-You-Go capped",
    },
    {
      id: "msg91_whatsapp",
      label: "MSG91 WhatsApp & OTP",
      usage_label: `${whatsappMessagesMtd.toLocaleString("en-IN")} outbound msgs MTD`,
      free_tier_label: `Prepaid balance ₹${effectiveMsg91Balance.toFixed(2)}`,
      cost_inr: msg91Inr,
      status: hardStopActive ? "STOPPED" : msg91Inr > 0 ? "BILLABLE" : "FREE_TIER",
      note: `Est. @ ₹${msg91UnitCost.toFixed(2)}/msg`,
    },
    {
      id: "resend_email",
      label: "Resend Transactional Emails",
      usage_label: `${resendEmails.toLocaleString("en-IN")} emails MTD`,
      free_tier_label: "3,000 emails / month free",
      cost_inr: resendInr,
      status: hardStopActive && resendEmails >= 2950 ? "STOPPED" : resendInr > 0 ? "BILLABLE" : "FREE_TIER",
      note: "OTP & admin budget alerts",
    },
  ];

  return {
    period,
    synced_at: new Date().toISOString(),
    services: {
      gcp_genai_credits: {
        name: "Google Cloud Free Trial & Zero-AI Isolation",
        total_allocated_inr: TRIAL_TOTAL_INR,
        used_inr: gcpComputedInr,
        remaining_inr: round2(Math.max(0, TRIAL_TOTAL_INR - gcpComputedInr)),
        expiry_date: TRIAL_EXPIRY_DATE,
        days_remaining: getTrialDaysRemaining(TRIAL_EXPIRY_DATE),
        status: budget.strict_zero_cost_mode ? "DECOUPLED_ZERO_COST" : "ACTIVE",
        project_id: projectId,
      },
      gcp_uncredited_spend: {
        name: "Google Cloud Pay-As-You-Go Spend",
        current_month_inr: gcpComputedInr,
        limit_inr: budget.gcp_monthly_limit_inr,
        is_breached: gcpComputedInr >= budget.gcp_monthly_limit_inr,
      },
      google_maps_api: {
        name: "Google Maps Geocoding & Routing API",
        requests_count: mapsReqs,
        free_tier_allowance: 28500,
        limit_requests: budget.maps_monthly_requests_limit,
        is_breached: mapsReqs >= budget.maps_monthly_requests_limit,
      },
      resend_email: {
        name: "Resend Quotation & Alert Emails",
        sent_count: resendEmails,
        monthly_free_tier: 3000,
        limit_emails: budget.resend_monthly_emails_limit,
        is_breached: resendEmails >= budget.resend_monthly_emails_limit,
      },
      msg91_sms: {
        name: "MSG91 & Fast2SMS / WhatsApp Credits",
        estimated_balance_inr: effectiveMsg91Balance,
        min_threshold_inr: budget.msg91_wallet_min_inr,
        is_low: effectiveMsg91Balance <= budget.msg91_wallet_min_inr,
        messages_sent_mtd: whatsappMessagesMtd,
        estimated_spend_inr: msg91Inr,
        live_connected: Boolean(liveBundle?.msg91.connected),
        plan_status: liveBundle?.msg91.plan_status ?? null,
      },
      gemini_ai_calls: {
        name: "Uncredited Gemini Direct API Calls",
        calls_count: geminiCalls,
        limit_calls: budget.gemini_monthly_uncredited_calls_limit,
        is_breached: geminiCalls >= budget.gemini_monthly_uncredited_calls_limit,
        local_brain_hits_mtd: localBrainHitsMtd,
      },
    },
    cost_breakdown: {
      firestore_inr: firestoreInr,
      cloud_functions_storage_inr: cfStorageInr,
      google_maps_inr: mapsInr,
      gemini_ai_inr: geminiInr,
      msg91_whatsapp_inr: msg91Inr,
      resend_email_inr: resendInr,
      total_cloud_and_api_inr: totalBillableInr,
      monthly_hard_cap_inr: hardCapInr,
      remaining_to_hard_cap_inr: remainingToCapInr,
      utilization_percent: utilizationPct,
      hard_stop_active: hardStopActive,
      hard_stop_reason: hardStopActive ? budget.hard_stop_reason || null : null,
      razorpay_mdr_inr: liveBundle?.db.razorpay_mdr_mtd_inr || 0,
      factors,
    },
    ...(liveBundle ? { live_gcp: liveBundle.gcp, live_msg91: liveBundle.msg91, live_db: liveBundle.db } : {}),
    strict_zero_cost_mode: budget.strict_zero_cost_mode,
  };
}

/**
 * Enforces the Monthly Hard Cap Auto-Stopper (₹1,000 INR default).
 * When reached, locks strict_zero_cost_mode=true & hard_stop_active=true for the current month.
 */
export async function enforceMonthlyHardStop(
  precomputedSummary?: ServiceUsageSummary,
  triggerSource: string = "auto_stopper"
): Promise<{ triggered: boolean; summary: ServiceUsageSummary }> {
  const budget = await getCostBudgetSettings();
  const summary = precomputedSummary || (await getServiceUsageSummary({ includeLive: false }));
  const period = summary.period;
  const totalInr = summary.cost_breakdown.total_cloud_and_api_inr;
  const capInr = Number(budget.monthly_hard_cap_inr ?? 1000);

  if (!Number.isFinite(totalInr) || totalInr < capInr) {
    return { triggered: false, summary };
  }

  const alreadyStoppedThisMonth = Boolean(budget.hard_stop_active && budget.hard_stop_period === period);
  if (alreadyStoppedThisMonth) {
    return { triggered: true, summary };
  }

  const nowIso = new Date().toISOString();
  const reason = `Monthly hard budget ceiling of ₹${capInr} reached (MTD ₹${totalInr.toFixed(2)}). All paid external APIs & automated bulk dispatches stopped.`;

  await updateCostBudgetSettings({
    hard_stop_active: true,
    hard_stop_period: period,
    hard_stop_reason: reason,
    hard_stop_triggered_at: nowIso,
    strict_zero_cost_mode: true,
  });

  summary.cost_breakdown.hard_stop_active = true;
  summary.cost_breakdown.hard_stop_reason = reason;
  summary.strict_zero_cost_mode = true;

  try {
    await adminDb.collection("audit_logs").add({
      action: "HARD_MONTHLY_CAP_STOPPER",
      period,
      total_mtd_inr: totalInr,
      hard_cap_inr: capInr,
      trigger_source: triggerSource,
      reason,
      created_at: nowIso,
    });
  } catch {
    // ignore audit error
  }

  // Send 1-time emergency lock notice (bypassing hard-stop solely for this final alert)
  const alertMsg =
    `🛑 *AUTO-STOPPER ACTIVATED (₹${capInr} CAP)*\n\n` +
    `${reason}\n\n` +
    `• Firestore: ₹${summary.cost_breakdown.firestore_inr.toFixed(2)}\n` +
    `• Maps: ₹${summary.cost_breakdown.google_maps_inr.toFixed(2)}\n` +
    `• MSG91/WA: ₹${summary.cost_breakdown.msg91_whatsapp_inr.toFixed(2)}\n` +
    `• AI: ₹${summary.cost_breakdown.gemini_ai_inr.toFixed(2)}\n` +
    `• Functions/Storage: ₹${summary.cost_breakdown.cloud_functions_storage_inr.toFixed(2)}\n\n` +
    `System is now locked to ₹0 free/local fallbacks until next billing month or manual Admin reset.`;

  try {
    const { sendAdminNotification } = await import("@/lib/notification-service");
    await sendAdminNotification(alertMsg);
  } catch {
    // ignore
  }

  return { triggered: true, summary };
}

/**
 * Checks whether a cost-generating external feature is permitted under Strict ₹0 Mode & ₹1,000 Hard Auto-Stopper.
 */
export async function assertPaidFeatureAllowed(feature: GuardedFeature): Promise<{
  allowed: boolean;
  reason?: string;
}> {
  try {
    const budget = await getCostBudgetSettings();
    const period = getCurrentPeriod();
    const hardStopped = Boolean(budget.hard_stop_active && budget.hard_stop_period === period);

    if (hardStopped) {
      return {
        allowed: false,
        reason: budget.hard_stop_reason || `Monthly hard cost limit ₹${budget.monthly_hard_cap_inr} reached.`,
      };
    }

    if (feature === "ai" && budget.strict_zero_cost_mode) {
      return {
        allowed: false,
        reason: "Strict ₹0 Mode is ACTIVE — billable AI calls blocked.",
      };
    }

    if (feature === "email_noncritical") {
      const snap = await adminDb.collection(USAGE_COLLECTION).doc(period).get().catch(() => null);
      const sent = Number(snap?.data()?.resend_email || 0);
      const resendStopLimit = Number(budget.resend_hard_stop_limit || 2950);
      if (sent >= resendStopLimit) {
        return {
          allowed: false,
          reason: `Resend reached auto-pause ceiling (${sent} / ${resendStopLimit} emails). Non-critical email paused to keep ₹0.`,
        };
      }
    }

    return { allowed: true };
  } catch {
    // Fail safe for AI, permit fallback cleanly
    if (feature === "ai") return { allowed: false, reason: "Zero-cost fail-closed guard." };
    return { allowed: true };
  }
}

/**
 * Allows Super Admin to manually re-arm / clear a triggered Hard Auto-Stopper (or engage it manually).
 */
export async function setManualHardStopState(active: boolean, actorEmail?: string): Promise<ServiceCostBudget> {
  const period = getCurrentPeriod();
  const nowIso = new Date().toISOString();
  const updated = await updateCostBudgetSettings({
    hard_stop_active: active,
    hard_stop_period: active ? period : null,
    hard_stop_reason: active ? `Manually emergency-stopped by ${actorEmail || "Admin"}.` : null,
    hard_stop_triggered_at: active ? nowIso : null,
    ...(active ? { strict_zero_cost_mode: true } : {}),
  });

  try {
    await adminDb.collection("audit_logs").add({
      action: active ? "MANUAL_HARD_STOP_ENGAGED" : "MANUAL_HARD_STOP_RESET",
      actor_email: actorEmail || "admin",
      period,
      created_at: nowIso,
    });
  } catch {
    // ignore
  }

  return updated;
}

/**
 * Checks all service limits and dispatches multi-channel alerts (WhatsApp + Email)
 * with a 24-hour cooldown to avoid notification spam.
 */
export async function checkAndNotifyThresholdBreaches(force: boolean = false): Promise<string[]> {
  const budget = await getCostBudgetSettings();
  if (!budget.notifications_enabled && !force) return [];

  const summary = await getServiceUsageSummary({ includeLive: force });
  const breaches: { service: string; message: string; current: string; limit: string }[] = [];

  if (summary.cost_breakdown.total_cloud_and_api_inr >= budget.gcp_monthly_limit_inr * 0.8) {
    breaches.push({
      service: "gcp_uncredited_spend",
      message: `Combined monthly cost estimate reached ₹${summary.cost_breakdown.total_cloud_and_api_inr.toFixed(2)} against ₹${budget.monthly_hard_cap_inr} hard cap.`,
      current: `₹${summary.cost_breakdown.total_cloud_and_api_inr.toFixed(2)}`,
      limit: `₹${budget.monthly_hard_cap_inr}`,
    });
  }

  if (summary.services.google_maps_api.is_breached) {
    breaches.push({
      service: "google_maps_api",
      message: `Google Maps API requests reached ${summary.services.google_maps_api.requests_count} / ${budget.maps_monthly_requests_limit}.`,
      current: `${summary.services.google_maps_api.requests_count}`,
      limit: `${budget.maps_monthly_requests_limit}`,
    });
  }

  if (summary.services.resend_email.is_breached) {
    breaches.push({
      service: "resend_email",
      message: `Resend email count reached ${summary.services.resend_email.sent_count} / 3000 free quota.`,
      current: `${summary.services.resend_email.sent_count}`,
      limit: `${budget.resend_monthly_emails_limit}`,
    });
  }

  if (summary.services.msg91_sms.is_low && summary.services.msg91_sms.live_connected) {
    breaches.push({
      service: "msg91_sms",
      message: `MSG91 / WhatsApp prepaid balance is ₹${summary.services.msg91_sms.estimated_balance_inr.toFixed(2)}, at or below minimum floor ₹${budget.msg91_wallet_min_inr}.`,
      current: `₹${summary.services.msg91_sms.estimated_balance_inr.toFixed(2)}`,
      limit: `₹${budget.msg91_wallet_min_inr}`,
    });
  }

  if (summary.services.gemini_ai_calls.is_breached) {
    breaches.push({
      service: "gemini_ai_calls",
      message: `Gemini direct API calls reached ${summary.services.gemini_ai_calls.calls_count} / ${budget.gemini_monthly_uncredited_calls_limit}.`,
      current: `${summary.services.gemini_ai_calls.calls_count}`,
      limit: `${budget.gemini_monthly_uncredited_calls_limit}`,
    });
  }

  if (breaches.length === 0) return [];

  const dispatchedServices: string[] = [];
  const now = new Date();
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  const updatedLastAlerts = { ...(budget.last_alerts || {}) };

  for (const b of breaches) {
    const lastAlertTime = updatedLastAlerts[b.service]
      ? new Date(updatedLastAlerts[b.service]).getTime()
      : 0;

    if (!force && now.getTime() - lastAlertTime < ONE_DAY_MS) {
      continue;
    }

    const alertText = `🚨 *TEAM CCTV — BUDGET ALERT*\n\nService: *${b.service.toUpperCase()}*\nCurrent: *${b.current}* | Limit: *${b.limit}*\n\n${b.message}\n\nCheck Admin Cost Monitor: https://cctvquotation.com/admin/finance/billing`;

    try {
      await sendAdminNotification(alertText);
    } catch (e) {
      console.error(`Failed to send WhatsApp alert for ${b.service}:`, e);
    }

    const resendApiKey = cleanEnvVar(process.env.RESEND_API_KEY);
    if (resendApiKey && budget.admin_alert_email) {
      try {
        const resend = new Resend(resendApiKey);
        await resend.emails.send({
          from: "TEAM CCTV Alerts <alerts@cctvquotation.com>",
          to: budget.admin_alert_email,
          subject: `⚠️ Budget Threshold Exceeded: ${b.service}`,
          text: alertText,
        });
        await recordServiceUsage("resend_email", 1);
      } catch (e) {
        console.warn(`Resend alert email failed:`, e);
      }
    }

    try {
      await adminDb.collection("audit_logs").add({
        action: "BUDGET_THRESHOLD_BREACHED",
        service: b.service,
        current: b.current,
        limit: b.limit,
        message: b.message,
        created_at: now.toISOString(),
      });
    } catch (e) {
      console.warn("Failed to log budget alert in audit_logs:", e);
    }

    updatedLastAlerts[b.service] = now.toISOString();
    dispatchedServices.push(b.service);
  }

  if (dispatchedServices.length > 0) {
    await updateCostBudgetSettings({ last_alerts: updatedLastAlerts });
  }

  return dispatchedServices;
}

/**
 * Fast fail-safe check to determine if Strict Zero-Cost Mode is active.
 */
export async function isStrictZeroCostModeActive(): Promise<boolean> {
  try {
    const budget = await getCostBudgetSettings();
    const period = getCurrentPeriod();
    if (budget.hard_stop_active && budget.hard_stop_period === period) return true;
    return Boolean(budget.strict_zero_cost_mode);
  } catch {
    return true;
  }
}

/**
 * Hard Circuit-Breaker: Throws an error if zero-cost mode or hard stop is active.
 */
export async function assertZeroCostCompliance(serviceName: string): Promise<void> {
  const isStrict = await isStrictZeroCostModeActive();
  if (isStrict) {
    throw new Error(`[BILLING_SAFEGUARD] Blocked billable external call to '${serviceName}' because Strict ₹0 / Hard Cap Stopper is ACTIVE.`);
  }
}

/**
 * Reads the latest Billing Guard interval check snapshot from Firestore.
 */
export async function getBillingGuardHealth(): Promise<BillingGuardHealth | null> {
  try {
    const snap = await adminDb.collection("settings").doc(GUARD_HEALTH_DOC_ID).get();
    return snap.exists ? (snap.data() as BillingGuardHealth) : null;
  } catch {
    return null;
  }
}

/**
 * Periodic Interval Safety Guard:
 * Checks live GCP daily quotas, computes MTD cost across ALL cost-generating factors,
 * enforces the ₹1,000/month Hard Auto-Stopper, and writes a persistent audit snapshot.
 */
export async function runBillingSafetyGuard(triggerSource: string = "scheduled_interval"): Promise<BillingGuardHealth> {
  const [budget, rawSummary] = await Promise.all([
    getCostBudgetSettings(),
    getServiceUsageSummary({ includeLive: true }),
  ]);

  const { triggered: hardStopTriggered, summary } = await enforceMonthlyHardStop(rawSummary, triggerSource);

  const now = new Date();
  const warnings: string[] = [];
  let autoLocked = hardStopTriggered;

  const readsToday = summary.live_gcp?.firestore_reads_today ?? 0;
  const writesToday = summary.live_gcp?.firestore_writes_today ?? 0;
  const deletesToday = summary.live_gcp?.firestore_deletes_today ?? 0;
  const cfMtd = summary.live_gcp?.cloud_functions_mtd ?? 0;
  const mapsMtd = summary.services.google_maps_api.requests_count;
  const resendMtd = summary.services.resend_email.sent_count;
  const whatsappMtd = summary.services.msg91_sms.messages_sent_mtd;
  const geminiMtd = summary.services.gemini_ai_calls.calls_count;
  const daysLeft = summary.services.gcp_genai_credits.days_remaining;
  const totalMtdCost = summary.cost_breakdown.total_cloud_and_api_inr;
  const hardCapInr = summary.cost_breakdown.monthly_hard_cap_inr;

  if (summary.cost_breakdown.hard_stop_active) {
    warnings.push(summary.cost_breakdown.hard_stop_reason || `Hard Auto-Stopper active at ₹${hardCapInr}/month.`);
  } else if (totalMtdCost >= hardCapInr * 0.8) {
    warnings.push(`Monthly cost ₹${totalMtdCost.toFixed(2)} exceeded 80% of ₹${hardCapInr} hard cap.`);
  }

  const readsAlertCap = Number(budget.firestore_daily_reads_alert_limit || 40000);
  const writesAlertCap = Number(budget.firestore_daily_writes_alert_limit || 16000);

  if (readsToday >= readsAlertCap) {
    warnings.push(`Firestore daily reads at ${readsToday.toLocaleString("en-IN")} / ${readsAlertCap.toLocaleString("en-IN")} alert threshold (50K free).`);
  }
  if (writesToday >= writesAlertCap) {
    warnings.push(`Firestore daily writes at ${writesToday.toLocaleString("en-IN")} / ${writesAlertCap.toLocaleString("en-IN")} alert threshold (20K free).`);
  }
  if (deletesToday >= 16000) {
    warnings.push(`Firestore daily deletes at ${deletesToday.toLocaleString("en-IN")} / 20,000 free.`);
  }
  if (cfMtd >= 1500000) {
    warnings.push(`Cloud Functions invocations reached ${cfMtd.toLocaleString("en-IN")} / 2,000,000 free this month.`);
  }

  if (!budget.strict_zero_cost_mode && !summary.cost_breakdown.hard_stop_active && (summary.services.gemini_ai_calls.is_breached || summary.services.gcp_uncredited_spend.is_breached)) {
    await updateCostBudgetSettings({ strict_zero_cost_mode: true });
    autoLocked = true;
    warnings.push("AUTO-LOCK ENGAGED: Pay-As-You-Go threshold reached; Strict ₹0 Mode re-locked automatically.");
  } else if (!budget.strict_zero_cost_mode && !summary.cost_breakdown.hard_stop_active) {
    warnings.push("Strict ₹0 Mode is OFF — Pay-As-You-Go external calls are currently unlocked (protected by ₹1,000 hard cap).");
  }

  if (daysLeft <= 14) {
    warnings.push(`Free Trial ends in ${daysLeft} days (${summary.services.gcp_genai_credits.expiry_date}).`);
  }

  const dispatchedAlerts = await checkAndNotifyThresholdBreaches(false);

  const health: BillingGuardHealth = {
    checked_at: now.toISOString(),
    status: summary.cost_breakdown.hard_stop_active || autoLocked ? "AUTO_LOCKED" : warnings.length > 0 ? "WARNING" : "SAFE",
    strict_zero_cost_mode: summary.strict_zero_cost_mode,
    hard_stop_active: summary.cost_breakdown.hard_stop_active,
    auto_locked: autoLocked,
    trigger_source: triggerSource,
    warnings,
    dispatched_alerts: dispatchedAlerts,
    metrics: {
      reads_today: readsToday,
      writes_today: writesToday,
      deletes_today: deletesToday,
      maps_mtd: mapsMtd,
      cf_mtd: cfMtd,
      resend_mtd: resendMtd,
      whatsapp_mtd: whatsappMtd,
      gemini_calls_mtd: geminiMtd,
      total_mtd_cost_inr: totalMtdCost,
      monthly_hard_cap_inr: hardCapInr,
      trial_days_remaining: daysLeft,
    },
  };

  try {
    await adminDb.collection("settings").doc(GUARD_HEALTH_DOC_ID).set(health);
  } catch (e) {
    console.warn("Failed to persist billing_guard_health:", e);
  }

  return health;
}
