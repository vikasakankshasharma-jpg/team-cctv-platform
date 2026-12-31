"use client";

import { useMemo, useState } from "react";
import type { Job, Hub, Installer } from "@/types";
import {
  MapPin,
  Workflow,
  Truck,
  Package,
  Calendar,
  AlertTriangle,
  Wrench,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { assignJob } from "@/app/actions/dispatch";
import { toast } from "sonner";
import { MaterialDispatchModal } from "@/components/admin/MaterialDispatchModal";
import { DispatchMapWidget } from "@/components/admin/DispatchMapWidget";
import { formatAddressSafe, formatPincodeSafe } from "@/lib/utils";
import { TEAM_TYPE_SHORT_LABEL, normalizeInstallerTeamType } from "@/lib/geo/field-dispatch";
import { Timestamp } from "@/components/shared/Timestamp";
import { DemoBadge, DemoFilterToggle } from "@/components/admin/shared/DemoBadge";
import { isDemoRecord, matchesDemoFilter, type DemoDataFilter } from "@/lib/demo/demo-flags";
import { QuickSearchBar } from "@/components/shared/QuickSearchBar";
import { SmartTimeFilter } from "@/components/shared/SmartTimeFilter";
import {
  PaginationFooter,
  TableViewToolbar,
  useTablePreferences,
} from "@/components/shared/TableViewControls";
import { matchesTimeRange, type TimeRangeValue } from "@/lib/time-range-filter";

export function DispatchClient({
  jobs,
  hubs,
  installers,
}: {
  jobs: Job[];
  hubs: Hub[];
  installers: Installer[];
}) {
  const [activeTab, setActiveTab] = useState<"active" | "surveys" | "map" | "completed">("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedState, setSelectedState] = useState("all");
  const [selectedDistrict, setSelectedDistrict] = useState("all");
  const [selectedCity, setSelectedCity] = useState("all");
  const [demoFilter, setDemoFilter] = useState<DemoDataFilter>("all");
  const [timeRange, setTimeRange] = useState<TimeRangeValue>({ preset: "all" });
  const [onlySlaRisk, setOnlySlaRisk] = useState(false);
  const [page, setPage] = useState(1);
  const { prefs, updatePrefs } = useTablePreferences("admin-dispatch-jobs", {
    pageSize: 20,
    viewMode: "table",
    density: "comfortable",
    hiddenColumns: [],
  });
  const [isAssigning, setIsAssigning] = useState<string | null>(null);
  const [suggestingJobId, setSuggestingJobId] = useState<string | null>(null);
  const [suggestionsByJob, setSuggestionsByJob] = useState<Record<string, any>>({});
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);

  const handleSmartSuggest = async (job: Job) => {
    if (!job.id) return;
    setSuggestingJobId(job.id);
    try {
      const pincode = formatPincodeSafe(job.address) || (job as any).pincode || "";
      const res = await fetch("/api/admin/dispatch/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: job.id,
          leadId: (job as any).lead_id,
          assignedInstallerId: job.installer_id || null,
          pincode,
          lat: (job.address as any)?.coordinates?.lat,
          lng: (job.address as any)?.coordinates?.lng,
          jobType:
            job.type === "survey"
              ? "survey"
              : String(job.type || "").toLowerCase().includes("amc")
              ? "amc"
              : String(job.type || "").toLowerCase().includes("warranty")
              ? "warranty"
              : "install",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Could not rank teams");
      setSuggestionsByJob((prev) => ({ ...prev, [job.id!]: data }));
      const benchCount = Array.isArray(data.backup_bench) ? data.backup_bench.length : 0;
      if (data.recommended_member) {
        toast.success(
          `Best match: ${data.recommended_member.name} [${data.recommended_member.team_label}] · ${benchCount} backup team(s)`
        );
      } else {
        toast.info("No active team matched this job's coverage yet.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to load backup bench");
    } finally {
      setSuggestingJobId(null);
    }
  };

  const formatDeadlineIST = (raw: any): string => {
    if (!raw) return "";
    const dt =
      typeof raw?.toDate === "function"
        ? raw.toDate()
        : typeof raw?._seconds === "number"
        ? new Date(raw._seconds * 1000)
        : new Date(raw);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const renderAcceptancePill = (job: Job) => {
    if (!job.installer_id) return null;
    const st = job.acceptance_status;
    if (st === "accepted") {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
          ✓ Accepted
        </span>
      );
    }
    if (st === "declined") {
      return (
        <span
          title={job.decline_reason || "Declined by assigned tech"}
          className="inline-flex items-center px-1.5 py-0.5 rounded border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-[10px] font-bold animate-pulse"
        >
          ✕ Declined — Reassign!
        </span>
      );
    }
    if (st === "expired") {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-red-400 dark:border-red-800 bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-200 text-[10px] font-bold animate-pulse">
          ⚠ Expired — Reassign!
        </span>
      );
    }
    const deadlineLabel = formatDeadlineIST(job.acceptance_deadline_at);
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
        ⏳ Pending{deadlineLabel ? ` · ${deadlineLabel} IST` : ""}
      </span>
    );
  };

  const handleReassignFromBench = async (job: Job, candidate: any, allBench: any[]) => {
    if (!job.id || !candidate?.id) return;
    setIsAssigning(job.id);
    try {
      const remainingBenchIds = allBench
        .filter((b: any) => b.id && b.id !== candidate.id)
        .map((b: any) => b.id)
        .slice(0, 10);
      const reason =
        job.acceptance_status === "expired"
          ? "Primary tech missed acceptance SLA"
          : job.acceptance_status === "declined"
          ? `Primary tech declined${job.decline_reason ? ` (${job.decline_reason})` : ""}`
          : "Reassigned from Backup Bench";
      const res = await assignJob(job.id, {
        installer_id: candidate.id,
        backup_installer_ids: remainingBenchIds,
        reassign_reason: reason,
        is_urgent: job.acceptance_status === "expired" || job.acceptance_status === "declined",
      });
      if (res.success) {
        toast.success(`Reassigned to ${candidate.name} — acceptance SLA sent on WhatsApp!`);
        setSuggestionsByJob((prev) => {
          const next = { ...prev };
          delete next[job.id!];
          return next;
        });
      } else {
        toast.error(res.error || "Reassignment failed.");
      }
    } catch {
      toast.error("Failed to reassign.");
    } finally {
      setIsAssigning(null);
    }
  };

  const renderBackupBench = (job: Job) => {
    if (!job.id) return null;
    const data = suggestionsByJob[job.id];
    if (!data) return null;
    const bench: any[] = Array.isArray(data.backup_bench) ? data.backup_bench : [];
    const currentAssigned = job.installer_id
      ? installers.find((i) => i.id === job.installer_id)
      : null;

    return (
      <div className="mt-2 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-2 space-y-1.5 max-w-[300px]">
        <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-foreground">
          <span>
            {currentAssigned
              ? `Assigned: ${currentAssigned.name}`
              : "Unassigned · Nearest Teams"}
          </span>
          {data.job_effort?.scope_label && (
            <span className="font-mono text-[9px] text-muted-foreground">
              {data.job_effort.scope_label}
            </span>
          )}
        </div>
        {bench.length === 0 ? (
          <p className="text-[10px] text-muted-foreground">
            {data.summary_line || "No other active backup team matched this location."}
          </p>
        ) : (
          <div className="space-y-1 max-h-48 overflow-y-auto pr-0.5">
            {bench.map((cand: any, idx: number) => (
              <div
                key={cand.id}
                className="flex items-center justify-between gap-1.5 rounded-md bg-background border border-border px-2 py-1.5 text-[10px]"
              >
                <div className="min-w-0">
                  <div className="font-bold text-foreground truncate">
                    {idx + 1}. {cand.name}{" "}
                    <span className="font-semibold text-muted-foreground">
                      [{cand.team_label}
                      {cand.team_size > 1 ? ` ×${cand.team_size}` : ""}]
                    </span>
                  </div>
                  <div className="font-mono text-[9px] text-muted-foreground">
                    {cand.road_distance_km !== null ? `${cand.road_distance_km} km` : "PIN"}
                    {" · "}
                    {cand.travel_fee?.in_free_ring
                      ? "₹0"
                      : `+₹${cand.travel_fee?.customer_travel_surcharge}`}
                    {" · "}
                    {cand.shift?.status === "fits_today"
                      ? `Fits (${cand.shift.remaining_crew_minutes}m free)`
                      : cand.shift?.status === "needs_overtime_consent"
                      ? "Needs OT Opt-in"
                      : `Next Day (${cand.shift?.suggested_date})`}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isAssigning === job.id}
                  onClick={() => handleReassignFromBench(job, cand, bench)}
                  className="shrink-0 px-2 py-1 rounded bg-[#0057D9] hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                >
                  Reassign
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };
  const [selectedQuote, setSelectedQuote] = useState<{
    id: string;
    customerName: string;
    totalPayable: number;
  } | null>(null);

  const activeJobs = jobs.filter(
    (j) => !["completed", "audited", "cancelled"].includes(j.status) && j.type !== "survey"
  );
  const surveyJobs = jobs.filter(
    (j) => j.type === "survey" && !["completed", "audited", "cancelled"].includes(j.status)
  );
  const completedJobs = jobs.filter((j) =>
    ["completed", "audited", "cancelled"].includes(j.status)
  );

  const awaitingDispatch = activeJobs.filter(
    (j) => !j.installer_id || ["pending", "created", "unassigned"].includes(String(j.status || "").toLowerCase())
  ).length;
  const installingCount = activeJobs.filter((j) =>
    ["dispatched", "assigned", "in_progress", "installing"].includes(j.status)
  ).length;
  const slaRiskCount = jobs.filter(
    (j) =>
      !["completed", "audited", "cancelled"].includes(j.status) &&
      j.sla_deadline &&
      new Date(j.sla_deadline as any) < new Date()
  ).length;

  const baseTabJobs =
    activeTab === "surveys"
      ? surveyJobs
      : activeTab === "completed"
      ? completedJobs
      : activeJobs;

  const stateOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const j of baseTabJobs) {
      const s = String((j as any).geo_state_name || "").trim();
      if (s) counts.set(s, (counts.get(s) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [baseTabJobs]);

  const districtOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const j of baseTabJobs) {
      if (selectedState !== "all" && String((j as any).geo_state_name || "").trim() !== selectedState) continue;
      const d = String((j as any).geo_district || (j as any).geo_city || "").trim();
      if (d) counts.set(d, (counts.get(d) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [baseTabJobs, selectedState]);

  const cityOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const j of baseTabJobs) {
      if (selectedState !== "all" && String((j as any).geo_state_name || "").trim() !== selectedState) continue;
      if (selectedDistrict !== "all" && String((j as any).geo_district || (j as any).geo_city || "").trim() !== selectedDistrict) continue;
      const c = String((j as any).geo_city || "").trim();
      if (c) counts.set(c, (counts.get(c) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [baseTabJobs, selectedState, selectedDistrict]);

  const hasGeoFilter = selectedState !== "all" || selectedDistrict !== "all" || selectedCity !== "all";

  const demoCounts = useMemo(() => {
    let demo = 0;
    for (const j of baseTabJobs) if (isDemoRecord(j as any)) demo++;
    return { all: baseTabJobs.length, real: baseTabJobs.length - demo, demo };
  }, [baseTabJobs]);

  const displayJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    return baseTabJobs.filter((job) => {
      if (!matchesDemoFilter(job as any, demoFilter)) return false;
      if (selectedState !== "all" && String((job as any).geo_state_name || "").trim() !== selectedState) {
        return false;
      }
      if (selectedDistrict !== "all" && String((job as any).geo_district || (job as any).geo_city || "").trim() !== selectedDistrict) {
        return false;
      }
      if (selectedCity !== "all" && String((job as any).geo_city || "").trim() !== selectedCity) {
        return false;
      }
      if (onlySlaRisk) {
        const isAtRisk =
          !["completed", "audited", "cancelled"].includes(job.status) &&
          Boolean(job.sla_deadline) &&
          new Date(job.sla_deadline as any) < now;
        if (!isAtRisk) return false;
      }
      if (timeRange.preset !== "all") {
        const slotDate = job.scheduled_at || (job as any).site_visit_date || (job as any).created_at;
        if (!matchesTimeRange(slotDate, timeRange)) return false;
      }
      if (!q) return true;
      const hubName = hubs.find((h) => h.id === job.hub_id)?.name || "";
      const instObj = installers.find((i) => i.id === job.installer_id);
      const instName = ((instObj as any)?.full_name || instObj?.name || "") as string;
      const haystack = [
        job.id,
        (job as any).quote_id,
        job.customer?.name,
        job.customer?.mobile,
        formatPincodeSafe(job.address),
        formatAddressSafe(job.address),
        (job as any).geo_state_name,
        (job as any).geo_district,
        (job as any).geo_city,
        hubName,
        instName,
        job.time_slot,
        job.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [baseTabJobs, demoFilter, searchQuery, selectedState, selectedDistrict, selectedCity, timeRange, onlySlaRisk, hubs, installers]);

  const totalPages = Math.max(1, Math.ceil(displayJobs.length / prefs.pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedJobs = useMemo(() => {
    const start = (safePage - 1) * prefs.pageSize;
    return displayJobs.slice(start, start + prefs.pageSize);
  }, [displayJobs, safePage, prefs.pageSize]);
  const cellPadY = prefs.density === "compact" ? "py-1.5" : "py-3";

  const handleAssign = async (
    jobId: string,
    field: "hub_id" | "installer_id",
    value: string | null
  ) => {
    if (!jobId) return;
    setIsAssigning(jobId);
    try {
      const res = await assignJob(jobId, { [field]: value });
      if (res.success) {
        toast.success(`Assigned ${field.replace("_id", "")} successfully.`);
      } else {
        toast.error(res.error || "Assignment failed.");
      }
    } catch {
      toast.error("Failed to assign.");
    } finally {
      setIsAssigning(null);
    }
  };

  const statusPill = (status: string) => {
    const s = String(status || "").toLowerCase();
    if (["completed", "audited"].includes(s)) {
      return "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50";
    }
    if (["dispatched", "in_progress", "installing"].includes(s)) {
      return "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/50";
    }
    if (["cancelled"].includes(s)) {
      return "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/50";
    }
    return "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50";
  };

  return (
    <div className="space-y-4">
      {/* Sub-view Switcher */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--surface2)] border border-[var(--border)]">
        {[
          { id: "active" as const, label: `Live Jobs (${activeJobs.length})` },
          { id: "surveys" as const, label: `Site Visits & Surveys (${surveyJobs.length})` },
          { id: "map" as const, label: "God-View Map" },
          { id: "completed" as const, label: `Completed (${completedJobs.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === tab.id
                ? "bg-blue-600 text-white shadow-xs"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 4-Stat Operational Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--muted)]">Awaiting Dispatch</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[var(--text)] mt-1">{awaitingDispatch}</p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Package className="w-4 h-4" />
          </div>
        </div>

        <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--muted)]">On-Site / Active</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[var(--text)] mt-1">{installingCount}</p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Wrench className="w-4 h-4" />
          </div>
        </div>

        <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--muted)]">Active Surveys</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[var(--text)] mt-1">{surveyJobs.length}</p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Calendar className="w-4 h-4" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setOnlySlaRisk((v) => !v);
            setPage(1);
          }}
          className={`text-left rounded-xl bg-[var(--surface)] border p-4 flex items-center justify-between cursor-pointer transition-colors ${
            onlySlaRisk
              ? "border-red-500 ring-2 ring-red-500/20"
              : slaRiskCount > 0
                ? "border-red-300 dark:border-red-800 hover:border-red-500"
                : "border-[var(--border)] hover:border-[var(--border2)]"
          }`}
          title="Click to filter SLA Risk >24h jobs"
        >
          <div>
            <p className={`text-xs font-medium ${slaRiskCount > 0 || onlySlaRisk ? "text-red-600 dark:text-red-400" : "text-[var(--muted)]"}`}>
              SLA Risk &gt;24h {onlySlaRisk ? "(Filtered)" : ""}
            </p>
            <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${slaRiskCount > 0 || onlySlaRisk ? "text-red-600 dark:text-red-400" : "text-[var(--text)]"}`}>{slaRiskCount}</p>
          </div>
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${slaRiskCount > 0 || onlySlaRisk ? "bg-red-50 dark:bg-red-950/40 text-red-600" : "bg-[var(--surface2)] text-[var(--muted)]"}`}>
            <AlertTriangle className="w-4 h-4" />
          </div>
        </button>
      </div>

      {/* Main Content */}
      {activeTab === "map" ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden min-h-[480px]">
          <DispatchMapWidget />
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          {/* Search + IST Schedule Filter + Pagination Toolbar */}
          <div className="p-3 border-b border-[var(--border)] space-y-2.5 bg-[var(--surface2)]/25">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <QuickSearchBar
                value={searchQuery}
                onChange={(v) => {
                  setSearchQuery(v);
                  setPage(1);
                }}
                placeholder="Search job ID, customer, mobile, PIN, state, district, city, hub..."
                matchCount={displayJobs.length}
                enableSlashShortcut
                className="flex-1 max-w-md"
              />
              {(stateOptions.length > 0 || districtOptions.length > 0 || cityOptions.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {stateOptions.length > 0 && (
                    <select
                      aria-label="Filter jobs by State"
                      value={selectedState}
                      onChange={(e) => {
                        setSelectedState(e.target.value);
                        setSelectedDistrict("all");
                        setSelectedCity("all");
                        setPage(1);
                      }}
                      className="h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] outline-none cursor-pointer max-w-[155px]"
                    >
                      <option value="all">All States</option>
                      {stateOptions.map(([st, cnt]) => (
                        <option key={st} value={st}>{st} ({cnt})</option>
                      ))}
                    </select>
                  )}
                  {districtOptions.length > 0 && (
                    <select
                      aria-label="Filter jobs by District"
                      value={selectedDistrict}
                      onChange={(e) => {
                        setSelectedDistrict(e.target.value);
                        setSelectedCity("all");
                        setPage(1);
                      }}
                      className="h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] outline-none cursor-pointer max-w-[160px]"
                    >
                      <option value="all">All Districts</option>
                      {districtOptions.map(([dist, cnt]) => (
                        <option key={dist} value={dist}>{dist} ({cnt})</option>
                      ))}
                    </select>
                  )}
                  {cityOptions.length > 0 && (
                    <select
                      aria-label="Filter jobs by City"
                      value={selectedCity}
                      onChange={(e) => {
                        setSelectedCity(e.target.value);
                        setPage(1);
                      }}
                      className="h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] outline-none cursor-pointer max-w-[160px]"
                    >
                      <option value="all">All Cities</option>
                      {cityOptions.map(([city, cnt]) => (
                        <option key={city} value={city}>{city} ({cnt})</option>
                      ))}
                    </select>
                  )}
                  {hasGeoFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedState("all");
                        setSelectedDistrict("all");
                        setSelectedCity("all");
                        setPage(1);
                      }}
                      className="h-9 px-2.5 rounded-lg text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                  {demoCounts.demo > 0 && (
                    <DemoFilterToggle
                      value={demoFilter}
                      onChange={(v) => {
                        setDemoFilter(v);
                        setPage(1);
                      }}
                      counts={demoCounts}
                    />
                  )}
                </div>
              )}
              <TableViewToolbar
                prefs={prefs}
                onUpdatePrefs={(patch) => {
                  updatePrefs(patch);
                  if (patch.pageSize) setPage(1);
                }}
                showViewToggle={false}
              />
            </div>
            <SmartTimeFilter
              value={timeRange}
              onChange={(next) => {
                setTimeRange(next);
                setPage(1);
              }}
              mode="schedule"
              shownCount={displayJobs.length}
              totalCount={baseTabJobs.length}
            />
          </div>

          {displayJobs.length === 0 ? (
            <div className="py-14 px-4 text-center text-[var(--muted)]">
              <Workflow className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm font-semibold text-[var(--text)]">No jobs in this queue</p>
              <p className="text-xs mt-0.5">Confirmed bookings and scheduled surveys will appear here.</p>
            </div>
          ) : (
            <>
              {/* Desktop Operational Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface2)]/40 text-[11px] font-semibold text-[var(--muted)]">
                      <th className="py-3 px-4">Job &amp; Customer</th>
                      <th className="py-3 px-3">Location &amp; Slot</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Assigned Hub</th>
                      <th className="py-3 px-3">Assigned Technician</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] text-xs">
                    {pagedJobs.map((job) => (
                      <tr key={job.id} className="hover:bg-[var(--surface2)]/40 transition-colors">
                        <td className={`${cellPadY} px-4`}>
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="font-mono font-semibold text-[var(--text)]">
                              #{job.id?.slice(0, 8).toUpperCase()}
                            </span>
                            <DemoBadge record={job as any} />
                            <span className="px-1.5 py-0.5 rounded bg-[var(--surface2)] border border-[var(--border)] text-[10px] font-semibold text-[var(--muted)] capitalize">
                              {job.type === "survey" ? "Survey" : job.type?.replace(/_/g, " ") || "Booking"}
                            </span>
                          </div>
                          <div className="font-semibold text-[var(--text)]">
                            {job.customer?.name || "Customer"}
                          </div>
                          {job.customer?.mobile && (
                            <div className="text-[11px] font-mono text-[var(--muted)]">{job.customer.mobile}</div>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5 font-medium text-[var(--text)]">
                            <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>
                              {formatPincodeSafe(job.address) ||
                                formatAddressSafe(job.address) ||
                                "Pending PIN"}
                            </span>
                          </div>
                          {Boolean(job.scheduled_at) && (
                            <div className="text-[11px] text-[var(--muted)] mt-0.5 font-mono">
                              <Timestamp value={job.scheduled_at} mode="compact" />
                              {job.time_slot ? ` · ${job.time_slot}` : ""}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex flex-col items-start gap-1">
                            <span className={`inline-flex items-center px-2 py-1 rounded-md border text-[11px] font-semibold capitalize whitespace-nowrap ${statusPill(job.status)}`}>
                              {String(job.status || "pending").replace(/_/g, " ")}
                            </span>
                            {renderAcceptancePill(job)}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <Select
                            defaultValue={job.hub_id || ""}
                            disabled={isAssigning === job.id}
                            onValueChange={(val) => handleAssign(job.id!, "hub_id", val)}
                          >
                            <SelectTrigger className="h-9 w-44 text-xs bg-[var(--surface)] border-[var(--border2)]">
                              <SelectValue placeholder="Assign Hub..." />
                            </SelectTrigger>
                            <SelectContent>
                              {hubs.map((h) => (
                                <SelectItem key={h.id} value={h.id!}>
                                  {h.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>

                        <td className="py-3 px-3">
                          <div className="space-y-1.5">
                            <Select
                              defaultValue={job.installer_id || ""}
                              disabled={isAssigning === job.id}
                              onValueChange={(val) => handleAssign(job.id!, "installer_id", val)}
                            >
                              <SelectTrigger className="h-9 w-52 text-xs bg-[var(--surface)] border-[var(--border2)]">
                                <SelectValue placeholder="Assign Service Team..." />
                              </SelectTrigger>
                              <SelectContent>
                                {installers.map((inst) => {
                                  const tt = normalizeInstallerTeamType(inst);
                                  const hrs = inst.working_hours?.end_time ? ` · till ${inst.working_hours.end_time}` : "";
                                  return (
                                    <SelectItem key={inst.id} value={inst.id!}>
                                      {((inst as any).full_name || inst.name || inst.id)} [{TEAM_TYPE_SHORT_LABEL[tt]}{hrs}]
                                    </SelectItem>
                                  );
                                })}
                              </SelectContent>
                            </Select>
                            <button
                              type="button"
                              onClick={() => handleSmartSuggest(job)}
                              disabled={suggestingJobId === job.id}
                              className="text-[10px] font-bold text-[#0057D9] hover:underline cursor-pointer disabled:opacity-50"
                            >
                              {suggestingJobId === job.id
                                ? "Ranking teams..."
                                : "⚡ Backup Bench (All Nearby Teams)"}
                            </button>
                            {renderBackupBench(job)}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedQuote({
                                id: (job as any).quote_id || job.id!,
                                customerName: job.customer?.name || "Customer",
                                totalPayable: Number((job as any).total_payable || 0),
                              });
                              setDispatchModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Dispatch Kit</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Job Card Stack (< md) */}
              <div className="md:hidden divide-y divide-[var(--border)]">
                {pagedJobs.map((job) => (
                  <div key={job.id} className="p-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] font-semibold text-[var(--muted)]">
                          #{job.id?.slice(0, 8).toUpperCase()}
                        </div>
                        <p className="text-sm font-bold text-[var(--text)] truncate">
                          {job.customer?.name || "Customer"}
                        </p>
                        <p className="text-[11px] text-[var(--muted)] flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-blue-600 shrink-0" />
                          <span>{formatPincodeSafe(job.address) || formatAddressSafe(job.address) || "Pending PIN"}</span>
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold capitalize ${statusPill(job.status)}`}>
                          {String(job.status || "pending").replace(/_/g, " ")}
                        </span>
                        {renderAcceptancePill(job)}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      <Select
                        defaultValue={job.hub_id || ""}
                        disabled={isAssigning === job.id}
                        onValueChange={(val) => handleAssign(job.id!, "hub_id", val)}
                      >
                        <SelectTrigger className="h-11 text-xs bg-[var(--surface)] border-[var(--border2)]">
                          <SelectValue placeholder="Assign Hub..." />
                        </SelectTrigger>
                        <SelectContent>
                          {hubs.map((h) => (
                            <SelectItem key={h.id} value={h.id!}>{h.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select
                        defaultValue={job.installer_id || ""}
                        disabled={isAssigning === job.id}
                        onValueChange={(val) => handleAssign(job.id!, "installer_id", val)}
                      >
                        <SelectTrigger className="h-11 text-xs bg-[var(--surface)] border-[var(--border2)]">
                          <SelectValue placeholder="Assign Technician..." />
                        </SelectTrigger>
                        <SelectContent>
                          {installers.map((inst) => (
                            <SelectItem key={inst.id} value={inst.id!}>
                              {(inst as any).full_name || (inst as any).name || inst.id}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <button
                        type="button"
                        onClick={() => handleSmartSuggest(job)}
                        disabled={suggestingJobId === job.id}
                        className="text-left text-[11px] font-bold text-[#0057D9] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {suggestingJobId === job.id
                          ? "Ranking teams..."
                          : "⚡ Show Backup Bench (All Nearby Teams)"}
                      </button>
                      {renderBackupBench(job)}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedQuote({
                          id: (job as any).quote_id || job.id!,
                          customerName: job.customer?.name || "Customer",
                          totalPayable: Number((job as any).total_payable || 0),
                        });
                        setDispatchModalOpen(true);
                      }}
                      className="w-full min-h-[44px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Truck className="w-4 h-4" />
                      <span>Dispatch Kit</span>
                    </button>
                  </div>
                ))}
              </div>

              <div className="px-4 pb-3">
                <PaginationFooter
                  page={safePage}
                  pageSize={prefs.pageSize}
                  totalItems={displayJobs.length}
                  onPageChange={setPage}
                />
              </div>
            </>
          )}
        </div>
      )}

      {selectedQuote && (
        <MaterialDispatchModal
          open={dispatchModalOpen}
          onOpenChange={setDispatchModalOpen}
          quoteId={selectedQuote.id}
          customerName={selectedQuote.customerName}
          totalPayable={selectedQuote.totalPayable}
        />
      )}
    </div>
  );
}
