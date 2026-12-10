"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { auth } from "@/lib/firebase-client";
import { toast } from "sonner";
import { useTranslation } from "@/hooks/useTranslation";
import { 
  LayoutDashboard, 
  ClipboardList, 
  Wrench, 
  Settings2, 
  LogOut,
  ChevronRight,
  BookOpen,
  Menu,
  X,
  MapPin,
} from "lucide-react";

const NAV_ITEMS = [
  { key: "inst_nav_overview", name: "Overview", href: "/installer/dashboard", icon: LayoutDashboard },
  { key: "inst_nav_route", name: "Daily Route Plan", href: "/installer/route", icon: MapPin },
  { key: "inst_nav_leads", name: "My Leads", href: "/installer/jobs", icon: ClipboardList },
  { key: "inst_nav_ledger", name: "Ledger", href: "/installer/ledger", icon: BookOpen },
  { key: "inst_nav_profile", name: "Profile", href: "/installer/profile", icon: Settings2 },
] as const;

export function InstallerSidebar({ installerName }: { installerName: string }) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const displayName = !installerName || installerName === "Installer" ? t("inst_fallback_name", "Installer") : installerName;

  const handleLogout = async () => {
    try {
      await auth?.signOut?.().catch(() => {});
      await fetch("/api/installer/auth/session", { method: "DELETE" });
      window.location.replace("/installer/login");
    } catch (error) {
      console.error("Logout failed", error);
      toast.error(t("inst_side_logout_err", "Logout failed. Please try again."));
    }
  };

  const sidebarContent = (
    <>
      {/* ── BRAND HEADER ── */}
      <div className="min-h-20 py-3 flex items-center px-5 border-b border-zinc-100 dark:border-zinc-800/60 shrink-0 gap-3 relative">
        <div className="w-9 h-9 rounded-[14px] bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20 relative z-10 shrink-0">
          <Wrench className="w-5 h-5 text-white" />
        </div>
        <div className="relative z-10 min-w-0 flex-1">
          <p className="text-[9px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-[0.3em] leading-none">TEAM CCTV</p>
          <p className="text-[13px] font-black text-zinc-900 dark:text-white leading-tight tracking-tight mt-0.5 break-words">{t("inst_side_ops", "Field Operations")}</p>
        </div>
        {/* Mobile close button */}
        <button aria-label={t("inst_side_close_menu", "Close menu")} onClick={() => setMobileOpen(false)} className="md:hidden w-8 h-8 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* ── USER IDENTIFIER ── */}
      <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800/60">
        <p className="text-[9px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-[0.2em] mb-1">{t("inst_side_auth_as", "Authenticated As")}</p>
        <div className="flex items-center gap-2">
           <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-pulse shrink-0" />
           <p className="text-xs font-bold text-zinc-900 dark:text-white truncate">{displayName}</p>
        </div>
      </div>

      {/* ── NAVIGATION ── */}
      <nav className="flex-1 overflow-y-auto py-6 px-3 space-y-1 scrollbar-none">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3 py-3 rounded-2xl font-bold text-[11px] uppercase tracking-wider transition-all relative group ${
                active
                  ? "bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 font-black"
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900"
              }`}
            >
              {active && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-blue-600 dark:bg-blue-500 rounded-r-full" />
              )}

              <div className={`w-8 h-8 rounded-[12px] flex items-center justify-center shrink-0 transition-colors ${
                active
                  ? "bg-blue-600 text-white dark:bg-blue-500/20 dark:text-blue-400"
                  : "bg-zinc-100 dark:bg-zinc-900 text-zinc-500 group-hover:bg-zinc-200/70 dark:group-hover:bg-zinc-800"
              }`}>
                <Icon className="w-4 h-4" />
              </div>

              <span className="leading-snug flex-1">{t(item.key, item.name)}</span>

              {active && (
                <ChevronRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* ── FOOTER / LOGOUT ── */}
      <div className="p-3 border-t border-zinc-100 dark:border-zinc-800/60 shrink-0">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2.5 w-full text-left rounded-2xl font-bold text-[11px] uppercase tracking-wider transition-all text-zinc-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/5 group whitespace-normal h-auto"
        >
          <div className="w-8 h-8 rounded-[12px] bg-zinc-100 dark:bg-zinc-900 group-hover:bg-red-100 dark:group-hover:bg-red-500/10 text-zinc-500 group-hover:text-red-600 flex items-center justify-center shrink-0 transition-colors">
            <LogOut className="w-4 h-4" />
          </div>
          <span className="font-bold">{t("inst_side_logout", "Secure Logout")}</span>
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile header bar with hamburger */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-40 h-14 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl border-b border-zinc-100 dark:border-zinc-800/60 flex items-center justify-between px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-[12px] bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20 shrink-0">
            <Wrench className="w-4 h-4 text-white" />
          </div>
          <span className="text-sm font-black text-zinc-900 dark:text-white tracking-tight truncate">{t("inst_side_mob_ops", "Field Ops")}</span>
        </div>
        <button aria-label={t("inst_side_open_menu", "Open menu")} onClick={() => setMobileOpen(true)} className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors shrink-0">
          <Menu className="w-5 h-5" />
        </button>
      </div>

      {/* Desktop sidebar — hidden on mobile */}
      <div className="hidden md:flex w-64 bg-white dark:bg-zinc-950 border-r border-zinc-100 dark:border-zinc-800/60 flex-col h-screen sticky top-0 overflow-hidden shadow-xs dark:shadow-none transition-colors duration-300">
        {sidebarContent}
      </div>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <>
          <div className="md:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="md:hidden fixed inset-y-0 left-0 z-50 w-72 bg-white dark:bg-zinc-950 flex flex-col shadow-2xl animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </div>
        </>
      )}
    </>
  );
}
