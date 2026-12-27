"use client";

import React, { useEffect, useRef, useState } from "react";
import { Calendar, ChevronDown, Clock, RotateCcw } from "lucide-react";
import {
  ALL_PRESETS,
  MODE_CONFIG,
  resolveTimeRangeIST,
  type PresetOption,
  type TimeFilterMode,
  type TimeRangePreset,
  type TimeRangeValue,
} from "@/lib/time-range-filter";

export interface DateFieldOption {
  id: string;
  label: string;
  /** Optional mode override when switching date field (e.g. Created uses "leads", Survey uses "schedule") */
  mode?: TimeFilterMode;
}

interface SmartTimeFilterProps {
  value: TimeRangeValue;
  onChange: (next: TimeRangeValue) => void;
  mode?: TimeFilterMode;
  dateFields?: DateFieldOption[];
  activeDateField?: string;
  onDateFieldChange?: (fieldId: string) => void;
  /** Optional counts shown cleanly as "Showing X of Y" */
  shownCount?: number;
  totalCount?: number;
  /** Allow hour/minute precision inside the Custom Range picker */
  allowTimePrecision?: boolean;
  className?: string;
}

const GROUP_LABELS: Record<PresetOption["group"], string> = {
  quick: "Quick",
  live: "Live / Hours",
  past: "Past Periods",
  upcoming: "Upcoming Schedule",
  financial: "Indian FY & Quarters",
};

export function SmartTimeFilter({
  value,
  onChange,
  mode = "analytics",
  dateFields,
  activeDateField,
  onDateFieldChange,
  shownCount,
  totalCount,
  allowTimePrecision = true,
  className = "",
}: SmartTimeFilterProps) {
  const [open, setOpen] = useState(false);
  const [useTime, setUseTime] = useState(
    Boolean(value.customFrom?.includes("T") || value.customTo?.includes("T"))
  );
  const [draftFrom, setDraftFrom] = useState(value.customFrom || "");
  const [draftTo, setDraftTo] = useState(value.customTo || "");
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftFrom(value.customFrom || "");
    setDraftTo(value.customTo || "");
  }, [value.customFrom, value.customTo]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const effectiveMode =
    dateFields?.find((f) => f.id === activeDateField)?.mode || mode;
  const cfg = MODE_CONFIG[effectiveMode] || MODE_CONFIG.analytics;
  const isCustomOrMoreActive =
    value.preset === "custom" || !cfg.quick.includes(value.preset);
  const resolved = resolveTimeRangeIST(value);

  const groupedMore = (["live", "past", "upcoming", "financial"] as const)
    .map((grp) => ({
      group: grp,
      items: cfg.more
        .map((id) => ALL_PRESETS[id])
        .filter((p) => p && p.group === grp),
    }))
    .filter((g) => g.items.length > 0);

  const applyPreset = (preset: TimeRangePreset) => {
    onChange({ preset });
    setOpen(false);
  };

  const applyCustom = () => {
    if (!draftFrom && !draftTo) {
      applyPreset("all");
      return;
    }
    onChange({
      preset: "custom",
      customFrom: draftFrom || undefined,
      customTo: draftTo || undefined,
    });
    setOpen(false);
  };

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 text-xs ${className}`}
    >
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        {dateFields && dateFields.length > 1 && onDateFieldChange && (
          <select
            aria-label="Date field to filter on"
            value={activeDateField || dateFields[0].id}
            onChange={(e) => {
              onDateFieldChange(e.target.value);
              onChange({ preset: "all" });
            }}
            className="h-8 px-2 rounded-lg border border-border bg-background text-[11px] font-semibold text-foreground outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
          >
            {dateFields.map((f) => (
              <option key={f.id} value={f.id}>
                By: {f.label}
              </option>
            ))}
          </select>
        )}

        {/* Quick Pills (4–5 max to keep UI clean) */}
        <div className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5">
          {cfg.quick.map((presetId) => {
            const p = ALL_PRESETS[presetId];
            const active = value.preset === presetId;
            return (
              <button
                key={presetId}
                type="button"
                onClick={() => applyPreset(presetId)}
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? "bg-[#0057D9] border-[#0057D9] text-white shadow-xs"
                    : presetId === "overdue"
                      ? "bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/30 dark:border-rose-900 dark:text-rose-300"
                      : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/50"
                }`}
              >
                {p.shortLabel}
              </button>
            );
          })}

          {/* More / Custom Popover */}
          <div ref={popRef} className="relative">
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                isCustomOrMoreActive
                  ? "bg-[#0057D9] border-[#0057D9] text-white shadow-xs"
                  : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/50"
              }`}
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isCustomOrMoreActive
                  ? value.preset === "custom"
                    ? resolved.label
                    : ALL_PRESETS[value.preset]?.shortLabel || "More"
                  : "More / Custom"}
              </span>
              <ChevronDown className="w-3 h-3 shrink-0 opacity-80" />
            </button>

            {open && (
              <div className="fixed sm:absolute left-3 right-3 sm:left-0 sm:right-auto mt-2 sm:w-[320px] rounded-xl border border-border bg-popover text-popover-foreground shadow-xl z-50 p-3 space-y-3">
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#0057D9]" />
                    IST Time Range
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    Asia/Kolkata
                  </span>
                </div>

                {groupedMore.map(({ group, items }) => (
                  <div key={group} className="space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {GROUP_LABELS[group]}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => applyPreset(item.id)}
                          className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                            value.preset === item.id
                              ? "bg-[#0057D9] border-[#0057D9] text-white"
                              : "bg-background border-border text-foreground hover:bg-muted"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

                {/* Custom Date / Date-Time Picker */}
                <div className="pt-2 border-t border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Custom Range (IST)
                    </span>
                    {allowTimePrecision && (
                      <label className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={useTime}
                          onChange={(e) => {
                            const next = e.target.checked;
                            setUseTime(next);
                            if (next) {
                              if (draftFrom && !draftFrom.includes("T")) {
                                setDraftFrom(`${draftFrom}T00:00`);
                              }
                              if (draftTo && !draftTo.includes("T")) {
                                setDraftTo(`${draftTo}T23:59`);
                              }
                            } else {
                              setDraftFrom(draftFrom.slice(0, 10));
                              setDraftTo(draftTo.slice(0, 10));
                            }
                          }}
                          className="rounded border-border"
                        />
                        Include Hours
                      </label>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-muted-foreground block mb-0.5">
                        From
                      </label>
                      <input
                        type={useTime ? "datetime-local" : "date"}
                        value={draftFrom}
                        onChange={(e) => setDraftFrom(e.target.value)}
                        className="w-full h-8 px-2 rounded-md border border-border bg-background text-[11px] font-mono outline-none focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground block mb-0.5">
                        To
                      </label>
                      <input
                        type={useTime ? "datetime-local" : "date"}
                        value={draftTo}
                        onChange={(e) => setDraftTo(e.target.value)}
                        className="w-full h-8 px-2 rounded-md border border-border bg-background text-[11px] font-mono outline-none focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setDraftFrom("");
                        setDraftTo("");
                        applyPreset("all");
                      }}
                      className="h-7 px-2.5 rounded-md text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={applyCustom}
                      className="h-7 px-3 rounded-md bg-[#0057D9] hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Apply Range
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {value.preset !== "all" && (
            <button
              type="button"
              onClick={() => applyPreset("all")}
              title="Reset time filter to All Time"
              className="h-8 w-8 rounded-lg border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Right Summary Chip (prevents anyone mistaking filtered counts for missing data) */}
      {(typeof shownCount === "number" || value.preset !== "all") && (
        <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-muted/60 border border-border text-[11px] font-mono text-muted-foreground whitespace-nowrap">
          {typeof shownCount === "number" && typeof totalCount === "number" && (
            <span>
              Showing <strong className="text-foreground">{shownCount}</strong> of{" "}
              <strong className="text-foreground">{totalCount}</strong>
            </span>
          )}
          {typeof shownCount === "number" && typeof totalCount === "number" && (
            <span>·</span>
          )}
          <span className="text-[#0057D9] dark:text-blue-400 font-semibold">
            {resolved.label}
            {value.preset !== "all" ? " · IST" : ""}
          </span>
        </div>
      )}
    </div>
  );
}
