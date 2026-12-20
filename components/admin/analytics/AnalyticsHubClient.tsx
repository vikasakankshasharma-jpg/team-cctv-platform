"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  TrendingUp,
  IndianRupee,
  Filter,
  Package,
  FileBox,
  ArrowUpRight,
} from "lucide-react";
import { HubTabs } from "@/components/admin/navigation/HubTabs";
import { AnalyticsClient } from "@/components/admin/AnalyticsClient";
import { ProfitabilityAnalyticsClient } from "@/components/admin/ProfitabilityAnalyticsClient";
import { FunnelAnalyticsClient } from "@/components/admin/FunnelAnalyticsClient";
import { TourPerformanceWidget } from "@/components/admin/analytics/TourPerformanceWidget";
import { AnalyticsInsightsTab } from "@/components/admin/analytics/AnalyticsInsightsTab";

const EXECUTIVE_REPORT_LINKS = [
  { href: "/admin/reports", title: "Reports & Transaction Exports", desc: "Lead export, revenue ledger, and promoter summaries" },
  { href: "/reports/executive", title: "Executive Live Scorecard", desc: "High-level KPI snapshot across branches" },
  { href: "/reports/profitability", title: "Margin & Cost Report", desc: "Reverse-GST & overhead pocket profit breakdown" },
  { href: "/reports/sales", title: "Sales Velocity Report", desc: "Conversion rates, pipeline aging, and rep totals" },
  { href: "/reports/finance", title: "Finance & Tax Report", desc: "Collections, GST payable, and receivables" },
  { href: "/reports/inventory", title: "Inventory Valuation Report", desc: "Stock value, aging SKUs, and reorder risks" },
  { href: "/reports/service", title: "Service & AMC Report", desc: "Ticket SLA performance and AMC renewals" },
];

export function AnalyticsHubClient({ defaultTab = "overview" }: { defaultTab?: string }) {
  const searchParams = useSearchParams();
  const activeTab = searchParams?.get("tab") || defaultTab;

  return (
    <div>
      <HubTabs
        activeTab={activeTab}
        tabs={[
          { id: "overview", label: "Overview & Trends", icon: TrendingUp },
          { id: "profitability", label: "Profitability", icon: IndianRupee },
          { id: "funnel", label: "Funnel & Tour", icon: Filter },
          { id: "insights", label: "Demand & Rejections", icon: Package },
          { id: "reports", label: "Reports & Exports", icon: FileBox },
        ]}
      />

      {activeTab === "profitability" ? (
        <ProfitabilityAnalyticsClient />
      ) : activeTab === "funnel" ? (
        <div className="space-y-6">
          <FunnelAnalyticsClient />
          <div className="pt-4 border-t border-[var(--border)]">
            <TourPerformanceWidget />
          </div>
        </div>
      ) : activeTab === "insights" ? (
        <AnalyticsInsightsTab />
      ) : activeTab === "reports" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {EXECUTIVE_REPORT_LINKS.map((r) => (
            <Link
              key={r.href}
              href={r.href}
              className="group rounded-xl border border-[var(--border)] hover:border-[#0057D9]/40 bg-[var(--surface)] p-4 transition-colors flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm font-bold text-[var(--text)] group-hover:text-[#0057D9] dark:group-hover:text-blue-400">
                  {r.title}
                </div>
                <ArrowUpRight className="w-4 h-4 text-[var(--muted)] group-hover:text-[#0057D9] shrink-0" />
              </div>
              <p className="text-xs text-[var(--muted)] leading-relaxed">{r.desc}</p>
            </Link>
          ))}
        </div>
      ) : (
        <AnalyticsClient />
      )}
    </div>
  );
}
