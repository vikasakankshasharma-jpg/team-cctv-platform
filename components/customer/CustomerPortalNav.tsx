"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, ShieldCheck, LifeBuoy, User, LayoutGrid } from "lucide-react";

const ITEMS = [
  { href: "/customer/dashboard", label: "Quotes", icon: LayoutGrid },
  { href: "/customer/documents", label: "Docs", icon: FileText },
  { href: "/customer/amc", label: "AMC", icon: ShieldCheck },
  { href: "/customer/support", label: "Support", icon: LifeBuoy },
  { href: "/customer/profile", label: "Profile", icon: User },
];

export function CustomerPortalNav() {
  const pathname = usePathname();
  if (pathname?.startsWith("/customer/login")) return null;

  return (
    <>
      {/* Desktop / Tablet secondary horizontal underline strip */}
      <nav
        aria-label="Customer Portal Navigation"
        className="hidden md:block border-b border-[#E2E6ED] dark:border-slate-800 bg-white dark:bg-[#121721]"
      >
        <div className="max-w-6xl mx-auto px-6 flex items-center gap-1 -mb-px">
          {ITEMS.map((item) => {
            const active = pathname === item.href || pathname?.startsWith(item.href + "/");
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2 px-4 min-h-[46px] text-[13px] border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? "border-[#0057D9] text-[#0057D9] dark:text-blue-400 dark:border-blue-400 font-semibold"
                    : "border-transparent text-[#4B5563] dark:text-slate-400 hover:text-[#111827] dark:hover:text-white font-medium"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Mobile 5-Tab Sticky Bottom Bar */}
      <nav
        aria-label="Customer Mobile Quick Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#121721]/95 backdrop-blur-md border-t border-[#E2E6ED] dark:border-slate-800 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-14">
          {ITEMS.map((item) => {
            const active = pathname === item.href || pathname?.startsWith(item.href + "/");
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
                <span className="leading-tight truncate">{item.label}</span>
                {active && (
                  <span className="absolute top-0 inset-x-3 h-[2px] rounded-b bg-[#0057D9] dark:bg-blue-400" />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
