"use client";

import { useSearchParams } from "next/navigation";
import { Users, BadgePercent } from "lucide-react";
import { HubTabs } from "@/components/admin/navigation/HubTabs";
import PriceMatchHubClient from "@/app/(admin)/admin/price-match/PriceMatchHubClient";

interface LeadsHubClientProps {
  pipelineContent: React.ReactNode;
  leadsCount: number;
  defaultTab?: string;
}

export function LeadsHubClient({
  pipelineContent,
  leadsCount,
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
          { id: "price-match", label: "Price Match Queue", icon: BadgePercent },
        ]}
      />

      {activeTab === "price-match" ? <PriceMatchHubClient /> : pipelineContent}
    </div>
  );
}
