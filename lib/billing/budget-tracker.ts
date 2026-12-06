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
  gcp_monthly_limit_inr: number;
  maps_monthly_requests_limit: number;
  resend_monthly_emails_limit: number;
  msg91_wallet_min_inr: number;
  gemini_monthly_uncredited_calls_limit: number;

  // Safeguards
  strict_zero_cost_mode: boolean;
  notifications_enabled: boolean;
  admin_alert_whatsapp: string;
  admin_alert_email: string;

  // Cooldown & Status tracking
  last_alerts: Record<string, string>; // service -> ISO timestamp of last alert
  updated_at?: string;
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
  live_gcp?: LiveGcpTelemetry;
  live_msg91?: LiveMsg91Telemetry;
  live_db?: LiveDatabasePulse;
  strict_zero_cost_mode: boolean;
}

export const DEFAULT_BUDGET_CONFIG: ServiceCostBudget = {
  gcp_monthly_limit_inr: 1000,
  maps_monthly_requests_limit: 20000,
  resend_monthly_emails_limit: 2400, // 80% of 3,000 free tier
  msg91_wallet_min_inr: 100,
  gemini_monthly_uncredited_calls_limit: 50,
  strict_zero_cost_mode: true, // Default to strict safety
  notifications_enabled: true,
  admin_alert_whatsapp: cleanPhoneEnvVar(process.env.ADMIN_WHATSAPP_NUMBER, "917357612865"),
  admin_alert_email: cleanEnvVar(process.env.ADMIN_ALERT_EMAIL) || "sales@teamcctv.com",
  last_alerts: {},
};

const BUDGET_DOC_ID = "cost_budgets";
const GUARD_HEALTH_DOC_ID = "billing_guard_health";
const USAGE_COLLECTION = "service_usage_monthly";
const TRIAL_TOTAL_INR = 27732;
const TRIAL_EXPIRY_DATE = "2027-03-04";

export interface BillingGuardHealth {
  checked_at: string;
  status: "SAFE" | "WARNING" | "AUTO_LOCKED";
  strict_zero_cost_mode: boolean;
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

/**
 * Retrieves the current Cost Budget & Alert configuration from Firestore.
 */
export async function getCostBudgetSettings(): Promise<ServiceCostBudget> {
  try {
    const doc = await adminDb.collection("settings").doc(BUDGET_DOC_ID).get();
    if (doc.exists) {
      return { ...DEFAULT_BUDGET_CONFIG, ...(doc.data() as ServiceCostBudget) };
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
      service === "gemini_ai_calls"
    ) {
      checkAndNotifyThresholdBreaches().catch((e) =>
        console.error("Threshold check error:", e)
      );
    }
  } catch (err) {
    console.error(`Failed to record usage for ${service}:`, err);
  }
}

/**
 * Retrieves aggregated service usage for the current billing period,
 * optionally enriched with live Cloud Monitoring, MSG91 balance, and Firestore counts.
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

  const gcpSpend = Number(usageData.gcp_uncredited_spend || 0);
  const appMapsReqs = Number(usageData.google_maps_api || 0);
  const mapsReqs = Math.max(appMapsReqs, liveBundle?.gcp.maps_requests_mtd || 0);
  const resendEmails = Number(usageData.resend_email || 0);
  const msg91Spend = Number(usageData.msg91_sms || 0);
  const whatsappMessagesMtd = Number(usageData.whatsapp_messages || 0);
  const localBrainHitsMtd = Number(usageData.local_brain_hits || 0);
  const geminiCalls = Number(usageData.gemini_ai_calls || 0);

  const liveMsg91Balance = liveBundle?.msg91.connected ? liveBundle.msg91.prepaid_balance_inr : null;
  const effectiveMsg91Balance =
    liveMsg91Balance !== null ? liveMsg91Balance : Math.max(0, 500 - msg91Spend);

  const trialUsed = Number(usageData.gcp_genai_credits_used || 0);
  const projectId =
    cleanEnvVar(process.env.FIREBASE_PROJECT_ID) ||
    cleanEnvVar(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) ||
    "team-cctv-prod";

  return {
    period,
    synced_at: new Date().toISOString(),
    services: {
      gcp_genai_credits: {
        name: "Google Cloud Free Trial & Zero-AI Isolation",
        total_allocated_inr: TRIAL_TOTAL_INR,
        used_inr: trialUsed,
        remaining_inr: Math.max(0, TRIAL_TOTAL_INR - trialUsed),
        expiry_date: TRIAL_EXPIRY_DATE,
        days_remaining: getTrialDaysRemaining(TRIAL_EXPIRY_DATE),
        status: budget.strict_zero_cost_mode ? "DECOUPLED_ZERO_COST" : "ACTIVE",
        project_id: projectId,
      },
      gcp_uncredited_spend: {
        name: "Google Cloud Pay-As-You-Go Spend",
        current_month_inr: gcpSpend,
        limit_inr: budget.gcp_monthly_limit_inr,
        is_breached: gcpSpend >= budget.gcp_monthly_limit_inr,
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
    ...(liveBundle ? { live_gcp: liveBundle.gcp, live_msg91: liveBundle.msg91, live_db: liveBundle.db } : {}),
    strict_zero_cost_mode: budget.strict_zero_cost_mode,
  };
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

  if (summary.services.gcp_uncredited_spend.is_breached) {
    breaches.push({
      service: "gcp_uncredited_spend",
      message: `Google Cloud uncredited spend has reached ₹${summary.services.gcp_uncredited_spend.current_month_inr.toFixed(2)}, crossing your budget limit of ₹${budget.gcp_monthly_limit_inr}.`,
      current: `₹${summary.services.gcp_uncredited_spend.current_month_inr.toFixed(2)}`,
      limit: `₹${budget.gcp_monthly_limit_inr}`,
    });
  }

  if (summary.services.google_maps_api.is_breached) {
    breaches.push({
      service: "google_maps_api",
      message: `Google Maps API requests have reached ${summary.services.google_maps_api.requests_count}, crossing the threshold of ${budget.maps_monthly_requests_limit}.`,
      current: `${summary.services.google_maps_api.requests_count}`,
      limit: `${budget.maps_monthly_requests_limit}`,
    });
  }

  if (summary.services.resend_email.is_breached) {
    breaches.push({
      service: "resend_email",
      message: `Resend transactional email count reached ${summary.services.resend_email.sent_count} / 3000 free quota. Limit is ${budget.resend_monthly_emails_limit}.`,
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
      message: `Uncredited Gemini direct API calls reached ${summary.services.gemini_ai_calls.calls_count}, crossing the limit of ${budget.gemini_monthly_uncredited_calls_limit}.`,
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
    return Boolean(budget.strict_zero_cost_mode);
  } catch {
    return true;
  }
}

/**
 * Hard Circuit-Breaker: Throws an error if zero-cost mode is active.
 */
export async function assertZeroCostCompliance(serviceName: string): Promise<void> {
  const isStrict = await isStrictZeroCostModeActive();
  if (isStrict) {
    throw new Error(`[BILLING_SAFEGUARD] Blocked billable external call to '${serviceName}' because Strict Zero-Cost Mode is ACTIVE.`);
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
 * Checks live GCP daily quotas (80% early warning on 50K reads / 20K writes),
 * Cloud Functions invocations, Maps/Resend/Gemini counters, trial countdown,
 * and auto-engages strict_zero_cost_mode if any pay-as-you-go cap is hit.
 */
export async function runBillingSafetyGuard(triggerSource: string = "scheduled_interval"): Promise<BillingGuardHealth> {
  const [budget, summary] = await Promise.all([
    getCostBudgetSettings(),
    getServiceUsageSummary({ includeLive: true }),
  ]);

  const now = new Date();
  const warnings: string[] = [];
  let autoLocked = false;

  const readsToday = summary.live_gcp?.firestore_reads_today ?? 0;
  const writesToday = summary.live_gcp?.firestore_writes_today ?? 0;
  const deletesToday = summary.live_gcp?.firestore_deletes_today ?? 0;
  const cfMtd = summary.live_gcp?.cloud_functions_mtd ?? 0;
  const mapsMtd = summary.services.google_maps_api.requests_count;
  const resendMtd = summary.services.resend_email.sent_count;
  const whatsappMtd = summary.services.msg91_sms.messages_sent_mtd;
  const geminiMtd = summary.services.gemini_ai_calls.calls_count;
  const daysLeft = summary.services.gcp_genai_credits.days_remaining;

  // 1. Daily Firestore Spark/Always-Free Early Warnings (80% threshold)
  if (readsToday >= 40000) {
    warnings.push(`Firestore daily reads at ${readsToday.toLocaleString("en-IN")} / 50,000 free (${Math.round((readsToday / 50000) * 100)}%).`);
  }
  if (writesToday >= 16000) {
    warnings.push(`Firestore daily writes at ${writesToday.toLocaleString("en-IN")} / 20,000 free (${Math.round((writesToday / 20000) * 100)}%).`);
  }
  if (deletesToday >= 16000) {
    warnings.push(`Firestore daily deletes at ${deletesToday.toLocaleString("en-IN")} / 20,000 free.`);
  }

  // 2. Cloud Functions MTD Early Warning (75% of 2M free)
  if (cfMtd >= 1500000) {
    warnings.push(`Cloud Functions invocations reached ${cfMtd.toLocaleString("en-IN")} / 2,000,000 free this month.`);
  }

  // 3. Auto-Lock Circuit-Breaker if unlocked mode hits AI or GCP spend cap
  const gcpSpendCapHit = summary.services.gcp_uncredited_spend.is_breached;
  const geminiCapHit = summary.services.gemini_ai_calls.is_breached;
  let effectiveStrictMode = budget.strict_zero_cost_mode;

  if (!budget.strict_zero_cost_mode && (gcpSpendCapHit || geminiCapHit)) {
    await updateCostBudgetSettings({ strict_zero_cost_mode: true });
    effectiveStrictMode = true;
    autoLocked = true;
    warnings.push("AUTO-LOCK ENGAGED: Pay-As-You-Go threshold reached; Strict ₹0 Mode re-locked automatically.");

    try {
      await adminDb.collection("audit_logs").add({
        action: "BILLING_GUARD_AUTO_LOCK",
        trigger_source: triggerSource,
        gemini_calls_mtd: geminiMtd,
        gcp_spend_inr: summary.services.gcp_uncredited_spend.current_month_inr,
        created_at: now.toISOString(),
      });
    } catch {
      // ignore audit failure
    }
  } else if (!budget.strict_zero_cost_mode) {
    warnings.push("Strict ₹0 Mode is OFF — Pay-As-You-Go external calls are currently unlocked.");
  }

  // 4. Trial Expiration Early Notice (last 14 days before 4 Mar 2027)
  if (daysLeft <= 14) {
    warnings.push(`Free Trial ends in ${daysLeft} days (${summary.services.gcp_genai_credits.expiry_date}). Verify daily usage stays within Always-Free limits.`);
  }

  // 5. Evaluate existing threshold alerts (GCP spend, Maps, Resend, MSG91, Gemini)
  const dispatchedAlerts = await checkAndNotifyThresholdBreaches(false);

  // Dispatch early warning WhatsApp/Email alert if new quota warnings exist (with 24h cooldown)
  const lastGuardAlert = budget.last_alerts?.billing_guard_warning
    ? new Date(budget.last_alerts.billing_guard_warning).getTime()
    : 0;
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;

  if (budget.notifications_enabled && (autoLocked || (warnings.length > 0 && now.getTime() - lastGuardAlert >= ONE_DAY_MS))) {
    const headline = autoLocked
      ? "🔒 *EMERGENCY AUTO-LOCK: TEAM BILLING GUARD*"
      : "🛡️ *BILLING SAFETY CHECK WARNING*";
    const msg =
      `${headline}\n\n` +
      warnings.map((w) => `• ${w}`).join("\n") +
      `\n\n📊 Today's Firestore: ${readsToday.toLocaleString("en-IN")} reads / ${writesToday.toLocaleString("en-IN")} writes\n` +
      `🗺️ Maps MTD: ${mapsMtd} | 📧 Resend MTD: ${resendMtd}\n` +
      `Review: https://cctvquotation.com/admin/finance/billing`;

    try {
      await sendAdminNotification(msg);
      dispatchedAlerts.push(autoLocked ? "billing_guard_auto_lock" : "billing_guard_warning");
      await updateCostBudgetSettings({
        last_alerts: {
          ...(budget.last_alerts || {}),
          billing_guard_warning: now.toISOString(),
        },
      });
    } catch (e) {
      console.warn("Billing guard WhatsApp notify failed:", e);
    }
  }

  const health: BillingGuardHealth = {
    checked_at: now.toISOString(),
    status: autoLocked ? "AUTO_LOCKED" : warnings.length > 0 ? "WARNING" : "SAFE",
    strict_zero_cost_mode: effectiveStrictMode,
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
