"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { auth } from "@/lib/firebase-client";
import { clearAllSnapshots } from "@/lib/client/snapshot-cache";
import { toast } from "sonner";
import { useTranslation } from "@/hooks/useTranslation";
import { RoleHelpDrawer } from "@/components/help/RoleHelpDrawer";
import {
  LayoutDashboard,
  Users,
  LogOut,
  ShieldCheck,
  FileText,
  Menu,
  X,
  HandCoins,
  MapPin,
  MessageCircle,
} from "lucide-react";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { nameKey: "nav_dashboard", nameFallback: "Dashboard", href: "/salesperson/dashboard", icon: LayoutDashboard },
      { nameKey: "sls_nav_visits", nameFallback: "Daily Visits", href: "/salesperson/route", icon: MapPin },
      { nameKey: "sls_nav_my_leads", nameFallback: "My Leads", href: "/salesperson/leads", icon: Users },
      { nameKey: "sls_nav_whatsapp", nameFallback: "WhatsApp Inbox", href: "/salesperson/whatsapp", icon: MessageCircle },
      { nameKey: "sls_nav_walkin", nameFallback: "Walk-In Quote", href: "/salesperson/create-quote", icon: FileText },
    ],
  },
  {
    label: "Earnings",
    items: [
      { nameKey: "prt_nav_commissions", nameFallback: "Commissions", href: "/salesperson/commissions", icon: HandCoins },
    ],
  },
];

const MOBILE_BOTTOM_ITEMS = [
  { label: "Home", href: "/salesperson/dashboard", icon: LayoutDashboard },
  { label: "Visits", href: "/salesperson/route", icon: MapPin },
  { label: "Leads", href: "/salesperson/leads", icon: Users },
  { label: "WhatsApp", href: "/salesperson/whatsapp", icon: MessageCircle },
  { label: "Quote", href: "/salesperson/create-quote", icon: FileText },
];

export function Sidebar() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await clearAllSnapshots();
      await auth?.signOut?.().catch(() => {});
      await fetch("/api/auth/session", { method: "DELETE" });
      window.location.replace("/admin/login");
    } catch (error) {
      console.error("Logout failed", error);
      toast.error(t("inst_side_logout_err", "Logout failed. Please try again."));
    }
  };

  const isActive = (href: string) =>
    pathname === href || (href !== "/salesperson/dashboard" && pathname?.startsWith(href));

  const sidebarContent = (
    <>
      <div className="h-14 flex items-center px-4 border-b border-[#E2E6ED] dark:border-slate-800 shrink-0 gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-[#0057D9] flex items-center justify-center shrink-0">
          <ShieldCheck className="w-4 h-4 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-bold text-[#111827] dark:text-white leading-tight truncate">
            {t("sls_portal_title", "Sales Portal")}
          </p>
          <p className="text-[10.5px] text-[#6B7280] dark:text-slate-400 leading-tight truncate">CCTVQuotation</p>
        </div>
        <button
          aria-label={t("inst_side_close_menu", "Close menu")}
          onClick={() => setMobileOpen(false)}
          className="md:hidden w-10 h-10 rounded-lg hover:bg-[#F1F3F6] dark:hover:bg-slate-800 flex items-center justify-center text-[#6B7280]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4 scrollbar-none">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-slate-400 px-3 mb-1.5">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 px-3 min-h-[44px] rounded-lg text-[13px] transition-colors border ${
                      active
                        ? "bg-[#EFF6FF] dark:bg-blue-950/40 text-[#0057D9] dark:text-blue-400 border-[#0057D9]/20 dark:border-blue-500/30 font-semibold"
                        : "border-transparent text-[#4B5563] dark:text-slate-400 hover:text-[#111827] dark:hover:text-white hover:bg-[#F1F3F6] dark:hover:bg-slate-800/60 font-medium"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate flex-1">{t(item.nameKey, item.nameFallback)}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-2.5 border-t border-[#E2E6ED] dark:border-slate-800 shrink-0 space-y-1.5">
        <RoleHelpDrawer
          helpRole="salesperson"
          className="w-full !justify-start !h-10 !px-3"
        />
        <button
          onClick={handleLogout}
          className="flex items-center gap-2.5 px-3 min-h-[44px] w-full text-left rounded-lg text-[13px] font-medium text-[#4B5563] dark:text-slate-400 hover:text-[#B91C1C] hover:bg-[#FEF2F2] dark:hover:bg-red-950/30 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>{t("inst_side_logout", "Sign Out")}</span>
        </button>
      </div>
    </>
  );

  return (
    <>
      <header className="md:hidden fixed top-0 left-0 right-0 z-40 h-14 bg-white dark:bg-[#121721] border-b border-[#E2E6ED] dark:border-slate-800 flex items-center justify-between px-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#0057D9] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-white" />
          </div>
          <span className="text-[14px] font-bold text-[#111827] dark:text-white">Sales Portal</span>
        </div>
        <div className="flex items-center gap-1">
          <RoleHelpDrawer helpRole="salesperson" compact />
          <button
            aria-label={t("inst_side_open_menu", "Open menu")}
            onClick={() => setMobileOpen(true)}
            className="w-11 h-11 rounded-lg hover:bg-[#F1F3F6] dark:hover:bg-slate-800 flex items-center justify-center text-[#111827] dark:text-white"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      <aside className="hidden md:flex w-60 bg-white dark:bg-[#121721] border-r border-[#E2E6ED] dark:border-slate-800 flex-col h-screen sticky top-0 overflow-hidden shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile 5-Tab Bottom Bar */}
      <nav
        aria-label="Salesperson Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#121721]/95 backdrop-blur-md border-t border-[#E2E6ED] dark:border-slate-800 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-14">
          {MOBILE_BOTTOM_ITEMS.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10.5px] transition-colors ${
                  active
                    ? "text-[#0057D9] dark:text-blue-400 font-semibold"
                    : "text-[#6B7280] dark:text-slate-400 font-medium"
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="truncate leading-tight">{item.label}</span>
                {active && (
                  <span className="absolute top-0 inset-x-3 h-[2px] rounded-b bg-[#0057D9] dark:bg-blue-400" />
                )}
              </Link>
            );
          })}
        </div>
      </nav>

      {mobileOpen && (
        <>
          <div className="md:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <div className="md:hidden fixed inset-y-0 left-0 z-50 w-72 max-w-[84vw] bg-white dark:bg-[#121721] flex flex-col shadow-xl border-r border-[#E2E6ED] dark:border-slate-800">
            {sidebarContent}
          </div>
        </>
      )}
    </>
  );
}
