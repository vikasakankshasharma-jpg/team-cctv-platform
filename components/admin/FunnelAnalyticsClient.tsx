"use client";

import { useEffect, useState } from "react";
import { Loader2, TrendingDown, CheckCircle2, Users, Target } from "lucide-react";

interface FunnelData {
  totalStarted: number;
  propertySelected: number;
  cameraCount: number;
  recording: number;
  quoteGenerated: number;
  completionRate: number;
  drops: {
    property: number;
    cameraCount: number;
    recording: number;
    generation: number;
  };
}

export function FunnelAnalyticsClient() {
  const [data, setData] = useState<FunnelData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/analytics/funnel")
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setData(res.data);
        } else {
          setError(res.message || "Failed to load funnel data");
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="p-10 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }
  if (error || !data) {
    return <div className="p-6 text-center text-sm text-red-600 rounded-xl border border-red-200 bg-red-50/40">Error: {error}</div>;
  }

  const funnelSteps = [
    { step: "01", title: "Started Wizard", sub: "Initial landing entry", value: data.totalStarted, drop: 0 },
    { step: "02", title: "Selected Property", sub: "Home / Shop / Office", value: data.propertySelected, drop: data.drops.property },
    { step: "03", title: "Selected Cameras", sub: "Outdoor bullets & indoor domes", value: data.cameraCount, drop: data.drops.cameraCount },
    { step: "04", title: "Recording & Storage", sub: "Days retention & Smart AI", value: data.recording, drop: data.drops.recording },
    { step: "05", title: "Quote Generated", sub: "18% GST-paid instant catalog", value: data.quoteGenerated, drop: data.drops.generation },
  ];

  const highestDropStep = funnelSteps.reduce(
    (max, s) => (s.drop > max.drop ? s : max),
    funnelSteps[0]
  );

  return (
    <div className="space-y-4">
      {/* 4-Card KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-card border border-border p-4">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Wizard Starts</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-foreground mt-2">{data.totalStarted.toLocaleString("en-IN")}</div>
        </div>
        <div className="rounded-xl bg-card border border-border p-4">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Quotes Completed</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-600 mt-2">{data.quoteGenerated.toLocaleString("en-IN")}</div>
        </div>
        <div className="rounded-xl bg-card border border-border p-4">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Completion Rate</span>
            <Target className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-foreground mt-2">{data.completionRate}%</div>
        </div>
        <div className="rounded-xl bg-card border border-border p-4">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Highest Drop-off</span>
            <TrendingDown className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-sm font-bold text-foreground mt-2 truncate">{highestDropStep.title}</div>
          <p className="text-[11px] font-mono text-amber-700 dark:text-amber-400">-{highestDropStep.drop}% drop</p>
        </div>
      </div>

      {/* Dense Conversion Table (Stitch Screen 26) */}
      <div className="rounded-xl bg-card border border-border overflow-hidden">
        <div className="px-4 py-3.5 border-b border-border">
          <h3 className="text-sm font-bold text-foreground">Step-by-Step Quotation Conversion</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Pinpoint exact wizard friction across all customer journeys.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-[11px] font-semibold text-muted-foreground">
                <th className="py-2.5 px-4 w-14">Step</th>
                <th className="py-2.5 px-3">Stage</th>
                <th className="py-2.5 px-3 text-right">Users</th>
                <th className="py-2.5 px-3 text-right">Drop-off</th>
                <th className="py-2.5 px-4 w-48">Retention</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {funnelSteps.map((s) => {
                const retentionPct = data.totalStarted > 0 ? Math.round((s.value / data.totalStarted) * 100) : 0;
                const isFriction = s.drop >= 40;
                return (
                  <tr key={s.step} className={isFriction ? "bg-amber-50/50 dark:bg-amber-950/15" : "hover:bg-secondary/30"}>
                    <td className="py-3 px-4 font-mono font-semibold text-muted-foreground">{s.step}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-foreground flex items-center gap-2">
                        <span>{s.title}</span>
                        {isFriction && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                            Friction
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground">{s.sub}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-foreground">
                      {s.value.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums">
                      {s.drop > 0 ? (
                        <span className={isFriction ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}>
                          -{s.drop}%
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                          <div className="h-full bg-primary rounded-full" style={{ width: `${retentionPct}%` }} />
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-foreground w-9 text-right">
                          {retentionPct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
