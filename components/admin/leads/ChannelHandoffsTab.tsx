"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Link2,
  MessageCircle,
  Globe,
  ShoppingCart,
  ShieldCheck,
  Loader2,
  Info,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Timestamp } from "@/components/shared/Timestamp";
import { DemoBadge, DemoFilterToggle } from "@/components/admin/shared/DemoBadge";
import {
  isDemoRecord,
  matchesDemoFilter,
  type DemoDataFilter,
} from "@/lib/demo/demo-flags";
import {
  formatResumeLatency,
  getChannelPathMeta,
  computeChannelPath,
  getFriendlyBotStateLabel,
} from "@/lib/omnichannel/step-map";
import type {
  ChannelTransitionItem,
  FuzzyPhoneFlag,
} from "@/lib/omnichannel/journey-handoff";
import { extractErrorMessage } from "@/lib/utils";

interface ChannelHandoffsTabProps {
  initialSummary: {
    totalSwitches: number;
    webToWaCount: number;
    waToWebCount: number;
    resumedCount: number;
    resumeRatePct: number;
    medianLatencyMs: number | null;
    fuzzyFlagCount: number;
    convertedCount: number;
  };
  initialTransitions: ChannelTransitionItem[];
  initialFuzzyFlags: FuzzyPhoneFlag[];
  totalSyncedLeads?: number;
}

function formatStepLabel(raw: string): string {
  const s = String(raw || "").trim();
  if (!s) return "—";
  if (/^[A-Z][A-Z0-9_]{2,}$/.test(s)) {
    return getFriendlyBotStateLabel(s);
  }
  return s;
}

function getOutcomeBadge(outcome: ChannelTransitionItem["outcome"]) {
  switch (outcome) {
    case "booked":
      return (
        <Badge className="bg-[#0F7B4D] hover:bg-[#0B613C] text-white text-[11px] font-semibold whitespace-nowrap">
          Booked ₹500
        </Badge>
      );
    case "quoted":
      return (
        <Badge className="bg-[#0057D9] hover:bg-[#0044AD] text-white text-[11px] font-semibold whitespace-nowrap">
          Quoted
        </Badge>
      );
    case "resumed":
      return (
        <Badge
          variant="outline"
          className="border-emerald-300 bg-emerald-50 text-[#0F7B4D] dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 text-[11px] font-semibold whitespace-nowrap"
        >
          Reopened ✓
        </Badge>
      );
    case "expired":
      return (
        <Badge
          variant="outline"
          className="border-slate-300 bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700 text-[11px] font-semibold whitespace-nowrap"
        >
          Expired (7d+)
        </Badge>
      );
    default:
      return (
        <Badge
          variant="outline"
          className="border-amber-300 bg-amber-50 text-[#B45309] dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 text-[11px] font-semibold whitespace-nowrap"
        >
          Link Active
        </Badge>
      );
  }
}

export function ChannelHandoffsTab({
  initialTransitions,
  initialFuzzyFlags,
  totalSyncedLeads,
}: ChannelHandoffsTabProps) {
  const [fuzzyFlags, setFuzzyFlags] = useState<FuzzyPhoneFlag[]>(initialFuzzyFlags);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [demoFilter, setDemoFilter] = useState<DemoDataFilter>("all");

  const demoCounts = useMemo(() => {
    let demo = 0;
    for (const tr of initialTransitions) {
      if (isDemoRecord(tr)) demo++;
    }
    return {
      all: initialTransitions.length,
      real: initialTransitions.length - demo,
      demo,
    };
  }, [initialTransitions]);

  const visibleTransitions = useMemo(
    () => initialTransitions.filter((tr) => matchesDemoFilter(tr, demoFilter)),
    [initialTransitions, demoFilter]
  );

  const summary = useMemo(() => {
    const totalSwitches = visibleTransitions.length;
    const webToWaCount = visibleTransitions.filter(
      (t) => t.from_channel === "web" && t.to_channel === "whatsapp"
    ).length;
    const waToWebCount = visibleTransitions.filter(
      (t) => t.from_channel === "whatsapp" && t.to_channel === "web"
    ).length;
    const resumedList = visibleTransitions.filter((t) =>
      ["resumed", "quoted", "booked"].includes(t.outcome)
    );
    const expiredCount = visibleTransitions.filter((t) => t.outcome === "expired").length;
    const convertedCount = visibleTransitions.filter((t) => t.outcome === "booked").length;
    const latencies = resumedList
      .map((t) => t.resume_latency_ms)
      .filter((v): v is number => typeof v === "number" && v >= 0)
      .sort((a, b) => a - b);
    const medianLatencyMs =
      latencies.length > 0 ? latencies[Math.floor(latencies.length / 2)] : null;
    const resumeRatePct =
      totalSwitches > 0 ? Math.round((resumedList.length / totalSwitches) * 1000) / 10 : 0;

    return {
      totalSwitches,
      webToWaCount,
      waToWebCount,
      resumedCount: resumedList.length,
      expiredCount,
      convertedCount,
      medianLatencyMs,
      resumeRatePct,
    };
  }, [visibleTransitions]);

  const handleFuzzyAction = async (
    flag: FuzzyPhoneFlag,
    action: "manual_link" | "dismiss_fuzzy"
  ) => {
    setBusyId(flag.id);
    try {
      const res = await fetch("/api/admin/omnichannel/handoffs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "dismiss_fuzzy"
            ? { action: "dismiss_fuzzy", flagId: flag.id }
            : { action: "manual_link", leadId: flag.lead_id, waPhone: flag.wa_phone }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(extractErrorMessage(data));
        return;
      }
      setFuzzyFlags((prev) => prev.filter((f) => f.id !== flag.id));
      toast.success(data.message || "Updated");
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Scope Clarifier (Total Matched Leads vs Switch-Link Events) */}
      {typeof totalSyncedLeads === "number" && (
        <div className="rounded-xl border border-blue-200/80 dark:border-blue-900/50 bg-[#EFF6FF]/70 dark:bg-blue-950/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#334155] dark:text-zinc-300">
          <div className="flex items-center gap-2 min-w-0">
            <Info className="w-4 h-4 text-[#0057D9] dark:text-blue-400 shrink-0" />
            <span>
              <strong className="text-[#0F172A] dark:text-white">{totalSyncedLeads}</strong> customers are matched on both Website &amp; WhatsApp by mobile number. Below are the{" "}
              <strong className="text-[#0F172A] dark:text-white">{initialTransitions.length}</strong> direct switch-link events (each link stays valid for 7 days).
            </span>
          </div>
          {demoCounts.demo > 0 && (
            <DemoFilterToggle
              value={demoFilter}
              onChange={setDemoFilter}
              counts={demoCounts}
            />
          )}
        </div>
      )}

      {/* 4 Flat KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
            Total Switch Links
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-white mt-1">
            {summary.totalSwitches}
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-zinc-400 mt-1">
            {summary.webToWaCount} Web → WA · {summary.waToWebCount} WA → Web
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
            Reopen Rate
          </div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              summary.resumeRatePct > 0
                ? "text-[#0F7B4D] dark:text-emerald-400"
                : "text-slate-500 dark:text-zinc-400"
            }`}
          >
            {summary.resumeRatePct}%
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-zinc-400 mt-1">
            {summary.resumedCount} reopened · {summary.expiredCount} expired
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
            Typical Reopen Time
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-white mt-1">
            {summary.medianLatencyMs !== null
              ? formatResumeLatency(summary.medianLatencyMs)
              : "No resumes yet"}
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-zinc-400 mt-1">
            {summary.medianLatencyMs !== null
              ? "From link tap to saved step"
              : "Updates once a visitor reopens a link"}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
            Phone Check Queue
          </div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              fuzzyFlags.length > 0
                ? "text-[#B45309] dark:text-amber-400"
                : "text-[#0F7B4D] dark:text-emerald-400"
            }`}
          >
            {fuzzyFlags.length}
          </div>
          <div className="mt-1">
            <span
              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${
                fuzzyFlags.length > 0
                  ? "bg-amber-50 dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 border-amber-200 dark:border-amber-800"
                  : "bg-emerald-50 dark:bg-emerald-950/40 text-[#0F7B4D] dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
              }`}
            >
              {fuzzyFlags.length > 0 ? "Needs manual check" : "All clear ✓"}
            </span>
          </div>
        </div>
      </div>

      {/* 4-Step Switch Flow */}
      <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
            How Customers Switch Between Website &amp; WhatsApp
          </h3>
          <span className="text-[11px] font-medium text-[#64748B] dark:text-zinc-400">
            Matched by 10-digit mobile · Links valid 7 days
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
          <div className="rounded-lg border border-[#0057D9]/40 bg-[#EFF6FF] dark:bg-blue-950/30 p-3 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between text-[#0057D9] dark:text-blue-300">
              <span className="text-xs font-bold">Web Wizard / Quote</span>
              <Globe className="w-4 h-4 shrink-0" />
            </div>
            <div className="text-xs font-mono text-[#0F172A] dark:text-zinc-200">
              {summary.webToWaCount} sent to WhatsApp
            </div>
          </div>

          <div className="rounded-lg border border-[#0F7B4D]/40 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between text-[#0F7B4D] dark:text-emerald-300">
              <span className="text-xs font-bold">WhatsApp (11 Languages)</span>
              <MessageCircle className="w-4 h-4 shrink-0" />
            </div>
            <div className="text-xs font-mono text-[#0F172A] dark:text-zinc-200">
              {summary.waToWebCount} return links to Web
            </div>
          </div>

          <div className="rounded-lg border border-[#0057D9]/40 bg-[#EFF6FF] dark:bg-blue-950/30 p-3 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between text-[#0057D9] dark:text-blue-300">
              <span className="text-xs font-bold">Saved Step Reopened</span>
              <ShoppingCart className="w-4 h-4 shrink-0" />
            </div>
            <div className="text-xs font-mono text-[#0F172A] dark:text-zinc-200">
              {summary.resumedCount} reopened saved step
            </div>
          </div>

          <div
            className={`rounded-lg p-3 flex flex-col justify-between gap-1.5 border ${
              summary.convertedCount > 0
                ? "bg-[#0F7B4D] border-[#0F7B4D] text-white"
                : "bg-slate-50 dark:bg-zinc-900/50 border-slate-200 dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">₹500 Booking Paid</span>
              <ShieldCheck
                className={`w-4 h-4 shrink-0 ${
                  summary.convertedCount > 0 ? "text-white" : "text-slate-400"
                }`}
              />
            </div>
            <div className="text-xs font-mono opacity-95">
              {summary.convertedCount} booked
            </div>
          </div>
        </div>
      </div>

      {/* Switch History Table */}
      <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E6ED] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
            Switch History
          </h3>
          <div className="flex items-center gap-2">
            {typeof totalSyncedLeads !== "number" && demoCounts.demo > 0 && (
              <DemoFilterToggle
                value={demoFilter}
                onChange={setDemoFilter}
                counts={demoCounts}
              />
            )}
            <span className="text-xs text-[#64748B] dark:text-zinc-400 whitespace-nowrap">
              Showing {visibleTransitions.length} event{visibleTransitions.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        {visibleTransitions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B] dark:text-zinc-400 space-y-1.5">
            <CheckCircle2 className="w-6 h-6 text-[#0F7B4D] mx-auto" />
            <p className="font-semibold text-[#0F172A] dark:text-white">
              No switch events in this view
            </p>
            <p className="text-xs">
              Whenever a customer taps the WhatsApp switch option on the website or opens a return link from WhatsApp, it appears here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F8FA] dark:bg-[#0B0E14] border-b border-[#E2E6ED] dark:border-zinc-800 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5 whitespace-nowrap">Customer &amp; Phone</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Code</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Direction</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">From → To Step</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Details Saved</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Reopen Time</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Created (IST)</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6ED] dark:divide-zinc-800">
                {visibleTransitions.map((tr) => {
                  const dir = getChannelPathMeta(
                    computeChannelPath({
                      originChannel: tr.from_channel,
                      hasWeb: tr.from_channel === "web" || tr.to_channel === "web",
                      hasWhatsApp: tr.from_channel === "whatsapp" || tr.to_channel === "whatsapp",
                    })
                  );
                  const cleanCode = String(tr.sync_code || "").trim();
                  return (
                    <tr key={tr.id} className="hover:bg-[#F7F8FA]/60 dark:hover:bg-zinc-900/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-[#0F172A] dark:text-white">
                            {tr.customer_name}
                          </span>
                          <DemoBadge record={tr} />
                        </div>
                        <div className="font-mono text-[11px] text-[#64748B] dark:text-zinc-400 mt-0.5">
                          {tr.phone_number || "No phone shared yet"}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono font-semibold whitespace-nowrap">
                        {cleanCode ? (
                          <span className="text-[#0057D9] dark:text-blue-400">#{cleanCode}</span>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ${dir.className}`}
                        >
                          {dir.shortLabel}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="inline-flex items-center gap-1.5 text-[11px] text-[#0F172A] dark:text-zinc-200 flex-wrap">
                          <span>{formatStepLabel(tr.departure_step)}</span>
                          <ArrowRight className="w-3 h-3 text-[#64748B] shrink-0" />
                          <span className="text-[11px] text-[#475569] dark:text-zinc-300 font-medium">
                            {formatStepLabel(tr.landing_step)}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ${
                            tr.fields_preserved_pct >= 80
                              ? "bg-emerald-50 text-[#0F7B4D] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                              : tr.fields_preserved_pct > 0
                              ? "bg-amber-50 text-[#B45309] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                              : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700"
                          }`}
                        >
                          {tr.fields_preserved_pct}% ({tr.fields_filled}/{tr.fields_total})
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-[#475569] dark:text-zinc-300 whitespace-nowrap">
                        {tr.resume_latency_ms !== null
                          ? formatResumeLatency(tr.resume_latency_ms)
                          : tr.outcome === "expired"
                          ? "—"
                          : "Waiting"}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-[#475569] dark:text-zinc-300 whitespace-nowrap">
                        <Timestamp value={tr.created_at_iso} mode="compact" />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {getOutcomeBadge(tr.outcome)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {tr.lead_id ? (
                          <Link href={`/admin/leads/${tr.lead_id}`}>
                            <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs">
                              Open Deal
                            </Button>
                          </Link>
                        ) : tr.phone_number ? (
                          <Link href={`/admin/whatsapp?phone=${encodeURIComponent(tr.phone_number)}`}>
                            <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs">
                              Open Chat
                            </Button>
                          </Link>
                        ) : (
                          <span className="text-[11px] text-[#64748B]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Similar Name / PIN Review (Manual Approval Only) */}
      <div className="rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#B45309] dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Different Mobile Number Check (Never Auto-Joined)
            </h3>
            <p className="text-xs text-[#475569] dark:text-zinc-300 mt-0.5">
              Website and WhatsApp records auto-join only when the 10-digit mobile number matches identically. Similar names or PINs with different numbers wait for your manual check:
            </p>
          </div>
        </div>

        {fuzzyFlags.length === 0 ? (
          <div className="text-xs text-[#0F7B4D] dark:text-emerald-300 font-semibold pl-6">
            All clear — no mismatched phone numbers waiting for review.
          </div>
        ) : (
          <div className="space-y-2">
            {fuzzyFlags.map((flag) => (
              <div
                key={flag.id}
                className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-[#121721] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="text-xs text-[#0F172A] dark:text-zinc-200 space-y-0.5 min-w-0">
                  <div>
                    <span className="font-semibold">{flag.lead_name}</span>{" "}
                    <span className="font-mono text-[#64748B]">
                      (Web: {flag.lead_phone}
                      {flag.lead_pincode ? `, PIN ${flag.lead_pincode}` : ""})
                    </span>{" "}
                    <span className="text-[#64748B]">vs. WhatsApp</span>{" "}
                    <span className="font-semibold">{flag.wa_name}</span>{" "}
                    <span className="font-mono text-[#64748B]">
                      (+{flag.wa_phone}
                      {flag.wa_pincode ? `, PIN ${flag.wa_pincode}` : ""})
                    </span>
                  </div>
                  <div className="text-[11px] text-[#B45309] dark:text-amber-300 font-medium">
                    {flag.reason}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyId === flag.id}
                    onClick={() => handleFuzzyAction(flag, "manual_link")}
                    className="h-8 px-3 text-xs font-semibold bg-[#0057D9] hover:bg-[#0044AD] text-white whitespace-nowrap"
                  >
                    {busyId === flag.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5 mr-1" />
                    )}
                    Link Together
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === flag.id}
                    onClick={() => handleFuzzyAction(flag, "dismiss_fuzzy")}
                    className="h-8 px-3 text-xs whitespace-nowrap"
                  >
                    Keep Separate
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
