"use client";

import { Megaphone, Sparkles, QrCode } from "lucide-react";
import { RouteTabs, type RouteTabItem } from "@/components/admin/navigation/RouteTabs";

const MARKETING_TABS: RouteTabItem[] = [
  { href: "/admin/marketing", label: "Partner Collaterals", icon: Megaphone, exact: true },
  { href: "/admin/campaigns", label: "Follow-Up Campaigns", icon: Sparkles },
  { href: "/admin/marketing-qr", label: "QR Codes & Attribution", icon: QrCode },
];

export function MarketingHubTabs() {
  return <RouteTabs tabs={MARKETING_TABS} ariaLabel="Growth & Marketing sections" />;
}
