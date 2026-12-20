"use client";

import { Building2, MapPin } from "lucide-react";
import { RouteTabs, type RouteTabItem } from "@/components/admin/navigation/RouteTabs";

const TERRITORY_TABS: RouteTabItem[] = [
  { href: "/admin/hubs", label: "City Hubs", icon: Building2 },
  { href: "/admin/expansion", label: "Regional Expansion & Waitlist", icon: MapPin },
];

export function TerritoriesHubTabs() {
  return <RouteTabs tabs={TERRITORY_TABS} ariaLabel="Territories & Hubs sections" />;
}
