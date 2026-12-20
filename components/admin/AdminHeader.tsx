"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  Command,
  Bell,
  Settings,
  RefreshCw,
  Lock,
  Download,
  ChevronDown,
  Globe,
  LogOut,
  CheckCircle2,
  Banknote,
  Truck,
  Tag,
  Database,
} from "lucide-react";
import { useOmniSearchStore } from "@/store/omni-search";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { useTranslation } from "@/hooks/useTranslation";
import { auth } from "@/lib/firebase-client";
import { ADMIN_ROUTE_TITLE_MAP } from "@/lib/admin/admin-nav-config";
import { emitAdminSync } from "@/lib/admin/sync-bus";
import { useAdminBadges } from "@/lib/admin/use-admin-badges";
import { RoleHelpDrawer } from "@/components/help/RoleHelpDrawer";

interface AdminHeaderProps {
  userEmail: string;
  userRole: string;
}

const SEGMENT_TITLE_MAP: Record<string, [string, string]> = {
  new: ["adm_hdr_seg_new", "Create New"],
  edit: ["adm_hdr_seg_edit", "Edit"],
  deal: ["adm_hdr_seg_deal", "Deal Workspace"],
  "quote-builder": ["adm_hdr_seg_quote_builder", "Quote Builder"],
  "card-layouts": ["adm_hdr_seg_card_layouts", "Card Layouts"],
  bulk: ["adm_hdr_seg_bulk", "Bulk Operations"],
  enrich: ["adm_hdr_seg_enrich", "Product Enrichment"],
  "manual-enrich": ["adm_hdr_seg_manual_enrich", "Manual Enrichment"],
  logs: ["adm_hdr_seg_logs", "Audit Logs"],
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
    return () => clearInterval(id);
  }, [locale]);

  if (!dateStr) return null;

  return (
    <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--surface2)] text-[11px] font-medium text-[var(--muted)] font-mono tabular-nums whitespace-nowrap">
      {dateStr} IST
    </span>
  );
}

function PageTitle() {
  const pathname = usePathname();
  const { t } = useTranslation();

  const exact = ADMIN_ROUTE_TITLE_MAP[pathname];
  if (exact) {
    return <h1 className="tb-title !text-[15px] !font-bold truncate">{t(exact[0], exact[1])}</h1>;
  }

  const segments = pathname.replace("/admin", "").split("/").filter(Boolean);
  if (segments.length === 0) {
    return <h1 className="tb-title !text-[15px] !font-bold">{t("adm_hdr_dashboard", "Executive Overview")}</h1>;
  }

  if (segments[0] === "leads" && segments.length === 2 && !SEGMENT_TITLE_MAP[segments[1]]) {
    return (
      <h1 className="tb-title !text-[15px] !font-bold truncate">
        {t("adm_hdr_lead_detail", "Lead & Deal Workspace")}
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

export function AdminHeader({ userEmail, userRole }: AdminHeaderProps) {
  const { setIsOpen } = useOmniSearchStore();
  const { t } = useTranslation();
  const router = useRouter();
  const badges = useAdminBadges();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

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
    emitAdminSync(["all"]);
    setTimeout(() => setIsRefreshing(false), 600);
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
    <div className="topbar !h-14 !px-5 border-b border-[var(--border)] bg-[var(--surface)]">
      {/* LEFT — Title + IST Date */}
      <div className="flex items-center gap-2.5 min-w-0">
        <PageTitle />
        <LiveDate />
      </div>

      {/* RIGHT — Search + Live Alerts + Sync Refresh + Theme + Compact Admin Menu */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="tb-search !w-[220px] lg:!w-[260px] !py-1.5 !rounded-lg cursor-pointer hover:border-[#0057D9]/40 transition-colors"
        >
          <Search className="w-3.5 h-3.5 shrink-0 text-[var(--muted)]" />
          <span className="flex-1 text-left text-xs text-[var(--dim)] truncate">
            {t("adm_hdr_search_ph", "Search leads, SKUs, hubs...")}
          </span>
          <span className="inline-flex items-center gap-0.5 text-[10px] text-[var(--muted)] font-mono shrink-0 border border-[var(--border)] rounded px-1 py-0.5 bg-[var(--surface)]">
            <Command className="w-2.5 h-2.5" />K
          </span>
        </button>

        {/* Role-Aware Help Drawer & First-Visit Guide */}
        <RoleHelpDrawer userRole={userRole} allowRolePreview showFirstVisitChip />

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
            {badges.total > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-mono font-bold flex items-center justify-center leading-none tabular-nums">
                {badges.total > 99 ? "99+" : badges.total}
              </span>
            )}
          </button>

          {bellOpen && (
            <div className="absolute right-0 mt-2 w-72 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-lg z-50 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[var(--border)] flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text)]">Action Queue</span>
                <span className="text-[11px] font-mono font-semibold text-[var(--muted)] tabular-nums">
                  {badges.total} pending
                </span>
              </div>
              <div className="p-1.5 space-y-0.5">
                <Link
                  href="/admin/finance?tab=settlements"
                  onClick={() => setBellOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[var(--surface2)] text-xs"
                >
                  <span className="flex items-center gap-2 text-[var(--text)] font-medium">
                    <Banknote className="w-3.5 h-3.5 text-red-600" /> Finance & Cash Approvals
                  </span>
                  <span className="font-mono font-semibold text-red-600 tabular-nums">{badges.finance}</span>
                </Link>
                <Link
                  href="/admin/dispatch"
                  onClick={() => setBellOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[var(--surface2)] text-xs"
                >
                  <span className="flex items-center gap-2 text-[var(--text)] font-medium">
                    <Truck className="w-3.5 h-3.5 text-[#0057D9]" /> Dispatch & Deliveries
                  </span>
                  <span className="font-mono font-semibold text-[#0057D9] tabular-nums">{badges.dispatch}</span>
                </Link>
                <Link
                  href="/admin/inventory"
                  onClick={() => setBellOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[var(--surface2)] text-xs"
                >
                  <span className="flex items-center gap-2 text-[var(--text)] font-medium">
                    <Database className="w-3.5 h-3.5 text-amber-600" /> Low Stock Alerts
                  </span>
                  <span className="font-mono font-semibold text-amber-600 tabular-nums">{badges.inventory}</span>
                </Link>
                <Link
                  href="/admin/leads?tab=price-match"
                  onClick={() => setBellOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[var(--surface2)] text-xs"
                >
                  <span className="flex items-center gap-2 text-[var(--text)] font-medium">
                    <Tag className="w-3.5 h-3.5 text-emerald-600" /> Price Match & Escalations
                  </span>
                  <span className="font-mono font-semibold text-emerald-600 tabular-nums">{badges.sales}</span>
                </Link>
                {badges.total === 0 && (
                  <div className="px-3 py-3 text-center text-xs text-[var(--muted)] flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> All queues clear
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sync Refresh */}
        <button
          type="button"
          onClick={handleMasterRefresh}
          disabled={isRefreshing}
          className="tb-btn !rounded-lg"
          title="Sync & refresh all live data"
          aria-label="Refresh Admin Panel"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin text-[#0057D9]" : ""}`} />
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
            <span className="w-6 h-6 rounded-md bg-[#EFF6FF] dark:bg-blue-950/60 text-[#0057D9] dark:text-blue-400 flex items-center justify-center text-[11px] font-bold">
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
