"use client";

import { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";

interface QuickSearchBarProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  /** Optional count shown inside the box when typing ("12") */
  matchCount?: number;
  /** Bind `/` key to focus when not already inside an input */
  enableSlashShortcut?: boolean;
  className?: string;
  inputClassName?: string;
  ariaLabel?: string;
}

/**
 * Reusable high-contrast search input with instant clear button and optional `/` focus shortcut.
 */
export function QuickSearchBar({
  value,
  onChange,
  placeholder = "Search records...",
  matchCount,
  enableSlashShortcut = false,
  className = "",
  inputClassName = "",
  ariaLabel,
}: QuickSearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!enableSlashShortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [enableSlashShortcut]);

  return (
    <div className={`relative min-w-[190px] ${className}`}>
      <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className={`w-full h-8 pl-8 pr-16 rounded-lg border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-primary/20 transition-all ${inputClassName}`}
      />
      <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
        {value.trim() && typeof matchCount === "number" && (
          <span className="text-[10px] font-mono font-semibold text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
            {matchCount}
          </span>
        )}
        {value ? (
          <button
            type="button"
            onClick={() => {
              onChange("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="w-5 h-5 rounded hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        ) : enableSlashShortcut ? (
          <kbd className="hidden sm:inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded border border-border bg-muted/60 text-[9.5px] font-mono text-muted-foreground pointer-events-none">
            /
          </kbd>
        ) : null}
      </div>
    </div>
  );
}
