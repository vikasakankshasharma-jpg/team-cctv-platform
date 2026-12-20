"use client";

import {
  Package,
  FileSpreadsheet,
  HeartPulse,
  Sparkles,
  FileEdit,
  Cpu,
  Upload,
} from "lucide-react";
import { RouteTabs, type RouteTabItem } from "@/components/admin/navigation/RouteTabs";

const CATALOG_TABS: RouteTabItem[] = [
  { href: "/admin/products", label: "Products", icon: Package, exact: true },
  { href: "/admin/vendor-import", label: "Vendor Import", icon: Upload },
  { href: "/admin/products/health", label: "Health & Repair", icon: HeartPulse },
  { href: "/admin/products/bulk", label: "Bulk CSV", icon: FileSpreadsheet },
  { href: "/admin/products/enrich", label: "Auto Enrich", icon: Sparkles },
  { href: "/admin/products/manual-enrich", label: "Manual Enrich", icon: FileEdit },
  { href: "/admin/spec-optimizer", label: "Spec Optimizer", icon: Cpu },
];

/**
 * Shared underline navigation strip across Catalog Hub sub-pages.
 */
export function CatalogHubTabs() {
  return <RouteTabs tabs={CATALOG_TABS} ariaLabel="Catalog Hub sections" className="mb-4" />;
}
