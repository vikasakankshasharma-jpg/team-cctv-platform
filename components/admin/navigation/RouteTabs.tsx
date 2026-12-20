"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";

export interface RouteTabItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

interface RouteTabsProps {
  tabs: RouteTabItem[];
  ariaLabel: string;
  className?: string;
}

/**
 * Shared link-based underline tab strip for multi-route Admin Hubs.
 * Provides subtle horizontal scroll arrows on tablet/desktop overflow so tabs never clip silently.
 */
export function RouteTabs({ tabs, ariaLabel, className = "mb-5" }: RouteTabsProps) {
  const pathname = usePathname();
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
  }, [updateArrows, tabs.length, pathname]);

  return (
    <div
      className={`w-full min-w-0 border-b border-[var(--border)] bg-[var(--bg)] ${className}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      <div className="relative flex items-center gap-1">
        {canLeft && (
          <button
            type="button"
            onClick={() => scrollRef.current?.scrollBy({ left: -220, behavior: "smooth" })}
            aria-label="Scroll tabs left"
            className="w-7 h-7 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface2)] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5 text-[var(--muted)]" />
          </button>
        )}

        <div
          ref={scrollRef}
          className="flex-1 min-w-0 flex items-center gap-0.5 overflow-x-auto scrollbar-none -mb-px"
        >
          {tabs.map((tab) => {
            const active = tab.exact
              ? pathname === tab.href
              : pathname === tab.href || pathname.startsWith(tab.href + "/");
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                role="tab"
                aria-selected={active}
                className={`flex items-center gap-1.5 px-3 min-h-[42px] text-[12.5px] whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  active
                    ? "border-[#0057D9] text-[#0057D9] dark:text-blue-400 dark:border-blue-400 font-semibold"
                    : "border-transparent text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--border2)] font-medium"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </div>

        {canRight && (
          <button
            type="button"
            onClick={() => scrollRef.current?.scrollBy({ left: 220, behavior: "smooth" })}
            aria-label="Scroll tabs right"
            className="w-7 h-7 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface2)] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5 text-[var(--muted)]" />
          </button>
        )}
      </div>
    </div>
  );
}
