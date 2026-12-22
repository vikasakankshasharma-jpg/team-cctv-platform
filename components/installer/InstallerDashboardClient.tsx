"use client";

import { useState } from "react";
import Link from "next/link";
import { Activity, CheckCircle, Clock, Wallet, ArrowRight, MapPin, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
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

  const [actingLeadId, setActingLeadId] = useState<string | null>(null);
  const [handledIds, setHandledIds] = useState<Record<string, "accepted" | "declined">>({});
  const [acceptHandledIds, setAcceptHandledIds] = useState<Record<string, "accepted" | "declined">>({});
  const [declineOpenId, setDeclineOpenId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState<string>("Busy on another job");

  const pendingAcceptanceLeads = activeLeads.filter(
    (l: any) =>
      l.acceptance_status === "pending" &&
      !acceptHandledIds[l.id] &&
      (l.assigned_installer_id === installerId || l.assigned_to_installer_id === installerId)
  );

  const pendingOvertimeLeads = activeLeads.filter(
    (l: any) =>
      l.overtime_status === "requested" &&
      !handledIds[l.id] &&
      (l.overtime_requested_installer_id === installerId ||
        l.assigned_installer_id === installerId ||
        l.assigned_to_installer_id === installerId)
  );

  const formatAcceptDeadline = (raw: any): string => {
    if (!raw) return "";
    const dt =
      typeof raw?.toDate === "function"
        ? raw.toDate()
        : typeof raw?._seconds === "number"
        ? new Date(raw._seconds * 1000)
        : new Date(raw);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const handleAssignmentDecision = async (leadId: string, decision: "accept" | "decline", reason?: string) => {
    setActingLeadId(leadId);
    try {
      const res = await fetch("/api/installer/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "respond_assignment", leadId, decision, reason }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to respond");
      setAcceptHandledIds((prev) => ({
        ...prev,
        [leadId]: decision === "accept" ? "accepted" : "declined",
      }));
      setDeclineOpenId(null);
      toast.success(data.message || (decision === "accept" ? "Job accepted!" : "Job passed to backup team."));
    } catch (err: any) {
      toast.error(err?.message || "Could not submit response");
    } finally {
      setActingLeadId(null);
    }
  };

  const handleOvertimeDecision = async (leadId: string, decision: "accept_today" | "keep_tomorrow") => {
    setActingLeadId(leadId);
    try {
      const res = await fetch("/api/installer/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "respond_overtime", leadId, decision }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to update");
      setHandledIds((prev) => ({
        ...prev,
        [leadId]: decision === "accept_today" ? "accepted" : "declined",
      }));
      toast.success(data.message || "Schedule updated");
    } catch (err: any) {
      toast.error(err?.message || "Could not update request");
    } finally {
      setActingLeadId(null);
    }
  };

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

      {/* Mandatory Job Acceptance Handshake Banners */}
      {pendingAcceptanceLeads.length > 0 && (
        <div className="space-y-2.5">
          {pendingAcceptanceLeads.map((lead: any) => {
            const deadlineLabel = formatAcceptDeadline(lead.acceptance_deadline_at);
            const pin = lead.address?.pincode || lead.detected_pincode || lead.location?.pincode || "";
            return (
              <div
                key={`accept-${lead.id}`}
                className="rounded-xl border-2 border-red-400 dark:border-red-700 bg-red-50/90 dark:bg-red-950/40 p-3.5 sm:p-4 space-y-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5 animate-pulse" />
                  <div className="text-xs leading-relaxed">
                    <p className="font-bold text-red-900 dark:text-red-200">
                      Action Required — Confirm Acceptance: {lead.customer_name || "Customer"}
                      {pin ? ` (PIN ${pin})` : ""}
                    </p>
                    <p className="text-red-800/90 dark:text-red-300/90 mt-0.5">
                      Please confirm so Admin &amp; the customer know this job will be completed on time
                      {deadlineLabel ? ` (respond by ${deadlineLabel} IST)` : ""}.
                      Unanswered jobs trigger a priority alert to pass this job to a backup team.
                    </p>
                  </div>
                </div>
                {declineOpenId === lead.id ? (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {["Busy on another job", "Too far right now", "Crew unavailable today", "Vehicle/tool issue"].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setDeclineReason(chip)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                            declineReason === chip
                              ? "bg-red-600 text-white border-red-600"
                              : "bg-white dark:bg-slate-900 border-red-300 text-red-800 dark:text-red-200"
                          }`}
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={actingLeadId === lead.id}
                        onClick={() => handleAssignmentDecision(lead.id, "decline", declineReason)}
                        className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Confirm Pass to Backup
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeclineOpenId(null)}
                        className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-border text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={actingLeadId === lead.id}
                      onClick={() => handleAssignmentDecision(lead.id, "accept")}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      ✓ Accept Job
                    </button>
                    <button
                      type="button"
                      disabled={actingLeadId === lead.id}
                      onClick={() => {
                        setDeclineReason("Busy on another job");
                        setDeclineOpenId(lead.id);
                      }}
                      className="px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-red-400 text-red-800 dark:text-red-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Can&apos;t Take — Pass to Backup
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* After-Hours / Next-Day Consent Requests */}
      {pendingOvertimeLeads.length > 0 && (
        <div className="space-y-2.5">
          {pendingOvertimeLeads.map((lead: any) => (
            <div
              key={lead.id}
              className="rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 p-3.5 sm:p-4 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-bold text-amber-900 dark:text-amber-200">
                    Optional After-Hours Request — {lead.customer_name || "Customer"}
                  </p>
                  <p className="text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                    This job goes beyond daytime working hours. By default it is booked for{" "}
                    <strong>{lead.suggested_service_date || "Tomorrow"} morning</strong>. Would you like to accept it today?
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={actingLeadId === lead.id}
                  onClick={() => handleOvertimeDecision(lead.id, "accept_today")}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Accept Today (Overtime)
                </button>
                <button
                  type="button"
                  disabled={actingLeadId === lead.id}
                  onClick={() => handleOvertimeDecision(lead.id, "keep_tomorrow")}
                  className="px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-400 text-amber-900 dark:text-amber-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Keep Tomorrow Morning
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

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
