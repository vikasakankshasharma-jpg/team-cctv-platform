"use client";

import { Check } from "lucide-react";
import { motion } from "framer-motion";
import { useTranslation } from "@/hooks/useTranslation";

interface OptionCardProps {
  label: string;
  isSelected: boolean;
  isMulti?: boolean;
  onClick: () => void;
  prospectiveCount?: number | null;
  isDisabled?: boolean;
}

export function OptionCard({ label, isSelected, isMulti, onClick, prospectiveCount, isDisabled = false }: OptionCardProps) {
  const { t } = useTranslation();

  return (
    <motion.button
      whileTap={isDisabled ? {} : { scale: 0.99 }}
      onClick={isDisabled ? undefined : onClick}
      disabled={isDisabled}
      role={isMulti ? "checkbox" : "radio"}
      aria-checked={isSelected}
      aria-disabled={isDisabled}
      className={[
        "relative w-full min-h-[56px] flex items-center gap-3.5 px-4 py-3.5 rounded-xl text-left select-none transition-colors",
        isDisabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        isSelected && !isDisabled
          ? "bg-[#EFF6FF] dark:bg-blue-950/40 border-2 border-[#0057D9] dark:border-blue-500"
          : isDisabled
            ? "bg-[#F3F4F6] dark:bg-slate-900/50 border border-[#E2E6ED] dark:border-slate-800"
            : "bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 hover:border-[#0057D9]/50 dark:hover:border-blue-500/50",
      ].join(" ")}
    >
      <div
        className={[
          "w-7 h-7 rounded-lg shrink-0 flex items-center justify-center transition-colors border",
          isSelected && !isDisabled
            ? "bg-[#0057D9] border-[#0057D9] text-white"
            : "bg-[#F7F8FA] dark:bg-slate-900 border-[#CBD5E1] dark:border-slate-700 text-transparent",
        ].join(" ")}
      >
        <Check className="w-3.5 h-3.5 stroke-[2.75]" />
      </div>

      <div className="flex-1 min-w-0">
        <span
          className={[
            "block text-[14.5px] leading-snug",
            isSelected && !isDisabled
              ? "font-semibold text-[#0F172A] dark:text-white"
              : "font-medium text-[#111827] dark:text-slate-100",
          ].join(" ")}
        >
          {label}
        </span>
        {isDisabled && (
          <span className="block text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
            {t("opt_not_avail", "Not available with current selection")}
          </span>
        )}
        {isMulti && !isSelected && !isDisabled && (
          <span className="block text-[11px] font-medium text-[#6B7280] dark:text-slate-400 mt-0.5">
            {t("opt_tap_select", "Tap to select")}
          </span>
        )}
        {isMulti && isSelected && !isDisabled && (
          <span className="block text-[11px] font-semibold text-[#0057D9] dark:text-blue-400 mt-0.5">
            {t("opt_added", "✓ Added")}
          </span>
        )}
      </div>

      {prospectiveCount !== undefined && prospectiveCount !== null && (
        <div
          className={[
            "shrink-0 px-2 py-0.5 rounded-md text-[11px] font-semibold font-mono tabular-nums border",
            prospectiveCount === 0
              ? "bg-[#F3F4F6] dark:bg-slate-900 text-[#6B7280] border-[#E2E6ED] dark:border-slate-800"
              : isSelected
                ? "bg-[#0057D9] text-white border-[#0057D9]"
                : "bg-white dark:bg-[#0B0E14] text-[#0057D9] dark:text-blue-400 border-[#CBD5E1] dark:border-slate-700",
          ].join(" ")}
        >
          {prospectiveCount} {prospectiveCount === 1 ? t("opt_count_single", "Option") : t("opt_count_multi", "Options")}
        </div>
      )}
    </motion.button>
  );
}
