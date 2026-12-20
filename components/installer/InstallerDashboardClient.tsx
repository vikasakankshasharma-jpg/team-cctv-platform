"use client";

import Link from "next/link";
import { Activity, CheckCircle, Clock, Wallet, ArrowRight, MapPin } from "lucide-react";
import { InstallerPipeline } from "./InstallerPipeline";
import { useTranslation } from "@/hooks/useTranslation";
import { PwaNotificationPrompt } from "@/components/shared/PwaNotificationPrompt";
import { DailyBriefingCard } from "@/components/shared/DailyBriefingCard";
import type { Lead } from "@/types";

interface InstallerDashboardClientProps {
  installerId: string;
  installerName: string;
  walletBalance: number;
  slaScore: number;
  jobsCompleted: number;
  activeLeads: Lead[];
}

export function InstallerDashboardClient({
  installerId,
  installerName,
  walletBalance,
  slaScore,
  jobsCompleted,
  activeLeads,
}: InstallerDashboardClientProps) {
  const { t } = useTranslation();
  const displayName = !installerName || installerName === "Installer" ? t("inst_fallback_name", "Installer") : installerName;
  const activeCount = activeLeads.filter((l) => l.assigned_installer_id === installerId).length;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div>
        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#111827] dark:text-white">
          {t("inst_dash_welcome", "Welcome back, {name}", { name: displayName })}
        </h1>
        <p className="text-xs sm:text-sm text-[#6B7280] dark:text-slate-400 mt-0.5">
          {t("inst_dash_sub", "Field operations overview, daily route, and assigned jobs.")}
        </p>
      </div>

      {/* Mobile PWA Notification Activator */}
      <PwaNotificationPrompt role="installer" userId={installerId} userName={installerName} />

      {/* Start-of-Day & End-of-Day Field Briefing */}
      <DailyBriefingCard
        role="installer"
        userName={displayName}
        metrics={[
          { label: "Active Jobs Today", value: activeCount, highlight: true },
          { label: "Wallet Balance", value: `₹${walletBalance.toLocaleString("en-IN")}` },
          { label: "SLA Score", value: `${slaScore}%` },
          { label: "Completed Jobs", value: jobsCompleted },
        ]}
      />

      {/* Compact 2×2 Mobile / 4-col Desktop KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6B7280] dark:text-slate-400 uppercase tracking-wider">
            <span>{t("inst_dash_active_jobs", "Active Jobs")}</span>
            <Activity className="w-4 h-4 text-[#0057D9] dark:text-blue-400 shrink-0" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111827] dark:text-white mt-2">
            {activeCount}
          </p>
        </div>

        <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6B7280] dark:text-slate-400 uppercase tracking-wider">
            <span>{t("inst_dash_wallet", "Wallet")}</span>
            <Wallet className="w-4 h-4 text-[#0F7B4D] dark:text-emerald-400 shrink-0" />
          </div>
          <p className={`text-2xl font-bold font-mono tabular-nums mt-2 ${walletBalance >= 0 ? "text-[#0F7B4D] dark:text-emerald-400" : "text-[#B91C1C] dark:text-red-400"}`}>
            ₹{walletBalance.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6B7280] dark:text-slate-400 uppercase tracking-wider">
            <span>{t("inst_prof_sla", "SLA Score")}</span>
            <Clock className="w-4 h-4 text-[#B45309] dark:text-amber-400 shrink-0" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111827] dark:text-white mt-2">
            {slaScore}<span className="text-sm font-normal text-[#6B7280]">/100</span>
          </p>
        </div>

        <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6B7280] dark:text-slate-400 uppercase tracking-wider">
            <span>{t("inst_dash_completed", "Completed")}</span>
            <CheckCircle className="w-4 h-4 text-[#0F7B4D] dark:text-emerald-400 shrink-0" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111827] dark:text-white mt-2">
            {jobsCompleted}
          </p>
        </div>
      </div>

      {/* Daily Route Banner — clean cobalt surface */}
      <div className="bg-[#0057D9] rounded-xl p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-blue-100 shrink-0" />
            <h2 className="text-sm sm:text-base font-bold">{t("inst_dash_route_title", "Daily Route & Schedule Planner")}</h2>
          </div>
          <p className="text-xs text-blue-100 max-w-xl leading-relaxed">
            {t("inst_dash_route_desc", "Sequence your customer visits, optimize drive routes for the day, and navigate using multi-stop Google Maps.")}
          </p>
        </div>
        <Link
          href="/installer/route"
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-white text-[#0057D9] font-semibold text-xs hover:bg-blue-50 transition-colors shrink-0"
        >
          <span>{t("inst_dash_route_btn", "Open Daily Route")}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </Link>
      </div>

      {/* Leads Pipeline */}
      <InstallerPipeline
        leads={activeLeads}
        partnerId={installerId}
        role="installer"
      />
    </div>
  );
}
