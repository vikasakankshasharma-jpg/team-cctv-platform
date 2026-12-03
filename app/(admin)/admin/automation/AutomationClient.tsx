"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Clock,
  Play,
  RefreshCw,
  ShieldCheck,
  Check,
  AlertTriangle,
  History,
  FileText,
  ArrowRight,
  Sliders,
} from "lucide-react";
import type {
  AutomationJobDefinition,
  AutomationJobConfig,
  AutomationFrequency,
  AutomationCategory,
} from "@/lib/automation/cron-registry";

const WEEKDAY_OPTIONS = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
];

const FREQUENCY_LABELS: Record<AutomationFrequency, string> = {
  every_30m: "Every 30 Mins",
  hourly: "Every 1 Hour",
  every_6h: "Every 6 Hours",
  daily: "Once Daily (IST)",
  twice_daily: "Twice Daily (IST)",
  weekly: "Weekly (IST)",
  manual: "Manual Only",
};

function isTimeInQuietHours(hhmm: string): boolean {
  const [hStr, mStr] = (hhmm || "09:00").split(":");
  const mins = (parseInt(hStr, 10) || 0) * 60 + (parseInt(mStr, 10) || 0);
  return mins >= 21 * 60 + 30 || mins < 8 * 60;
}

export default function AutomationClient() {
  const [definitions, setDefinitions] = useState<AutomationJobDefinition[]>([]);
  const [jobs, setJobs] = useState<Record<string, AutomationJobConfig>>({});
  const [savedJobs, setSavedJobs] = useState<Record<string, AutomationJobConfig>>({});
  const [runLogs, setRunLogs] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [lastHeartbeatAt, setLastHeartbeatAt] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<AutomationCategory | "All">("All");
  const [activeLogTab, setActiveLogTab] = useState<"runs" | "audit">("runs");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [savingJobId, setSavingJobId] = useState<string | null>(null);
  const [togglingJobId, setTogglingJobId] = useState<string | null>(null);
  const [triggeringJobId, setTriggeringJobId] = useState<string | null>(null);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState("");

  const dirtyIdsRef = useRef<Set<string>>(new Set());

  const stampTime = useCallback(() => {
    try {
      setLastUpdatedLabel(
        new Date().toLocaleTimeString("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        })
      );
    } catch {
      // Ignore formatting error
    }
  }, []);

  const dirtyJobIds = useMemo(() => {
    const dirty = new Set<string>();
    for (const def of definitions) {
      const cur = jobs[def.id];
      const orig = savedJobs[def.id];
      if (!cur || !orig) continue;
      const timesSame =
        JSON.stringify(cur.schedule_times || []) === JSON.stringify(orig.schedule_times || []);
      if (
        cur.frequency !== orig.frequency ||
        !timesSame ||
        cur.schedule_day_of_week !== orig.schedule_day_of_week ||
        cur.quiet_hours_enforced !== orig.quiet_hours_enforced
      ) {
        dirty.add(def.id);
      }
    }
    return dirty;
  }, [definitions, jobs, savedJobs]);

  useEffect(() => {
    dirtyIdsRef.current = dirtyJobIds;
  }, [dirtyJobIds]);

  const fetchAll = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setIsRefreshing(true);
      try {
        const res = await fetch("/api/admin/automation/schedules", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Failed to load automation schedules");
        }
        setDefinitions(data.definitions || []);
        setSavedJobs(data.jobs || {});
        setJobs((prev) => {
          const next = { ...(data.jobs || {}) };
          // Preserve any unsaved local schedule drafts
          dirtyIdsRef.current.forEach((id) => {
            if (prev[id]) {
              next[id] = {
                ...prev[id],
                enabled: data.jobs[id]?.enabled ?? prev[id].enabled,
                last_run_at: data.jobs[id]?.last_run_at,
                last_run_status: data.jobs[id]?.last_run_status,
                last_run_message: data.jobs[id]?.last_run_message,
              };
            }
          });
          return next;
        });
        setRunLogs(data.run_logs || []);
        setAuditLogs(data.audit_logs || []);
        setLastHeartbeatAt(data.last_heartbeat_at || null);
        stampTime();
        if (!opts?.silent) {
          if (dirtyIdsRef.current.size > 0) {
            toast.info("Refreshed server logs. Unsaved schedule edits were kept.");
          }
        }
      } catch (err: any) {
        if (!opts?.silent) {
          toast.error(err?.message || "Failed to load schedules");
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [stampTime]
  );

  useEffect(() => {
    fetchAll({ silent: true });
    const onMasterRefresh = () => fetchAll({ silent: false });
    const onVisible = () => {
      if (document.visibilityState === "visible") fetchAll({ silent: true });
    };
    window.addEventListener("admin:master-refresh", onMasterRefresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("admin:master-refresh", onMasterRefresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchAll]);

  const handleToggleJob = async (jobId: string) => {
    const cur = jobs[jobId];
    if (!cur || togglingJobId) return;
    const prevEnabled = cur.enabled;
    const nextEnabled = !prevEnabled;

    setTogglingJobId(jobId);
    setJobs((p) => ({ ...p, [jobId]: { ...p[jobId], enabled: nextEnabled } }));
    setSavedJobs((p) => ({ ...p, [jobId]: { ...p[jobId], enabled: nextEnabled } }));

    try {
      const res = await fetch("/api/admin/automation/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, patch: { enabled: nextEnabled } }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update toggle");
      }
      setSavedJobs((p) => ({ ...p, [jobId]: data.job }));
      setJobs((p) => ({ ...p, [jobId]: { ...p[jobId], enabled: data.job.enabled } }));
      toast.success(data.message);
      fetchAll({ silent: true });
    } catch (err: any) {
      setJobs((p) => ({ ...p, [jobId]: { ...p[jobId], enabled: prevEnabled } }));
      setSavedJobs((p) => ({ ...p, [jobId]: { ...p[jobId], enabled: prevEnabled } }));
      toast.error(err?.message || "Failed to toggle automation");
    } finally {
      setTogglingJobId(null);
    }
  };

  const handleSaveJob = async (jobId: string) => {
    const cur = jobs[jobId];
    if (!cur) return;
    setSavingJobId(jobId);
    try {
      const res = await fetch("/api/admin/automation/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId,
          patch: {
            frequency: cur.frequency,
            schedule_times: cur.schedule_times,
            schedule_day_of_week: cur.schedule_day_of_week,
            quiet_hours_enforced: cur.quiet_hours_enforced,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save schedule");
      }
      setSavedJobs((p) => ({ ...p, [jobId]: data.job }));
      setJobs((p) => ({ ...p, [jobId]: data.job }));
      toast.success(data.message);
      fetchAll({ silent: true });
    } catch (err: any) {
      toast.error(err?.message || "Failed to save schedule");
    } finally {
      setSavingJobId(null);
    }
  };

  const handleRunNow = async (def: AutomationJobDefinition) => {
    if (triggeringJobId) return;
    if (
      def.customerFacing &&
      !window.confirm(
        `Run "${def.name}" immediately?\n\nThis sends live customer WhatsApp/follow-up checks right now.`
      )
    ) {
      return;
    }

    setTriggeringJobId(def.id);
    const toastId = toast.loading(`Executing ${def.name}...`);
    try {
      const res = await fetch("/api/admin/automation/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: def.id }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`${def.name}: ${data.message}`, { id: toastId });
      } else {
        toast.error(`${def.name}: ${data.error || data.message || "Execution failed"}`, {
          id: toastId,
        });
      }
      fetchAll({ silent: true });
    } catch (err: any) {
      toast.error(err?.message || "Trigger failed", { id: toastId });
    } finally {
      setTriggeringJobId(null);
    }
  };

  const activeCount = useMemo(
    () => definitions.filter((d) => jobs[d.id]?.enabled).length,
    [definitions, jobs]
  );

  const categories: Array<AutomationCategory | "All"> = [
    "All",
    "Catalog & Pricing",
    "Customer Messaging",
    "Operations & Alerts",
    "Finance & Analytics",
    "AI & Learning",
  ];

  const visibleDefs = useMemo(
    () =>
      selectedCategory === "All"
        ? definitions
        : definitions.filter((d) => d.category === selectedCategory),
    [definitions, selectedCategory]
  );

  return (
    <div className="bg-background min-h-screen pb-24">
      <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-md border-b border-border shadow-sm">
        <div className="max-w-[1600px] mx-auto px-6 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Central Automation & Schedules</h1>
              <p className="text-sm text-muted-foreground">
                Control all 8 scheduled events, IST timings, customer quiet hours, and manual triggers from one console.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {lastUpdatedLabel && (
              <span className="text-xs text-muted-foreground font-mono bg-muted/40 px-2.5 py-1.5 rounded-lg border border-border/70">
                Updated: {lastUpdatedLabel} IST
              </span>
            )}
            <button
              type="button"
              onClick={() => fetchAll({ silent: false })}
              disabled={isRefreshing}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-indigo-500 ${isRefreshing ? "animate-spin" : ""}`} />
              {isRefreshing ? "Refreshing..." : "Refresh Panel"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto p-6 space-y-6">
        {/* Top KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl border bg-card shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Active Automations
              </p>
              <p className="text-2xl font-bold mt-1 text-emerald-500">
                {activeCount} / {definitions.length || 8}
              </p>
            </div>
            <Sliders className="w-7 h-7 text-muted-foreground/30" />
          </div>

          <div className="p-5 rounded-2xl border bg-card shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Customer Quiet Hours
              </p>
              <p className="text-lg font-bold mt-1 text-indigo-500">21:30 – 08:00 IST</p>
            </div>
            <ShieldCheck className="w-7 h-7 text-muted-foreground/30" />
          </div>

          <div className="p-5 rounded-2xl border bg-card shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Scheduler Heartbeat
              </p>
              <p className="text-sm font-bold mt-1 font-mono">
                {lastHeartbeatAt
                  ? new Date(lastHeartbeatAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
                  : "Awaiting 15m cron ping"}
              </p>
            </div>
            <Clock className="w-7 h-7 text-muted-foreground/30" />
          </div>

          <div className="p-5 rounded-2xl border bg-card shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Recent Executions
              </p>
              <p className="text-2xl font-bold mt-1">{runLogs.length}</p>
            </div>
            <History className="w-7 h-7 text-muted-foreground/30" />
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-2 flex-wrap">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                selectedCategory === cat
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Job Cards Grid */}
        {isLoading ? (
          <div className="py-16 text-center text-muted-foreground">Loading automation schedules...</div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {visibleDefs.map((def) => {
              const cfg = jobs[def.id];
              if (!cfg) return null;
              const isDirty = dirtyJobIds.has(def.id);
              const isSaving = savingJobId === def.id;
              const isToggling = togglingJobId === def.id;
              const isTriggering = triggeringJobId === def.id;
              const showsTime =
                cfg.frequency === "daily" || cfg.frequency === "twice_daily" || cfg.frequency === "weekly";
              const quietWarning =
                def.customerFacing &&
                cfg.quiet_hours_enforced &&
                showsTime &&
                (cfg.schedule_times || []).some((t) => isTimeInQuietHours(t));

              return (
                <div
                  key={def.id}
                  className={`p-5 rounded-2xl border bg-card shadow-sm flex flex-col justify-between gap-4 transition-all ${
                    isDirty ? "border-amber-400/70 ring-1 ring-amber-400/30" : ""
                  }`}
                >
                  <div className="space-y-3">
                    {/* Title + Toggle */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-muted text-muted-foreground border">
                            {def.category}
                          </span>
                          {def.customerFacing && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                              Customer Messaging
                            </span>
                          )}
                          {isDirty && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                              Unsaved
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold">{def.name}</h3>
                        <p className="text-xs text-muted-foreground leading-relaxed">{def.description}</p>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleJob(def.id)}
                          disabled={isToggling}
                          aria-label={`Toggle ${def.name}`}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-60 ${
                            cfg.enabled ? "bg-emerald-500" : "bg-muted-foreground/30"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              cfg.enabled ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                        <span className="text-[10px] font-semibold text-muted-foreground">
                          {isToggling ? "Saving..." : cfg.enabled ? "ACTIVE" : "PAUSED"}
                        </span>
                      </div>
                    </div>

                    {/* Schedule Controls */}
                    <div className="p-3.5 rounded-xl bg-muted/25 border space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                            Frequency
                          </label>
                          <select
                            value={cfg.frequency}
                            onChange={(e) => {
                              const nextFreq = e.target.value as AutomationFrequency;
                              setJobs((p) => {
                                const curTimes = p[def.id].schedule_times || ["09:00"];
                                const nextTimes =
                                  nextFreq === "twice_daily" && curTimes.length < 2
                                    ? [curTimes[0] || "08:30", "19:30"]
                                    : nextFreq !== "twice_daily"
                                    ? [curTimes[0] || "09:00"]
                                    : curTimes;
                                return {
                                  ...p,
                                  [def.id]: {
                                    ...p[def.id],
                                    frequency: nextFreq,
                                    schedule_times: nextTimes,
                                  },
                                };
                              });
                            }}
                            className="w-full bg-background border rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                          >
                            {def.allowedFrequencies.map((f) => (
                              <option key={f} value={f}>
                                {FREQUENCY_LABELS[f]}
                              </option>
                            ))}
                          </select>
                        </div>

                        {cfg.frequency === "weekly" && (
                          <div>
                            <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                              Weekday (IST)
                            </label>
                            <select
                              value={cfg.schedule_day_of_week}
                              onChange={(e) =>
                                setJobs((p) => ({
                                  ...p,
                                  [def.id]: {
                                    ...p[def.id],
                                    schedule_day_of_week: parseInt(e.target.value, 10),
                                  },
                                }))
                              }
                              className="w-full bg-background border rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                            >
                              {WEEKDAY_OPTIONS.map((w) => (
                                <option key={w.value} value={w.value}>
                                  {w.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {showsTime && (
                          <div>
                            <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                              {cfg.frequency === "twice_daily" ? "Slot 1 (IST)" : "Time (IST)"}
                            </label>
                            <input
                              type="time"
                              value={cfg.schedule_times[0] || "09:00"}
                              onChange={(e) =>
                                setJobs((p) => {
                                  const next = [...(p[def.id].schedule_times || ["09:00"])];
                                  next[0] = e.target.value;
                                  return {
                                    ...p,
                                    [def.id]: { ...p[def.id], schedule_times: next },
                                  };
                                })
                              }
                              className="w-full bg-background border rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                            />
                          </div>
                        )}

                        {cfg.frequency === "twice_daily" && (
                          <div>
                            <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                              Slot 2 (IST)
                            </label>
                            <input
                              type="time"
                              value={cfg.schedule_times[1] || "19:30"}
                              onChange={(e) =>
                                setJobs((p) => {
                                  const next = [...(p[def.id].schedule_times || ["08:30", "19:30"])];
                                  next[1] = e.target.value;
                                  return {
                                    ...p,
                                    [def.id]: { ...p[def.id], schedule_times: next },
                                  };
                                })
                              }
                              className="w-full bg-background border rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                            />
                          </div>
                        )}
                      </div>

                      {def.customerFacing && (
                        <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                          <label className="flex items-center gap-2 cursor-pointer text-xs">
                            <input
                              type="checkbox"
                              checked={cfg.quiet_hours_enforced}
                              onChange={(e) =>
                                setJobs((p) => ({
                                  ...p,
                                  [def.id]: {
                                    ...p[def.id],
                                    quiet_hours_enforced: e.target.checked,
                                  },
                                }))
                              }
                              className="rounded border-border text-indigo-600"
                            />
                            <span className="font-medium">
                              Enforce Customer Quiet Hours (block 21:30 – 08:00 IST)
                            </span>
                          </label>
                          {quietWarning && (
                            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5" /> Selected time falls inside Quiet Hours
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Footer Row: Last Run & Action Buttons */}
                  <div className="flex items-center justify-between gap-3 pt-2 border-t flex-wrap">
                    <div className="text-xs text-muted-foreground min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${
                            cfg.last_run_status === "success"
                              ? "bg-emerald-500"
                              : cfg.last_run_status === "error"
                              ? "bg-red-500"
                              : cfg.last_run_status === "warning"
                              ? "bg-amber-500"
                              : "bg-muted-foreground/40"
                          }`}
                        />
                        <span className="font-mono text-[11px] truncate">
                          {cfg.last_run_at
                            ? `Last: ${new Date(cfg.last_run_at).toLocaleString("en-IN", {
                                timeZone: "Asia/Kolkata",
                              })}`
                            : "No automated runs yet"}
                        </span>
                      </div>
                      {cfg.last_run_message && (
                        <p className="text-[11px] text-muted-foreground/80 truncate max-w-[340px] mt-0.5">
                          {cfg.last_run_message}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {def.id === "vendor_cctv_sync" && (
                        <Link
                          href="/admin/vendor-import"
                          className="px-2.5 py-1.5 rounded-lg border text-xs font-medium hover:bg-muted flex items-center gap-1"
                        >
                          Drift Settings <ArrowRight className="w-3 h-3" />
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRunNow(def)}
                        disabled={!!triggeringJobId}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-500/30 text-indigo-500 hover:bg-indigo-500/10 text-xs font-semibold disabled:opacity-50"
                      >
                        <Play className={`w-3 h-3 ${isTriggering ? "animate-pulse" : ""}`} />
                        {isTriggering ? "Running..." : "Run Now"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveJob(def.id)}
                        disabled={isSaving || !isDirty}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:opacity-40 ${
                          isDirty
                            ? "bg-amber-600 hover:bg-amber-700 text-white shadow-sm"
                            : "bg-indigo-600 text-white"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {isSaving ? "Saving..." : isDirty ? "Save *" : "Saved"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Execution Run Logs & Audit Trail */}
        <div className="p-6 rounded-2xl border bg-card shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap border-b pb-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setActiveLogTab("runs")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  activeLogTab === "runs"
                    ? "bg-indigo-600 text-white"
                    : "bg-muted/40 text-muted-foreground hover:text-foreground"
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Execution History ({runLogs.length})
              </button>
              <button
                onClick={() => setActiveLogTab("audit")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  activeLogTab === "audit"
                    ? "bg-indigo-600 text-white"
                    : "bg-muted/40 text-muted-foreground hover:text-foreground"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Schedule Change Audit ({auditLogs.length})
              </button>
            </div>
          </div>

          {activeLogTab === "runs" ? (
            runLogs.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground bg-muted/20 rounded-xl border border-dashed">
                No execution logs recorded yet. Click "Run Now" on any job or wait for the 15-minute scheduler heartbeat.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b bg-muted/30 text-muted-foreground">
                      <th className="p-3">Executed (IST)</th>
                      <th className="p-3">Job</th>
                      <th className="p-3">Trigger</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Duration</th>
                      <th className="p-3">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {runLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-muted/10">
                        <td className="p-3 font-mono whitespace-nowrap">
                          {new Date(log.executed_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                        </td>
                        <td className="p-3 font-semibold">{log.job_name || log.job_id}</td>
                        <td className="p-3 font-mono">{log.trigger_type}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              log.status === "success"
                                ? "bg-emerald-500/10 text-emerald-600"
                                : log.status === "warning"
                                ? "bg-amber-500/10 text-amber-600"
                                : "bg-red-500/10 text-red-600"
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="p-3 font-mono">{log.duration_ms ?? 0}ms</td>
                        <td className="p-3 text-muted-foreground max-w-md truncate">{log.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : auditLogs.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground bg-muted/20 rounded-xl border border-dashed">
              No schedule changes recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/30 text-muted-foreground">
                    <th className="p-3">Changed (IST)</th>
                    <th className="p-3">Admin</th>
                    <th className="p-3">Job</th>
                    <th className="p-3">Previous</th>
                    <th className="p-3">New Setting</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {auditLogs.map((a) => (
                    <tr key={a.id} className="hover:bg-muted/10">
                      <td className="p-3 font-mono whitespace-nowrap">
                        {new Date(a.changed_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                      </td>
                      <td className="p-3 font-mono">{a.actor_email || "admin"}</td>
                      <td className="p-3 font-semibold">{a.job_name || a.job_id}</td>
                      <td className="p-3 font-mono text-muted-foreground">
                        {a.previous_config?.enabled ? "ON" : "OFF"} · {a.previous_config?.frequency} @{" "}
                        {(a.previous_config?.schedule_times || []).join(", ")}
                      </td>
                      <td className="p-3 font-mono text-indigo-500 font-semibold">
                        {a.new_config?.enabled ? "ON" : "OFF"} · {a.new_config?.frequency} @{" "}
                        {(a.new_config?.schedule_times || []).join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
