"use client";

import { getDemoKind, type DemoDataFilter, type DemoFlagCarrier } from "@/lib/demo/demo-flags";

export function DemoBadge({ record, className = "" }: { record?: DemoFlagCarrier | null; className?: string }) {
  const kind = getDemoKind(record);
  if (!kind) return null;
  if (kind === "legacy") {
    return (
      <span
        title="Existing pre-launch trial record tagged reversibly (demo_batch: legacy_trial_tag_v1)"
        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide uppercase bg-slate-100 text-slate-600 border border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600 whitespace-nowrap ${className}`}
      >
        LEGACY DEMO
      </span>
    );
  }
  return (
    <span
      title="Synthetic real-world scenario record (is_demo: true · zero real SMS/WhatsApp/Razorpay)"
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide uppercase bg-violet-50 text-violet-700 border border-violet-300 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-700 whitespace-nowrap ${className}`}
    >
      DEMO
    </span>
  );
}

export function DemoFilterToggle({
  value,
  onChange,
  counts,
}: {
  value: DemoDataFilter;
  onChange: (next: DemoDataFilter) => void;
  counts?: { all: number; real: number; demo: number };
}) {
  const opts: { id: DemoDataFilter; label: string }[] = [
    { id: "all", label: counts ? `All (${counts.all})` : "All" },
    { id: "real", label: counts ? `Real (${counts.real})` : "Real Only" },
    { id: "demo", label: counts ? `Demo (${counts.demo})` : "Demo Only" },
  ];
  return (
    <div
      className="inline-flex items-center rounded-md border border-border bg-white dark:bg-zinc-900 p-0.5 text-[11px] font-semibold"
      role="group"
      aria-label="Filter Demo vs Real records"
    >
      {opts.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`px-2 py-1 rounded cursor-pointer transition-colors whitespace-nowrap ${
            value === o.id
              ? o.id === "demo"
                ? "bg-violet-600 text-white"
                : o.id === "real"
                  ? "bg-emerald-600 text-white"
                  : "bg-[#0057D9] text-white"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
