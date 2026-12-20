"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search, Command, Bell, Settings, RefreshCw, Lock, Download,
  ChevronDown, Globe, LogOut, AlertTriangle, Banknote, Truck, Tag
} from "lucide-react";
import { useOmniSearchStore } from "@/store/omni-search";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { useTranslation } from "@/hooks/useTranslation";
import { auth } from "@/lib/firebase-client";

interface AdminHeaderProps {
  userEmail: string;
  userRole: string;
}

const ROUTE_TITLE_MAP: Record<string, [string, string]> = {
  "/admin": ["adm_hdr_dashboard", "Executive Overview"],
  "/admin/analytics/funnel": ["adm_nav_funnel", "Quote Funnel"],
  "/admin/analytics/profitability": ["adm_nav_profitability", "Profitability Heatmaps"],
  "/admin/analytics": ["adm_nav_analytics", "Analytics Trends"],
  "/admin/leads": ["adm_nav_leads", "Leads Pipeline"],
  "/admin/bookings": ["adm_nav_bookings", "Site Visits & Surveys"],
  "/admin/price-match": ["adm_nav_price_match", "Price Match Hub"],
  "/admin/amc": ["adm_nav_amc", "AMC Contracts"],
  "/admin/salespersons": ["adm_nav_salespersons", "Sales Team"],
  "/admin/pricing/matrices": ["adm_nav_matrices", "Quotation Matrices"],
  "/admin/pricing/geo-rules": ["adm_nav_geo_rules", "Geo-Surge & Pincodes"],
  "/admin/addons": ["adm_nav_addons", "Add-ons & Options"],
  "/admin/rules": ["adm_nav_rules", "Smart Rules"],
  "/admin/compatibility": ["adm_nav_compatibility", "Compatibility Matrix"],
  "/admin/pricing": ["adm_nav_pricing", "Live Pricing Engine"],
  "/admin/products": ["adm_nav_products", "Product Master"],
  "/admin/products/health": ["adm_nav_catalog_health", "Catalog Health"],
  "/admin/products/bulk": ["adm_hdr_seg_bulk", "Bulk Operations"],
  "/admin/products/enrich": ["adm_hdr_seg_enrich", "Product Enrich"],
  "/admin/products/manual-enrich": ["adm_hdr_seg_manual_enrich", "Manual Enrich"],
  "/admin/inventory": ["adm_nav_inventory", "Warehouse & Stock"],
  "/admin/vendor-import": ["adm_nav_vendor_import", "Vendor Price Import"],
  "/admin/dispatch": ["adm_nav_dispatch", "Dispatch & Live Jobs"],
  "/admin/installers": ["adm_nav_installers", "Technicians"],
  "/admin/hubs": ["adm_nav_hubs", "City Hubs"],
  "/admin/beat-plans": ["adm_nav_beat_plans", "Territory Beat Plans"],
  "/admin/promoters": ["adm_nav_promoters", "Promoter Network"],
  "/admin/campaigns": ["adm_nav_campaigns", "Follow-Up Campaigns"],
  "/admin/marketing": ["adm_nav_marketing", "Marketing Collaterals"],
  "/admin/expansion": ["adm_nav_expansion", "Regional Expansion"],
  "/admin/finance": ["adm_nav_finance", "Accounts Payable"],
  "/admin/finance/billing": ["adm_nav_billing", "Cloud Costs & Budgets"],
  "/admin/reports": ["adm_nav_reports", "Reports & Exports"],
  "/admin/settings": ["adm_nav_settings", "Global Configuration"],
  "/admin/automation": ["adm_nav_automation", "Automation & Schedules"],
  "/admin/staff": ["adm_nav_staff", "Staff & Audit Trail"],
  "/admin/support": ["adm_nav_support", "Support & Warranty"],
  "/admin/wizard": ["adm_nav_wizard", "Wizard Flow Builder"],
  "/admin/commission": ["adm_nav_commission", "Commissions Ledger"],
  "/admin/logistics": ["adm_nav_logistics", "Logistics & Procurement"],
  "/admin/marketing-qr": ["adm_nav_marketing_qr", "Marketing QR Codes"],
  "/admin/operations/settlements": ["adm_nav_settlements", "Field Settlements"],
  "/admin/whatsapp": ["adm_nav_whatsapp", "WhatsApp Command Center"],
  "/admin/spec-optimizer": ["adm_nav_spec_optimizer", "Spec Optimizer"],
};

const SEGMENT_TITLE_MAP: Record<string, [string, string]> = {
  new: ["adm_hdr_seg_new", "Create New"],
  edit: ["adm_hdr_seg_edit", "Edit"],
  deal: ["adm_hdr_seg_deal", "Deal Workspace"],
  "quote-builder": ["adm_hdr_seg_quote_builder", "Quote Builder"],
  "card-layouts": ["adm_hdr_seg_card_layouts", "Card Layouts"],
  bulk: ["adm_hdr_seg_bulk", "Bulk Operations"],
  enrich: ["adm_hdr_seg_enrich", "Product Enrich"],
  "manual-enrich": ["adm_hdr_seg_manual_enrich", "Manual Enrich"],
  logs: ["adm_hdr_seg_logs", "Audit Logs"],
  franchises: ["adm_hdr_seg_franchises", "Franchises"],
  health: ["adm_nav_catalog_health", "Catalog Health"],
  profitability: ["adm_nav_profitability", "Profitability Heatmaps"],
  billing: ["adm_nav_billing", "Cloud Costs & Budgets"],
};

function LiveDate() {
  const { locale } = useTranslation();
  const [dateStr, setDateStr] = useState("");

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      try {
        setDateStr(
          now.toLocaleDateString(`${locale || "en"}-IN`, {
            timeZone: "Asia/Kolkata",
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        );
      } catch {
        setDateStr(
          now.toLocaleDateString("en-IN", {
            timeZone: "Asia/Kolkata",
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        );
      }
    };
    tick();
    const id = setInterval(tick, 1000 * 60 * 5);
    const onRefresh = () => tick();
    window.addEventListener("admin:master-refresh", onRefresh);
    return () => {
      clearInterval(id);
      window.removeEventListener("admin:master-refresh", onRefresh);
    };
  }, [locale]);

  return (
    <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded-md border border-[var(--border)] bg-[var(--surface2)] text-[11px] font-medium text-[var(--muted)] font-mono whitespace-nowrap">
      {dateStr}
    </span>
  );
}

function PageTitle() {
  const pathname = usePathname();
  const { t } = useTranslation();

  const exact = ROUTE_TITLE_MAP[pathname];
  if (exact) {
    return <h1 className="tb-title !text-[15px] !font-bold truncate">{t(exact[0], exact[1])}</h1>;
  }

  const segments = pathname.replace("/admin", "").split("/").filter(Boolean);
  if (segments.length === 0) {
    return <h1 className="tb-title !text-[15px] !font-bold">{t("adm_hdr_dashboard", "Executive Overview")}</h1>;
  }

  // Dynamic Lead Detail route (/admin/leads/<leadId>) — display friendly label rather than raw document ID
  if (segments[0] === "leads" && segments.length === 2 && !SEGMENT_TITLE_MAP[segments[1]]) {
    return (
      <h1 className="tb-title !text-[15px] !font-bold truncate">
        {t("adm_hdr_lead_detail", "Lead Details")}
      </h1>
    );
  }

  const lastSeg = segments[segments.length - 1];
  const segMatch = SEGMENT_TITLE_MAP[lastSeg];
  if (segMatch) {
    return <h1 className="tb-title !text-[15px] !font-bold truncate">{t(segMatch[0], segMatch[1])}</h1>;
  }

  return <h1 className="tb-title !text-[15px] !font-bold capitalize truncate">{lastSeg.replace(/-/g, " ")}</h1>;
}

interface AlertSummary {
  finance: number;
  ops: number;
  sales: number;
  total: number;
}

export function AdminHeader({ userEmail, userRole }: AdminHeaderProps) {
  const { setIsOpen } = useOmniSearchStore();
  const { t } = useTranslation();
  const router = useRouter();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [alerts, setAlerts] = useState<AlertSummary>({ finance: 0, ops: 0, sales: 0, total: 0 });
  const bellRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const loadAlertCounts = useCallback(async () => {
    try {
      const [cashRes, actionRes] = await Promise.all([
        fetch("/api/admin/pending-cash"),
        fetch("/api/admin/action-center"),
      ]);
      const cashData = await cashRes.json().catch(() => ({}));
      const actionData = await actionRes.json().catch(() => ({}));
      const finance =
        (cashData?.pendingCashQuotes?.length || 0) +
        (actionData?.finance?.offline?.length || 0) +
        (actionData?.finance?.commissions?.length || 0);
      const ops =
        (actionData?.operations?.lowStock?.length || 0) +
        (actionData?.operations?.stalledDispatches?.length || 0) +
        (actionData?.operations?.pendingDeliveries?.length || 0);
      const sales =
        (actionData?.sales?.priceMatches?.length || 0) +
        (actionData?.sales?.staleLeads?.length || 0) +
        (actionData?.sales?.escalatedLeads?.length || 0);
      setAlerts({ finance, ops, sales, total: finance + ops + sales });
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    loadAlertCounts();
    const onRefresh = () => loadAlertCounts();
    window.addEventListener("admin:master-refresh", onRefresh);
    return () => window.removeEventListener("admin:master-refresh", onRefresh);
  }, [loadAlertCounts]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const handleMasterRefresh = useCallback(() => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    router.refresh();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("admin:master-refresh", { detail: { timestamp: Date.now() } }));
    }
    setTimeout(() => setIsRefreshing(false), 650);
  }, [isRefreshing, router]);

  const handleLogout = async () => {
    try {
      await auth?.signOut?.().catch(() => {});
      await fetch("/api/auth/session", { method: "DELETE" });
      window.location.replace("/admin/login");
    } catch {}
  };

  const initials = (userEmail || "A").trim().charAt(0).toUpperCase();

  return (
    <div className="topbar !h-14 !px-5 border-b border-[var(--border)]">
      {/* LEFT — Title + IST Date */}
      <div className="flex items-center gap-2.5 min-w-0">
        <PageTitle />
        <LiveDate />
      </div>

      {/* RIGHT — Search + Live Alerts + Refresh + Theme + Compact Admin Menu */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="tb-search !w-[230px] lg:!w-[260px] !py-1.5 !rounded-lg cursor-pointer hover:border-[var(--gold-border)] transition-colors"
        >
          <Search className="w-3.5 h-3.5 shrink-0 text-[var(--muted)]" />
          <span className="flex-1 text-left text-xs text-[var(--dim)] truncate">
            {t("adm_hdr_search_ph", "Search leads, quotes, SKU...")}
          </span>
          <span className="inline-flex items-center gap-0.5 text-[10px] text-[var(--dim)] font-mono shrink-0 border border-[var(--border)] rounded px-1 py-0.5 bg-[var(--surface)]">
            <Command className="w-2.5 h-2.5" />K
          </span>
        </button>

        {/* Live Action Alerts Bell Popover */}
        <div ref={bellRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setBellOpen((o) => !o);
              setMenuOpen(false);
            }}
            className="tb-btn !rounded-lg"
            title={t("adm_hdr_notifications", "Action Center Alerts")}
            aria-label={t("adm_hdr_notifications", "Action Center Alerts")}
          >
            <Bell className="w-4 h-4" />
            {alerts.total > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                {alerts.total > 99 ? "99+" : alerts.total}
              </span>
            )}
          </button>

          {bellOpen && (
            <div className="absolute right-0 mt-2 w-72 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-lg z-50 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[var(--border)] flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text)]">Action Center Queue</span>
                <span className="text-[11px] font-mono font-semibold text-[var(--muted)]">{alerts.total} pending</span>
              </div>
              <div className="p-1.5 space-y-0.5">
                <Link
                  href="/admin#action-center"
                  onClick={() => setBellOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[var(--surface2)] text-xs"
                >
                  <span className="flex items-center gap-2 text-[var(--text)] font-medium">
                    <Banknote className="w-3.5 h-3.5 text-rose-600" /> Finance & Cash Approvals
                  </span>
                  <span className="font-mono font-bold text-rose-600">{alerts.finance}</span>
                </Link>
                <Link
                  href="/admin/dispatch"
                  onClick={() => setBellOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[var(--surface2)] text-xs"
                >
                  <span className="flex items-center gap-2 text-[var(--text)] font-medium">
                    <Truck className="w-3.5 h-3.5 text-indigo-600" /> Dispatch & Stock Alerts
                  </span>
                  <span className="font-mono font-bold text-indigo-600">{alerts.ops}</span>
                </Link>
                <Link
                  href="/admin/price-match"
                  onClick={() => setBellOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[var(--surface2)] text-xs"
                >
                  <span className="flex items-center gap-2 text-[var(--text)] font-medium">
                    <Tag className="w-3.5 h-3.5 text-blue-600" /> Price Match & Escalations
                  </span>
                  <span className="font-mono font-bold text-blue-600">{alerts.sales}</span>
                </Link>
                {alerts.total === 0 && (
                  <div className="px-3 py-3 text-center text-xs text-[var(--muted)] flex items-center justify-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 opacity-40" /> All queues clear
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Refresh */}
        <button
          type="button"
          onClick={handleMasterRefresh}
          disabled={isRefreshing}
          className="tb-btn !rounded-lg"
          title="Refresh live data"
          aria-label="Refresh Admin Panel"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin text-primary" : ""}`} />
        </button>

        {/* Theme */}
        <ThemeToggle />

        {/* Compact Admin Utilities Menu */}
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setMenuOpen((o) => !o);
              setBellOpen(false);
            }}
            className="h-[34px] pl-1.5 pr-2.5 rounded-lg bg-[var(--surface2)] border border-[var(--border2)] hover:bg-[var(--surface3)] flex items-center gap-2 text-xs font-semibold text-[var(--text)] transition-colors cursor-pointer"
          >
            <span className="w-6 h-6 rounded-md bg-[var(--gold-dim)] text-[var(--gold)] flex items-center justify-center text-[11px] font-bold">
              {initials}
            </span>
            <span className="hidden xl:inline capitalize">{userRole.replace(/_/g, " ")}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--muted)]" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-lg z-50 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[var(--border)]">
                <p className="text-xs font-bold text-[var(--text)] truncate">{userEmail}</p>
                <p className="text-[11px] text-[var(--muted)] capitalize">{userRole.replace(/_/g, " ")}</p>
              </div>
              <div className="p-1.5 space-y-0.5 text-xs">
                <Link
                  href="/admin/settings"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--surface2)] text-[var(--text)] font-medium"
                >
                  <Settings className="w-3.5 h-3.5 text-[var(--muted)]" />
                  <span>Global Settings</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    window.dispatchEvent(new Event("open-language-modal"));
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--surface2)] text-[var(--text)] font-medium cursor-pointer text-left"
                >
                  <Globe className="w-3.5 h-3.5 text-[var(--muted)]" />
                  <span>Language</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    window.dispatchEvent(new CustomEvent("admin:lock-screen"));
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--surface2)] text-[var(--text)] font-medium cursor-pointer text-left"
                >
                  <Lock className="w-3.5 h-3.5 text-[var(--muted)]" />
                  <span>Lock Screen (Ctrl+Shift+L)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    window.dispatchEvent(new CustomEvent("pwa:open-install-prompt"));
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--surface2)] text-[var(--text)] font-medium cursor-pointer text-left"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--muted)]" />
                  <span>Install Admin App</span>
                </button>
                <div className="h-px bg-[var(--border)] my-1" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-red-500/10 text-red-600 dark:text-red-400 font-semibold cursor-pointer text-left"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Secure Logout</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
