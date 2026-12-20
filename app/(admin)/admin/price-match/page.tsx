import { Metadata } from "next";
import { PageHeader } from "@/components/admin/PageHeader";
import { BadgePercent } from "lucide-react";
import PriceMatchHubClient from "./PriceMatchHubClient";

export const metadata: Metadata = {
  title: "Price Matching Hub | TEAM Admin",
  description: "Review and approve competitor price match requests from the sales team.",
};

export default function PriceMatchHubPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        icon={BadgePercent}
        title="Price Matching Hub"
        description="Review competitor quotations, verify 18% GST parity, and approve counter-offers."
      />

      <PriceMatchHubClient />
    </div>
  );
}
