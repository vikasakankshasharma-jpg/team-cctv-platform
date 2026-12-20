"use client";

import { useSearchParams } from "next/navigation";
import { Users, BadgePercent, ArrowLeftRight } from "lucide-react";
import { HubTabs } from "@/components/admin/navigation/HubTabs";
import PriceMatchHubClient from "@/app/(admin)/admin/price-match/PriceMatchHubClient";

interface LeadsHubClientProps {
  pipelineContent: React.ReactNode;
  handoffsContent: React.ReactNode;
  leadsCount: number;
  handoffsCount: number;
  defaultTab?: string;
}

export function LeadsHubClient({
  pipelineContent,
  handoffsContent,
  leadsCount,
  handoffsCount,
  defaultTab = "pipeline",
}: LeadsHubClientProps) {
  const searchParams = useSearchParams();
  const activeTab = searchParams?.get("tab") || defaultTab;

  return (
    <div>
      <HubTabs
        activeTab={activeTab}
        tabs={[
          { id: "pipeline", label: "Pipeline & Deals", icon: Users, badge: leadsCount },
          { id: "handoffs", label: "Channel Handoffs & Sync", icon: ArrowLeftRight, badge: handoffsCount },
          { id: "price-match", label: "Price Match Queue", icon: BadgePercent },
        ]}
      />

      {activeTab === "price-match" ? (
        <PriceMatchHubClient />
      ) : activeTab === "handoffs" ? (
        handoffsContent
      ) : (
        pipelineContent
      )}
    </div>
  );
}
