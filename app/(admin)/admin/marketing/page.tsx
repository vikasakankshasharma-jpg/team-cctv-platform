import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth-server";
import { MarketingClient } from "@/components/admin/MarketingClient";
import { MarketingHubTabs } from "@/components/admin/marketing/MarketingHubTabs";

export const metadata: Metadata = {
  title: "Growth & Marketing Hub | Admin",
  description: "Manage partner collaterals, follow-up campaigns, and offline QR attribution.",
};

export const dynamic = "force-dynamic";

export default async function MarketingPage() {
  await requireAdmin();
  return (
    <div className="space-y-4">
      <MarketingHubTabs />
      <MarketingClient />
    </div>
  );
}
