"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Columns3,
  LayoutGrid,
  List,
  Rows3,
  Rows4,
} from "lucide-react";

export type ViewMode = "table" | "cards";
export type RowDensity = "comfortable" | "compact";

export interface ColumnOption {
  id: string;
  label: string;
  required?: boolean;
}

export interface TablePreferences {
  pageSize: number;
  viewMode: ViewMode;
  density: RowDensity;
  hiddenColumns: string[];
}

const DEFAULT_PREFS: TablePreferences = {
  pageSize: 20,
  viewMode: "table",
  density: "comfortable",
  hiddenColumns: [],
};

export function useTablePreferences(
  storageKey: string,
  defaults: Partial<TablePreferences> = {}
) {
  const [prefs, setPrefs] = useState<TablePreferences>({
    ...DEFAULT_PREFS,
    ...defaults,
  });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`team_tbl_prefs:${storageKey}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        setPrefs((prev) => ({
          pageSize:
            typeof parsed.pageSize === "number" && parsed.pageSize > 0
              ? parsed.pageSize
              : prev.pageSize,
          viewMode:
            parsed.viewMode === "cards" || parsed.viewMode === "table"
              ? parsed.viewMode
              : prev.viewMode,
          density:
            parsed.density === "compact" || parsed.density === "comfortable"
              ? parsed.density
              : prev.density,
          hiddenColumns: Array.isArray(parsed.hiddenColumns)
            ? parsed.hiddenColumns
            : prev.hiddenColumns,
        }));
      }
    } catch {
      // Ignore storage access errors
    } finally {
      setHydrated(true);
    }
  }, [storageKey]);

  const updatePrefs = (patch: Partial<TablePreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(`team_tbl_prefs:${storageKey}`, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  };

  const toggleColumn = (colId: string) => {
    setPrefs((prev) => {
      const exists = prev.hiddenColumns.includes(colId);
      const hiddenColumns = exists
        ? prev.hiddenColumns.filter((c) => c !== colId)
        : [...prev.hiddenColumns, colId];
      const next = { ...prev, hiddenColumns };
      try {
        localStorage.setItem(`team_tbl_prefs:${storageKey}`, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  };

  const isColumnVisible = (colId: string) => !prefs.hiddenColumns.includes(colId);

  return { prefs, hydrated, updatePrefs, toggleColumn, isColumnVisible };
}

interface TableViewToolbarProps {
  prefs: TablePreferences;
  onUpdatePrefs: (patch: Partial<TablePreferences>) => void;
  columns?: ColumnOption[];
  onToggleColumn?: (colId: string) => void;
  showViewToggle?: boolean;
  pageSizeOptions?: number[];
  className?: string;
}

export function TableViewToolbar({
  prefs,
  onUpdatePrefs,
  columns,
  onToggleColumn,
  showViewToggle = true,
  pageSizeOptions = [10, 20, 50, 100],
  className = "",
}: TableViewToolbarProps) {
  const [colsOpen, setColsOpen] = useState(false);
  const colsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!colsOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (colsRef.current && !colsRef.current.contains(e.target as Node)) {
        setColsOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [colsOpen]);

  return (
    <div className={`flex flex-wrap items-center gap-1.5 text-[11px] ${className}`}>
      {/* Rows per page */}
      <div className="inline-flex items-center gap-1 bg-background border border-border rounded-lg px-2 h-8">
        <span className="text-muted-foreground font-medium">Rows</span>
        <select
          aria-label="Rows per page"
          value={prefs.pageSize}
          onChange={(e) => onUpdatePrefs({ pageSize: Number(e.target.value) })}
          className="bg-transparent font-mono font-semibold text-foreground outline-none cursor-pointer"
        >
          {pageSizeOptions.map((sz) => (
            <option key={sz} value={sz}>
              {sz}
            </option>
          ))}
        </select>
      </div>

      {/* Density toggle */}
      <button
        type="button"
        onClick={() =>
          onUpdatePrefs({
            density: prefs.density === "compact" ? "comfortable" : "compact",
          })
        }
        title={`Switch to ${prefs.density === "compact" ? "Comfortable" : "Compact"} row height`}
        className="h-8 px-2 rounded-lg border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center gap-1 font-semibold cursor-pointer"
      >
        {prefs.density === "compact" ? (
          <>
            <Rows4 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Compact</span>
          </>
        ) : (
          <>
            <Rows3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Normal</span>
          </>
        )}
      </button>

      {/* Table / Cards view mode toggle (desktop) */}
      {showViewToggle && (
        <div className="hidden lg:inline-flex items-center rounded-lg border border-border bg-background p-0.5 h-8">
          <button
            type="button"
            onClick={() => onUpdatePrefs({ viewMode: "table" })}
            aria-label="Table view"
            title="Table View"
            className={`h-6.5 px-2 rounded-md inline-flex items-center gap-1 cursor-pointer transition-colors ${
              prefs.viewMode === "table"
                ? "bg-[#0057D9] text-white"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdatePrefs({ viewMode: "cards" })}
            aria-label="Cards grid view"
            title="Cards Grid View"
            className={`h-6.5 px-2 rounded-md inline-flex items-center gap-1 cursor-pointer transition-colors ${
              prefs.viewMode === "cards"
                ? "bg-[#0057D9] text-white"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Column visibility picker */}
      {columns && columns.length > 0 && onToggleColumn && (
        <div ref={colsRef} className="relative hidden lg:block">
          <button
            type="button"
            onClick={() => setColsOpen((o) => !o)}
            className={`h-8 px-2 rounded-lg border inline-flex items-center gap-1 font-semibold cursor-pointer ${
              prefs.hiddenColumns.length > 0
                ? "bg-[#EFF6FF] border-blue-300 text-[#0057D9] dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-300"
                : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted"
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span>Columns</span>
            {prefs.hiddenColumns.length > 0 && (
              <span className="font-mono text-[10px]">
                ({columns.length - prefs.hiddenColumns.length}/{columns.length})
              </span>
            )}
          </button>

          {colsOpen && (
            <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-border bg-popover text-popover-foreground shadow-lg z-40 p-2 space-y-1">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Show Columns
              </div>
              {columns.map((col) => {
                const checked = !prefs.hiddenColumns.includes(col.id);
                return (
                  <label
                    key={col.id}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-md text-xs select-none ${
                      col.required
                        ? "opacity-60 cursor-not-allowed"
                        : "hover:bg-muted cursor-pointer"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={col.required}
                      onChange={() => onToggleColumn(col.id)}
                      className="rounded border-border"
                    />
                    <span className="truncate">{col.label}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface PaginationFooterProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (nextPage: number) => void;
  className?: string;
}

export function PaginationFooter({
  page,
  pageSize,
  totalItems,
  onPageChange,
  className = "",
}: PaginationFooterProps) {
  if (totalItems === 0) return null;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  const pageNumbers: number[] = [];
  const winStart = Math.max(1, safePage - 2);
  const winEnd = Math.min(totalPages, winStart + 4);
  for (let i = Math.max(1, winEnd - 4); i <= winEnd; i++) {
    pageNumbers.push(i);
  }

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border text-xs ${className}`}
    >
      <div className="text-muted-foreground font-mono tabular-nums">
        Showing <strong className="text-foreground">{start}–{end}</strong> of{" "}
        <strong className="text-foreground">{totalItems}</strong>
        {totalPages > 1 && (
          <span className="ml-1.5 text-[11px]">
            (Page {safePage} / {totalPages})
          </span>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="h-8 px-2.5 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 font-semibold cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Prev</span>
          </button>

          {pageNumbers.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => onPageChange(num)}
              className={`h-8 min-w-[32px] px-2 rounded-lg border font-mono font-semibold text-xs cursor-pointer transition-colors ${
                num === safePage
                  ? "bg-[#0057D9] border-[#0057D9] text-white"
                  : "border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {num}
            </button>
          ))}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="h-8 px-2.5 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 font-semibold cursor-pointer"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
