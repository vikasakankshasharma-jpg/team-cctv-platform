"use client";

import { useEffect, useRef, useState } from "react";
import { Info, AlertTriangle } from "lucide-react";
import { getButtonHelp } from "@/lib/help/help-registry";

interface ActionHelpTooltipProps {
  /** Registry lookup: pageId + actionId */
  pageId?: string;
  actionId?: string;
  /** Inline override props (or standalone usage without registry entry) */
  title?: string;
  body?: string;
  nextStep?: string;
  warning?: string;
  ariaLabel?: string;
  className?: string;
}

export function ActionHelpTooltip({
  pageId,
  actionId,
  title,
  body,
  nextStep,
  warning,
  ariaLabel,
  className = "",
}: ActionHelpTooltipProps) {
  const fromRegistry = pageId && actionId ? getButtonHelp(pageId, actionId) : undefined;
  const resolvedTitle = title || fromRegistry?.label;
  const resolvedBody = body || fromRegistry?.whatItDoes;
  const resolvedNext = nextStep || fromRegistry?.nextStep;
  const resolvedWarning = warning || fromRegistry?.warning;

  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placeAbove: boolean } | null>(
    null,
  );
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const computeCoords = () => {
    const btn = btnRef.current;
    if (!btn || typeof window === "undefined") return;
    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const popWidth = Math.min(280, vw - 24);
    const placeAbove = rect.top > 180;
    const centeredLeft = rect.left + rect.width / 2 - popWidth / 2;
    const clampedLeft = Math.max(12, Math.min(vw - popWidth - 12, centeredLeft));
    const top = placeAbove ? rect.top - 8 : rect.bottom + 8;
    setCoords({ top, left: clampedLeft, placeAbove });
  };

  useEffect(() => {
    if (!open) return;
    computeCoords();
    const onOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target)) return;
      if (popRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onMove = () => computeCoords();
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("touchstart", onOutside);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("touchstart", onOutside);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  if (!resolvedTitle && !resolvedBody) return null;

  return (
    <span className={`inline-flex items-center align-middle ${className}`}>
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setOpen((v) => !v);
        }}
        onMouseEnter={() => {
          if (typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches) {
            setOpen(true);
          }
        }}
        onMouseLeave={() => {
          if (typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches) {
            setOpen(false);
          }
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={ariaLabel || `Help: ${resolvedTitle || "Info"}`}
        aria-expanded={open}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full text-slate-400 hover:text-[#0057D9] dark:text-slate-400 dark:hover:text-blue-400 focus:outline-none focus:ring-2 focus:ring-[#0057D9]/40 transition-colors cursor-pointer"
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {open && coords && (
        <div
          ref={popRef}
          role="tooltip"
          style={{
            position: "fixed",
            left: coords.left,
            top: coords.top,
            width: "min(280px, calc(100vw - 24px))",
            transform: coords.placeAbove ? "translateY(-100%)" : "translateY(0)",
          }}
          className="z-[9998] rounded-xl bg-[#0F172A] text-white border border-slate-700/80 shadow-xl px-3.5 py-2.5 text-left pointer-events-auto"
        >
          {resolvedTitle && (
            <p className="text-xs font-bold leading-snug text-white">{resolvedTitle}</p>
          )}
          {resolvedBody && (
            <p className="mt-1 text-[11.5px] leading-snug text-slate-200">{resolvedBody}</p>
          )}
          {resolvedNext && (
            <p className="mt-1 text-[11px] leading-snug text-blue-300">
              Next: <span className="text-slate-200">{resolvedNext}</span>
            </p>
          )}
          {resolvedWarning && (
            <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFFBEB] text-[#B45309] text-[10.5px] font-bold">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>{resolvedWarning}</span>
            </div>
          )}
        </div>
      )}
    </span>
  );
}
