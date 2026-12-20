"use client";

import {
  IndianRupee,
  Grid3x3,
  MapPin,
  Zap,
  Workflow,
  Link2,
  LayoutGrid,
  History,
} from "lucide-react";
import { RouteTabs, type RouteTabItem } from "@/components/admin/navigation/RouteTabs";

const PRICING_TABS: RouteTabItem[] = [
  { href: "/admin/pricing", label: "Live Rules", icon: IndianRupee, exact: true },
  { href: "/admin/pricing/matrices", label: "Matrices", icon: Grid3x3 },
  { href: "/admin/pricing/geo-rules", label: "Geo-Surge", icon: MapPin },
  { href: "/admin/addons", label: "Add-ons", icon: Zap },
  { href: "/admin/rules", label: "Smart Rules", icon: Workflow },
  { href: "/admin/compatibility", label: "Compatibility", icon: Link2 },
  { href: "/admin/card-layouts", label: "Card Layouts", icon: LayoutGrid },
  { href: "/admin/pricing/logs", label: "Price Log", icon: History },
];

export function PricingStudioTabs() {
  return <RouteTabs tabs={PRICING_TABS} ariaLabel="Pricing & Rules Studio sections" />;
}
