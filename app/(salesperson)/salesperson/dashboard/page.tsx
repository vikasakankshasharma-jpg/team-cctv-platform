import { verifySession } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { PageHeader } from "@/components/admin/PageHeader";
import {
  Users, LayoutDashboard, CalendarCheck, Clock,
  ArrowUpRight, Flame, Target, TrendingUp, FileText
} from "lucide-react";
import type { Metadata } from "next";
import type { Lead } from "@/types";
import { formatDistanceToNow } from "date-fns";
import Link from "next/link";
import { ActivePipeline } from "@/components/salesperson/ActivePipeline";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { PwaNotificationPrompt } from "@/components/shared/PwaNotificationPrompt";
import { DailyBriefingCard } from "@/components/shared/DailyBriefingCard";

export const metadata: Metadata = {
  title: "Sales Dashboard | TEAM CCTV",
};

export const dynamic = "force-dynamic";

export default async function SalespersonDashboard() {
  const session = await verifySession();

  let totalAssigned = 0;
  let wonLeads = 0;
  let activeCount = 0;
  let todayFollowUps = 0;
  let activeLeads: Lead[] = [];
  const todayLeads: Lead[] = [];
  // Simple monthly win data for mini trend (last 5 months)
  const monthlyWins: Record<string, number> = {};

  let spId = "";
  let spName = "";

  if (session.user) {
    const { findSalespersonByUid } = await import("@/lib/salesperson-utils");
    const spDoc = await findSalespersonByUid(session.user.uid);

    if (spDoc) {
      spId = spDoc.id;
      spName = spDoc.name;

      const assignedLeadsPromise = adminDb.collection("leads")
        .where("assigned_to_salesperson_id", "==", spId)
        .orderBy("created_at", "desc")
        .get();

      const assignedLeadsPromise2 = adminDb.collection("leads")
        .where("assigned_salesperson_id", "==", spId)
        .orderBy("created_at", "desc")
        .get();

      const broadcastLeadsPromise = adminDb.collection("leads")
        .where("broadcasted_to_salesperson_ids", "array-contains", spId)
        .orderBy("created_at", "desc")
        .get();

      const [assignedSnap, assignedSnap2, broadcastSnap] = await Promise.all([assignedLeadsPromise, assignedLeadsPromise2, broadcastLeadsPromise]);

      const mergedDocs = new Map();
      assignedSnap.docs.forEach(d => mergedDocs.set(d.id, d));
      assignedSnap2.docs.forEach(d => mergedDocs.set(d.id, d));
      broadcastSnap.docs.forEach(d => mergedDocs.set(d.id, d));

      totalAssigned = mergedDocs.size;

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      const allLeads = Array.from(mergedDocs.values()).map(doc => ({
        id: doc.id,
        ...doc.data(),
        created_at: (doc.data().created_at as any)?.toDate?.() ?? new Date(doc.data().created_at),
      } as Lead));

      // Sort merged array
      allLeads.sort((a, b) => (b.created_at as Date).getTime() - (a.created_at as Date).getTime());

      allLeads.forEach(lead => {
        if (lead.status === "won") {
          wonLeads++;
          const d = lead.created_at as Date;
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
          monthlyWins[key] = (monthlyWins[key] || 0) + 1;
        }
        if (lead.status !== "won" && lead.status !== "lost") activeCount++;

        // Follow-up: leads created today or leads in "contacted" status older than 24h
        const createdAt = lead.created_at as Date;
        const ageHours = (Date.now() - createdAt.getTime()) / 3600000;
        if (lead.status === "contacted" && ageHours > 24 && ageHours < 72) {
          todayFollowUps++;
          todayLeads.push(lead);
        } else if (lead.status === "new" && ageHours < 4) {
          todayLeads.push(lead);
        }
      });

      activeLeads = allLeads
        .filter(l => l.status !== "won" && l.status !== "lost")
        .slice(0, 6);
    }
  }

  const conversionRate = totalAssigned > 0 ? Math.round((wonLeads / totalAssigned) * 100) : 0;

  // Build mini trend bars (last 5 months)
  const trendMonths: { label: string; wins: number }[] = [];
  for (let i = 4; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const shortMonth = d.toLocaleString("default", { month: "short" });
    trendMonths.push({ label: shortMonth, wins: monthlyWins[key] || 0 });
  }
  const maxWins = Math.max(...trendMonths.map(m => m.wins), 1);

  const KPIS = [
    {
      labelKey: "sls_kpi_assigned" as const,
      labelFallback: "Total Assigned",
      value: totalAssigned,
      icon: Users,
      color: "text-blue-500",
      bg: "bg-blue-500/10",
      subKey: "sls_kpi_all_time" as const,
      subFallback: "all time",
    },
    {
      labelKey: "sls_kpi_won" as const,
      labelFallback: "Won Deals",
      value: wonLeads,
      icon: CalendarCheck,
      color: "text-emerald-500",
      bg: "bg-emerald-500/10",
      subKey: "sls_kpi_closed_ok" as const,
      subFallback: "closed successfully",
    },
    {
      labelKey: "sls_kpi_conv_rate" as const,
      labelFallback: "Conversion Rate",
      value: `${conversionRate}%`,
      icon: ArrowUpRight,
      color: conversionRate > 20 ? "text-emerald-500" : "text-amber-500",
      bg: conversionRate > 20 ? "bg-emerald-500/10" : "bg-amber-500/10",
      subKey: conversionRate > 20 ? ("sls_kpi_above_target" as const) : ("sls_kpi_needs_imp" as const),
      subFallback: conversionRate > 20 ? "above target" : "needs improvement",
    },
    {
      labelKey: "sls_kpi_pipeline" as const,
      labelFallback: "Active Pipeline",
      value: activeCount,
      icon: Flame,
      color: "text-orange-500",
      bg: "bg-orange-500/10",
      subKey: "sls_kpi_in_prog" as const,
      subFallback: "in progress",
    },
    {
      labelKey: "sls_kpi_followups" as const,
      labelFallback: "Follow-Ups Today",
      value: todayFollowUps,
      icon: Target,
      color: todayFollowUps > 0 ? "text-red-500" : "text-zinc-400",
      bg: todayFollowUps > 0 ? "bg-red-500/10" : "bg-zinc-100 dark:bg-zinc-800",
      subKey: todayFollowUps > 0 ? ("sls_kpi_act_req" as const) : ("sls_kpi_all_clear" as const),
      subFallback: todayFollowUps > 0 ? "action required" : "all clear",
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        icon={LayoutDashboard}
        title={<TranslatedText tKey="sls_dash_title" defaultText="Sales Dashboard" />}
        description={<TranslatedText tKey="sls_dash_desc" defaultText="Monitor your active pipeline, follow-ups, and conversions." />}
      />

      {/* Mobile PWA Notification Activator */}
      <PwaNotificationPrompt role="salesperson" userId={spId} userName={spName || "Sales Agent"} />

      {/* Daily Briefing & Sales Target Engine */}
      <DailyBriefingCard
        role="salesperson"
        userName={spName || "Sales Agent"}
        metrics={[
          { label: "Active Pipeline", value: activeCount, subtext: "In negotiation", highlight: true },
          { label: "Follow-Ups Today", value: todayFollowUps, subtext: todayFollowUps > 0 ? "Action required" : "All clear" },
          { label: "Won Deals", value: wonLeads, subtext: "Booked sales" },
          { label: "Conversion Rate", value: `${conversionRate}%`, subtext: "Closing efficacy" },
        ]}
      />

      {/* Compact 2×2 Mobile / 5-col Desktop KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {KPIS.map((kpi, idx) => (
          <div key={idx} className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[10.5px] font-semibold text-[#6B7280] dark:text-slate-400 uppercase tracking-wider leading-snug">
                <TranslatedText tKey={kpi.labelKey} defaultText={kpi.labelFallback} />
              </span>
              <div className={`p-1.5 rounded-lg shrink-0 ${kpi.bg} ${kpi.color}`}>
                <kpi.icon className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#111827] dark:text-white">{kpi.value}</div>
            <div className="text-[10.5px] font-medium text-[#6B7280] dark:text-slate-400 mt-0.5 leading-snug">
              <TranslatedText tKey={kpi.subKey} defaultText={kpi.subFallback} />
            </div>
          </div>
        ))}
      </div>

      {/* Two-column layout: Pipeline + Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        {/* Active Pipeline — 2/3 width */}
        <div className="lg:col-span-2 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#111827] dark:text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#B45309] shrink-0" />
              <TranslatedText tKey="sls_kpi_pipeline" defaultText="Active Pipeline" />
            </h3>
            <Link href="/salesperson/leads" className="text-xs font-semibold text-[#0057D9] dark:text-blue-400 hover:underline">
              <TranslatedText tKey="sls_view_all" defaultText="View All" /> →
            </Link>
          </div>
          <ActivePipeline leads={activeLeads} partnerId={spId} partnerName={spName} role="salesperson" />
        </div>

        {/* Right column: Trend + Quick Actions */}
        <div className="space-y-4 min-w-0">
          {/* Monthly Win Trend */}
          <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="w-4 h-4 text-[#0F7B4D] shrink-0" />
              <h4 className="text-xs font-semibold text-[#6B7280] dark:text-slate-400 uppercase tracking-wider">
                <TranslatedText tKey="sls_win_trend" defaultText="Win Trend (5 Months)" />
              </h4>
            </div>
            <div className="flex items-end gap-2 h-24">
              {trendMonths.map((m, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1">
                  <div className="w-full flex items-end justify-center" style={{ height: "68px" }}>
                    <div
                      className="w-full rounded-t bg-[#0F7B4D]/85"
                      style={{ height: `${Math.max((m.wins / maxWins) * 100, 4)}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-[#6B7280]">{m.label}</span>
                  <span className="text-[10px] font-bold font-mono tabular-nums text-[#111827] dark:text-slate-200">{m.wins}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Actions */}
          <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-2.5">
            <h4 className="text-xs font-semibold text-[#6B7280] dark:text-slate-400 uppercase tracking-wider mb-1">
              <TranslatedText tKey="sls_quick_actions" defaultText="Quick Actions" />
            </h4>
            <Link href="/salesperson/create-quote" className="flex items-center gap-3 p-3 min-h-[52px] rounded-lg bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-slate-800 hover:border-[#0057D9]/40 transition-colors">
              <div className="w-8 h-8 rounded-lg bg-[#B45309] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#111827] dark:text-white">
                  <TranslatedText tKey="sls_nav_walkin" defaultText="Walk-In Quote" />
                </p>
                <p className="text-[11px] text-[#6B7280] dark:text-slate-400 leading-snug">
                  <TranslatedText tKey="sls_qa_walkin_desc" defaultText="Create quote for walk-in customer" />
                </p>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[#9CA3AF] ml-auto shrink-0" />
            </Link>
            <Link href="/salesperson/leads" className="flex items-center gap-3 p-3 min-h-[52px] rounded-lg bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-slate-800 hover:border-[#0057D9]/40 transition-colors">
              <div className="w-8 h-8 rounded-lg bg-[#0057D9] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#111827] dark:text-white">
                  <TranslatedText tKey="sls_nav_my_leads" defaultText="My Leads" />
                </p>
                <p className="text-[11px] text-[#6B7280] dark:text-slate-400 leading-snug">
                  <TranslatedText tKey="sls_qa_leads_desc" defaultText="View and manage all assigned leads" />
                </p>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[#9CA3AF] ml-auto shrink-0" />
            </Link>
          </div>

          {/* Follow-Up Alert */}
          {todayFollowUps > 0 && (
            <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-1.5">
                <Target className="w-4 h-4 text-[#B91C1C] dark:text-red-400 shrink-0" />
                <h4 className="text-[11px] font-semibold text-[#B91C1C] dark:text-red-400 uppercase tracking-wider">
                  <TranslatedText tKey="sls_act_req_title" defaultText="Action Required" />
                </h4>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[#B91C1C] dark:text-red-300">
                {todayFollowUps === 1 ? (
                  <TranslatedText tKey="sls_act_req_one" defaultText="1 lead needs follow-up today." />
                ) : (
                  <TranslatedText tKey="sls_act_req_many" defaultText="{count} leads need follow-up today." params={{ count: String(todayFollowUps) }} />
                )}
              </p>
              <Link href="/salesperson/leads" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] dark:text-red-400 hover:underline">
                <TranslatedText tKey="sls_view_now" defaultText="View Now" /> <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
