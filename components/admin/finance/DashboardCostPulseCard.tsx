"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  IndianRupee,
  Cpu,
  MessageSquare,
  Database,
  Lock,
} from "lucide-react";
import type { ServiceCostBudget, ServiceUsageSummary } from "@/lib/billing/budget-tracker";

const CACHE_KEY = "team_admin_cost_pulse_v1";
const CACHE_TTL_MS = 5 * 60 * 1000; // 5-minute client cache so dashboard visits cost ₹0 extra

interface CachedBillingPayload {
  fetchedAt: number;
  summary: ServiceUsageSummary;
  budgetSettings: ServiceCostBudget;
}

export function DashboardCostPulseCard({ compact = false }: { compact?: boolean } = {}) {
  const [summary, setSummary] = useState<ServiceUsageSummary | null>(null);
  const [budget, setBudget] = useState<ServiceCostBudget | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingShield, setTogglingShield] = useState(false);

  const loadPulse = useCallback(async (force = false) => {
    if (!force && typeof window !== "undefined") {
      try {
        const raw = sessionStorage.getItem(CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as CachedBillingPayload;
          if (parsed?.summary && Date.now() - parsed.fetchedAt < CACHE_TTL_MS) {
            setSummary(parsed.summary);
            setBudget(parsed.budgetSettings);
            setLoading(false);
            return;
          }
        }
      } catch {
        // Ignore storage errors
      }
    }

    if (force) setRefreshing(true);
    try {
      const res = await fetch("/api/admin/finance/billing", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && data.summary) {
        setSummary(data.summary);
        setBudget(data.budgetSettings || null);
        if (typeof window !== "undefined") {
          try {
            sessionStorage.setItem(
              CACHE_KEY,
              JSON.stringify({
                fetchedAt: Date.now(),
                summary: data.summary,
                budgetSettings: data.budgetSettings,
              })
            );
          } catch {
            // Ignore quota errors
          }
        }
      }
    } catch {
      // Fail silently on dashboard so primary KPIs remain unaffected
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPulse(false);
  }, [loadPulse]);

  const handleEnableZeroCostShield = async () => {
    if (togglingShield) return;
    setTogglingShield(true);
    try {
      const res = await fetch("/api/admin/finance/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_BUDGETS",
          settings: { strict_zero_cost_mode: true },
        }),
      });
      if (res.ok) {
        await loadPulse(true);
      }
    } finally {
      setTogglingShield(false);
    }
  };

  if (loading && !summary) {
    return (
      <div className="rounded-2xl border border-border/70 bg-card/80 p-4 animate-pulse">
        <div className="h-4 w-56 bg-muted rounded mb-3" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="h-16 bg-muted/60 rounded-xl" />
          <div className="h-16 bg-muted/60 rounded-xl" />
          <div className="h-16 bg-muted/60 rounded-xl" />
          <div className="h-16 bg-muted/60 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!summary) return null;

  const cb = summary.cost_breakdown;
  const utilPct = Math.min(100, Math.round(cb.utilization_percent || 0));
  const totalCost = Math.round((cb.total_cloud_and_api_inr || 0) * 100) / 100;
  const capInr = Math.round(cb.monthly_hard_cap_inr || budget?.monthly_hard_cap_inr || 1000);
  const msg91Bal = summary.services.msg91_sms.estimated_balance_inr;
  const msg91Low = summary.services.msg91_sms.is_low;
  const isCritical = cb.hard_stop_active || utilPct >= 90 || summary.services.gcp_uncredited_spend.is_breached;
  const isWarning = !isCritical && (utilPct >= 70 || msg91Low);
  const zeroCostOn = summary.strict_zero_cost_mode;

  const statusTone = isCritical
    ? "border-red-500/40 bg-red-500/5"
    : isWarning
    ? "border-amber-500/40 bg-amber-500/5"
    : "border-emerald-500/30 bg-card";

  const statusBadge = isCritical
    ? { label: cb.hard_stop_active ? "Hard Stop Active" : "90%+ Budget Alert", cls: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30" }
    : isWarning
    ? { label: msg91Low ? "Low MSG91 Balance" : "70%+ Budget Watch", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30" }
    : { label: "Within Budget", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" };

  if (compact) {
    return (
      <section className={`rounded-xl border p-4 space-y-3 transition-colors ${statusTone}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-foreground leading-snug flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Cloud Cost &amp; Budget Pulse</span>
            </h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">{summary.period} · cached 5m</p>
          </div>
          {zeroCostOn && (
            <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40 shrink-0 whitespace-nowrap">
              Zero-Cost Shield ON
            </span>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-muted-foreground">MTD Cloud Spend</span>
            <span className="font-mono font-bold tabular-nums text-foreground">
              ₹{totalCost} <span className="text-muted-foreground font-normal">/ ₹{capInr}</span>
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full ${isCritical ? "bg-red-500" : isWarning ? "bg-amber-500" : "bg-emerald-600"}`}
              style={{ width: `${Math.max(4, utilPct)}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs">
          <span className={`font-semibold truncate ${msg91Low ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground"}`}>
            MSG91 Balance: ₹{Math.round(msg91Bal || 0)}
          </span>
          <Link
            href="/admin/finance/billing"
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
          >
            Full Billing <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className={`rounded-2xl border p-4 shadow-sm transition-colors ${statusTone}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="p-1.5 rounded-lg bg-primary/10 text-primary">
            <IndianRupee className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold tracking-tight text-foreground">
                Monthly Cost &amp; Budget Pulse ({summary.period})
              </h3>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusBadge.cls}`}>
                {statusBadge.label}
              </span>
              {zeroCostOn && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/30 inline-flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5" /> Zero-Cost Shield ON
                </span>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Live MTD spend across Firestore, AI, WhatsApp &amp; Maps (cached 5m · ₹0 extra cost)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(isCritical || isWarning) && !zeroCostOn && (
            <button
              type="button"
              onClick={handleEnableZeroCostShield}
              disabled={togglingShield}
              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
            >
              {togglingShield ? "Activating..." : "Activate Zero-Cost Shield"}
            </button>
          )}
          <button
            type="button"
            onClick={() => loadPulse(true)}
            disabled={refreshing}
            className="p-1.5 rounded-lg border border-border/70 bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            title="Refresh live billing telemetry"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </button>
          <Link
            href="/admin/finance/billing"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold transition-colors"
          >
            Full Billing Report <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* 1. Total Cloud & API Spend vs Monthly Cap */}
        <div className="rounded-xl border border-border/60 bg-background/80 p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground font-medium">
            <span>Cloud &amp; API Spend (MTD)</span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-lg font-extrabold text-foreground">₹{totalCost.toLocaleString("en-IN")}</span>
            <span className="text-[11px] text-muted-foreground">/ ₹{capInr.toLocaleString("en-IN")} cap</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full ${isCritical ? "bg-red-500" : isWarning ? "bg-amber-500" : "bg-emerald-500"}`}
              style={{ width: `${Math.max(utilPct, totalCost > 0 ? 4 : 0)}%` }}
            />
          </div>
        </div>

        {/* 2. AI & Email */}
        <div className="rounded-xl border border-border/60 bg-background/80 p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground font-medium">
            <span>AI (Gemini) &amp; Emails</span>
            <Cpu className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-lg font-extrabold text-foreground">
              ₹{Math.round((cb.gemini_ai_inr + cb.resend_email_inr) * 100) / 100}
            </span>
            <span className="text-[11px] text-muted-foreground">MTD</span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {summary.services.gemini_ai_calls.calls_count} AI calls · {summary.services.resend_email.sent_count} emails
          </p>
        </div>

        {/* 3. MSG91 WhatsApp Balance */}
        <div className={`rounded-xl border p-3 bg-background/80 ${msg91Low ? "border-amber-500/50" : "border-border/60"}`}>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground font-medium">
            <span>MSG91 / WhatsApp Balance</span>
            {msg91Low ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            ) : (
              <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-lg font-extrabold text-foreground">
              ₹{Math.round(msg91Bal || 0).toLocaleString("en-IN")}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {summary.services.msg91_sms.live_connected ? "Live" : "Est."}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {summary.services.msg91_sms.messages_sent_mtd} msgs MTD (alert &lt; ₹{summary.services.msg91_sms.min_threshold_inr})
          </p>
        </div>

        {/* 4. Firestore, Maps & Payment MDR */}
        <div className="rounded-xl border border-border/60 bg-background/80 p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground font-medium">
            <span>Firestore, Maps &amp; MDR</span>
            <Database className="w-3.5 h-3.5 text-sky-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-lg font-extrabold text-foreground">
              ₹{Math.round((cb.firestore_inr + cb.google_maps_inr + cb.cloud_functions_storage_inr) * 100) / 100}
            </span>
            <span className="text-[11px] text-muted-foreground">Infra</span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {summary.services.google_maps_api.requests_count} Maps reqs · ₹{Math.round(cb.razorpay_mdr_inr || 0)} MDR
          </p>
        </div>
      </div>
    </div>
  );
}
