"use client";

import { ShieldCheck, Users, Navigation } from "lucide-react";
import { RouteTabs, type RouteTabItem } from "@/components/admin/navigation/RouteTabs";

const TEAM_TABS: RouteTabItem[] = [
  { href: "/admin/installers", label: "Technicians & Applications", icon: ShieldCheck },
  { href: "/admin/salespersons", label: "Salespersons & Territories", icon: Users },
  { href: "/admin/beat-plans", label: "Beat Plans & Routes", icon: Navigation },
];

export function TeamHubTabs() {
  return <RouteTabs tabs={TEAM_TABS} ariaLabel="Field Team & Sales sections" />;
}
