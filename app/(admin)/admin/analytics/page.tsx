import { Suspense } from "react";
import { TrendingUp } from "lucide-react";
import { requireAdmin } from "@/lib/auth-server";
import { PageHeader } from "@/components/admin/PageHeader";
import { AnalyticsHubClient } from "@/components/admin/analytics/AnalyticsHubClient";

export const metadata = {
  title: "Analytics & Reports Hub | TEAM CCTV",
  description: "Unified business intelligence, profitability waterfalls, funnel telemetry, product demand, and executive reports.",
};

export const dynamic = "force-dynamic";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  await requireAdmin();
  const sp = searchParams ? await searchParams : {};

  return (
    <div className="space-y-4">
      <PageHeader
        icon={TrendingUp}
        title="Analytics & Reports"
        description="Unified business intelligence, true net pocket profitability, conversion funnels, demand insights, and exports."
      />

      <Suspense fallback={null}>
        <AnalyticsHubClient defaultTab={sp.tab || "overview"} />
      </Suspense>
    </div>
  );
}
