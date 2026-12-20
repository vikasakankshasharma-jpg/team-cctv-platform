"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Activity,
  BarChart3,
  ExternalLink,
  Languages,
  Megaphone,
  MessageCircle,
  PauseCircle,
  QrCode,
  Settings,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type {
  AdminWhatsAppAnalytics,
  InboxConversationItem,
} from "@/lib/whatsapp/inbox-service";
import { BusinessWhatsAppWebView } from "./BusinessWhatsAppWebView";
import { extractErrorMessage } from "@/lib/utils";

type AdminHubTab = "chats" | "funnel" | "qr" | "config";

interface WhatsAppAdminHubProps {
  initialConversations: InboxConversationItem[];
  initialAnalytics?: AdminWhatsAppAnalytics;
  initialLiveConfigured: boolean;
}

export function WhatsAppAdminHub({
  initialConversations,
  initialAnalytics,
  initialLiveConfigured,
}: WhatsAppAdminHubProps) {
  const [tab, setTab] = useState<AdminHubTab>("chats");
  const [conversations, setConversations] = useState<InboxConversationItem[]>(initialConversations);
  const [analytics, setAnalytics] = useState<AdminWhatsAppAnalytics | undefined>(initialAnalytics);
  const [liveConfigured, setLiveConfigured] = useState(initialLiveConfigured);
  const [loading, setLoading] = useState(false);

  const refreshInbox = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/whatsapp", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(extractErrorMessage(data));
        return;
      }
      setConversations(Array.isArray(data.conversations) ? data.conversations : []);
      if (data.analytics) setAnalytics(data.analytics);
      setLiveConfigured(Boolean(data.liveDeliveryConfigured));
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshLite = useCallback(async (): Promise<InboxConversationItem[] | void> => {
    try {
      const res = await fetch("/api/admin/whatsapp?lite=1", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data.conversations) ? (data.conversations as InboxConversationItem[]) : [];
      setConversations(list);
      setLiveConfigured(Boolean(data.liveDeliveryConfigured));
      return list;
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    setConversations(initialConversations);
    setAnalytics(initialAnalytics);
    setLiveConfigured(initialLiveConfigured);
  }, [initialConversations, initialAnalytics, initialLiveConfigured]);

  const summary = analytics?.summary;
  const crossChannelCount = conversations.filter((c) =>
    ["web_to_wa", "wa_to_web", "both"].includes(c.channel_path || "")
  ).length;
  const maxFunnel = Math.max(
    1,
    ...(analytics?.stateFunnel?.map((f) => f.count) || [1])
  );

  return (
    <div className="space-y-4">
      {/* Quiet Hardware Precision Header & KPI Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[#0057D9] dark:text-blue-300 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </span>
            Unified Omnichannel Inbox
          </h1>
          <p className="text-xs text-[#64748B] dark:text-zinc-400 mt-0.5">
            Merged Website + WhatsApp timeline, bot takeover, 11-language funnel &amp; ₹1,000 API cap
          </p>
        </div>

        {/* Restrained Top KPI Strip */}
        {summary && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-md bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800 font-semibold text-[#0F172A] dark:text-white whitespace-nowrap">
              Chats: <span className="font-mono">{summary.totalSessions}</span>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-[#EFF6FF] dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 font-semibold text-[#0057D9] dark:text-blue-300 whitespace-nowrap">
              Web + WA: <span className="font-mono">{crossChannelCount}</span>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 font-semibold text-[#0F7B4D] dark:text-emerald-300 whitespace-nowrap">
              24h Open: <span className="font-mono">{summary.activeWindowCount}</span>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 font-semibold text-[#B45309] dark:text-amber-300 whitespace-nowrap">
              Needs Reply: <span className="font-mono">{summary.needsAttentionCount}</span>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800 font-semibold text-[#475569] dark:text-zinc-300 whitespace-nowrap">
              Quoted: <span className="font-mono">{summary.quotedCount}</span>
            </span>
          </div>
        )}
      </div>

      {/* Cobalt Underline Tabs */}
      <div className="flex items-center gap-5 border-b border-[#E2E6ED] dark:border-zinc-800 overflow-x-auto scrollbar-none">
        {(
          [
            { id: "chats", label: "Live Inbox", icon: MessageCircle },
            { id: "funnel", label: "Bot Funnel & 11 Langs", icon: BarChart3 },
            { id: "qr", label: "QR & Templates", icon: Megaphone },
            { id: "config", label: "API & ₹1,000 Cap", icon: Settings },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`pb-2.5 pt-1 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                active
                  ? "border-[#0057D9] text-[#0057D9] dark:text-blue-400"
                  : "border-transparent text-[#64748B] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Authentic 3-Pane Business WhatsApp Web */}
      {tab === "chats" && (
        <BusinessWhatsAppWebView
          apiBasePath="/api/admin/whatsapp"
          mode="admin"
          conversations={conversations}
          liveDeliveryConfigured={liveConfigured}
          loading={loading}
          onRefreshInbox={refreshInbox}
          onRefreshLite={refreshLite}
        />
      )}

      {/* Tab 2: Bot State Drop-Off Funnel & Language Split */}
      {tab === "funnel" && analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#111b21] border border-zinc-200 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#00a884]" />
                WhatsApp Journey State Distribution
              </h2>
              <span className="text-[11px] font-semibold text-zinc-500">
                {analytics.summary.totalSessions} total sessions
              </span>
            </div>
            {analytics.stateFunnel.length === 0 ? (
              <p className="text-xs text-zinc-500">No session telemetry yet.</p>
            ) : (
              <div className="space-y-2.5">
                {analytics.stateFunnel.map((row) => (
                  <div key={row.state} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-zinc-800 dark:text-zinc-200">{row.label}</span>
                      <span className="font-mono font-bold text-zinc-600 dark:text-zinc-400">
                        {row.count}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-100 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#00a884]"
                        style={{ width: `${Math.max(6, Math.round((row.count / maxFunnel) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-[#111b21] border border-zinc-200 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black flex items-center gap-2">
                <Languages className="w-4 h-4 text-blue-600" />
                Customer Language Preferences (11 Indian Languages)
              </h2>
            </div>
            {analytics.languageBreakdown.length === 0 ? (
              <p className="text-xs text-zinc-500">No language selections recorded yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {analytics.languageBreakdown.map((l) => (
                  <div
                    key={l.code}
                    className="p-3 rounded-xl bg-zinc-50 dark:bg-white/5 border border-zinc-200/70 dark:border-white/10"
                  >
                    <div className="text-[10px] font-black uppercase text-zinc-400">{l.code}</div>
                    <div className="text-sm font-black text-zinc-900 dark:text-white mt-0.5">
                      {l.name}
                    </div>
                    <div className="text-xs font-bold text-[#00a884] mt-1">{l.count} chats</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: QR Campaigns, Partner Codes & MSG91 Templates */}
      {tab === "qr" && analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Campaigns & Promoters */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#111b21] border border-zinc-200 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black flex items-center gap-2">
                <QrCode className="w-4 h-4 text-purple-600" />
                QR Shortlink Campaigns (`/wa/CODE`)
              </h2>
              <Link
                href="/admin/marketing"
                className="text-xs font-bold text-[#00a884] hover:underline inline-flex items-center gap-1"
              >
                Manage QR Codes <ExternalLink className="w-3 h-3" />
              </Link>
            </div>

            {analytics.campaigns.length === 0 ? (
              <p className="text-xs text-zinc-500">No marketing QR campaigns created yet.</p>
            ) : (
              <div className="space-y-2">
                {analytics.campaigns.slice(0, 8).map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl bg-zinc-50 dark:bg-white/5 border border-zinc-200/60 dark:border-white/10 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-zinc-900 dark:text-white truncate">{c.title}</div>
                      <div className="text-[11px] text-zinc-500 font-mono">
                        /wa/{c.keyword} • {c.medium}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-black text-purple-700 dark:text-purple-300">
                        {c.total_scans} scans
                      </div>
                      <div className="text-[10px] text-zinc-500">{c.total_leads} leads</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-zinc-200 dark:border-white/10 space-y-2">
              <h3 className="text-xs font-black text-zinc-700 dark:text-zinc-300">
                Top Partner / Electrician QR Codes
              </h3>
              {analytics.promoters.length === 0 ? (
                <p className="text-xs text-zinc-500">No partner QR scans recorded yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {analytics.promoters.slice(0, 6).map((p) => (
                    <div
                      key={p.id}
                      className="p-2.5 rounded-xl bg-zinc-50 dark:bg-white/5 border border-zinc-200/60 dark:border-white/10 flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{p.name}</div>
                        <div className="text-[10px] font-mono text-purple-600">{p.referral_code}</div>
                      </div>
                      <div className="font-black text-zinc-700 dark:text-zinc-200 shrink-0">
                        {p.total_qr_scans} scans
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Approved Templates Inventory */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#111b21] border border-zinc-200 dark:border-white/10 space-y-3">
            <h2 className="text-sm font-black flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-[#00a884]" />
              MSG91 / Meta Approved Template Inventory
            </h2>
            <p className="text-xs text-zinc-500">
              All outbound alerts &amp; 24h-closed follow-ups automatically log into customer chat transcripts (OTP values masked cleanly as ****).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {analytics.channelConfig.approvedTemplates.map((tpl) => (
                <div
                  key={tpl.name}
                  className="p-2.5 rounded-xl bg-zinc-50 dark:bg-white/5 border border-zinc-200/60 dark:border-white/10"
                >
                  <div className="font-mono text-xs font-black text-emerald-700 dark:text-emerald-400">
                    {tpl.name}
                  </div>
                  <div className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                    {tpl.purpose}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Strict Number Separation & ₹1,000 API Cost Cap */}
      {tab === "config" && analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#111b21] border border-zinc-200 dark:border-white/10 space-y-4">
            <h2 className="text-sm font-black flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#00a884]" />
              Official Dual-Number Architecture Policy
            </h2>
            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/20">
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  WhatsApp API Integrated Number Only
                </div>
                <div className="text-base font-black text-zinc-900 dark:text-white mt-0.5">
                  {analytics.channelConfig.apiWhatsAppDisplay}
                </div>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-1">
                  Provider Mode:{" "}
                  <span className="font-bold">{analytics.channelConfig.providerMode}</span> • Used
                  exclusively for MSG91/Meta Bot, OTP Templates, QR Links (`/wa/*`) &amp; this
                  Business WhatsApp Web Inbox.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-500/20">
                <div className="text-[10px] font-black uppercase tracking-wider text-blue-700 dark:text-blue-300">
                  Non-API Voice Calls, Website Support &amp; Manual Helpline
                </div>
                <div className="text-base font-black text-zinc-900 dark:text-white mt-0.5">
                  {analytics.channelConfig.supportNonApiDisplay}
                </div>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-1">
                  Displayed on website footer, legal invoice footer, phone calls, and personal app
                  links outside automated API dispatch.
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-[#111b21] border border-zinc-200 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black flex items-center gap-2">
                {analytics.budgetUsage?.hard_stop_active ? (
                  <ShieldAlert className="w-4 h-4 text-red-600" />
                ) : (
                  <PauseCircle className="w-4 h-4 text-[#00a884]" />
                )}
                Monthly Cloud &amp; WhatsApp Budget Guard
              </h2>
              <Link
                href="/admin/settings"
                className="text-xs font-bold text-[#00a884] hover:underline"
              >
                Adjust Budget Settings ↗
              </Link>
            </div>

            {analytics.budgetUsage ? (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-white/5 border border-zinc-200/70 dark:border-white/10">
                    <div className="text-[10px] text-zinc-400 font-bold">Period</div>
                    <div className="text-sm font-black mt-0.5">{analytics.budgetUsage.period}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-white/5 border border-zinc-200/70 dark:border-white/10">
                    <div className="text-[10px] text-zinc-400 font-bold">WA Messages MTD</div>
                    <div className="text-sm font-black mt-0.5">
                      {analytics.budgetUsage.whatsapp_messages_mtd}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-white/5 border border-zinc-200/70 dark:border-white/10">
                    <div className="text-[10px] text-zinc-400 font-bold">MSG91 Wallet / Spend</div>
                    <div className="text-sm font-black mt-0.5 text-emerald-700 dark:text-emerald-400">
                      {analytics.budgetUsage.prepaid_balance_inr !== null
                        ? `₹${analytics.budgetUsage.prepaid_balance_inr.toFixed(2)} bal`
                        : `₹${analytics.budgetUsage.msg91_spend_inr.toFixed(2)} MTD`}
                    </div>
                  </div>
                </div>

                {analytics.budgetUsage.prepaid_balance_inr === 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 font-semibold">
                    ⚠️ MSG91 Prepaid Wallet Balance is ₹0. Free 24h replies still work, lekin paid
                    Utility/Marketing templates ke liye MSG91 wallet mein minimum ₹200-₹500 recharge
                    zaroori hai.
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between font-bold">
                    <span>
                      Total Spend: ₹{analytics.budgetUsage.total_cost_inr.toFixed(2)} / ₹
                      {analytics.budgetUsage.monthly_hard_cap_inr} Cap
                    </span>
                    <span>{analytics.budgetUsage.utilization_percent.toFixed(1)}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-zinc-100 dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        analytics.budgetUsage.hard_stop_active ? "bg-red-600" : "bg-[#00a884]"
                      }`}
                      style={{
                        width: `${Math.min(100, Math.max(4, analytics.budgetUsage.utilization_percent))}%`,
                      }}
                    />
                  </div>
                </div>

                {analytics.budgetUsage.hard_stop_active && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 font-bold">
                    Hard Auto-Stopper Active: {analytics.budgetUsage.hard_stop_reason}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-zinc-500">Budget metrics unavailable.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
