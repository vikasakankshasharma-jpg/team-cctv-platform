"use client";

export function ServiceMarginBadge({ price, cost }: { price: number; cost: number }) {
  const p = Number(price) || 0;
  const c = Number(cost) || 0;
  const profit = p - c;
  const pct = p > 0 ? (profit / p) * 100 : 0;

  if (p === 0 && c === 0) {
    return <span className="text-[10px] text-muted-foreground font-mono">₹0 (0%)</span>;
  }
  if (profit < 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20 font-mono whitespace-nowrap">
        -₹{Math.abs(profit).toFixed(0)} ({pct.toFixed(0)}%)
      </span>
    );
  }
  if (pct >= 30) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 font-mono whitespace-nowrap">
        +₹{profit.toFixed(0)} ({pct.toFixed(0)}%)
      </span>
    );
  }
  if (pct >= 15) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 font-mono whitespace-nowrap">
        +₹{profit.toFixed(0)} ({pct.toFixed(0)}%)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-600 dark:text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded border border-sky-500/20 font-mono whitespace-nowrap">
      +₹{profit.toFixed(0)} ({pct.toFixed(0)}%)
    </span>
  );
}
