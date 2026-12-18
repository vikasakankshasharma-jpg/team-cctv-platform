"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, TrendingDown, TrendingUp, ChevronDown, ChevronUp, Lock } from "lucide-react";
import type { LockInExposureReport } from "@/lib/quotation-price-drift";

interface LockInExposureBannerProps {
  targetType: "product" | "service";
  productId?: string;
  newUnitCost?: number;
  newUnitSell?: number;
  priceStorageBasis?: string;
  gstRate?: number;
  serviceUpdates?: Record<string, number>;
  enabled?: boolean;
  compact?: boolean;
}

export function LockInExposureBanner({
  targetType,
  productId,
  newUnitCost,
  newUnitSell,
  priceStorageBasis,
  gstRate = 18,
  serviceUpdates,
  enabled = true,
  compact = false,
}: LockInExposureBannerProps) {
  const [exposure, setExposure] = useState<LockInExposureReport | null>(null);
  const [expanded, setExpanded] = useState(false);

  const serviceKey = serviceUpdates ? JSON.stringify(serviceUpdates) : "";

  useEffect(() => {
    if (!enabled) return;
    if (targetType === "product" && !productId) return;

    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/admin/pricing/lock-in-exposure", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetType,
            productId,
            newUnitCost,
            newUnitSell,
            priceStorageBasis,
            gstRate,
            serviceUpdates,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.success && data.exposure) {
          setExposure(data.exposure);
        }
      } catch {
        // Non-blocking advisory
      }
    }, 450);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, targetType, productId, newUnitCost, newUnitSell, priceStorageBasis, gstRate, serviceKey]);

  if (!exposure || exposure.affected_quotes_count === 0) return null;

  const impact = exposure.total_profit_loss_impact;
  const isLoss = impact < 0;
  const isGain = impact > 0;

  return (
    <div
      className={`rounded-xl border ${
        compact ? "p-2.5 text-[11px]" : "p-3.5 text-xs"
      } ${
        isLoss
          ? "bg-rose-50/90 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800/60 text-rose-950 dark:text-rose-200"
          : isGain
          ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800/60 text-emerald-950 dark:text-emerald-200"
          : "bg-amber-50/90 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800/60 text-amber-950 dark:text-amber-200"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {isLoss ? (
            <TrendingDown className="w-4 h-4 text-rose-600 shrink-0" />
          ) : isGain ? (
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <span className="font-extrabold inline-flex items-center gap-1">
            <Lock className="w-3 h-3 shrink-0" />
            <span>
              {exposure.lock_in_days_total}-Day Lock-In Impact: {exposure.affected_quotes_count} Pending Quote(s) ({exposure.affected_units_count} units)
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`font-mono font-black px-2 py-0.5 rounded-full text-[11px] ${
              isLoss
                ? "bg-rose-600 text-white"
                : isGain
                ? "bg-emerald-600 text-white"
                : "bg-amber-600 text-white"
            }`}
          >
            {isLoss
              ? `Loss: -₹${Math.abs(impact).toLocaleString("en-IN")}`
              : isGain
              ? `Gain: +₹${impact.toLocaleString("en-IN")}`
              : `Retail Diff: ${exposure.total_sell_delta >= 0 ? "+" : "-"}₹${Math.abs(exposure.total_sell_delta).toLocaleString("en-IN")}`}
          </span>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-0.5 font-bold underline cursor-pointer text-[11px]"
          >
            <span>{expanded ? "Hide" : "Quotes"}</span>
            {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {expanded && exposure.affected_quotes.length > 0 && (
        <div className="mt-2 pt-2 border-t border-current/15 space-y-1">
          {exposure.affected_quotes.map((aq) => (
            <div key={aq.quote_id} className="flex items-center justify-between gap-2 text-[11px]">
              <Link href={`/admin/leads/${aq.quote_id}`} className="font-bold underline hover:opacity-80 truncate">
                {aq.customer_name} ({aq.quote_id.slice(0, 8)}…) · {aq.days_remaining}d lock
              </Link>
              <span className="font-mono shrink-0">
                {aq.qty}× · {aq.profit_impact < 0 ? `-₹${Math.abs(aq.profit_impact).toLocaleString("en-IN")}` : `+₹${aq.profit_impact.toLocaleString("en-IN")}`}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
