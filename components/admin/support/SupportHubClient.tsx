"use client";

import { useSearchParams } from "next/navigation";
import { LifeBuoy, ShieldCheck, FileCheck2 } from "lucide-react";
import { HubTabs } from "@/components/admin/navigation/HubTabs";
import { SupportTicketsClient } from "@/components/admin/support/SupportTicketsClient";
import { WarrantyMatrixTab } from "@/components/admin/support/WarrantyMatrixTab";
import { AdminAmcClient } from "@/components/admin/AdminAmcClient";

interface SupportHubClientProps {
  initialTickets: any[];
  availableInstallers: { id: string; name: string; phone: string }[];
  defaultTab?: string;
}

export function SupportHubClient({
  initialTickets,
  availableInstallers,
  defaultTab = "tickets",
}: SupportHubClientProps) {
  const searchParams = useSearchParams();
  const activeTab = searchParams?.get("tab") || defaultTab;

  return (
    <div>
      <HubTabs
        activeTab={activeTab}
        tabs={[
          { id: "tickets", label: "Support Tickets", icon: LifeBuoy, badge: initialTickets.length },
          { id: "warranty", label: "Warranty & RMA Matrix", icon: ShieldCheck },
          { id: "amc", label: "AMC Contracts & Plans", icon: FileCheck2 },
        ]}
      />

      {activeTab === "warranty" ? (
        <WarrantyMatrixTab />
      ) : activeTab === "amc" ? (
        <AdminAmcClient />
      ) : (
        <SupportTicketsClient
          initialTickets={initialTickets}
          availableInstallers={availableInstallers}
        />
      )}
    </div>
  );
}
