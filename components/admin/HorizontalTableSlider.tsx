"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { ChevronLeft, ChevronRight, MoveHorizontal } from "lucide-react";

interface HorizontalTableSliderProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Provides an explicit top horizontal navigation slider + left/right stepper buttons
 * for wide Admin tables so all columns remain reachable without scrolling to the bottom.
 */
export function HorizontalTableSlider({ children, className = "" }: HorizontalTableSliderProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState({
    scrollLeft: 0,
    maxScroll: 0,
    hasOverflow: false,
  });

  const getScrollContainer = useCallback((): HTMLElement | null => {
    const host = hostRef.current;
    if (!host) return null;
    const inner = host.querySelector<HTMLElement>('[data-slot="table-container"]');
    if (inner && inner.scrollWidth > inner.clientWidth) return inner;
    return host.querySelector<HTMLElement>(".overflow-x-auto") || inner || host;
  }, []);

  const syncMetrics = useCallback(() => {
    const el = getScrollContainer();
    if (!el) return;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    setScrollState({
      scrollLeft: Math.min(el.scrollLeft, max),
      maxScroll: max,
      hasOverflow: max > 4,
    });
  }, [getScrollContainer]);

  useEffect(() => {
    const el = getScrollContainer();
    if (!el) return;

    syncMetrics();
    const onScroll = () => syncMetrics();
    el.addEventListener("scroll", onScroll, { passive: true });

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncMetrics) : null;
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);

    window.addEventListener("resize", syncMetrics);
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro?.disconnect();
      window.removeEventListener("resize", syncMetrics);
    };
  }, [getScrollContainer, syncMetrics, children]);

  const handleSlide = (val: number) => {
    const el = getScrollContainer();
    if (!el) return;
    el.scrollLeft = val;
    syncMetrics();
  };

  const handleStep = (delta: number) => {
    const el = getScrollContainer();
    if (!el) return;
    el.scrollBy({ left: delta, behavior: "smooth" });
  };

  const pct =
    scrollState.maxScroll > 0
      ? Math.round((scrollState.scrollLeft / scrollState.maxScroll) * 100)
      : 0;

  return (
    <div ref={hostRef} className={`w-full min-w-0 ${className}`}>
      {scrollState.hasOverflow && (
        <div className="mb-2.5 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-muted/60 border border-border/80 text-xs">
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground shrink-0">
            <MoveHorizontal className="w-3.5 h-3.5 text-primary" />
            <span>Columns</span>
          </span>
          <button
            type="button"
            onClick={() => handleStep(-280)}
            disabled={scrollState.scrollLeft <= 1}
            aria-label="Scroll table left"
            className="w-7 h-7 rounded-lg border border-border bg-background hover:bg-secondary flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="range"
            min={0}
            max={scrollState.maxScroll}
            value={scrollState.scrollLeft}
            onChange={(e) => handleSlide(Number(e.target.value))}
            aria-label="Horizontal table scroll slider"
            className="flex-1 h-2 accent-primary cursor-pointer"
          />
          <button
            type="button"
            onClick={() => handleStep(280)}
            disabled={scrollState.scrollLeft >= scrollState.maxScroll - 1}
            aria-label="Scroll table right"
            className="w-7 h-7 rounded-lg border border-border bg-background hover:bg-secondary flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="text-[10px] font-mono font-bold text-muted-foreground w-9 text-right shrink-0">
            {pct}%
          </span>
        </div>
      )}
      <div className="rounded-md border w-full min-w-0 overflow-x-auto">
        {children}
      </div>
    </div>
  );
}
