"use client";

import React, { useState } from "react";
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
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  formatResumeLatency,
  getChannelPathMeta,
  computeChannelPath,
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
          Resumed ✓
        </Badge>
      );
    case "expired":
      return (
        <Badge
          variant="outline"
          className="border-red-300 bg-red-50 text-[#B91C1C] dark:bg-red-950/40 dark:text-red-300 dark:border-red-800 text-[11px] font-semibold whitespace-nowrap"
        >
          Expired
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
  initialSummary,
  initialTransitions,
  initialFuzzyFlags,
}: ChannelHandoffsTabProps) {
  const [fuzzyFlags, setFuzzyFlags] = useState<FuzzyPhoneFlag[]>(initialFuzzyFlags);
  const [busyId, setBusyId] = useState<string | null>(null);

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
      {/* 4 Flat KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
            Total Switches
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-white mt-1">
            {initialSummary.totalSwitches}
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-zinc-400 mt-1">
            {initialSummary.webToWaCount} Web → WA · {initialSummary.waToWebCount} WA → Web
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
            Resume Success Rate
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F7B4D] dark:text-emerald-400 mt-1">
            {initialSummary.resumeRatePct}%
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-zinc-400 mt-1">
            {initialSummary.resumedCount} of {initialSummary.totalSwitches} resumed exact step
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
            Median Resume Time
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-white mt-1">
            {formatResumeLatency(initialSummary.medianLatencyMs)}
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-zinc-400 mt-1">
            Zero progress lost across channels
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
            Fuzzy Phone Flags
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#B45309] dark:text-amber-400 mt-1">
            {fuzzyFlags.length}
          </div>
          <div className="mt-1">
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 border border-amber-200 dark:border-amber-800 whitespace-nowrap">
              {fuzzyFlags.length > 0 ? "Manual merge review" : "All clear ✓"}
            </span>
          </div>
        </div>
      </div>

      {/* 4-Node Exact-Step Continuity Flow */}
      <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
            Exact-Step Continuity Flow (Canonical Phone `91XXXXXXXXXX` + Signed Sync Code)
          </h3>
          <span className="text-[11px] font-mono text-[#64748B] dark:text-zinc-400">
            HMAC-SHA256 · 7-day TTL
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
          <div className="rounded-lg border border-[#0057D9]/40 bg-[#EFF6FF] dark:bg-blue-950/30 p-3 flex flex-col justify-between gap-1.5 relative">
            <div className="flex items-center justify-between text-[#0057D9] dark:text-blue-300">
              <span className="text-xs font-bold">Web Wizard / Quote</span>
              <Globe className="w-4 h-4 shrink-0" />
            </div>
            <div className="text-xs font-mono text-[#0F172A] dark:text-zinc-200">
              {initialSummary.webToWaCount} outbound
            </div>
          </div>

          <div className="rounded-lg border border-[#0F7B4D]/40 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between text-[#0F7B4D] dark:text-emerald-300">
              <span className="text-xs font-bold">WhatsApp 11-Lang Bot</span>
              <MessageCircle className="w-4 h-4 shrink-0" />
            </div>
            <div className="text-xs font-mono text-[#0F172A] dark:text-zinc-200">
              {initialSummary.waToWebCount} return links · RESUME #CODE
            </div>
          </div>

          <div className="rounded-lg border border-[#0057D9]/40 bg-[#EFF6FF] dark:bg-blue-950/30 p-3 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between text-[#0057D9] dark:text-blue-300">
              <span className="text-xs font-bold">Quote Catalog / Review</span>
              <ShoppingCart className="w-4 h-4 shrink-0" />
            </div>
            <div className="text-xs font-mono text-[#0F172A] dark:text-zinc-200">
              {initialSummary.resumedCount} resumed via /r/[code]
            </div>
          </div>

          <div className="rounded-lg bg-[#0F7B4D] text-white p-3 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">₹500 Booking Token</span>
              <ShieldCheck className="w-4 h-4 shrink-0" />
            </div>
            <div className="text-xs font-mono opacity-95">
              {initialSummary.convertedCount} converted
            </div>
          </div>
        </div>
      </div>

      {/* Transfer Event Ledger */}
      <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E6ED] dark:border-zinc-800 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
            Channel Transfer Event Ledger
          </h3>
          <span className="text-xs text-[#64748B] dark:text-zinc-400">
            Showing {initialTransitions.length} events
          </span>
        </div>

        {initialTransitions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B] dark:text-zinc-400 space-y-1.5">
            <CheckCircle2 className="w-6 h-6 text-[#0F7B4D] mx-auto" />
            <p className="font-semibold text-[#0F172A] dark:text-white">
              Handoff Ledger Ready &amp; Recording
            </p>
            <p className="text-xs">
              Every customer switch using the Web Wizard `[WA]` sheet, Quote Catalog sync bar, or WhatsApp `Switch Back to Web` link is logged here with exact step preservation.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F8FA] dark:bg-[#0B0E14] border-b border-[#E2E6ED] dark:border-zinc-800 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5">Customer &amp; Phone</th>
                  <th className="px-3 py-2.5">Sync Code</th>
                  <th className="px-3 py-2.5">Direction</th>
                  <th className="px-3 py-2.5">Departure → Landing Step</th>
                  <th className="px-3 py-2.5">State Preserved</th>
                  <th className="px-3 py-2.5">Response Time</th>
                  <th className="px-3 py-2.5">Outcome</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6ED] dark:divide-zinc-800">
                {initialTransitions.map((tr) => {
                  const dir = getChannelPathMeta(
                    computeChannelPath({
                      originChannel: tr.from_channel,
                      hasWeb: tr.from_channel === "web" || tr.to_channel === "web",
                      hasWhatsApp: tr.from_channel === "whatsapp" || tr.to_channel === "whatsapp",
                    })
                  );
                  return (
                    <tr key={tr.id} className="hover:bg-[#F7F8FA]/60 dark:hover:bg-zinc-900/40">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#0F172A] dark:text-white">
                          {tr.customer_name}
                        </div>
                        <div className="font-mono text-[11px] text-[#64748B] dark:text-zinc-400">
                          {tr.phone_number || "Anonymous Web"}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono font-semibold text-[#0057D9] dark:text-blue-400 whitespace-nowrap">
                        #{tr.sync_code}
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
                          <span>{tr.departure_step}</span>
                          <ArrowRight className="w-3 h-3 text-[#64748B] shrink-0" />
                          <span className="font-mono text-[10px] text-[#475569] dark:text-zinc-400">
                            {tr.landing_step}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ${
                            tr.fields_preserved_pct >= 80
                              ? "bg-emerald-50 text-[#0F7B4D] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                              : "bg-amber-50 text-[#B45309] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                          }`}
                        >
                          {tr.fields_preserved_pct}% ({tr.fields_filled}/{tr.fields_total})
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-[#475569] dark:text-zinc-300 whitespace-nowrap">
                        {formatResumeLatency(tr.resume_latency_ms)}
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

      {/* Fuzzy Phone Mismatch Review (Auto-Merge Blocked) */}
      <div className="rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#B45309] dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Fuzzy Phone Mismatch Review (Auto-Merge Blocked)
            </h3>
            <p className="text-xs text-[#475569] dark:text-zinc-300 mt-0.5">
              Strict policy: records only auto-merge on exact canonical{" "}
              <span className="font-mono font-semibold">91XXXXXXXXXX</span>. Review possible duplicates manually:
            </p>
          </div>
        </div>

        {fuzzyFlags.length === 0 ? (
          <div className="text-xs text-[#0F7B4D] dark:text-emerald-300 font-semibold pl-6">
            Zero unreviewed fuzzy phone mismatches.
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
                    Merge Manually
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
