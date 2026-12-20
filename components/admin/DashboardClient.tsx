"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Phone,
  ArrowRight,
  BarChart3,
  Clock,
  Inbox,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from "recharts";
import { LeadStatusBadge } from "@/components/shared/LeadStatusBadge";
import { useTranslation } from "@/hooks/useTranslation";

export interface WeeklyBucket {
  label: string;
  isoDate?: string;
  total: number;
  won: number;
}

export interface SourceBreakdown {
  label: string;
  count: number;
  percent: number;
  color: string;
}

export interface RecentActivity {
  id: string;
  customer_name: string;
  mobile_number?: string;
  pincode?: string;
  city?: string;
  package_title?: string;
  total_payable?: number;
  status: string;
  price_match_status?: string;
  is_escalated?: boolean;
  assigned_to_salesperson_name?: string;
  delivery_status?: string;
  install_status?: string;
  created_at: unknown;
  escalation_reason?: string;
}

export interface DashboardClientProps {
  trend: WeeklyBucket[];
  sources: SourceBreakdown[];
  initialRecentLeads: RecentActivity[];
  initialInternalLeads: RecentActivity[];
  internalLeadsCount: number;
  conversionRate: number;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[var(--surface)] p-2.5 border border-[var(--border)] rounded-lg shadow-md text-xs">
        <p className="font-bold text-[var(--text)] mb-1">{label}</p>
        <p className="text-blue-600 font-semibold font-mono">Pipeline: {payload[0]?.value ?? 0}</p>
        <p className="text-emerald-600 font-semibold font-mono">Won: {payload[1]?.value ?? 0}</p>
      </div>
    );
  }
  return null;
};

export function DashboardClient({
  trend,
  initialRecentLeads,
  initialInternalLeads,
}: DashboardClientProps) {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<"needs_action" | "recent" | "unassigned">("needs_action");
  const [recentLeads, setRecentLeads] = useState<RecentActivity[]>(initialRecentLeads);

  useEffect(() => {
    setRecentLeads(initialRecentLeads);
  }, [initialRecentLeads]);

  const unassignedLeads = recentLeads.filter((l) => !l.assigned_to_salesperson_name);
  const needsActionLeads =
    initialInternalLeads.length > 0
      ? initialInternalLeads
      : recentLeads.filter((l) => l.is_escalated || l.price_match_status === "pending" || !l.assigned_to_salesperson_name);

  const visibleRows = (
    activeTab === "needs_action"
      ? needsActionLeads
      : activeTab === "unassigned"
      ? unassignedLeads
      : recentLeads
  ).slice(0, 6);

  const actionLabel = (lead: RecentActivity) => {
    if (lead.price_match_status === "pending") return { text: "Deal Desk", href: `/admin/leads/${lead.id}/deal`, primary: true };
    if (["won", "booked", "advance_paid"].includes((lead.status || "").toLowerCase())) {
      return { text: "Dispatch", href: "/admin/dispatch", primary: true };
    }
    if (!lead.assigned_to_salesperson_name) return { text: "Assign", href: `/admin/leads/${lead.id}`, primary: false };
    return { text: "Open", href: `/admin/leads/${lead.id}`, primary: false };
  };

  return (
    <div className="space-y-4">
      {/* ── Priority Lead & Booking Triage Card ── */}
      <section className="rounded-xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm sm:text-[15px] font-bold text-[var(--text)] leading-snug">
              Priority Lead &amp; Booking Triage
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              High-intent quotes awaiting Deal Desk, assignment, or dispatch.
            </p>
          </div>
          <Link
            href="/admin/leads"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
          >
            <span>View All Pipeline</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Tab Strip */}
        <div className="px-4 py-2 border-b border-[var(--border)] bg-[var(--bg)]/60 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: "needs_action" as const, label: `Needs Action (${needsActionLeads.length})` },
            { id: "recent" as const, label: `Recent Leads (${recentLeads.length})` },
            { id: "unassigned" as const, label: `Unassigned (${unassignedLeads.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--border2)] shadow-xs"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {visibleRows.length === 0 ? (
          <div className="py-10 px-4 text-center text-[var(--muted)]">
            <Inbox className="w-7 h-7 mx-auto mb-2 opacity-35" />
            <p className="text-xs font-semibold">No leads in this queue right now.</p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface2)]/40 text-[11px] font-semibold text-[var(--muted)]">
                    <th className="py-2.5 px-4">Customer / Location</th>
                    <th className="py-2.5 px-3">Hardware / Tech</th>
                    <th className="py-2.5 px-3 text-right">Total (Incl. GST)</th>
                    <th className="py-2.5 px-3">Stage</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] text-xs">
                  {visibleRows.map((lead) => {
                    const act = actionLabel(lead);
                    return (
                      <tr key={lead.id} className="hover:bg-[var(--surface2)]/40 transition-colors">
                        <td className="py-3 px-4 min-w-[180px]">
                          <Link href={`/admin/leads/${lead.id}`} className="font-semibold text-[var(--text)] hover:text-blue-600 block truncate max-w-[210px]">
                            {lead.customer_name}
                          </Link>
                          <div className="text-[11px] text-[var(--muted)] font-mono mt-0.5 truncate">
                            {[lead.city, lead.pincode].filter(Boolean).join(" · ") || (lead.mobile_number || "Direct Inquiry")}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[var(--text)] max-w-[190px]">
                          <span className="truncate block font-medium">
                            {lead.package_title || "CCTV Setup Inquiry"}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-[var(--text)] whitespace-nowrap">
                          {lead.total_payable && lead.total_payable > 0
                            ? `₹${Math.round(lead.total_payable).toLocaleString("en-IN")}`
                            : "—"}
                        </td>
                        <td className="py-3 px-3">
                          <LeadStatusBadge lead={lead} />
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <Link
                            href={act.href}
                            className={`inline-flex items-center justify-center px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              act.primary
                                ? "bg-blue-600 hover:bg-blue-700 text-white"
                                : "border border-[var(--border2)] bg-[var(--surface)] hover:bg-[var(--surface2)] text-[var(--text)]"
                            }`}
                          >
                            {act.text}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Stack (< md) */}
            <div className="md:hidden divide-y divide-[var(--border)]">
              {visibleRows.map((lead) => {
                const act = actionLabel(lead);
                return (
                  <div key={lead.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--text)] truncate">{lead.customer_name}</p>
                        <p className="text-[11px] text-[var(--muted)] font-mono truncate">
                          {[lead.package_title || "CCTV Setup", lead.pincode].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <LeadStatusBadge lead={lead} />
                    </div>

                    <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--surface2)]/60 border border-[var(--border)] text-xs">
                      <span className="text-[var(--muted)]">Value (Incl. 18% GST)</span>
                      <span className="font-mono font-bold tabular-nums text-[var(--text)]">
                        {lead.total_payable && lead.total_payable > 0
                          ? `₹${Math.round(lead.total_payable).toLocaleString("en-IN")}`
                          : "—"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {lead.mobile_number ? (
                        <a
                          href={`tel:${lead.mobile_number}`}
                          className="min-h-[42px] rounded-lg border border-[var(--border2)] bg-[var(--surface)] text-[var(--text)] text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Phone className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Call</span>
                        </a>
                      ) : (
                        <Link
                          href={`/admin/leads/${lead.id}`}
                          className="min-h-[42px] rounded-lg border border-[var(--border2)] bg-[var(--surface)] text-[var(--text)] text-xs font-semibold flex items-center justify-center"
                        >
                          Details
                        </Link>
                      )}
                      <Link
                        href={act.href}
                        className="min-h-[42px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <span>{act.text}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* ── 7-Day Pipeline vs Won Bookings Bar Chart ── */}
      <section className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <span>7-Day Pipeline vs Won Bookings</span>
            </h2>
            <p className="text-[11px] text-[var(--muted)] mt-0.5">
              Daily quotes captured compared to confirmed token bookings
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-medium text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" /> Pipeline Leads
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" /> Won Bookings
            </span>
          </div>
        </div>
        <div className="h-[190px] w-full min-w-0">
          <ResponsiveContainer width="100%" height={190} minWidth={0}>
            <BarChart data={trend} margin={{ top: 6, right: 6, left: -24, bottom: 0 }} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} />
              <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: "var(--surface2)", opacity: 0.5 }} />
              <Bar dataKey="total" name={t("adm_dash_total_leads", "Pipeline")} fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Bar dataKey="won" name={t("adm_dash_won_deals", "Won")} fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
