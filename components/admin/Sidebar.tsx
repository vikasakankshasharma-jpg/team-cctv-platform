"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { auth } from "@/lib/firebase-client";
import { toast } from "sonner";
import { useOmniSearchStore } from "@/store/omni-search";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { LanguageSwitcher } from "@/components/shared/LanguageSwitcher";
import { useTranslation } from "@/hooks/useTranslation";
import {
  ADMIN_MOBILE_PRIMARY_IDS,
  getFilteredAdminNavGroups,
  isAdminNavHrefActive,
  type AdminNavItem,
} from "@/lib/admin/admin-nav-config";
import { useAdminBadges } from "@/lib/admin/use-admin-badges";
import { RoleHelpDrawer } from "@/components/help/RoleHelpDrawer";
import { LiveZoneClock } from "@/components/shared/LiveZoneClock";
import {
  ShieldCheck,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Search,
  Settings,
  ChevronDown,
  MoreHorizontal,
  Bell,
} from "lucide-react";

const SIDEBAR_GROUPS_KEY = "team_admin_sidebar_groups_v3";

interface SidebarProps {
  userRole?: string | null;
  userPermissions?: Record<string, Record<string, boolean>> | null;
  userEmail?: string | null;
}

function NavTooltip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="relative group/tooltip">
      {children}
      <div className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2.5 z-50 bg-[var(--surface)] text-[var(--text)] text-xs font-medium px-2.5 py-1.5 rounded-md max-w-[220px] whitespace-nowrap leading-snug shadow-md border border-[var(--border2)] opacity-0 group-hover/tooltip:opacity-100 scale-95 group-hover/tooltip:scale-100 transition-all duration-150 origin-left">
        {label}
      </div>
    </div>
  );
}

export function Sidebar({ userRole = "super_admin", userPermissions = null, userEmail = "Admin User" }: SidebarProps) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const badges = useAdminBadges();
  const { setIsOpen: setOmniSearchOpen } = useOmniSearchStore();

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [userToggledCollapse, setUserToggledCollapse] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navGroups = useMemo(
    () => getFilteredAdminNavGroups(userRole, userPermissions),
    [userRole, userPermissions]
  );

  const allItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);

  // Mobile 5-tab bar: up to 4 role-allowed primary hubs + "More" drawer trigger
  const mobilePrimaryItems = useMemo<AdminNavItem[]>(() => {
    const preferred = ADMIN_MOBILE_PRIMARY_IDS
      .map((id) => allItems.find((i) => i.id === id))
      .filter(Boolean) as AdminNavItem[];
    if (preferred.length >= 4) return preferred.slice(0, 4);
    const extras = allItems.filter((i) => !preferred.some((p) => p.id === i.id));
    return [...preferred, ...extras].slice(0, 4);
  }, [allItems]);

  // Auto-collapse sidebar to 68px icon rail on portrait tablets (< lg: 1024px)
  useEffect(() => {
    const syncCollapseForViewport = () => {
      if (userToggledCollapse) return;
      setIsCollapsed(window.innerWidth < 1024);
    };
    syncCollapseForViewport();
    window.addEventListener("resize", syncCollapseForViewport);
    return () => window.removeEventListener("resize", syncCollapseForViewport);
  }, [userToggledCollapse]);

  const activeGroupId = useMemo(
    () =>
      navGroups.find((g) => g.items.some((itm) => isAdminNavHrefActive(pathname, itm)))?.id,
    [navGroups, pathname]
  );

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const base: Record<string, boolean> = {
      daily_ops: true,
      catalog_pricing: true,
      field_partners: false,
      finance_system: false,
    };
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(SIDEBAR_GROUPS_KEY);
        if (saved) Object.assign(base, JSON.parse(saved) as Record<string, boolean>);
      } catch {}
    }
    return base;
  });

  // Always keep the active pillar expanded without triggering synchronous effect state updates
  const resolvedOpenGroups = useMemo(
    () => (activeGroupId ? { ...openGroups, [activeGroupId]: true } : openGroups),
    [openGroups, activeGroupId]
  );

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

  const currentItem = allItems.find((itm) => isAdminNavHrefActive(pathname, itm));
  const currentNavName = currentItem
    ? t(currentItem.nameKey, currentItem.defaultName)
    : t("adm_sb_admin_fallback", "Admin Console");

  const getBadgeCount = (item: AdminNavItem) => {
    if (!item.badgeKey) return 0;
    return badges[item.badgeKey] || 0;
  };

  const initials = (userEmail || "A").trim().charAt(0).toUpperCase();
  const roleLabel = String(userRole || "admin").replace(/_/g, " ");

  const desktopSidebarContent = (
    <aside
      className={`sidebar ${isCollapsed ? "w-[68px]" : "w-[240px]"} transition-all duration-200 admin-theme h-screen flex flex-col border-r border-[var(--border)] bg-[var(--surface)]`}
      style={isCollapsed ? { width: "68px" } : { width: "240px" }}
      aria-label="Admin Navigation"
    >
      {/* ── BRAND HEADER ──────────────────────────────────────────────────── */}
      <div className="sb-logo flex items-center justify-between shrink-0 !py-3 !px-3.5 h-14">
        {!isCollapsed ? (
          <>
            <Link href="/admin" className="sb-brand min-w-0">
              <div className="sb-icon shrink-0 !w-8 !h-8 !rounded-lg !bg-[#0057D9]">
                <ShieldCheck className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="sb-name truncate text-[13.5px] font-bold">CCTVQuotation</div>
                <div className="sb-sub leading-tight !text-[10px] tracking-wider">
                  {t("adm_sb_console", "Admin Console")}
                </div>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => {
                setUserToggledCollapse(true);
                setIsCollapsed(true);
              }}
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
              type="button"
              onClick={() => {
                setUserToggledCollapse(true);
                setIsCollapsed(false);
              }}
              className="p-2 rounded-md hover:bg-[var(--surface2)] text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
              title={t("adm_sb_expand", "Expand sidebar")}
              aria-label={t("adm_sb_expand", "Expand sidebar")}
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* ── 4-PILLAR RBAC-FILTERED HUB NAVIGATION (18 HUBS MAX) ───────────── */}
      <nav className="flex-1 min-h-0 overflow-y-auto py-2.5 px-1.5 scrollbar-none space-y-2">
        {navGroups.map((group) => {
          const groupLabel = t(group.labelKey, group.defaultLabel);
          const isOpen = !!resolvedOpenGroups[group.id];
          const groupBadge = group.items.reduce((acc, itm) => acc + getBadgeCount(itm), 0);

          return (
            <div key={group.id} className="space-y-0.5">
              {!isCollapsed ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface2)]/60 transition-colors cursor-pointer"
                >
                  <span className="truncate flex items-center gap-1.5">
                    <span>{groupLabel}</span>
                    {!isOpen && groupBadge > 0 && (
                      <span className="px-1.5 py-0.2 rounded bg-red-600 text-white text-[9.5px] font-mono tabular-nums leading-tight">
                        {groupBadge > 99 ? "99+" : groupBadge}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
              ) : (
                group.id !== navGroups[0]?.id && <div className="h-px bg-[var(--border)] my-2 mx-2.5" />
              )}

              {(isCollapsed || isOpen) && (
                <div className="space-y-0.5 pt-0.5">
                  {group.items.map((item) => {
                    const active = isAdminNavHrefActive(pathname, item);
                    const Icon = item.icon;
                    const itemLabel = t(item.nameKey, item.defaultName);
                    const count = getBadgeCount(item);

                    const linkContent = (
                      <Link
                        href={item.href}
                        className={`relative flex items-center gap-2.5 px-2.5 py-2 mx-0.5 rounded-lg text-[12.5px] transition-colors ${
                          active
                            ? "bg-[#EFF6FF] dark:bg-blue-950/40 text-[#0057D9] dark:text-blue-400 font-semibold border border-[#0057D9]/20 dark:border-blue-500/30"
                            : "text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface2)] font-medium border border-transparent"
                        } ${isCollapsed ? "justify-center px-0 mx-1" : ""}`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#0057D9] dark:text-blue-400" : ""}`} />
                        {!isCollapsed && (
                          <>
                            <span className="truncate leading-snug text-left flex-1">{itemLabel}</span>
                            {count > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-red-600/10 text-red-700 dark:bg-red-500/20 dark:text-red-300 text-[10px] font-mono font-semibold tabular-nums leading-none">
                                {count > 99 ? "99+" : count}
                              </span>
                            )}
                          </>
                        )}
                        {isCollapsed && count > 0 && (
                          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-600 ring-2 ring-[var(--surface)]" />
                        )}
                      </Link>
                    );

                    return isCollapsed ? (
                      <NavTooltip key={item.id} label={count > 0 ? `${itemLabel} (${count})` : itemLabel}>
                        {linkContent}
                      </NavTooltip>
                    ) : (
                      <div key={item.id}>{linkContent}</div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* ── USER FOOTER ───────────────────────────────────────────────────── */}
      <div className="shrink-0 border-t border-[var(--border)] p-2">
        {isCollapsed ? (
          <NavTooltip label={t("adm_sb_logout", "Secure Logout")}>
            <button
              type="button"
              className="w-full h-10 rounded-lg flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/30 text-[var(--muted)] hover:text-red-600 transition-colors cursor-pointer"
              onClick={handleLogout}
              aria-label={t("adm_sb_logout", "Secure Logout")}
            >
              <LogOut className={`w-4 h-4 ${loggingOut ? "animate-spin" : ""}`} />
            </button>
          </NavTooltip>
        ) : (
          <button
            type="button"
            className="w-full flex items-center gap-2.5 p-2 rounded-lg text-left hover:bg-[var(--surface2)] transition-colors cursor-pointer"
            onClick={handleLogout}
          >
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/50 border border-[#0057D9]/20 text-[#0057D9] dark:text-blue-400 flex items-center justify-center font-bold text-xs shrink-0">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-[var(--text)] truncate leading-tight">
                {userEmail || t("adm_sb_user", "Admin User")}
              </div>
              <div className="text-[10.5px] text-[var(--muted)] capitalize truncate leading-tight mt-0.5">
                {loggingOut ? t("adm_sb_signing_out", "Signing out...") : roleLabel}
              </div>
            </div>
            <LogOut className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
          </button>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {/* ── MOBILE TOPBAR (56px, CLEAN & TOUCH SAFE) ──────────────────────── */}
      <header
        className="md:hidden fixed top-0 left-0 right-0 z-40 h-14 flex items-center justify-between px-3 border-b border-[var(--border)] bg-[var(--surface)]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="w-11 h-11 -ml-1 rounded-lg flex items-center justify-center hover:bg-[var(--surface2)] active:scale-95 transition-all text-[var(--text)] shrink-0 cursor-pointer"
            aria-label={t("adm_sb_open_menu", "Open Navigation Menu")}
          >
            <Menu className="w-5 h-5" />
          </button>

          <Link href="/admin" className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-md bg-[#0057D9] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-white" />
            </div>
            <span className="text-[14px] font-bold text-[var(--text)] truncate max-w-[165px] leading-snug">
              {currentNavName}
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <LiveZoneClock variant="time" showIcon={false} className="!text-[10px] !px-1.5" />
          <RoleHelpDrawer userRole={userRole} compact allowRolePreview className="!h-9 !w-9 !px-0 !border-transparent !bg-transparent text-[var(--muted)]" />

          <button
            type="button"
            onClick={() => setOmniSearchOpen(true)}
            className="w-11 h-11 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface2)] active:scale-95 transition-all cursor-pointer"
            aria-label={t("adm_sb_search_title", "Search leads, products, hubs")}
          >
            <Search className="w-4 h-4" />
          </button>

          <Link
            href="/admin#action-center"
            className="relative w-11 h-11 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface2)] transition-all"
            aria-label="Action Center Alerts"
          >
            <Bell className="w-4 h-4" />
            {badges.total > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9.5px] font-mono font-bold flex items-center justify-center leading-none">
                {badges.total > 99 ? "99+" : badges.total}
              </span>
            )}
          </Link>
        </div>
      </header>

      {/* ── DESKTOP / TABLET SIDEBAR ──────────────────────────────────────── */}
      <div className="hidden md:block shrink-0">{desktopSidebarContent}</div>

      {/* ── MOBILE 5-TAB STICKY BOTTOM NAV (<= 56px + SAFE AREA) ──────────── */}
      <nav
        aria-label="Mobile Quick Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--surface)]/95 backdrop-blur-md border-t border-[var(--border)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-14">
          {mobilePrimaryItems.map((item) => {
            const active = isAdminNavHrefActive(pathname, item);
            const Icon = item.icon;
            const count = getBadgeCount(item);
            const shortLabel =
              item.id === "overview"
                ? "Home"
                : item.id === "leads"
                ? "Leads"
                : item.id === "dispatch"
                ? "Dispatch"
                : item.id === "whatsapp"
                ? "WhatsApp"
                : item.defaultName.split(" ")[0];

            return (
              <Link
                key={item.id}
                href={item.href}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors ${
                  active ? "text-[#0057D9] dark:text-blue-400 font-semibold" : "text-[var(--muted)]"
                }`}
              >
                <span className="relative">
                  <Icon className="w-[18px] h-[18px]" />
                  {count > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-600 text-white text-[9px] font-mono font-bold flex items-center justify-center leading-none">
                      {count > 9 ? "9+" : count}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-[68px] leading-tight">{shortLabel}</span>
                {active && (
                  <span className="absolute top-0 inset-x-3 h-[2px] rounded-b bg-[#0057D9] dark:bg-blue-400" />
                )}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            aria-label="Open All Admin Hubs"
          >
            <MoreHorizontal className="w-[18px] h-[18px]" />
            <span className="leading-tight">More</span>
          </button>
        </div>
      </nav>

      {/* ── MOBILE FULL HUB DRAWER ────────────────────────────────────────── */}
      {mobileOpen && (
        <>
          <div
            className="md:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="md:hidden fixed inset-y-0 left-0 z-50 w-[86vw] max-w-xs shadow-xl flex flex-col bg-[var(--surface)] text-[var(--text)] border-r border-[var(--border)]">
            <div className="h-14 px-3.5 flex items-center justify-between border-b border-[var(--border)] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#0057D9] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">CCTVQuotation</div>
                  <div className="text-[10.5px] text-[var(--muted)] capitalize truncate">{roleLabel}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="w-11 h-11 rounded-lg flex items-center justify-center hover:bg-[var(--surface2)] text-[var(--muted)] cursor-pointer"
                aria-label={t("adm_sb_close_menu", "Close navigation")}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
              {navGroups.map((group) => {
                const isOpen = !!resolvedOpenGroups[group.id];
                return (
                  <div key={group.id} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)] hover:bg-[var(--surface2)] cursor-pointer"
                    >
                      <span>{t(group.labelKey, group.defaultLabel)}</span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    </button>
                    {isOpen && (
                      <div className="space-y-0.5 pt-0.5">
                        {group.items.map((item) => {
                          const active = isAdminNavHrefActive(pathname, item);
                          const Icon = item.icon;
                          const count = getBadgeCount(item);
                          return (
                            <Link
                              key={item.id}
                              href={item.href}
                              onClick={() => setMobileOpen(false)}
                              className={`flex items-center gap-3 px-3 min-h-[44px] rounded-lg text-[13px] transition-colors ${
                                active
                                  ? "bg-[#0057D9] text-white font-semibold"
                                  : "text-[var(--text)] hover:bg-[var(--surface2)] font-medium"
                              }`}
                            >
                              <Icon className={`w-4 h-4 shrink-0 ${active ? "text-white" : "text-[var(--muted)]"}`} />
                              <span className="truncate flex-1 text-left">
                                {t(item.nameKey, item.defaultName)}
                              </span>
                              {count > 0 && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold tabular-nums leading-none ${
                                    active ? "bg-white/20 text-white" : "bg-red-600/10 text-red-700"
                                  }`}
                                >
                                  {count > 99 ? "99+" : count}
                                </span>
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            <div className="p-3 border-t border-[var(--border)] shrink-0 space-y-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <div className="flex items-center justify-between gap-2">
                <LanguageSwitcher
                  compact
                  className="!bg-[var(--surface2)] !border-[var(--border2)] !text-[var(--text)] !h-10 !px-2.5 !text-xs !rounded-lg"
                />
                <div className="flex items-center gap-1.5">
                  <Link
                    href="/admin/settings"
                    onClick={() => setMobileOpen(false)}
                    className="w-10 h-10 rounded-lg border border-[var(--border2)] bg-[var(--surface2)] flex items-center justify-center text-[var(--muted)]"
                    aria-label="Global Settings"
                  >
                    <Settings className="w-4 h-4" />
                  </Link>
                  <ThemeToggle />
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-[var(--text)] hover:text-red-600 cursor-pointer transition-colors"
              >
                <div className="w-7 h-7 rounded-md bg-[var(--surface2)] flex items-center justify-center font-bold text-xs shrink-0">
                  {initials}
                </div>
                <div className="flex-1 min-w-0 text-left">
                  <div className="text-xs font-semibold truncate">{userEmail || "Admin User"}</div>
                  <div className="text-[10.5px] text-[var(--muted)] leading-snug">
                    {loggingOut ? t("adm_sb_signing_out", "Signing out...") : t("adm_sb_tap_logout", "Tap to Secure Logout")}
                  </div>
                </div>
                <LogOut className="w-4 h-4 text-[var(--muted)] shrink-0" />
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
