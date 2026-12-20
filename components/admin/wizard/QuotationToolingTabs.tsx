"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeftRight,
  ExternalLink,
  Globe,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { OMNICHANNEL_STEP_MAP } from "@/lib/omnichannel/step-map";

interface QuotationToolingTabsProps {
  wizardBuilderNode: React.ReactNode;
}

type ToolingTab = "parity" | "web-wizard" | "whatsapp-bot";

const PARITY_COPY: Record<string, { webDetail: string; waDetail: string }> = {
  entry_lang: {
    webDetail: "Auto-detect / Toggle (11 Indian languages)",
    waDetail: "Bilingual 1–11 Menu (en, hi, mr, gu, ta, te, kn, bn, ml, pa, or)",
  },
  setup_type: {
    webDetail: "4 Cards: Wired HD/IP, Smart Wi-Fi, 4G/Solar, Upgrade Existing",
    waDetail: "Quick-tap layman setup buttons matching Web architectures",
  },
  camera_counts: {
    webDetail: "Outdoor Bullets + Indoor Domes + Hybrid Wi-Fi counts",
    waDetail: "Hybrid [2][4][8] + typed integer (1–32) + 2-button confirm",
  },
  storage_backup: {
    webDetail: "7–60 Days + Smart AI Motion Card + 500GB Advisory",
    waDetail: "7d / 15d / 30d + Economy 500GB Market Advisory",
  },
  site_conditions: {
    webDetail: "Mounting height, surface type & pre-wiring vs new cable",
    waDetail: "Property & cabling check preserved in shared wizard_answers",
  },
  internet_app: {
    webDetail: "Lifetime Free Mobile App + Wi-Fi / 4G / Offline modes",
    waDetail: "Name protection filter + language-safe contact capture",
  },
  pincode_contact: {
    webDetail: "6-Digit PIN → Static District/State Resolver (0 'Unknown')",
    waDetail: "10-digit mobile guard + instant PIN geo lookup",
  },
  quote_catalog: {
    webDetail: "Dynamic Brand × Resolution Catalog (18% GST Incl.)",
    waDetail: "All-brand price ranges + signed /r/[code] deep link",
  },
  quote_review: {
    webDetail: "Locked Quote PDF + Reverse-GST Tax Reconciliation",
    waDetail: "Official Quote PDF template (`cctv_quote_pdf`)",
  },
  survey_booking: {
    webDetail: "IST anti-past calendar slot + engineer assignment",
    waDetail: "Survey confirmation template (`cctv_survey_confirm`)",
  },
  completed: {
    webDetail: "₹500 Booking Token via Razorpay + /track/[id]",
    waDetail: "Warranty & feedback templates after completion",
  },
};

export function QuotationToolingTabs({ wizardBuilderNode }: QuotationToolingTabsProps) {
  const searchParams = useSearchParams();
  const urlTab = searchParams?.get("tab");
  const resolvedUrlTab: ToolingTab =
    urlTab === "whatsapp-bot" ? "whatsapp-bot" : urlTab === "web-wizard" ? "web-wizard" : "parity";
  const [selectedTab, setSelectedTab] = useState<ToolingTab | null>(null);
  const activeTab: ToolingTab = selectedTab ?? resolvedUrlTab;
  const setActiveTab = (tab: ToolingTab) => setSelectedTab(tab);

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[#0057D9] dark:text-blue-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            Quotation Tooling Studio
          </h1>
          <p className="text-xs text-[#64748B] dark:text-zinc-400 mt-0.5">
            Keep Website Wizard and 11-Language WhatsApp Bot 1:1 aligned on specs, GST-paid pricing &amp; canonical phone identity
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href="/admin/whatsapp"
            className="h-9 px-3 rounded-lg border border-[#E2E6ED] dark:border-zinc-700 bg-white dark:bg-[#121721] text-xs font-semibold text-[#0F172A] dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5 text-[#0F7B4D]" />
            Open Omnichannel Inbox
          </Link>
          <Link
            href="/admin/leads?tab=handoffs"
            className="h-9 px-3 rounded-lg bg-[#0057D9] hover:bg-[#0044AD] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            View Handoff Ledger
          </Link>
        </div>
      </div>

      {/* Shared Pricing Invariant Strip */}
      <div className="rounded-lg border border-[#E2E6ED] dark:border-zinc-800 bg-[#F7F8FA] dark:bg-[#0B0E14] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-[#0F172A] dark:text-zinc-200">
          <ShieldCheck className="w-4 h-4 text-[#0F7B4D] shrink-0" />
          <span>
            <strong>Shared Pricing Engine:</strong> Brand × Resolution Matrix · All Prices 18% GST-Inclusive · Pure Copper Cable &amp; Genuine Surveillance HDD
          </span>
        </div>
        <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-[#0F7B4D] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold whitespace-nowrap">
          Invariant Locked
        </span>
      </div>

      {/* Underline Tabs */}
      <div className="flex items-center gap-5 border-b border-[#E2E6ED] dark:border-zinc-800 overflow-x-auto scrollbar-none">
        {(
          [
            { id: "parity", label: "1:1 Flow Parity (Web ↔ WA)", icon: ArrowLeftRight },
            { id: "web-wizard", label: "Web Wizard Builder", icon: Globe },
            { id: "whatsapp-bot", label: "WhatsApp Bot (11 Langs)", icon: MessageCircle },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pb-2.5 pt-1 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                active
                  ? "border-[#0057D9] text-[#0057D9] dark:text-blue-400"
                  : "border-transparent text-[#64748B] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "parity" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E6ED] dark:border-zinc-800 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Side-by-Side 1:1 Parity Matrix
              </h2>
              <span className="text-xs text-[#64748B] dark:text-zinc-400">
                {OMNICHANNEL_STEP_MAP.length} Canonical Steps · Synced
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F8FA] dark:bg-[#0B0E14] border-b border-[#E2E6ED] dark:border-zinc-800 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-2.5">Step</th>
                    <th className="px-3 py-2.5 text-[#0057D9] dark:text-blue-400">Website Wizard</th>
                    <th className="px-2 py-2.5 text-center">Link</th>
                    <th className="px-3 py-2.5 text-[#0F7B4D] dark:text-emerald-400">WhatsApp 11-Lang Bot</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6ED] dark:divide-zinc-800">
                  {OMNICHANNEL_STEP_MAP.map((m) => {
                    const copy = PARITY_COPY[m.stage];
                    return (
                      <tr key={m.stage} className="hover:bg-[#F7F8FA]/60 dark:hover:bg-zinc-900/40">
                        <td className="px-4 py-3 font-semibold text-[#0F172A] dark:text-white whitespace-nowrap">
                          {m.label}
                        </td>
                        <td className="px-3 py-3 text-[#475569] dark:text-zinc-300">
                          {copy?.webDetail || m.label}
                        </td>
                        <td className="px-2 py-3 text-center text-[#64748B]">↔</td>
                        <td className="px-3 py-3 text-[#475569] dark:text-zinc-300">
                          <span className="font-mono text-[10px] font-semibold text-[#0F7B4D] dark:text-emerald-400 mr-1.5">
                            {m.waState}
                          </span>
                          <span>{copy?.waDetail || m.shortLabel}</span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-[#0F7B4D] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold whitespace-nowrap">
                            Synced ✓
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  Web → WhatsApp Resume Handshake
                </h3>
                <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-[#0F7B4D] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold">
                  Live
                </span>
              </div>
              <p className="text-xs text-[#475569] dark:text-zinc-300 leading-relaxed">
                Website Wizard &amp; Catalog generate opaque 6-character codes (`RESUME 7K4M9P`) opening WhatsApp right at the customer&apos;s exact pending step with zero re-typing.
              </p>
            </div>

            <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  WhatsApp → Web Deep-Link Guard
                </h3>
                <span className="px-2 py-0.5 rounded bg-[#EFF6FF] dark:bg-blue-950/40 text-[#0057D9] dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-semibold">
                  HMAC Signed
                </span>
              </div>
              <p className="text-xs text-[#475569] dark:text-zinc-300 leading-relaxed">
                Signed <span className="font-mono">/r/[code]</span> links hydrate saved specs server-side, suppress redundant 24h WhatsApp nudges once the user switches back to Web, and protect the ₹1,000/mo API cap.
              </p>
            </div>
          </div>
        </div>
      )}

      {activeTab === "web-wizard" && wizardBuilderNode}

      {activeTab === "whatsapp-bot" && (
        <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                WhatsApp 11-Language Bot &amp; QR Campaign Console
              </h2>
              <p className="text-xs text-[#64748B] dark:text-zinc-400">
                Inspect live bot drop-off funnel, 11-language distribution, approved MSG91 templates, and ₹1,000/mo API spend guard.
              </p>
            </div>
            <Link
              href="/admin/whatsapp"
              className="h-9 px-3.5 rounded-lg bg-[#0F7B4D] hover:bg-[#0B613C] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Manage in Omnichannel Inbox
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-zinc-800 space-y-1">
              <div className="font-semibold text-[#0F172A] dark:text-white">11 Indian Languages</div>
              <div className="text-[#64748B] dark:text-zinc-400 font-mono text-[11px]">
                en · hi · mr · gu · ta · te · kn · bn · ml · pa · or
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-zinc-800 space-y-1">
              <div className="font-semibold text-[#0F172A] dark:text-white">Option A 2-Button Checkpoint</div>
              <div className="text-[#64748B] dark:text-zinc-400 text-[11px]">
                Non-destructive quantity editing (`Change Qty` / `Done`)
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-zinc-800 space-y-1">
              <div className="font-semibold text-[#0F172A] dark:text-white inline-flex items-center gap-1">
                <QrCode className="w-3.5 h-3.5 text-[#0057D9]" /> QR &amp; Templates
              </div>
              <div className="text-[#64748B] dark:text-zinc-400 text-[11px]">
                12 approved MSG91 templates + `/wa/CODE` shortlinks
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
