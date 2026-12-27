import {
  LayoutDashboard,
  Users,
  Truck,
  MessageCircle,
  ShieldCheck,
  Package,
  IndianRupee,
  Sparkles,
  Database,
  Navigation,
  BadgeDollarSign,
  Building2,
  Megaphone,
  TrendingUp,
  Clock,
  Settings,
  UserCog,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type AdminBadgeKey =
  | "sales"
  | "dispatch"
  | "support"
  | "inventory"
  | "finance"
  | "team";

export interface AdminNavItem {
  id: string;
  nameKey: string;
  defaultName: string;
  href: string;
  icon: LucideIcon;
  badgeKey?: AdminBadgeKey;
  /** Roles allowed to see this hub. If omitted, visible to all internal admin roles. */
  roles?: string[];
  /** Optional granular permission check (group.key). Super admin / admin always pass. */
  permission?: [string, string];
  /** Route prefixes that should highlight this hub as active in Sidebar. */
  matchPrefixes?: string[];
}

export interface AdminNavGroup {
  id: string;
  labelKey: string;
  defaultLabel: string;
  items: AdminNavItem[];
}

/**
 * 18 Unified Admin Hubs across 4 Collapsible Pillars (Quiet Hardware Precision).
 * Replaces 38 flat links & 72 scattered pages with clean lifecycle hubs + URL-synced tabs.
 */
export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    id: "daily_ops",
    labelKey: "adm_nav_grp_daily_ops",
    defaultLabel: "Daily Ops",
    items: [
      {
        id: "overview",
        nameKey: "adm_nav_dashboard",
        defaultName: "Executive Overview",
        href: "/admin",
        icon: LayoutDashboard,
      },
      {
        id: "leads",
        nameKey: "adm_nav_leads",
        defaultName: "Customer Journeys",
        href: "/admin/leads",
        icon: Users,
        badgeKey: "sales",
        roles: ["super_admin", "admin", "sales_manager", "sales_staff", "dispatch_coordinator"],
        permission: ["crm_sales", "view_all_leads"],
        matchPrefixes: ["/admin/leads", "/admin/price-match"],
      },
      {
        id: "whatsapp",
        nameKey: "adm_nav_whatsapp",
        defaultName: "Omnichannel Inbox",
        href: "/admin/whatsapp",
        icon: MessageCircle,
        roles: ["super_admin", "admin", "sales_manager", "sales_staff", "dispatch_coordinator"],
      },
      {
        id: "dispatch",
        nameKey: "adm_nav_dispatch",
        defaultName: "Site Visits & Dispatch",
        href: "/admin/dispatch",
        icon: Truck,
        badgeKey: "dispatch",
        roles: ["super_admin", "admin", "dispatch_coordinator", "sales_manager"],
        permission: ["operations", "manage_dispatch"],
        matchPrefixes: ["/admin/dispatch", "/admin/bookings", "/admin/surveys"],
      },
      {
        id: "support",
        nameKey: "adm_nav_support",
        defaultName: "Support, Warranty & AMC",
        href: "/admin/support",
        icon: ShieldCheck,
        badgeKey: "support",
        roles: ["super_admin", "admin", "dispatch_coordinator", "sales_manager"],
        matchPrefixes: ["/admin/support", "/admin/amc"],
      },
    ],
  },
  {
    id: "catalog_pricing",
    labelKey: "adm_nav_grp_catalog_pricing",
    defaultLabel: "Quotation Tools",
    items: [
      {
        id: "wizard",
        nameKey: "adm_nav_wizard",
        defaultName: "Web Wizard Builder",
        href: "/admin/wizard",
        icon: Sparkles,
        roles: ["super_admin", "admin"],
        permission: ["catalog", "edit_catalog"],
      },
      {
        id: "wa_flows",
        nameKey: "adm_nav_wa_flows",
        defaultName: "WhatsApp Bot & Flows",
        href: "/admin/wizard?tab=whatsapp-bot",
        icon: MessageCircle,
        roles: ["super_admin", "admin"],
        permission: ["catalog", "edit_catalog"],
      },
      {
        id: "products",
        nameKey: "adm_nav_products",
        defaultName: "Catalog Hub",
        href: "/admin/products",
        icon: Package,
        roles: ["super_admin", "admin", "inventory_admin"],
        permission: ["catalog", "edit_catalog"],
        matchPrefixes: ["/admin/products", "/admin/vendor-import", "/admin/spec-optimizer"],
      },
      {
        id: "pricing",
        nameKey: "adm_nav_pricing",
        defaultName: "Pricing & Rules Studio",
        href: "/admin/pricing",
        icon: IndianRupee,
        roles: ["super_admin", "admin", "sales_manager"],
        permission: ["catalog", "manage_compatibility"],
        matchPrefixes: [
          "/admin/pricing",
          "/admin/addons",
          "/admin/rules",
          "/admin/compatibility",
          "/admin/card-layouts",
        ],
      },
      {
        id: "inventory",
        nameKey: "adm_nav_inventory",
        defaultName: "Stock & Procurement",
        href: "/admin/inventory",
        icon: Database,
        badgeKey: "inventory",
        roles: ["super_admin", "admin", "inventory_admin", "dispatch_coordinator"],
        permission: ["operations", "manage_hubs"],
        matchPrefixes: ["/admin/inventory", "/admin/logistics"],
      },
    ],
  },
  {
    id: "field_partners",
    labelKey: "adm_nav_grp_field_partners",
    defaultLabel: "Field & Growth",
    items: [
      {
        id: "team",
        nameKey: "adm_nav_team",
        defaultName: "Field Team & Sales",
        href: "/admin/team",
        icon: Navigation,
        badgeKey: "team",
        roles: ["super_admin", "admin", "dispatch_coordinator", "sales_manager"],
        matchPrefixes: ["/admin/team", "/admin/installers", "/admin/salespersons", "/admin/beat-plans"],
      },
      {
        id: "promoters",
        nameKey: "adm_nav_promoters",
        defaultName: "Partner Network",
        href: "/admin/promoters",
        icon: BadgeDollarSign,
        roles: ["super_admin", "admin", "sales_manager", "internal_accountant"],
        matchPrefixes: ["/admin/promoters"],
      },
      {
        id: "territories",
        nameKey: "adm_nav_territories",
        defaultName: "Territories & Hubs",
        href: "/admin/territories",
        icon: Building2,
        roles: ["super_admin", "admin", "dispatch_coordinator", "inventory_admin"],
        permission: ["operations", "manage_hubs"],
        matchPrefixes: ["/admin/territories", "/admin/hubs", "/admin/expansion"],
      },
      {
        id: "marketing",
        nameKey: "adm_nav_marketing",
        defaultName: "Growth & Marketing",
        href: "/admin/marketing",
        icon: Megaphone,
        roles: ["super_admin", "admin", "sales_manager"],
        matchPrefixes: ["/admin/marketing", "/admin/campaigns", "/admin/marketing-qr"],
      },
    ],
  },
  {
    id: "finance_system",
    labelKey: "adm_nav_grp_finance_system",
    defaultLabel: "Finance & System",
    items: [
      {
        id: "finance",
        nameKey: "adm_nav_finance",
        defaultName: "Finance & Payouts",
        href: "/admin/finance",
        icon: Wallet,
        badgeKey: "finance",
        roles: ["super_admin", "admin", "internal_accountant", "external_ca"],
        permission: ["financial", "view_financials"],
        matchPrefixes: [
          "/admin/finance",
          "/admin/commission",
          "/admin/operations/settlements",
        ],
      },
      {
        id: "analytics",
        nameKey: "adm_nav_analytics",
        defaultName: "Analytics & Reports",
        href: "/admin/analytics",
        icon: TrendingUp,
        roles: ["super_admin", "admin", "sales_manager", "internal_accountant", "external_ca"],
        permission: ["financial", "view_financials"],
        matchPrefixes: ["/admin/analytics", "/admin/reports", "/reports"],
      },
      {
        id: "staff",
        nameKey: "adm_nav_staff",
        defaultName: "Staff, RBAC & Audit",
        href: "/admin/staff",
        icon: UserCog,
        roles: ["super_admin", "admin"],
        permission: ["system", "manage_staff"],
        matchPrefixes: ["/admin/staff"],
      },
      {
        id: "automation",
        nameKey: "adm_nav_automation",
        defaultName: "Automation & Jobs",
        href: "/admin/automation",
        icon: Clock,
        roles: ["super_admin", "admin"],
        permission: ["system", "manage_settings"],
      },
      {
        id: "settings",
        nameKey: "adm_nav_settings",
        defaultName: "Global Settings",
        href: "/admin/settings",
        icon: Settings,
        roles: ["super_admin", "admin"],
        permission: ["system", "manage_settings"],
      },
    ],
  },
];

export const ALL_ADMIN_NAV_ITEMS: AdminNavItem[] = ADMIN_NAV_GROUPS.flatMap((g) => g.items);

export function canAccessAdminNavItem(
  item: AdminNavItem,
  role?: string | null,
  permissions?: Record<string, Record<string, boolean>> | null
): boolean {
  const r = String(role || "super_admin").toLowerCase().trim();
  if (r === "super_admin" || r === "admin") return true;

  // Check explicit role whitelist
  if (item.roles && item.roles.includes(r)) return true;

  // Check granular permission fallback if attached
  if (item.permission && permissions) {
    const [group, key] = item.permission;
    if (permissions?.[group]?.[key] === true) return true;
  }

  // If no restriction is defined, allow
  if (!item.roles && !item.permission) return true;

  return false;
}

export function getFilteredAdminNavGroups(
  role?: string | null,
  permissions?: Record<string, Record<string, boolean>> | null
): AdminNavGroup[] {
  return ADMIN_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessAdminNavItem(item, role, permissions)),
  })).filter((group) => group.items.length > 0);
}

export function isAdminNavHrefActive(pathname: string, item: AdminNavItem): boolean {
  if (pathname === item.href) return true;
  if (item.href === "/admin") return pathname === "/admin/dashboard";
  if (item.matchPrefixes && item.matchPrefixes.length > 0) {
    return item.matchPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + "/")
    );
  }
  return pathname.startsWith(item.href + "/");
}

export const ADMIN_MOBILE_PRIMARY_IDS = ["overview", "leads", "dispatch", "whatsapp"];

export const MAX_ADMIN_SIDEBAR_PINS = 5;

export const DEFAULT_ADMIN_SIDEBAR_PINS_BY_ROLE: Record<string, string[]> = {
  super_admin: ["overview", "leads", "whatsapp"],
  admin: ["overview", "leads", "whatsapp"],
  sales_manager: ["overview", "leads", "whatsapp"],
  sales_staff: ["overview", "leads", "whatsapp"],
  dispatch_coordinator: ["overview", "dispatch", "team"],
  inventory_admin: ["overview", "products", "inventory"],
  internal_accountant: ["overview", "finance", "analytics"],
  external_ca: ["overview", "finance", "analytics"],
};

export function sanitizeAdminSidebarPins(raw: unknown, allowedIds: Set<string>): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const id = entry.trim();
    if (!id || seen.has(id) || !allowedIds.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_ADMIN_SIDEBAR_PINS) break;
  }
  return out;
}

export function getDefaultAdminSidebarPins(
  role?: string | null,
  allowedItems: AdminNavItem[] = ALL_ADMIN_NAV_ITEMS
): string[] {
  const allowedIds = new Set(allowedItems.map((i) => i.id));
  const r = String(role || "super_admin").toLowerCase().trim();
  const preferred = DEFAULT_ADMIN_SIDEBAR_PINS_BY_ROLE[r] || DEFAULT_ADMIN_SIDEBAR_PINS_BY_ROLE.admin;
  const filtered = sanitizeAdminSidebarPins(preferred, allowedIds);
  if (filtered.length > 0) return filtered;
  return allowedItems.slice(0, 3).map((i) => i.id);
}

export const ADMIN_ROUTE_TITLE_MAP: Record<string, [string, string]> = {
  "/admin": ["adm_hdr_dashboard", "Executive Overview"],
  "/admin/leads": ["adm_nav_leads", "Customer Journeys"],
  "/admin/price-match": ["adm_nav_price_match", "Price Match Hub"],
  "/admin/dispatch": ["adm_nav_dispatch", "Site Visits & Dispatch"],
  "/admin/bookings": ["adm_nav_bookings", "Site Visits & Surveys"],
  "/admin/surveys": ["adm_nav_bookings", "Site Visits & Surveys"],
  "/admin/whatsapp": ["adm_nav_whatsapp", "Omnichannel Inbox"],
  "/admin/support": ["adm_nav_support", "Support, Warranty & AMC"],
  "/admin/amc": ["adm_nav_support", "Support, Warranty & AMC"],
  "/admin/products": ["adm_nav_products", "Catalog Hub"],
  "/admin/products/health": ["adm_nav_catalog_health", "Catalog Quality Health"],
  "/admin/products/bulk": ["adm_hdr_seg_bulk", "Bulk Operations"],
  "/admin/products/enrich": ["adm_hdr_seg_enrich", "Product Enrichment"],
  "/admin/products/manual-enrich": ["adm_hdr_seg_manual_enrich", "Manual Enrichment"],
  "/admin/spec-optimizer": ["adm_nav_spec_optimizer", "Spec Optimizer"],
  "/admin/vendor-import": ["adm_nav_vendor_import", "Vendor Price Import"],
  "/admin/pricing": ["adm_nav_pricing", "Pricing & Rules Studio"],
  "/admin/pricing/matrices": ["adm_nav_matrices", "Quotation Matrices"],
  "/admin/pricing/geo-rules": ["adm_nav_geo_rules", "Geo-Surge & Pincodes"],
  "/admin/pricing/logs": ["adm_hdr_seg_logs", "Price Change Log"],
  "/admin/addons": ["adm_nav_addons", "Add-ons & Options"],
  "/admin/rules": ["adm_nav_rules", "Smart Rules"],
  "/admin/compatibility": ["adm_nav_compatibility", "Compatibility Matrix"],
  "/admin/card-layouts": ["adm_hdr_seg_card_layouts", "Card Layouts"],
  "/admin/inventory": ["adm_nav_inventory", "Stock & Procurement"],
  "/admin/logistics": ["adm_nav_inventory", "Stock & Procurement"],
  "/admin/wizard": ["adm_nav_wizard", "Quotation Tooling Studio"],
  "/admin/team": ["adm_nav_team", "Field Team & Sales"],
  "/admin/installers": ["adm_nav_team", "Field Team & Sales"],
  "/admin/salespersons": ["adm_nav_team", "Field Team & Sales"],
  "/admin/beat-plans": ["adm_nav_team", "Field Team & Sales"],
  "/admin/promoters": ["adm_nav_promoters", "Partner Network"],
  "/admin/territories": ["adm_nav_territories", "Territories & Hubs"],
  "/admin/hubs": ["adm_nav_territories", "Territories & Hubs"],
  "/admin/expansion": ["adm_nav_territories", "Territories & Hubs"],
  "/admin/marketing": ["adm_nav_marketing", "Growth & Marketing"],
  "/admin/campaigns": ["adm_nav_marketing", "Growth & Marketing"],
  "/admin/marketing-qr": ["adm_nav_marketing", "Growth & Marketing"],
  "/admin/finance": ["adm_nav_finance", "Finance & Payouts"],
  "/admin/finance/billing": ["adm_nav_finance", "Finance & Payouts"],
  "/admin/finance/exports": ["adm_nav_finance", "Finance & Payouts"],
  "/admin/commission": ["adm_nav_finance", "Finance & Payouts"],
  "/admin/operations/settlements": ["adm_nav_finance", "Finance & Payouts"],
  "/admin/analytics": ["adm_nav_analytics", "Analytics & Reports"],
  "/admin/analytics/funnel": ["adm_nav_analytics", "Analytics & Reports"],
  "/admin/analytics/profitability": ["adm_nav_analytics", "Analytics & Reports"],
  "/admin/reports": ["adm_nav_analytics", "Analytics & Reports"],
  "/admin/reports/logs": ["adm_nav_staff", "Staff, RBAC & Audit"],
  "/admin/staff": ["adm_nav_staff", "Staff, RBAC & Audit"],
  "/admin/automation": ["adm_nav_automation", "Automation & Jobs"],
  "/admin/settings": ["adm_nav_settings", "Global Settings"],
};
