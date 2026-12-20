"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";

export interface HubTabItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  badge?: number | string;
  badgeTone?: "neutral" | "amber" | "crimson" | "emerald" | "cobalt";
}

interface HubTabsProps {
  tabs: HubTabItem[];
  activeTab: string;
  onChange?: (tabId: string) => void;
  /** Query parameter name used for URL syncing (default: "tab"). Set null to disable URL sync. */
  paramName?: string | null;
  className?: string;
}

const BADGE_CLASSES: Record<NonNullable<HubTabItem["badgeTone"]>, string> = {
  neutral: "bg-secondary text-muted-foreground",
  amber: "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60",
  crimson: "bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60",
  emerald: "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60",
  cobalt: "bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/60",
};

/**
 * Quiet Hardware Precision — URL-synced underline tab bar for Unified Admin Hubs.
 * Sticky-safe, horizontally scrollable on mobile with subtle arrow controls, 44px touch friendly.
 */
export function HubTabs({
  tabs,
  activeTab,
  onChange,
  paramName = "tab",
  className = "",
}: HubTabsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateArrows = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  }, []);

  useEffect(() => {
    updateArrows();
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener("scroll", updateArrows, { passive: true });
    window.addEventListener("resize", updateArrows);
    return () => {
      el.removeEventListener("scroll", updateArrows);
      window.removeEventListener("resize", updateArrows);
    };
  }, [updateArrows, tabs.length]);

  const selectTab = (tabId: string) => {
    if (onChange) onChange(tabId);
    if (paramName) {
      const next = new URLSearchParams(searchParams?.toString() || "");
      next.set(paramName, tabId);
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    }
  };

  return (
    <div
      className={`w-full min-w-0 border-b border-[var(--border)] bg-[var(--bg)] mb-5 ${className}`}
      role="tablist"
    >
      <div className="relative flex items-center gap-1">
        {canLeft && (
          <button
            type="button"
            onClick={() => scrollRef.current?.scrollBy({ left: -220, behavior: "smooth" })}
            aria-label="Scroll tabs left"
            className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface2)] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 text-[var(--muted)]" />
          </button>
        )}

        <div
          ref={scrollRef}
          className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto scrollbar-none -mb-px"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            const Icon = tab.icon;
            const tone = tab.badgeTone || (active ? "cobalt" : "neutral");
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectTab(tab.id)}
                className={`relative flex items-center gap-1.5 px-3.5 min-h-[42px] text-[13px] whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? "border-[#0057D9] text-[#0057D9] dark:text-blue-400 dark:border-blue-400 font-semibold"
                    : "border-transparent text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--border2)] font-medium"
                }`}
              >
                {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge !== null && tab.badge !== 0 && tab.badge !== "0" && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold leading-none tabular-nums ${BADGE_CLASSES[tone]}`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {canRight && (
          <button
            type="button"
            onClick={() => scrollRef.current?.scrollBy({ left: 220, behavior: "smooth" })}
            aria-label="Scroll tabs right"
            className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface2)] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4 text-[var(--muted)]" />
          </button>
        )}
      </div>
    </div>
  );
}
