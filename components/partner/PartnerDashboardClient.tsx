"use client";

import { Copy, IndianRupee, Target, CheckCircle2, ChevronRight, Activity, Clock, AlertTriangle, Map, ArrowRight, Image as ImageIcon } from "lucide-react";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { PwaNotificationPrompt } from "@/components/shared/PwaNotificationPrompt";
import { DailyBriefingCard } from "@/components/shared/DailyBriefingCard";

interface PartnerDashboardClientProps {
  partnerName: string;
  referralCode: string;
  stats: {
    totalEarned: number;
    pendingPayout: number;
    totalPaid: number;
    totalLeads: number;
  };
  recentWins: {
    id: string;
    lead_id: string;
    customer_name: string;
    commission_amount: number;
    status: string;
    created_at: string;
  }[];
  pipeline?: {
    new: number;
    contacted: number;
    site_visit: number;
    quoted: number;
    won: number;
    lost: number;
  };
  slaBreachesCount?: number;
  templates?: any[];
}

export function PartnerDashboardClient({ partnerName, referralCode, stats, recentWins, pipeline, slaBreachesCount = 0 }: PartnerDashboardClientProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const CARDS = [
    { label: t("prt_kpi_earned", "Total Earned"), value: `₹${stats.totalEarned.toLocaleString("en-IN")}`, icon: IndianRupee, color: "text-[#B45309] dark:text-amber-400" },
    { label: t("prt_kpi_pending", "Pending Payout"), value: `₹${stats.pendingPayout.toLocaleString("en-IN")}`, icon: Clock, color: "text-[#0057D9] dark:text-blue-400" },
    { label: t("prt_kpi_paid", "Total Paid"), value: `₹${stats.totalPaid.toLocaleString("en-IN")}`, icon: CheckCircle2, color: "text-[#0F7B4D] dark:text-emerald-400" },
    { label: t("prt_kpi_referrals", "Total Referrals"), value: stats.totalLeads.toString(), icon: Target, color: "text-[#111827] dark:text-slate-300" },
  ];

  const [origin, setOrigin] = useState("https://cctvquotation.com");
  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);
  const waShareUrl = `${origin}/wa/${referralCode}`;
  const webShareUrl = `${origin}/?ref=${referralCode}`;
  const welcomeName = partnerName || t("prt_fallback_name", "Partner");
  const welcomeParts = t("inst_dash_welcome", "Welcome back, {name}", { name: "__NAME__" }).split("__NAME__");

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Mobile PWA Notification Activator */}
      <PwaNotificationPrompt role="partner" userName={welcomeName} />

      {/* Start-of-Day & End-of-Day Partner Briefing */}
      <DailyBriefingCard
        role="partner"
        userName={welcomeName}
        metrics={[
          { label: "Total Earned", value: `₹${stats.totalEarned.toLocaleString("en-IN")}`, highlight: true },
          { label: "Pending Payout", value: `₹${stats.pendingPayout.toLocaleString("en-IN")}` },
          { label: "Total Referrals", value: stats.totalLeads },
          { label: "Total Paid", value: `₹${stats.totalPaid.toLocaleString("en-IN")}` },
        ]}
      />

      {/* Welcome & Share Hub */}
      <div className="rounded-xl bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="min-w-0">
            <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#EFF6FF] dark:bg-blue-950/50 border border-[#0057D9]/20 text-[10.5px] font-semibold text-[#0057D9] dark:text-blue-400 uppercase tracking-wider mb-2">
              {t("prt_dash_badge", "Partner Dashboard")} · {referralCode}
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-[#111827] dark:text-white tracking-tight">
              {welcomeParts[0]}<span className="text-[#0057D9] dark:text-blue-400">{welcomeName}</span>{welcomeParts[1] ?? ""}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7280] dark:text-slate-400 mt-1 max-w-lg leading-relaxed">
              {t("prt_dash_sub", "Live overview of your referral pipeline and commission ledger. Share your link to earn on every booked setup.")}
            </p>
          </div>

          <div className="flex flex-col items-start lg:items-end gap-2 w-full lg:w-auto">
            <span className="text-[10.5px] font-semibold text-[#6B7280] dark:text-slate-400 uppercase tracking-wider">{t("prt_share_title", "Share to Earn")}</span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
              {/* WhatsApp Share Card */}
              <div className="flex items-center gap-3 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 p-3 rounded-xl">
                <div className="w-[68px] h-[68px] bg-white rounded-lg p-1 border border-emerald-100 shrink-0">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(waShareUrl)}`}
                    alt="WhatsApp QR Code"
                    className="w-full h-full object-contain rounded"
                  />
                </div>
                <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                  <span className="text-[10px] font-semibold text-[#0F7B4D] dark:text-emerald-400 uppercase tracking-wider">{t("prt_share_wa", "WhatsApp Link")}</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(waShareUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="min-h-[34px] bg-white dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-slate-700 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#F3F4F6] dark:hover:bg-slate-800"
                  >
                    <Copy className="w-3 h-3 shrink-0" /> {t("prt_copy_link", "Copy Link")}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(t("prt_wa_share_text", "Get an instant CCTV quotation from TEAM CCTV: {url}", { url: waShareUrl }))}`}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[34px] bg-[#0F7B4D] hover:bg-[#0B613D] text-white px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center"
                  >
                    {t("prt_forward_btn", "Share")}
                  </a>
                </div>
              </div>

              {/* Website Share Card */}
              <div className="flex items-center gap-3 bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-slate-800 p-3 rounded-xl">
                <div className="w-[68px] h-[68px] bg-white rounded-lg p-1 border border-[#E2E6ED] shrink-0">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(webShareUrl)}`}
                    alt="Website QR Code"
                    className="w-full h-full object-contain rounded"
                  />
                </div>
                <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                  <span className="text-[10px] font-semibold text-[#6B7280] dark:text-slate-400 uppercase tracking-wider">{t("prt_share_web", "Website Link")}</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(webShareUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="min-h-[34px] bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-700 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#F3F4F6] dark:hover:bg-slate-800"
                  >
                    <Copy className="w-3 h-3 shrink-0" /> {t("prt_copy_link", "Copy Link")}
                  </button>
                </div>
              </div>
            </div>
            {copied && <span className="text-[11px] font-semibold text-[#0F7B4D] dark:text-emerald-400">{t("prt_link_copied", "Link copied to clipboard")}</span>}
          </div>
        </div>
      </div>

      {/* Compact 2×2 Mobile / 4-col Desktop KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {CARDS.map((card, i) => {
          const Icon = card.icon;
          return (
            <div key={i} className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6B7280] dark:text-slate-400 uppercase tracking-wider">
                <span className="truncate">{card.label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${card.color}`} />
              </div>
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#111827] dark:text-white mt-2">{card.value}</p>
            </div>
          );
        })}
      </div>

      {/* Single canonical EDM Posters Studio lives at /partner/edm */}
      <Link
        href="/partner/edm"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E2E6ED] dark:border-slate-800 bg-white dark:bg-[#121721] hover:border-[#0057D9]/40 p-4 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/50 border border-[#0057D9]/20 flex items-center justify-center shrink-0">
            <ImageIcon className="w-5 h-5 text-[#0057D9] dark:text-blue-400" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#111827] dark:text-white">
              Branded WhatsApp Posters &amp; QR Kit
            </p>
            <p className="text-xs text-[#6B7280] dark:text-slate-400 truncate">
              Generate and share ready-made posters tagged with code {referralCode}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0057D9] dark:text-blue-400 shrink-0">
          Open Poster Studio <ArrowRight className="w-3.5 h-3.5" />
        </span>
      </Link>

      {/* Referral Pipeline */}
      {pipeline && (
        <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <div className="mb-3.5">
            <h2 className="text-sm sm:text-base font-bold text-[#111827] dark:text-white">{t("prt_pipeline_title", "Referral Pipeline")}</h2>
            <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">{t("prt_pipeline_sub", "Real-time status of your referred leads")}</p>
          </div>

          <div className="grid grid-cols-3 md:grid-cols-6 gap-2.5">
            {[
              { id: "new", label: t("inst_st_new", "New"), value: pipeline.new, color: "text-[#0057D9] dark:text-blue-400" },
              { id: "contacted", label: t("inst_st_contacted", "Contacted"), value: pipeline.contacted, color: "text-[#B45309] dark:text-amber-400" },
              { id: "site_visit", label: t("inst_st_site_visit", "Site Visit"), value: pipeline.site_visit, color: "text-indigo-700 dark:text-indigo-400" },
              { id: "quoted", label: t("prt_st_quoted", "Quoted"), value: pipeline.quoted, color: "text-[#111827] dark:text-slate-200" },
              { id: "won", label: t("inst_st_won", "Won"), value: pipeline.won, color: "text-[#0F7B4D] dark:text-emerald-400" },
              { id: "lost", label: t("inst_st_lost", "Lost"), value: pipeline.lost, color: "text-[#B91C1C] dark:text-red-400" },
            ].map((stage) => (
              <div key={stage.id} className="flex flex-col items-center justify-center p-3 rounded-lg border border-[#E2E6ED] dark:border-slate-800 bg-[#F7F8FA] dark:bg-[#0B0E14] text-center">
                <span className={`text-xl font-bold font-mono tabular-nums ${stage.color}`}>{stage.value}</span>
                <span className="text-[10px] font-semibold text-[#6B7280] dark:text-slate-400 uppercase tracking-wider mt-1 leading-snug">{stage.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* SLA Tracker */}
        <div className="xl:col-span-2 bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 border-b border-[#E2E6ED] dark:border-slate-800 flex items-center justify-between gap-2 bg-[#F7F8FA] dark:bg-[#0B0E14]/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className={`w-4 h-4 shrink-0 ${slaBreachesCount > 0 ? "text-[#B91C1C]" : "text-[#0F7B4D]"}`} />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#111827] dark:text-white">{t("prt_sla_title", "SLA Action Required")}</h2>
                <p className="text-[11px] text-[#6B7280] dark:text-slate-400">{t("prt_sla_sub", "Acknowledge within 24h")}</p>
              </div>
            </div>
            <Link href="/partner/leads" className="text-xs font-semibold text-[#0057D9] dark:text-blue-400 hover:underline shrink-0">
              {t("prt_view_all", "View All")}
            </Link>
          </div>
          <div className="p-6 flex-1 flex flex-col justify-center items-center text-center">
            {slaBreachesCount > 0 ? (
              <>
                <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 flex items-center justify-center text-[#B91C1C] dark:text-red-400 mb-3">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-[#111827] dark:text-white">{t("prt_sla_escalated", "{count} Leads Escalated", { count: String(slaBreachesCount) })}</h3>
                <p className="text-xs text-[#6B7280] mt-1 max-w-sm">
                  {t("prt_sla_breach_desc", "You have SLA breaches requiring immediate attention.")}
                </p>
              </>
            ) : (
              <>
                <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-center text-[#0F7B4D] dark:text-emerald-400 mb-3">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-[#111827] dark:text-white">{t("prt_all_clear", "All Clear")}</h3>
                <p className="text-xs text-[#6B7280] mt-1 max-w-sm">
                  {t("prt_all_clear_desc", "No pending leads require immediate SLA acknowledgment.")}
                </p>
              </>
            )}
          </div>
        </div>

        {/* Territory Heatmap */}
        <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 border-b border-[#E2E6ED] dark:border-slate-800 flex items-center gap-2.5 bg-[#F7F8FA] dark:bg-[#0B0E14]/60">
            <Map className="w-4 h-4 text-[#0057D9] dark:text-blue-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-[#111827] dark:text-white">{t("prt_heatmap_title", "Territory Activity")}</h2>
              <p className="text-[11px] text-[#6B7280] dark:text-slate-400">{t("prt_heatmap_sub", "Demand Hotspots")}</p>
            </div>
          </div>
          <div className="p-4 flex-1 flex flex-col">
            <div className="flex-1 rounded-lg bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-slate-800 flex items-center justify-center p-4 min-h-[140px]">
              <div className="grid grid-cols-5 gap-1.5 w-full h-full">
                {Array.from({ length: 25 }).map((_, i) => (
                  <div
                    key={i}
                    className={`rounded h-6 ${
                      ((i * 13) % 10) / 10 > 0.7
                        ? "bg-[#0057D9]/75"
                        : ((i * 13) % 10) / 10 > 0.4
                        ? "bg-[#0057D9]/30"
                        : "bg-[#E2E6ED] dark:bg-slate-800"
                    }`}
                  />
                ))}
              </div>
            </div>
            <p className="text-[10.5px] font-medium text-center text-[#6B7280] dark:text-slate-400 mt-2.5">{t("prt_heatmap_sim", "Simulated Regional Activity")}</p>
          </div>
        </div>
      </div>

      {/* Recent Wins */}
      <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#E2E6ED] dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Activity className="w-4 h-4 text-[#0F7B4D] dark:text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-[#111827] dark:text-white">{t("prt_recent_wins_title", "Recent Captured Leads")}</h2>
              <p className="text-[11px] text-[#6B7280] dark:text-slate-400">{t("prt_recent_wins_sub", "Last 5 successful conversions")}</p>
            </div>
          </div>
          <Link href="/partner/commissions" className="hidden sm:flex items-center gap-1 text-xs font-semibold text-[#0057D9] dark:text-blue-400 hover:underline">
            {t("prt_view_ledger", "View Ledger")} <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-[13px] border-collapse">
            <thead className="bg-[#F7F8FA] dark:bg-[#0B0E14]/60 border-b border-[#E2E6ED] dark:border-slate-800 text-[10.5px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">{t("prt_col_date", "Date")}</th>
                <th className="px-4 py-2.5">{t("prt_col_customer", "Customer")}</th>
                <th className="px-4 py-2.5 text-right">{t("prt_col_comm", "Commission")}</th>
                <th className="px-4 py-2.5 text-center">{t("prt_col_status", "Status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6ED] dark:divide-slate-800">
              {recentWins.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center">
                    <p className="text-[#6B7280] font-semibold text-xs">{t("prt_no_wins", "No captured leads yet")}</p>
                    <p className="text-[#9CA3AF] text-xs mt-1">{t("prt_no_wins_desc", "Share your code to start generating commissions.")}</p>
                  </td>
                </tr>
              ) : (
                recentWins.map((win) => (
                  <tr key={win.id} className="hover:bg-[#F7F8FA] dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-3 text-[#6B7280] dark:text-slate-400 font-mono text-xs whitespace-nowrap">
                      {new Date(win.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" })}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#111827] dark:text-white">
                      {win.customer_name || t("del_cust_fallback", "Customer")}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#0F7B4D] dark:text-emerald-400">
                      ₹{win.commission_amount.toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${
                          win.status === "paid"
                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-[#0F7B4D] dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                            : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                        }`}
                      >
                        {win.status === "paid" ? <CheckCircle2 className="w-3 h-3 shrink-0" /> : <Clock className="w-3 h-3 shrink-0" />}
                        {win.status === "paid" ? t("prt_status_paid", "Paid") : t("prt_status_pending", "Pending")}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
