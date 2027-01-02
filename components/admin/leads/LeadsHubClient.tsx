"use client";

import { useSearchParams } from "next/navigation";
import { Users, BadgePercent, ArrowLeftRight, Building2 } from "lucide-react";
import { HubTabs } from "@/components/admin/navigation/HubTabs";
import PriceMatchHubClient from "@/app/(admin)/admin/price-match/PriceMatchHubClient";
import { IndustrialLeadsTab } from "@/components/admin/leads/IndustrialLeadsTab";

interface LeadsHubClientProps {
  pipelineContent: React.ReactNode;
  handoffsContent: React.ReactNode;
  leadsCount: number;
  handoffsCount: number;
  industrialLeadsCount?: number;
  priceMatchCount?: number;
  defaultTab?: string;
}

export function LeadsHubClient({
  pipelineContent,
  handoffsContent,
  leadsCount,
  handoffsCount,
  industrialLeadsCount = 0,
  priceMatchCount = 0,
  defaultTab = "pipeline",
}: LeadsHubClientProps) {
  const searchParams = useSearchParams();
  const activeTab = searchParams?.get("tab") || defaultTab;

  return (
    <div>
      <HubTabs
        className="mb-3"
        activeTab={activeTab}
        tabs={[
          { id: "pipeline", label: "Pipeline & Deals", icon: Users, badge: leadsCount },
          { id: "industrial", label: "Industrial / B2B", icon: Building2, badge: industrialLeadsCount || undefined },
          { id: "handoffs", label: "Channel Handoffs & Sync", icon: ArrowLeftRight, badge: handoffsCount },
          { id: "price-match", label: "Price Match Queue", icon: BadgePercent, badge: priceMatchCount || undefined },
        ]}
      />

      {activeTab === "price-match" ? (
        <PriceMatchHubClient />
      ) : activeTab === "industrial" ? (
        <IndustrialLeadsTab />
      ) : activeTab === "handoffs" ? (
        handoffsContent
      ) : (
        pipelineContent
      )}
    </div>
  );
}
