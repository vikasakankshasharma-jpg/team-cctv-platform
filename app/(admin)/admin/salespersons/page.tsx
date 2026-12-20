import { requireAdmin } from "@/lib/auth-server";
import SalespersonsClient from "./SalespersonsClient";
import { TeamHubTabs } from "@/components/admin/team/TeamHubTabs";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sales Team & Territories | Admin",
  description: "Manage geographic lead assignments and sales staff credentials.",
};

export default async function SalespersonsPage() {
  await requireAdmin();

  return (
    <div className="space-y-4">
      <TeamHubTabs />
      <SalespersonsClient />
    </div>
  );
}
