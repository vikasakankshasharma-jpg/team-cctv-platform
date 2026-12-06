"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  CreditCard,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  BellRing,
  RefreshCw,
  Save,
  CheckCircle2,
  Sparkles,
  Mail,
  MessageSquare,
  MapPin,
  Cpu,
  Lock,
  Unlock,
  Activity,
  Database,
  Cloud,
  Radio,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "@/lib/firebase-client";
import { BillingGuardHealth, ServiceCostBudget, ServiceUsageSummary } from "@/lib/billing/budget-tracker";

function formatIstTime(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  } catch {
    return "—";
  }
}

export function BillingDashboardClient() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingNotification, setTestingNotification] = useState(false);
  const [evaluatingThresholds, setEvaluatingThresholds] = useState(false);
  const [runningGuard, setRunningGuard] = useState(false);
  const [togglingHardStop, setTogglingHardStop] = useState(false);
  const [editingCap, setEditingCap] = useState(false);
  const [capDraft, setCapDraft] = useState<string>("1000");
  const [savingCap, setSavingCap] = useState(false);
  const [autoLive, setAutoLive] = useState(true);
  const [realtimePushActive, setRealtimePushActive] = useState(false);

  const [summary, setSummary] = useState<ServiceUsageSummary | null>(null);
  const [budgetSettings, setBudgetSettings] = useState<ServiceCostBudget | null>(null);
  const [guardHealth, setGuardHealth] = useState<BillingGuardHealth | null>(null);
  const hasLoadedOnceRef = useRef(false);

  const fetchData = useCallback(async (silent: boolean = false) => {
    if (!silent && !hasLoadedOnceRef.current) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    try {
      const res = await fetch("/api/admin/finance/billing", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch billing data");
      const data = await res.json();
      setSummary(data.summary);
      setBudgetSettings(data.budgetSettings);
      if (data.guardHealth) setGuardHealth(data.guardHealth);
      hasLoadedOnceRef.current = true;
    } catch (err: any) {
      if (!silent) {
        toast.error(err.message || "Failed to load cost monitoring data");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData(false);
  }, [fetchData]);

  // Real-time background polling for GCP Cloud Monitoring + MSG91 live balance (every 30s)
  useEffect(() => {
    if (!autoLive) return;
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchData(true);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [autoLive, fetchData]);

  // Sub-second Firestore push listeners for live counters & threshold config
  useEffect(() => {
    const period = summary?.period;
    if (!period || !autoLive) return;

    let unsubUsage: (() => void) | undefined;
    let unsubBudget: (() => void) | undefined;
    let unsubGuard: (() => void) | undefined;

    const attach = () => {
      try {
        unsubUsage = onSnapshot(
          doc(db, "service_usage_monthly", period),
          (snap) => {
            setRealtimePushActive(true);
            if (!snap.exists()) return;
            const d = snap.data() as Record<string, number>;
            setSummary((prev) => {
              if (!prev) return prev;
              const liveMaps = prev.live_gcp?.maps_requests_mtd || 0;
              const nextMaps = Math.max(Number(d.google_maps_api || 0), liveMaps);
              const nextResend = Number(d.resend_email || 0);
              const nextWhatsapp = Number(d.whatsapp_messages || 0);
              const nextLocalBrain = Number(d.local_brain_hits || 0);
              const nextGemini = Number(d.gemini_ai_calls || 0);
              const nextGcpSpend = Number(d.gcp_uncredited_spend || 0);
              const msg91UnitCost = Number(budgetSettings?.msg91_unit_cost_inr ?? 0.15);
              const nextMsg91Inr = Math.round(Math.max(Number(d.msg91_sms || 0), nextWhatsapp * msg91UnitCost) * 100) / 100;
              const nextResendInr = nextResend > 3000 ? 1700 : 0;
              const nextMapsInr = prev.live_gcp?.status === "connected"
                ? prev.live_gcp.maps_computed_cost_inr
                : Math.round(Math.max(0, nextMaps - 10000) * 0.425 * 100) / 100;
              const nextGeminiInr = Math.round(Math.max(nextGcpSpend, (prev.live_db?.ai_ledger_cost_mtd_inr || 0) + nextGemini * 0.25) * 100) / 100;
              const firestoreInr = prev.cost_breakdown?.firestore_inr || 0;
              const cfStorageInr = prev.cost_breakdown?.cloud_functions_storage_inr || 0;
              const nextTotalInr = Math.round((firestoreInr + cfStorageInr + nextMapsInr + nextGeminiInr + nextMsg91Inr + nextResendInr) * 100) / 100;
              const capInr = prev.cost_breakdown?.monthly_hard_cap_inr || Number(budgetSettings?.monthly_hard_cap_inr || 1000);

              return {
                ...prev,
                synced_at: new Date().toISOString(),
                services: {
                  ...prev.services,
                  gcp_uncredited_spend: {
                    ...prev.services.gcp_uncredited_spend,
                    current_month_inr: nextGcpSpend,
                    is_breached: nextGcpSpend >= prev.services.gcp_uncredited_spend.limit_inr,
                  },
                  google_maps_api: {
                    ...prev.services.google_maps_api,
                    requests_count: nextMaps,
                    is_breached: nextMaps >= prev.services.google_maps_api.limit_requests,
                  },
                  resend_email: {
                    ...prev.services.resend_email,
                    sent_count: nextResend,
                    is_breached: nextResend >= prev.services.resend_email.limit_emails,
                  },
                  msg91_sms: {
                    ...prev.services.msg91_sms,
                    messages_sent_mtd: nextWhatsapp,
                    estimated_spend_inr: nextMsg91Inr,
                  },
                  gemini_ai_calls: {
                    ...prev.services.gemini_ai_calls,
                    calls_count: nextGemini,
                    local_brain_hits_mtd: nextLocalBrain,
                    is_breached: nextGemini >= prev.services.gemini_ai_calls.limit_calls,
                  },
                },
                cost_breakdown: {
                  ...prev.cost_breakdown,
                  google_maps_inr: nextMapsInr,
                  gemini_ai_inr: nextGeminiInr,
                  msg91_whatsapp_inr: nextMsg91Inr,
                  resend_email_inr: nextResendInr,
                  total_cloud_and_api_inr: nextTotalInr,
                  remaining_to_hard_cap_inr: Math.round(Math.max(0, capInr - nextTotalInr) * 100) / 100,
                  utilization_percent: Math.round(Math.min(100, (nextTotalInr / Math.max(1, capInr)) * 100) * 100) / 100,
                },
              };
            });
          },
          () => {
            setRealtimePushActive(false);
          }
        );

        unsubBudget = onSnapshot(
          doc(db, "settings", "cost_budgets"),
          (snap) => {
            if (!snap.exists()) return;
            const data = snap.data() as Partial<ServiceCostBudget>;
            setBudgetSettings((prev) => (prev ? { ...prev, ...data } : prev));
          },
          () => {}
        );

        unsubGuard = onSnapshot(
          doc(db, "settings", "billing_guard_health"),
          (snap) => {
            if (!snap.exists()) return;
            setGuardHealth(snap.data() as BillingGuardHealth);
          },
          () => {}
        );
      } catch {
        setRealtimePushActive(false);
      }
    };

    const unsubAuth = auth.onAuthStateChanged((user) => {
      if (user) {
        attach();
      }
    });

    if (auth.currentUser) {
      attach();
    }

    return () => {
      unsubAuth();
      unsubUsage?.();
      unsubBudget?.();
      unsubGuard?.();
    };
  }, [summary?.period, autoLive]);

  const handleSaveSettings = async () => {
    if (!budgetSettings) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/finance/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_BUDGETS",
          settings: budgetSettings,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      toast.success(data.message || "Budget limits updated successfully");
      setSummary(data.summary);
      setBudgetSettings(data.budgetSettings);
      if (data.guardHealth) setGuardHealth(data.guardHealth);
    } catch (err: any) {
      toast.error(err.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveQuickCap = async (overrideCap?: number) => {
    const parsedCap = overrideCap !== undefined ? overrideCap : Number(capDraft);
    if (Number.isNaN(parsedCap) || parsedCap < 0) {
      toast.error("Please enter a valid cost limit in INR (₹0 or above).");
      return;
    }
    setSavingCap(true);
    try {
      const res = await fetch("/api/admin/finance/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_BUDGETS",
          settings: {
            monthly_hard_cap_inr: parsedCap,
            gcp_monthly_limit_inr: parsedCap,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update cost limit");
      if (data.summary) setSummary(data.summary);
      if (data.budgetSettings) setBudgetSettings(data.budgetSettings);
      if (data.guardHealth) setGuardHealth(data.guardHealth);
      setCapDraft(String(parsedCap));
      setEditingCap(false);
      toast.success(data.message || `Monthly cost limit updated to ₹${parsedCap.toLocaleString("en-IN")}.`);
    } catch (err: any) {
      toast.error(err.message || "Failed to update cost limit");
    } finally {
      setSavingCap(false);
    }
  };

  const handleToggleZeroCost = async () => {
    if (!budgetSettings) return;
    const nextVal = !budgetSettings.strict_zero_cost_mode;
    setBudgetSettings({ ...budgetSettings, strict_zero_cost_mode: nextVal });

    try {
      const res = await fetch("/api/admin/finance/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_BUDGETS",
          settings: { strict_zero_cost_mode: nextVal },
        }),
      });
      if (res.ok) {
        toast.success(
          nextVal
            ? "🛡️ Strict ₹0 Free Mode ACTIVATED. All uncredited external APIs are blocked."
            : "⚠️ Strict ₹0 Free Mode DEACTIVATED. External APIs allowed under set limits."
        );
        fetchData(true);
      }
    } catch {
      toast.error("Failed to update safety mode");
    }
  };

  const handleTestAlert = async () => {
    setTestingNotification(true);
    try {
      const res = await fetch("/api/admin/finance/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "TEST_NOTIFICATION" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      toast.success(data.message || "Test alert sent to admin WhatsApp!");
    } catch (err: any) {
      toast.error(err.message || "Failed to dispatch test alert");
    } finally {
      setTestingNotification(false);
    }
  };

  const handleTriggerCheck = async () => {
    setEvaluatingThresholds(true);
    try {
      const res = await fetch("/api/admin/finance/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "TRIGGER_CHECK" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      toast.info(data.message);
    } catch (err: any) {
      toast.error(err.message || "Failed to evaluate thresholds");
    } finally {
      setEvaluatingThresholds(false);
    }
  };

  const handleRunGuard = async () => {
    setRunningGuard(true);
    try {
      const res = await fetch("/api/admin/finance/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RUN_BILLING_GUARD" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Safety check failed");
      if (data.guardHealth) setGuardHealth(data.guardHealth);
      if (data.summary) setSummary(data.summary);
      if (data.budgetSettings) setBudgetSettings(data.budgetSettings);
      if (data.guardHealth?.status === "SAFE") {
        toast.success(data.message);
      } else {
        toast.warning(data.message);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to run safety check");
    } finally {
      setRunningGuard(false);
    }
  };

  const handleToggleHardStop = async (targetActive: boolean) => {
    setTogglingHardStop(true);
    try {
      const res = await fetch("/api/admin/finance/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "TOGGLE_HARD_STOP", active: targetActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update Hard Stopper");
      if (data.budgetSettings) setBudgetSettings(data.budgetSettings);
      if (data.guardHealth) setGuardHealth(data.guardHealth);
      if (data.summary) setSummary(data.summary);
      toast.success(data.message);
    } catch (err: any) {
      toast.error(err.message || "Failed to update Hard Auto-Stopper");
    } finally {
      setTogglingHardStop(false);
    }
  };

  if (loading || !summary || !budgetSettings) {
    return (
      <div className="flex flex-col items-center justify-center p-16 space-y-4">
        <RefreshCw className="w-8 h-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground font-medium">Loading Live Cost Observatory &amp; GCP Telemetry...</p>
      </div>
    );
  }

  const { services, live_gcp, live_db, cost_breakdown } = summary;
  const hardStopActive = Boolean(cost_breakdown?.hard_stop_active);
  const totalMtdInr = cost_breakdown?.total_cloud_and_api_inr ?? 0;
  const hardCapInr = cost_breakdown?.monthly_hard_cap_inr ?? (budgetSettings.monthly_hard_cap_inr || 1000);
  const remainingCapInr = cost_breakdown?.remaining_to_hard_cap_inr ?? Math.max(0, hardCapInr - totalMtdInr);
  const capPct = cost_breakdown?.utilization_percent ?? Math.min(100, (totalMtdInr / Math.max(1, hardCapInr)) * 100);
  const readsPct = live_gcp ? Math.min(100, (live_gcp.firestore_reads_today / 50000) * 100) : 0;
  const writesPct = live_gcp ? Math.min(100, (live_gcp.firestore_writes_today / 20000) * 100) : 0;

  return (
    <div className="space-y-8 pb-12">
      {/* ─── HEADER ─── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card border border-border/80 rounded-2xl p-6 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold tracking-tight">Cloud Costs &amp; Budget Observatory</h1>
                <button
                  type="button"
                  onClick={() => setAutoLive((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border transition-colors ${
                    autoLive
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                      : "bg-secondary text-muted-foreground border-border"
                  }`}
                  title="Toggle real-time Firestore stream & 30s live cloud telemetry sync"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      autoLive ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground"
                    }`}
                  />
                  {autoLive ? (realtimePushActive ? "LIVE STREAMING" : "AUTO-LIVE 30s") : "PAUSED"}
                </button>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Period: <span className="font-semibold text-foreground">{summary.period}</span> • Last synced:{" "}
                <span className="font-semibold text-foreground">{formatIstTime(summary.synced_at)} IST</span>
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => fetchData(false)}
            disabled={refreshing}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-secondary hover:bg-secondary/80 text-foreground transition-all flex items-center gap-1.5"
            title="Sync Live Cloud Telemetry Now"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Syncing..." : "Sync Live"}
          </button>

          <button
            onClick={handleTestAlert}
            disabled={testingNotification}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-primary/10 hover:bg-primary/20 text-primary transition-all flex items-center gap-1.5"
          >
            <BellRing className="w-3.5 h-3.5" />
            {testingNotification ? "Sending..." : "Test Admin Alert"}
          </button>

          <button
            onClick={handleToggleZeroCost}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-xs ${
              budgetSettings.strict_zero_cost_mode
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-amber-600 hover:bg-amber-700 text-white"
            }`}
          >
            {budgetSettings.strict_zero_cost_mode ? (
              <>
                <Lock className="w-4 h-4" />
                Strict ₹0 Mode: ACTIVE
              </>
            ) : (
              <>
                <Unlock className="w-4 h-4" />
                Strict ₹0 Mode: OFF
              </>
            )}
          </button>
        </div>
      </div>

      {/* ─── BANNER: ZERO COST MODE EXPLANATION ─── */}
      <div
        className={`p-4 rounded-xl border flex items-start gap-3 transition-colors ${
          budgetSettings.strict_zero_cost_mode
            ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-100"
            : "bg-amber-500/10 border-amber-500/30 text-amber-950 dark:text-amber-100"
        }`}
      >
        {budgetSettings.strict_zero_cost_mode ? (
          <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        )}
        <div className="text-xs space-y-1">
          <p className="font-bold">
            {budgetSettings.strict_zero_cost_mode
              ? "Zero-Cost Safeguard is Active (₹0 Bill Guarantee)"
              : "Pay-As-You-Go External API Access is Enabled"}
          </p>
          <p className="opacity-90 leading-relaxed">
            {budgetSettings.strict_zero_cost_mode
              ? "All customer chat inquiries are answered using the Local Autonomous CCTV Brain (pre-loaded with TEAM manuals). Uncredited calls to paid Google AI APIs are completely blocked, ensuring your card is never charged."
              : "The system is allowed to make paid calls to Google APIs up to your configured service limits. If any service crosses its threshold, an instant WhatsApp and Email alert will be dispatched to the admin."}
          </p>
        </div>
      </div>

      {/* ─── ROW 1: CLOUD ISOLATION & TRIAL PROTECTION ─── */}
      <div className="bg-gradient-to-br from-blue-600/10 via-indigo-600/5 to-emerald-600/10 border border-emerald-500/30 rounded-2xl p-6 relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white uppercase tracking-wider">
                Zero-AI Cloud Isolation
              </span>
              <span className="text-xs text-muted-foreground font-medium">
                Active Project: <strong className="text-foreground">{services.gcp_genai_credits.project_id || "team-cctv-prod"}</strong> • Budget Cap: ₹{budgetSettings.gcp_monthly_limit_inr}
              </span>
            </div>
            <h2 className="text-2xl font-black text-foreground">
              ₹{services.gcp_genai_credits.total_allocated_inr.toLocaleString("en-IN")} Free Cloud Trial ({services.gcp_genai_credits.days_remaining} Days Left)
            </h2>
            <p className="text-xs text-muted-foreground max-w-2xl leading-relaxed">
              <strong>AI APIs Physically Disabled:</strong> <code>generativelanguage.googleapis.com</code> and <code>aiplatform.googleapis.com</code> are turned OFF on this project. Trial ends <strong>{services.gcp_genai_credits.expiry_date}</strong>; Free Trial accounts cannot auto-bill your card without manual Upgrade.
            </p>
          </div>

          <div className="bg-card/80 backdrop-blur-md border border-border/80 rounded-xl p-4 min-w-[270px] space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground font-medium">Billing Guard Status:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {services.gcp_genai_credits.status === "DECOUPLED_ZERO_COST" ? "Active (Zero-AI Locked)" : "Active (Capped)"}
              </span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground font-medium">GCP Telemetry Feed:</span>
              <span className={`font-bold ${live_gcp?.status === "connected" ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600"}`}>
                {live_gcp?.status === "connected" ? "Connected (Live API)" : "Local Fallback"}
              </span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground font-medium">MSG91 Live Feed:</span>
              <span className={`font-bold ${services.msg91_sms.live_connected ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
                {services.msg91_sms.live_connected
                  ? `Connected (${services.msg91_sms.plan_status || "active"})`
                  : "Estimated Tracker"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ─── ROW 1.5: AUTOMATED 6-HOUR BILLING SAFETY GUARD ─── */}
      <div
        className={`rounded-2xl border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          guardHealth?.status === "AUTO_LOCKED"
            ? "bg-red-500/10 border-red-500/40"
            : guardHealth?.status === "WARNING"
              ? "bg-amber-500/10 border-amber-500/40"
              : "bg-card border-border/80"
        }`}
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                guardHealth?.status === "AUTO_LOCKED"
                  ? "bg-red-600 text-white"
                  : guardHealth?.status === "WARNING"
                    ? "bg-amber-600 text-white"
                    : "bg-emerald-600 text-white"
              }`}
            >
              {guardHealth ? `AUTO GUARD: ${guardHealth.status}` : "AUTO GUARD: 6H SCHEDULE ACTIVE"}
            </span>
            <span className="text-xs font-semibold text-muted-foreground">
              Last Verified:{" "}
              <strong className="text-foreground">
                {guardHealth?.checked_at ? `${formatIstTime(guardHealth.checked_at)} IST` : "Awaiting first 6h check"}
              </strong>
              {guardHealth?.trigger_source ? ` (${guardHealth.trigger_source})` : ""}
            </span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {guardHealth?.warnings && guardHealth.warnings.length > 0
              ? guardHealth.warnings.join(" • ")
              : "Automated interval guard checks Firestore daily 50K reads / 20K writes (80% early alert), Cloud Functions, Maps/Resend quotas, and auto-re-locks Strict ₹0 Mode on any surprise spike."}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunGuard}
          disabled={runningGuard}
          className="px-4 py-2.5 rounded-xl text-xs font-bold bg-secondary hover:bg-secondary/80 text-foreground border border-border transition-all flex items-center gap-2 shrink-0"
        >
          <ShieldCheck className={`w-4 h-4 text-emerald-600 ${runningGuard ? "animate-pulse" : ""}`} />
          {runningGuard ? "Checking Quotas..." : "Run Safety Check Now"}
        </button>
      </div>

      {/* ─── ROW 1.8: ₹1,000 MONTHLY HARD AUTO-STOPPER & LIVE COST FACTORS ─── */}
      <div className={`rounded-2xl border p-6 space-y-5 ${hardStopActive ? "bg-red-500/10 border-red-500/40" : "bg-card border-border/80"}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border/70">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  hardStopActive
                    ? "bg-red-600 text-white"
                    : capPct >= 80
                      ? "bg-amber-600 text-white"
                      : "bg-emerald-600 text-white"
                }`}
              >
                {hardStopActive
                  ? "🛑 AUTO-STOPPER ENGAGED (ALL PAID APIs HALTED)"
                  : `AUTO-STOPPER ARMED @ ₹${hardCapInr.toLocaleString("en-IN")}/MO`}
              </span>
              <span className="text-xs text-muted-foreground font-medium">
                Remaining Headroom: <strong className="text-foreground">₹{remainingCapInr.toFixed(2)}</strong>
              </span>
            </div>
            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="text-3xl font-black text-foreground">₹{totalMtdInr.toFixed(2)}</span>
              <span className="text-xs font-semibold text-muted-foreground">
                / ₹{hardCapInr.toLocaleString("en-IN")}.00 Monthly Hard Ceiling ({capPct.toFixed(1)}% used across all cost factors)
              </span>
            </div>
            <div className="w-full max-w-xl bg-secondary rounded-full h-2 overflow-hidden mt-1">
              <div
                className={`h-full transition-all ${hardStopActive ? "bg-red-600" : capPct >= 80 ? "bg-amber-500" : "bg-emerald-500"}`}
                style={{ width: `${Math.max(2, capPct)}%` }}
              />
            </div>
            {cost_breakdown?.hard_stop_reason && (
              <p className="text-xs font-semibold text-red-600 dark:text-red-400 pt-1">{cost_breakdown.hard_stop_reason}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCapDraft(String(hardCapInr));
                setEditingCap((prev) => !prev);
              }}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-secondary hover:bg-secondary/80 text-foreground border border-border transition-all flex items-center gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5 text-primary" />
              Edit Cost Limit
            </button>

            {hardStopActive ? (
              <button
                type="button"
                onClick={() => handleToggleHardStop(false)}
                disabled={togglingHardStop}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-xs"
              >
                {togglingHardStop ? "Updating..." : "Reset Monthly Stopper"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleToggleHardStop(true)}
                disabled={togglingHardStop}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-red-600/10 hover:bg-red-600/20 text-red-600 dark:text-red-400 border border-red-500/30 transition-all"
              >
                {togglingHardStop ? "Stopping..." : "Emergency Stop Now"}
              </button>
            )}
          </div>
        </div>

        {/* Inline Cost Limit Editor */}
        {editingCap && (
          <div className="p-4 rounded-xl bg-secondary/50 border border-primary/25 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-foreground">Set Monthly Hard Cost Ceiling (INR ₹)</p>
                <p className="text-[11px] text-muted-foreground">
                  Platform auto-stops paid Maps, AI, and bulk WhatsApp immediately once monthly cost hits this limit.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 500, 1000, 2500, 5000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={savingCap}
                    onClick={() => handleSaveQuickCap(preset)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                      hardCapInr === preset
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background hover:bg-secondary text-foreground border-border"
                    }`}
                  >
                    {preset === 0 ? "₹0 (Freeze)" : `₹${preset.toLocaleString("en-IN")}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">₹</span>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={capDraft}
                  onChange={(e) => setCapDraft(e.target.value)}
                  className="w-full pl-7 pr-3 py-2 rounded-xl border border-border bg-background text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="1000"
                />
              </div>
              <button
                type="button"
                disabled={savingCap}
                onClick={() => handleSaveQuickCap()}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-primary hover:bg-primary/90 text-primary-foreground transition-all flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                {savingCap ? "Applying..." : "Apply Limit"}
              </button>
              <button
                type="button"
                disabled={savingCap}
                onClick={() => setEditingCap(false)}
                className="px-3 py-2 rounded-xl text-xs font-semibold bg-secondary hover:bg-secondary/80 text-muted-foreground"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* All Cost-Generating Factors Live Grid */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              All Cost-Generating Factors — Live Month-to-Date INR Breakdown
            </h3>
            {typeof cost_breakdown?.razorpay_mdr_inr === "number" && (
              <span className="text-[11px] text-muted-foreground">
                Razorpay Payment MDR (Revenue Fee MTD, separate):{" "}
                <strong className="text-foreground">₹{cost_breakdown.razorpay_mdr_inr.toFixed(2)}</strong>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {(cost_breakdown?.factors || []).map((f) => (
              <div key={f.id} className="p-3.5 rounded-xl bg-secondary/40 border border-border/60 flex flex-col justify-between gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-foreground">{f.label}</p>
                    <p className="text-[11px] text-muted-foreground">{f.usage_label}</p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      f.status === "STOPPED"
                        ? "bg-red-600 text-white"
                        : f.status === "LOCKED"
                          ? "bg-emerald-600/15 text-emerald-700 dark:text-emerald-400"
                          : f.status === "BILLABLE"
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                            : "bg-emerald-500/10 text-emerald-600"
                    }`}
                  >
                    {f.status.replace("_", " ")}
                  </span>
                </div>
                <div className="flex items-baseline justify-between pt-1 border-t border-border/50">
                  <span className="text-lg font-black text-foreground">₹{f.cost_inr.toFixed(2)}</span>
                  <span className="text-[10px] text-muted-foreground truncate max-w-[170px]" title={`${f.free_tier_label} • ${f.note}`}>
                    {f.note}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── ROW 2: REAL-TIME GOOGLE CLOUD FREE-TIER & DATABASE PULSE ─── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <Radio className="w-4 h-4 text-emerald-500 animate-pulse" />
            Real-Time Google Cloud &amp; Database Telemetry ({live_gcp?.project_id || "team-cctv-prod"})
          </h3>
          <span className="text-[11px] text-muted-foreground">
            {live_gcp?.status === "connected"
              ? `Direct Cloud Monitoring • Reads/Writes reset daily at 00:00 IST`
              : "Cloud Monitoring unavailable — check service account IAM"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Firestore Reads Today */}
          <div className="bg-card border border-border/80 rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-blue-600" />
                Firestore Reads (Today)
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600">
                50K/day FREE
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black">{(live_gcp?.firestore_reads_today ?? 0).toLocaleString("en-IN")}</span>
              <span className="text-xs text-muted-foreground">MTD: {(live_gcp?.firestore_reads_mtd ?? 0).toLocaleString("en-IN")}</span>
            </div>
            <div className="w-full bg-secondary rounded-full h-1.5 overflow-hidden">
              <div className="h-full bg-blue-500 transition-all" style={{ width: `${readsPct}%` }} />
            </div>
            <p className="text-[11px] text-muted-foreground">{readsPct.toFixed(1)}% of daily free tier</p>
          </div>

          {/* Firestore Writes Today */}
          <div className="bg-card border border-border/80 rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-indigo-600" />
                Firestore Writes (Today)
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600">
                20K/day FREE
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black">{(live_gcp?.firestore_writes_today ?? 0).toLocaleString("en-IN")}</span>
              <span className="text-xs text-muted-foreground">MTD: {(live_gcp?.firestore_writes_mtd ?? 0).toLocaleString("en-IN")}</span>
            </div>
            <div className="w-full bg-secondary rounded-full h-1.5 overflow-hidden">
              <div className={`h-full transition-all ${writesPct > 80 ? "bg-amber-500" : "bg-indigo-500"}`} style={{ width: `${writesPct}%` }} />
            </div>
            <p className="text-[11px] text-muted-foreground">{writesPct.toFixed(1)}% of daily free tier (Deletes MTD: {live_gcp?.firestore_deletes_mtd ?? 0})</p>
          </div>

          {/* Cloud Functions Invocations MTD */}
          <div className="bg-card border border-border/80 rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                Cloud Functions (MTD)
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">
                2M/mo FREE
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black">{(live_gcp?.cloud_functions_mtd ?? 0).toLocaleString("en-IN")}</span>
              <span className="text-xs text-muted-foreground">Invocations</span>
            </div>
            <div className="w-full bg-secondary rounded-full h-1.5 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${Math.min(100, ((live_gcp?.cloud_functions_mtd ?? 0) / 2000000) * 100)}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">Cron &amp; Firestore triggers (`us-central1`)</p>
          </div>

          {/* Live Business & Local Brain Pulse */}
          <div className="bg-card border border-border/80 rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                Live Database &amp; Brain
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600">
                ₹0 ENGINE
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black">{(live_db?.total_quotes ?? 0).toLocaleString("en-IN")}</span>
              <span className="text-xs text-muted-foreground">Quotes ({live_db?.quotes_mtd ?? 0} MTD)</span>
            </div>
            <div className="text-[11px] text-muted-foreground space-y-0.5 pt-1 border-t border-border/60">
              <div className="flex justify-between">
                <span>Total Leads / Audits:</span>
                <strong className="text-foreground">{live_db?.total_leads ?? 0} / {live_db?.total_audit_logs ?? 0}</strong>
              </div>
              <div className="flex justify-between">
                <span>Local Brain Hits (MTD):</span>
                <strong className="text-emerald-600">{services.gemini_ai_calls.local_brain_hits_mtd}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── ROW 3: SERVICE-BY-SERVICE USAGE METERS ─── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Chargeable Services — Real-Time Month-to-Date Meter
          </h3>
          <button
            onClick={handleTriggerCheck}
            disabled={evaluatingThresholds}
            className="text-xs text-primary hover:underline font-semibold flex items-center gap-1"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Evaluate Thresholds Now
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 1. GCP Uncredited Spend */}
          <div className={`bg-card border rounded-2xl p-5 space-y-3 ${services.gcp_uncredited_spend.is_breached ? "border-red-500 shadow-xs shadow-red-500/10" : "border-border/80"}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center text-orange-600">
                  <CreditCard className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold">Google Cloud Spend</span>
              </div>
              {services.gcp_uncredited_spend.is_breached ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500 text-white">LIMIT REACHED</span>
              ) : (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">SAFE (TRIAL)</span>
              )}
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black">₹{services.gcp_uncredited_spend.current_month_inr.toFixed(2)}</span>
              <span className="text-xs text-muted-foreground font-medium">Cap: ₹{services.gcp_uncredited_spend.limit_inr}</span>
            </div>
            <div className="w-full bg-secondary rounded-full h-1.5 overflow-hidden">
              <div
                className={`h-full transition-all ${services.gcp_uncredited_spend.is_breached ? "bg-red-500" : "bg-primary"}`}
                style={{ width: `${Math.min(100, (services.gcp_uncredited_spend.current_month_inr / (services.gcp_uncredited_spend.limit_inr || 1)) * 100)}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">Protected by ₹{services.gcp_genai_credits.total_allocated_inr.toLocaleString("en-IN")} Free Trial welcome credits.</p>
          </div>

          {/* 2. Google Maps API */}
          <div className={`bg-card border rounded-2xl p-5 space-y-3 ${services.google_maps_api.is_breached ? "border-red-500 shadow-xs shadow-red-500/10" : "border-border/80"}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-600">
                  <MapPin className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold">Google Maps API</span>
              </div>
              {services.google_maps_api.is_breached ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500 text-white">LIMIT REACHED</span>
              ) : (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">LIVE GCP</span>
              )}
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black">{services.google_maps_api.requests_count.toLocaleString("en-IN")}</span>
              <span className="text-xs text-muted-foreground font-medium">Limit: {services.google_maps_api.limit_requests.toLocaleString("en-IN")} reqs</span>
            </div>
            <div className="w-full bg-secondary rounded-full h-1.5 overflow-hidden">
              <div
                className={`h-full transition-all ${services.google_maps_api.is_breached ? "bg-red-500" : "bg-emerald-500"}`}
                style={{ width: `${Math.min(100, (services.google_maps_api.requests_count / (services.google_maps_api.limit_requests || 1)) * 100)}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">Live Maps Backend + Pincode Geocode requests MTD.</p>
          </div>

          {/* 3. Resend Emails */}
          <div className={`bg-card border rounded-2xl p-5 space-y-3 ${services.resend_email.is_breached ? "border-red-500 shadow-xs shadow-red-500/10" : "border-border/80"}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-600">
                  <Mail className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold">Resend Quotation Emails</span>
              </div>
              {services.resend_email.is_breached ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500 text-white">LIMIT REACHED</span>
              ) : (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">LIVE STREAM</span>
              )}
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black">{services.resend_email.sent_count.toLocaleString("en-IN")}</span>
              <span className="text-xs text-muted-foreground font-medium">Limit: {services.resend_email.limit_emails} / 3000 free</span>
            </div>
            <div className="w-full bg-secondary rounded-full h-1.5 overflow-hidden">
              <div
                className={`h-full transition-all ${services.resend_email.is_breached ? "bg-red-500" : "bg-blue-500"}`}
                style={{ width: `${Math.min(100, (services.resend_email.sent_count / (services.resend_email.limit_emails || 1)) * 100)}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">Real OTP, quote PDF &amp; alert emails dispatched MTD.</p>
          </div>

          {/* 4. MSG91 & WhatsApp Wallet */}
          <div className={`bg-card border rounded-2xl p-5 space-y-3 ${services.msg91_sms.is_low ? "border-amber-500 shadow-xs shadow-amber-500/10" : "border-border/80"}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-purple-500/10 flex items-center justify-center text-purple-600">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold">MSG91 / WhatsApp Wallet</span>
              </div>
              {services.msg91_sms.is_low ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white">
                  {services.msg91_sms.live_connected ? "PREPAID ₹0" : "RELOAD SOON"}
                </span>
              ) : (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">
                  {services.msg91_sms.live_connected ? "LIVE API" : "HEALTHY"}
                </span>
              )}
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black">₹{services.msg91_sms.estimated_balance_inr.toFixed(2)}</span>
              <span className="text-xs text-muted-foreground font-medium">Sent MTD: {services.msg91_sms.messages_sent_mtd}</span>
            </div>
            <div className="w-full bg-secondary rounded-full h-1.5 overflow-hidden">
              <div
                className={`h-full transition-all ${services.msg91_sms.is_low ? "bg-amber-500" : "bg-purple-500"}`}
                style={{ width: `${Math.min(100, (services.msg91_sms.estimated_balance_inr / 500) * 100)}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              {services.msg91_sms.live_connected
                ? `Live MSG91 WhatsApp prepaid feed (${services.msg91_sms.plan_status || "active"}) • Floor: ₹${services.msg91_sms.min_threshold_inr}`
                : "Live WhatsApp outbound dispatches + estimated balance."}
            </p>
          </div>

          {/* 5. Gemini Direct API Calls */}
          <div className={`bg-card border rounded-2xl p-5 space-y-3 ${services.gemini_ai_calls.is_breached ? "border-red-500 shadow-xs shadow-red-500/10" : "border-border/80"}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-500/10 flex items-center justify-center text-teal-600">
                  <Cpu className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold">Gemini Direct Calls</span>
              </div>
              {services.gemini_ai_calls.is_breached ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500 text-white">BLOCKED</span>
              ) : (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">SAFE</span>
              )}
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black">{services.gemini_ai_calls.calls_count}</span>
              <span className="text-xs text-muted-foreground font-medium">Limit: {services.gemini_ai_calls.limit_calls} calls</span>
            </div>
            <div className="w-full bg-secondary rounded-full h-1.5 overflow-hidden">
              <div
                className={`h-full transition-all ${services.gemini_ai_calls.is_breached ? "bg-red-500" : "bg-teal-500"}`}
                style={{ width: `${Math.min(100, (services.gemini_ai_calls.calls_count / (services.gemini_ai_calls.limit_calls || 1)) * 100)}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">Local Brain served {services.gemini_ai_calls.local_brain_hits_mtd} free answers MTD.</p>
          </div>
        </div>
      </div>

      {/* ─── ROW 4: BUDGET LIMITS & NOTIFICATION CONFIGURATION ─── */}
      <div className="bg-card border border-border/80 rounded-2xl p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border/70">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2">
              <BellRing className="w-4 h-4 text-primary" />
              Service Thresholds &amp; Admin Notification Rules
            </h3>
            <p className="text-xs text-muted-foreground">
              When usage crosses any set limit, an alert is instantly dispatched to your Admin WhatsApp and Email.
            </p>
          </div>

          <button
            onClick={handleSaveSettings}
            disabled={saving}
            className="px-5 py-2.5 rounded-xl text-xs font-bold bg-primary hover:bg-primary/90 text-primary-foreground transition-all flex items-center gap-2 shadow-xs shrink-0"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save Budget Settings"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-foreground">Monthly Hard Auto-Stopper Cap (₹)</label>
            <input
              type="number"
              value={budgetSettings.monthly_hard_cap_inr ?? 1000}
              onChange={(e) => {
                const val = Number(e.target.value);
                setBudgetSettings({ ...budgetSettings, monthly_hard_cap_inr: val, gcp_monthly_limit_inr: val });
              }}
              className="w-full p-2.5 rounded-xl border border-border bg-background text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-[11px] text-muted-foreground">Auto-stops paid Maps, AI, and bulk WhatsApp when combined bill reaches this INR ceiling.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-foreground">MSG91 Est. Cost per Msg (₹)</label>
            <input
              type="number"
              step="0.01"
              value={budgetSettings.msg91_unit_cost_inr ?? 0.15}
              onChange={(e) =>
                setBudgetSettings({ ...budgetSettings, msg91_unit_cost_inr: Number(e.target.value) })
              }
              className="w-full p-2.5 rounded-xl border border-border bg-background text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-[11px] text-muted-foreground">Used to compute real-time MSG91 WhatsApp/OTP cost in ₹.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-foreground">Google Maps Monthly Request Limit</label>
            <input
              type="number"
              value={budgetSettings.maps_monthly_requests_limit}
              onChange={(e) =>
                setBudgetSettings({ ...budgetSettings, maps_monthly_requests_limit: Number(e.target.value) })
              }
              className="w-full p-2.5 rounded-xl border border-border bg-background text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-[11px] text-muted-foreground">Alert before reaching Google&apos;s free $200 tier limit.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-foreground">Resend Email Alert Limit (out of 3,000)</label>
            <input
              type="number"
              value={budgetSettings.resend_monthly_emails_limit}
              onChange={(e) =>
                setBudgetSettings({ ...budgetSettings, resend_monthly_emails_limit: Number(e.target.value) })
              }
              className="w-full p-2.5 rounded-xl border border-border bg-background text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-[11px] text-muted-foreground">Alert at 80% free tier capacity to avoid email drops.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-foreground">MSG91 / WhatsApp Min Floor (₹)</label>
            <input
              type="number"
              value={budgetSettings.msg91_wallet_min_inr}
              onChange={(e) =>
                setBudgetSettings({ ...budgetSettings, msg91_wallet_min_inr: Number(e.target.value) })
              }
              className="w-full p-2.5 rounded-xl border border-border bg-background text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-[11px] text-muted-foreground">Alert when WhatsApp/SMS prepaid balance drops below this.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-foreground">Gemini Direct Calls Max Limit</label>
            <input
              type="number"
              value={budgetSettings.gemini_monthly_uncredited_calls_limit}
              onChange={(e) =>
                setBudgetSettings({ ...budgetSettings, gemini_monthly_uncredited_calls_limit: Number(e.target.value) })
              }
              className="w-full p-2.5 rounded-xl border border-border bg-background text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-[11px] text-muted-foreground">Max paid fallback calls before locking strictly to local brain.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-foreground">Daily Firestore Reads Alert Cap</label>
            <input
              type="number"
              value={budgetSettings.firestore_daily_reads_alert_limit ?? 40000}
              onChange={(e) =>
                setBudgetSettings({ ...budgetSettings, firestore_daily_reads_alert_limit: Number(e.target.value) })
              }
              className="w-full p-2.5 rounded-xl border border-border bg-background text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-[11px] text-muted-foreground">Early warning threshold out of 50,000 daily free reads.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-foreground">Daily Firestore Writes Alert Cap</label>
            <input
              type="number"
              value={budgetSettings.firestore_daily_writes_alert_limit ?? 16000}
              onChange={(e) =>
                setBudgetSettings({ ...budgetSettings, firestore_daily_writes_alert_limit: Number(e.target.value) })
              }
              className="w-full p-2.5 rounded-xl border border-border bg-background text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-[11px] text-muted-foreground">Early warning threshold out of 20,000 daily free writes.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-foreground">Resend Auto-Pause Limit (out of 3,000)</label>
            <input
              type="number"
              value={budgetSettings.resend_hard_stop_limit ?? 2950}
              onChange={(e) =>
                setBudgetSettings({ ...budgetSettings, resend_hard_stop_limit: Number(e.target.value) })
              }
              className="w-full p-2.5 rounded-xl border border-border bg-background text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-[11px] text-muted-foreground">Pauses non-critical emails cleanly before hitting $20 paid tier.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-foreground">Admin WhatsApp Number for Alerts</label>
            <input
              type="text"
              value={budgetSettings.admin_alert_whatsapp}
              onChange={(e) =>
                setBudgetSettings({ ...budgetSettings, admin_alert_whatsapp: e.target.value })
              }
              className="w-full p-2.5 rounded-xl border border-border bg-background text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-[11px] text-muted-foreground">Receives instant budget threshold alerts with 24h deduplication.</p>
          </div>

          <div className="md:col-span-2 lg:col-span-3 pt-2 border-t border-border/60 flex items-center justify-between gap-4 flex-wrap">
            <div>
              <p className="text-xs font-bold text-foreground">Keep Login WhatsApp OTPs Active During Auto-Stop</p>
              <p className="text-[11px] text-muted-foreground">
                When enabled, hitting the monthly hard cost cap pauses marketing, auto-chaser, Maps, and AI — while login OTPs remain usable so customers &amp; staff aren&apos;t locked out.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-foreground">
              <input
                type="checkbox"
                checked={budgetSettings.allow_critical_auth_otp_during_stop !== false}
                onChange={(e) =>
                  setBudgetSettings({
                    ...budgetSettings,
                    allow_critical_auth_otp_during_stop: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-primary rounded"
              />
              <span>{budgetSettings.allow_critical_auth_otp_during_stop !== false ? "Protected (Allowed)" : "Freeze All"}</span>
            </label>
          </div>
        </div>
      </div>

      {/* ─── ROW 5: AUTONOMOUS LOCAL BRAIN VERIFICATION ─── */}
      <div className="bg-card border border-border/80 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold">Autonomous Local CCTV Brain Status</h3>
            <p className="text-xs text-muted-foreground">
              Direct in-memory knowledge engine extracted from TEAM CCTV User Guides and Catalogs.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-xl bg-secondary/50 border border-border/50 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Zero-Cost Serving
            </div>
            <p className="text-xs text-muted-foreground">
              Answers DVR beeping, offline apps, and warranty policies in <strong>&lt;10ms</strong> with <strong>₹0.00</strong> cloud charges.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-secondary/50 border border-border/50 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Zero Hallucinations
            </div>
            <p className="text-xs text-muted-foreground">
              Strictly grounded in your actual <code>TEAM_CCTV_User_Guide.pdf</code> and product master catalogs.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-secondary/50 border border-border/50 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-purple-600 dark:text-purple-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Self-Learning Loop
            </div>
            <p className="text-xs text-muted-foreground">
              Served <strong>{services.gemini_ai_calls.local_brain_hits_mtd}</strong> live zero-cost answers this billing period.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
