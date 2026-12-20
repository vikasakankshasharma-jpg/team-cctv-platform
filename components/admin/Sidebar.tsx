"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { auth } from "@/lib/firebase-client";
import { toast } from "sonner";
import { useOmniSearchStore } from "@/store/omni-search";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { LanguageSwitcher } from "@/components/shared/LanguageSwitcher";
import { useTranslation } from "@/hooks/useTranslation";
import {
  LayoutDashboard, Users, Package, Settings, LogOut,
  FileBox, BadgeDollarSign, TrendingUp, Workflow, ShieldCheck,
  Calendar, IndianRupee, Zap, Link2, Megaphone,
  Grid3x3, PanelLeftClose, PanelLeftOpen, Database, Building2,
  HeartPulse, MapPin, Menu, X, Sparkles, Navigation,
  FileSpreadsheet, Filter, Search, CreditCard, Clock, MessageCircle,
  ChevronDown, Tag, Truck
} from "lucide-react";

// ─── 4-PILLAR COLLAPSIBLE NAVIGATION (STITCH QUIET HARDWARE PRECISION) ────────
const NAV_GROUPS = [
  {
    id: "daily_ops",
    labelKey: "adm_nav_grp_daily_ops",
    defaultLabel: "Daily Ops",
    items: [
      { nameKey: "adm_nav_dashboard", defaultName: "Executive Overview", href: "/admin", icon: LayoutDashboard },
      { nameKey: "adm_nav_leads", defaultName: "Leads Pipeline", href: "/admin/leads", icon: Users },
      { nameKey: "adm_nav_bookings", defaultName: "Site Visits & Surveys", href: "/admin/bookings", icon: Calendar },
      { nameKey: "adm_nav_dispatch", defaultName: "Dispatch & Live Jobs", href: "/admin/dispatch", icon: Truck },
      { nameKey: "adm_nav_whatsapp", defaultName: "WhatsApp Web", href: "/admin/whatsapp", icon: MessageCircle },
      { nameKey: "adm_nav_price_match", defaultName: "Price Match Hub", href: "/admin/price-match", icon: Tag },
      { nameKey: "adm_nav_support", defaultName: "Support & Warranty", href: "/admin/support", icon: ShieldCheck },
    ],
  },
  {
    id: "catalog_pricing",
    labelKey: "adm_nav_grp_catalog_pricing",
    defaultLabel: "Catalog & Pricing",
    items: [
      { nameKey: "adm_nav_products", defaultName: "Product Master", href: "/admin/products", icon: Package },
      { nameKey: "adm_nav_vendor_import", defaultName: "Vendor Price Import", href: "/admin/vendor-import", icon: FileSpreadsheet },
      { nameKey: "adm_nav_inventory", defaultName: "Warehouse Stock & POs", href: "/admin/inventory", icon: Database },
      { nameKey: "adm_nav_pricing", defaultName: "Live Pricing Engine", href: "/admin/pricing", icon: IndianRupee },
      { nameKey: "adm_nav_matrices", defaultName: "Quotation Matrices", href: "/admin/pricing/matrices", icon: Grid3x3 },
      { nameKey: "adm_nav_geo_rules", defaultName: "Geo-Surge & Pincodes", href: "/admin/pricing/geo-rules", icon: MapPin },
      { nameKey: "adm_nav_addons", defaultName: "Add-ons & Options", href: "/admin/addons", icon: Zap },
      { nameKey: "adm_nav_rules", defaultName: "Smart Rules", href: "/admin/rules", icon: Workflow },
      { nameKey: "adm_nav_compatibility", defaultName: "Compatibility Matrix", href: "/admin/compatibility", icon: Link2 },
      { nameKey: "adm_nav_catalog_health", defaultName: "Catalog Quality Health", href: "/admin/products/health", icon: HeartPulse },
      { nameKey: "adm_nav_wizard", defaultName: "Wizard Flow Builder", href: "/admin/wizard", icon: Sparkles },
    ],
  },
  {
    id: "field_partners",
    labelKey: "adm_nav_grp_field_partners",
    defaultLabel: "Field & Partners",
    items: [
      { nameKey: "adm_nav_installers", defaultName: "Technicians", href: "/admin/installers", icon: ShieldCheck },
      { nameKey: "adm_nav_salespersons", defaultName: "Sales Team", href: "/admin/salespersons", icon: Navigation },
      { nameKey: "adm_nav_promoters", defaultName: "Promoter Network", href: "/admin/promoters", icon: BadgeDollarSign },
      { nameKey: "adm_nav_hubs", defaultName: "City Hubs", href: "/admin/hubs", icon: Building2 },
      { nameKey: "adm_nav_beat_plans", defaultName: "Territory Beat Plans", href: "/admin/beat-plans", icon: Navigation },
      { nameKey: "adm_nav_logistics", defaultName: "Procurement & JIT", href: "/admin/logistics", icon: Truck },
      { nameKey: "adm_nav_amc", defaultName: "AMC Contracts", href: "/admin/amc", icon: ShieldCheck },
      { nameKey: "adm_nav_campaigns", defaultName: "Follow-Up Campaigns", href: "/admin/campaigns", icon: Sparkles },
      { nameKey: "adm_nav_marketing", defaultName: "Marketing Collaterals", href: "/admin/marketing", icon: Megaphone },
      { nameKey: "adm_nav_expansion", defaultName: "Regional Expansion", href: "/admin/expansion", icon: MapPin },
    ],
  },
  {
    id: "finance_system",
    labelKey: "adm_nav_grp_finance_system",
    defaultLabel: "Finance & System",
    items: [
      { nameKey: "adm_nav_profitability", defaultName: "Profitability Heatmaps", href: "/admin/analytics/profitability", icon: TrendingUp },
      { nameKey: "adm_nav_finance", defaultName: "Accounts Payable", href: "/admin/finance", icon: IndianRupee },
      { nameKey: "adm_nav_commission", defaultName: "Commissions Ledger", href: "/admin/commission", icon: BadgeDollarSign },
      { nameKey: "adm_nav_billing", defaultName: "Cloud Costs & Budgets", href: "/admin/finance/billing", icon: CreditCard },
      { nameKey: "adm_nav_funnel", defaultName: "Quote Funnel", href: "/admin/analytics/funnel", icon: Filter },
      { nameKey: "adm_nav_analytics", defaultName: "Analytics Trends", href: "/admin/analytics", icon: TrendingUp },
      { nameKey: "adm_nav_reports", defaultName: "Reports & Exports", href: "/admin/reports", icon: FileBox },
      { nameKey: "adm_nav_settings", defaultName: "Global Settings", href: "/admin/settings", icon: Settings },
      { nameKey: "adm_nav_automation", defaultName: "Automation & Schedules", href: "/admin/automation", icon: Clock },
      { nameKey: "adm_nav_staff", defaultName: "Staff & Audit Trail", href: "/admin/staff", icon: ShieldCheck },
    ],
  },
];

const SIDEBAR_GROUPS_KEY = "team_admin_sidebar_groups_v2";
const ALL_NAV_HREFS = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href));

function isNavHrefActive(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  if (href === "/admin") return false;
  if (pathname.startsWith(href + "/")) {
    const hasBetterMatch = ALL_NAV_HREFS.some(
      (other) =>
        other !== href &&
        (pathname === other || (pathname.startsWith(other + "/") && other.length > href.length))
    );
    return !hasBetterMatch;
  }
  return false;
}

function NavTooltip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="relative group/tooltip">
      {children}
      <div className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 bg-[var(--surface)] text-[var(--text)] text-xs font-medium px-3 py-1.5 rounded-lg max-w-[220px] whitespace-nowrap leading-snug shadow-lg border border-[var(--border2)] opacity-0 group-hover/tooltip:opacity-100 scale-95 group-hover/tooltip:scale-100 transition-all duration-150 origin-left">
        {label}
      </div>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [userToggledCollapse, setUserToggledCollapse] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Auto-collapse sidebar to 68px icon rail on portrait tablets (< lg: 1024px)
  useEffect(() => {
    const syncCollapseForViewport = () => {
      if (userToggledCollapse) return;
      if (window.innerWidth < 1024) {
        setIsCollapsed(true);
      } else {
        setIsCollapsed(false);
      }
    };
    syncCollapseForViewport();
    window.addEventListener("resize", syncCollapseForViewport);
    return () => window.removeEventListener("resize", syncCollapseForViewport);
  }, [userToggledCollapse]);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    daily_ops: true,
    catalog_pricing: false,
    field_partners: false,
    finance_system: false,
  });
  const { setIsOpen: setOmniSearchOpen } = useOmniSearchStore();

  const isActive = useCallback((href: string) => isNavHrefActive(pathname, href), [pathname]);

  // Restore saved accordion state once on mount and expand active group when pathname changes
  useEffect(() => {
    const activeGroup = NAV_GROUPS.find((g) => g.items.some((itm) => isNavHrefActive(pathname, itm.href)))?.id;
    let parsed: Record<string, boolean> | null = null;
    try {
      const saved = localStorage.getItem(SIDEBAR_GROUPS_KEY);
      parsed = saved ? (JSON.parse(saved) as Record<string, boolean>) : null;
    } catch {
      parsed = null;
    }
    setOpenGroups((prev) => {
      const next = {
        ...prev,
        ...(parsed || {}),
        ...(activeGroup ? { [activeGroup]: true } : {}),
      };
      const unchanged = (Object.keys(next) as Array<keyof typeof next>).every((k) => prev[k] === next[k]);
      return unchanged ? prev : next;
    });
  }, [pathname]);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(SIDEBAR_GROUPS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await auth?.signOut?.().catch(() => {});
      await fetch("/api/auth/session", { method: "DELETE" });
      window.location.replace("/admin/login");
    } catch (error) {
      console.error("Logout failed", error);
      toast.error(t("adm_sb_logout_err", "Logout failed. Please try again."));
      setLoggingOut(false);
    }
  };

  const currentNavName = (() => {
    for (const grp of NAV_GROUPS) {
      for (const itm of grp.items) {
        if (isActive(itm.href)) return t(itm.nameKey, itm.defaultName);
      }
    }
    return t("adm_sb_admin_fallback", "Admin");
  })();

  const desktopSidebarContent = (
    <div
      className={`sidebar ${isCollapsed ? "w-[68px]" : "w-[236px]"} transition-all duration-200 admin-theme h-screen flex flex-col`}
      style={isCollapsed ? { width: "68px" } : { width: "236px" }}
    >
      {/* ── BRAND HEADER ──────────────────────────────────────────────────── */}
      <div className="sb-logo flex items-center justify-between shrink-0 !py-3.5 !px-3.5">
        {!isCollapsed ? (
          <>
            <Link href="/admin" className="sb-brand min-w-0">
              <div className="sb-icon shrink-0 !w-8 !h-8 !rounded-lg">
                <ShieldCheck className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="sb-name truncate text-[13.5px]">CCTVQuotation</div>
                <div className="sb-sub leading-snug !text-[9.5px]">{t("adm_sb_console", "Admin Console")}</div>
              </div>
            </Link>
            <button
              onClick={() => { setUserToggledCollapse(true); setIsCollapsed(true); }}
              className="p-1.5 rounded-md hover:bg-[var(--surface2)] text-[var(--muted)] hover:text-[var(--text)] transition-colors ml-1 shrink-0 cursor-pointer"
              title={t("adm_sb_collapse", "Collapse sidebar")}
              aria-label={t("adm_sb_collapse", "Collapse sidebar")}
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </>
        ) : (
          <div className="w-full flex justify-center">
            <button
              onClick={() => { setUserToggledCollapse(true); setIsCollapsed(false); }}
              className="p-2 rounded-md hover:bg-[var(--surface2)] text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
              title={t("adm_sb_expand", "Expand sidebar")}
              aria-label={t("adm_sb_expand", "Expand sidebar")}
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* ── 4-PILLAR ACCORDION NAVIGATION ─────────────────────────────────── */}
      <nav className="flex-1 min-h-0 overflow-y-auto py-2 px-1 scrollbar-none space-y-1.5">
        {NAV_GROUPS.map((group) => {
          const groupLabel = t(group.labelKey, group.defaultLabel);
          const isOpen = !!openGroups[group.id];
          const hasActiveItem = group.items.some((itm) => isActive(itm.href));

          return (
            <div key={group.id} className="space-y-0.5">
              {!isCollapsed ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[10.5px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    hasActiveItem
                      ? "text-[var(--text)] bg-[var(--surface2)]/60"
                      : "text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface2)]/40"
                  }`}
                >
                  <span className="truncate">{groupLabel}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
              ) : (
                group.id !== "daily_ops" && <div className="h-px bg-[var(--border)] my-2 mx-2.5" />
              )}

              {(isCollapsed || isOpen) && (
                <div className="space-y-0.5 pt-0.5">
                  {group.items.map((item) => {
                    const active = isActive(item.href);
                    const Icon = item.icon;
                    const itemLabel = t(item.nameKey, item.defaultName);

                    const linkContent = (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`sb-item ${active ? "active font-semibold" : ""} ${
                          isCollapsed ? "justify-center px-0 mx-1.5" : "!mx-1.5 !py-2"
                        }`}
                      >
                        <Icon
                          className={`w-[15px] h-[15px] shrink-0 ${
                            active ? "text-[var(--gold)]" : ""
                          }`}
                        />
                        {!isCollapsed && (
                          <span className="truncate leading-snug text-left flex-1">
                            {itemLabel}
                          </span>
                        )}
                      </Link>
                    );

                    return isCollapsed ? (
                      <NavTooltip key={item.href} label={itemLabel}>
                        {linkContent}
                      </NavTooltip>
                    ) : (
                      <div key={item.href}>{linkContent}</div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* ── FOOTER ────────────────────────────────────────────────────────── */}
      <div className="shrink-0 border-t border-[var(--border)] p-1.5">
        {isCollapsed ? (
          <NavTooltip label={t("adm_sb_logout", "Secure Logout")}>
            <button
              type="button"
              className="sb-user w-full justify-center cursor-pointer !border-0"
              onClick={handleLogout}
              aria-label={t("adm_sb_logout", "Secure Logout")}
            >
              <LogOut
                className={`w-[15px] h-[15px] text-[var(--dim)] hover:text-[var(--red)] ${
                  loggingOut ? "animate-spin" : ""
                }`}
              />
            </button>
          </NavTooltip>
        ) : (
          <button
            type="button"
            className="sb-user w-full text-left rounded-lg cursor-pointer hover:bg-[var(--surface2)] transition-colors !border-0 !p-2"
            onClick={handleLogout}
          >
            <div className="sb-avatar shrink-0 !rounded-lg !w-8 !h-8">A</div>
            <div className="flex-1 min-w-0">
              <div className="sb-user-name leading-snug truncate">{t("adm_sb_user", "Admin User")}</div>
              <div className="sb-user-role leading-snug truncate">
                {loggingOut ? t("adm_sb_signing_out", "Signing out...") : t("adm_sb_logout", "Secure Logout")}
              </div>
            </div>
            <LogOut className="w-[14px] h-[14px] text-[var(--dim)] shrink-0" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* ── MOBILE TOPBAR (56px TOUCH OPTIMIZED) ──────────────────────────── */}
      <div
        className="md:hidden fixed top-0 left-0 right-0 z-40 h-14 flex items-center justify-between px-3 shadow-xs"
        style={{
          background: "var(--surface)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => setMobileOpen(true)}
            className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-[var(--surface2)] active:scale-95 transition-all text-foreground shrink-0 cursor-pointer"
            aria-label={t("adm_sb_open_menu", "Open Navigation Menu")}
          >
            <Menu className="w-5 h-5" />
          </button>

          <Link href="/admin" className="flex items-center gap-2 min-w-0">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: "var(--gold)" }}
            >
              <ShieldCheck className="w-4 h-4 text-white" />
            </div>
            <span className="text-sm font-bold text-foreground truncate max-w-[140px] sm:max-w-[220px] leading-snug">
              {currentNavName}
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setOmniSearchOpen(true)}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-[var(--surface2)] active:scale-95 transition-all cursor-pointer"
            title={t("adm_sb_search_title", "Search Leads, Quotes & Products")}
            aria-label={t("adm_sb_search_title", "Search Leads, Quotes & Products")}
          >
            <Search className="w-4 h-4" />
          </button>

          <Link
            href="/admin/settings"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-[var(--surface2)] transition-all"
            aria-label={t("adm_hdr_settings", "Settings")}
          >
            <Settings className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* ── DESKTOP SIDEBAR ───────────────────────────────────────────────── */}
      <div className="hidden md:block">{desktopSidebarContent}</div>

      {/* ── MOBILE DRAWER ─────────────────────────────────────────────────── */}
      {mobileOpen && (
        <>
          <div
            className="md:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-150"
            onClick={() => setMobileOpen(false)}
          />
          <div className="md:hidden fixed inset-y-0 left-0 z-50 w-[84vw] max-w-xs shadow-2xl flex flex-col animate-in slide-in-from-left duration-150 bg-[var(--surface)] text-[var(--text)] border-r border-[var(--border)]">
            <div className="h-14 px-3.5 flex items-center justify-between border-b border-[var(--border)] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: "var(--gold)" }}>
                  <ShieldCheck className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-foreground truncate">CCTVQuotation</div>
                  <div className="text-[10px] text-muted-foreground leading-snug">{t("adm_sb_console", "Admin Console")}</div>
                </div>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-[var(--surface2)] text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                aria-label={t("adm_sb_close_menu", "Close navigation")}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-2.5 space-y-2">
              {NAV_GROUPS.map((group) => {
                const isOpen = !!openGroups[group.id];
                return (
                  <div key={group.id} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground hover:bg-[var(--surface2)] cursor-pointer"
                    >
                      <span>{t(group.labelKey, group.defaultLabel)}</span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    </button>
                    {isOpen && (
                      <div className="space-y-0.5 pt-0.5">
                        {group.items.map((item) => {
                          const active = isActive(item.href);
                          const Icon = item.icon;
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => setMobileOpen(false)}
                              className={`flex items-center gap-3 px-3 min-h-[44px] rounded-lg text-xs font-medium transition-colors ${
                                active
                                  ? "bg-primary text-primary-foreground font-semibold"
                                  : "text-foreground hover:bg-[var(--surface2)]"
                              }`}
                            >
                              <Icon className={`w-4 h-4 shrink-0 ${active ? "text-primary-foreground" : "text-muted-foreground"}`} />
                              <span className="truncate flex-1 text-left">
                                {t(item.nameKey, item.defaultName)}
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            <div className="p-3 border-t border-[var(--border)] shrink-0 space-y-2">
              <div className="flex items-center justify-between gap-2 px-1">
                <LanguageSwitcher
                  compact
                  className="!bg-[var(--surface2)] !border-[var(--border2)] !text-[var(--text)] !h-9 !px-2.5 !text-xs !rounded-lg"
                />
                <ThemeToggle />
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-lg hover:bg-destructive/10 text-foreground hover:text-destructive cursor-pointer transition-colors"
              >
                <div className="w-7 h-7 rounded-lg bg-[var(--surface2)] flex items-center justify-center font-bold text-xs shrink-0">
                  A
                </div>
                <div className="flex-1 min-w-0 text-left">
                  <div className="text-xs font-bold leading-snug">{t("adm_sb_user", "Admin User")}</div>
                  <div className="text-[10px] text-muted-foreground leading-snug">
                    {loggingOut ? t("adm_sb_signing_out", "Signing out...") : t("adm_sb_tap_logout", "Tap to Secure Logout")}
                  </div>
                </div>
                <LogOut className="w-4 h-4 text-muted-foreground shrink-0" />
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
