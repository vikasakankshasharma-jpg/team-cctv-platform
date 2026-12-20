"use client";

import { useTranslation } from "@/hooks/useTranslation";

interface ProgressBarProps {
  currentStepIndex: number;
  totalSteps: number;
}

export function ProgressBar({ currentStepIndex, totalSteps }: ProgressBarProps) {
  const progress = Math.round(((currentStepIndex + 1) / totalSteps) * 100);
  const { t } = useTranslation();

  return (
    <div className="w-full space-y-2">
      <div className="flex justify-between items-baseline gap-2">
        <div className="min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0057D9] dark:text-blue-400">
            {t("progress_your", "Your Progress")}
          </span>
          <span className="mx-2 text-[#CBD5E1] dark:text-slate-700">·</span>
          <span className="text-xs font-medium text-[#6B7280] dark:text-slate-400">
            {t("progress_question", "Question")}{" "}
            <strong className="text-[#111827] dark:text-white font-semibold tabular-nums">
              {currentStepIndex + 1}
            </strong>{" "}
            {t("progress_of", "of")} {totalSteps}
          </span>
        </div>
        <span
          className="text-sm font-bold font-mono text-[#0057D9] dark:text-blue-400 tabular-nums shrink-0"
          aria-label={t("wz_percent_aria", "{pct} percent complete", { pct: String(progress) })}
        >
          {progress}%
        </span>
      </div>

      {/* Segmented step progress track */}
      <div
        className="flex items-center gap-1"
        role="progressbar"
        aria-label={t("wz_progress_aria", "Wizard progress")}
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div
            key={i}
            className={[
              "flex-1 h-1.5 rounded-sm transition-colors duration-300",
              i <= currentStepIndex
                ? "bg-[#0057D9] dark:bg-blue-500"
                : "bg-[#E2E6ED] dark:bg-slate-800",
            ].join(" ")}
          />
        ))}
      </div>
    </div>
  );
}
