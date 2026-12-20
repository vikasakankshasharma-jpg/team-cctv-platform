"use client";

import { useEffect, useState } from "react";
import { Loader2, AlertCircle, Package, TrendingDown } from "lucide-react";

export function AnalyticsInsightsTab() {
  const [rejections, setRejections] = useState<{ logs: any[]; breakdown: Record<string, number> } | null>(null);
  const [products, setProducts] = useState<{
    mostRecommended: { name: string; count: number; totalRevenue: number }[];
    highestGrossing: { name: string; count: number; totalRevenue: number }[];
    attachmentRate: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/analytics/rejections").then((r) => r.json()).catch(() => null),
      fetch("/api/analytics/products").then((r) => r.json()).catch(() => null),
    ])
      .then(([rejJson, prodJson]) => {
        if (rejJson?.success) setRejections(rejJson.data);
        if (prodJson?.success) setProducts(prodJson.data);
        if (!rejJson?.success && !prodJson?.success) {
          setError("Unable to load rejection and product demand analytics.");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-10 flex items-center justify-center gap-2 text-sm text-[var(--muted)]">
        <Loader2 className="w-4 h-4 animate-spin text-[#0057D9]" />
        Loading demand &amp; rejection insights...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 flex items-center gap-2 text-sm text-red-700">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  const breakdownEntries = Object.entries(rejections?.breakdown || {}).sort((a, b) => b[1] - a[1]);
  const maxRej = Math.max(1, ...breakdownEntries.map(([, v]) => v));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left: Lost-Lead & Rejection Reasons */}
      <div className="lg:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
            <TrendingDown className="w-4 h-4 text-amber-600" />
            Rejection &amp; Drop Reasons
          </h2>
          <span className="text-[11px] font-mono text-[var(--muted)]">
            {rejections?.logs?.length || 0} logged
          </span>
        </div>

        {breakdownEntries.length === 0 ? (
          <p className="text-xs text-[var(--muted)] py-6 text-center">
            No rejection reasons recorded yet.
          </p>
        ) : (
          <div className="space-y-3">
            {breakdownEntries.map(([reason, count]) => (
              <div key={reason} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text)] truncate pr-2">{reason}</span>
                  <span className="font-mono font-semibold text-[var(--muted)] tabular-nums">{count}</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--surface2)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-500"
                    style={{ width: `${Math.round((count / maxRej) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right: Product Demand & Accessory Attachment */}
      <div className="lg:col-span-7 space-y-4">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Cable &amp; Accessory Attachment Rate
            </div>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Share of generated quotes including cabling or connectors.
            </p>
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[#0057D9] dark:text-blue-400">
            {products?.attachmentRate ?? 0}%
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border)] flex items-center gap-2 text-sm font-bold text-[var(--text)]">
            <Package className="w-4 h-4 text-[#0057D9]" />
            Top Quoted Products (Revenue)
          </div>
          <div className="divide-y divide-[var(--border)] text-xs">
            {(products?.highestGrossing || []).length === 0 ? (
              <div className="p-6 text-center text-[var(--muted)]">No product demand data yet.</div>
            ) : (
              products!.highestGrossing.map((p, idx) => (
                <div key={idx} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text)] truncate">{p.name}</div>
                    <div className="text-[11px] text-[var(--muted)] font-mono">{p.count} unit(s) quoted</div>
                  </div>
                  <div className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                    ₹{Math.round(p.totalRevenue || 0).toLocaleString("en-IN")}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
