"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { LucideIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import {
  Grid3x3, MapPin, Zap, Workflow, Link2, IndianRupee,
  Package, Database, FileSpreadsheet, HeartPulse,
  Users, Calendar, ShieldCheck, Navigation,
  TrendingUp, FileBox, LayoutGrid, BadgePercent,
  Truck, HardHat, Clock, Settings2, CreditCard
} from "lucide-react";

export interface SubNavItem {
  name: string;
  href: string;
  icon?: LucideIcon;
  badge?: string;
}

export function AdminSubNavStrip({ items }: { items: SubNavItem[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const stripRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollArrows = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollArrows();
    const el = stripRef.current;
    if (!el) return;
    el.addEventListener("scroll", updateScrollArrows, { passive: true });
    window.addEventListener("resize", updateScrollArrows);
    return () => {
      el.removeEventListener("scroll", updateScrollArrows);
      window.removeEventListener("resize", updateScrollArrows);
    };
  }, [updateScrollArrows, items.length]);

  return (
    <div className="w-full min-w-0 border-b border-border/80 bg-[var(--bg)]/95 backdrop-blur-md sticky top-0 z-30 mb-5 pt-1">
      <div className="relative flex items-center gap-1">
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => stripRef.current?.scrollBy({ left: -200, behavior: "smooth" })}
            aria-label="Scroll sub-navigation left"
            className="w-7 h-7 rounded-lg border border-border bg-card hover:bg-secondary flex items-center justify-center shrink-0 shadow-xs cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
        <div ref={stripRef} className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2 px-1">
        {items.map((item) => {
          let isActive = false;
          if (item.href.includes("?")) {
            const [itemPath, itemQuery] = item.href.split("?");
            const urlQuery = searchParams.toString();
            isActive = pathname === itemPath && urlQuery.includes(itemQuery);
          } else {
            isActive = pathname === item.href;
          }

          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap leading-snug transition-all shrink-0 active:scale-95 ${
                isActive
                  ? "bg-primary text-primary-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/60"
              }`}
            >
              {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
              <span>{item.name}</span>
              {item.badge && (
                <span
                  className={`text-[9.5px] px-1.5 py-0.2 rounded-full font-bold uppercase tracking-wider ${
                    isActive
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
        </div>
        {canScrollRight && (
          <button
            type="button"
            onClick={() => stripRef.current?.scrollBy({ left: 200, behavior: "smooth" })}
            aria-label="Scroll sub-navigation right"
            className="w-7 h-7 rounded-lg border border-border bg-card hover:bg-secondary flex items-center justify-center shrink-0 shadow-xs cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}

// ─── 1. PRICING & MARGINS SUB-NAV ─────────────────────────────────────────────
// Superseded by the 4-pillar collapsible Sidebar & Cmd+K OmniSearch.
// Preserved as exported components so existing route imports remain compatible with zero vertical bloat.
export function PricingSubNav() {
  return null;
}

export function CatalogSubNav() {
  return null;
}

export function CrmSubNav() {
  return null;
}

export function FinanceSubNav() {
  return null;
}

export function OperationsSubNav() {
  return null;
}

export function PipelineSubNav() {
  return null;
}

export function GrowthSubNav() {
  return null;
}
