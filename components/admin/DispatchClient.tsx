"use client";

import { useState } from "react";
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
  const [isAssigning, setIsAssigning] = useState<string | null>(null);
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);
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

  const displayJobs =
    activeTab === "surveys"
      ? surveyJobs
      : activeTab === "completed"
      ? completedJobs
      : activeJobs;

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

        <div className={`rounded-xl bg-[var(--surface)] border p-4 flex items-center justify-between ${slaRiskCount > 0 ? "border-red-300 dark:border-red-800" : "border-[var(--border)]"}`}>
          <div>
            <p className={`text-xs font-medium ${slaRiskCount > 0 ? "text-red-600 dark:text-red-400" : "text-[var(--muted)]"}`}>SLA Risk &gt;24h</p>
            <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${slaRiskCount > 0 ? "text-red-600 dark:text-red-400" : "text-[var(--text)]"}`}>{slaRiskCount}</p>
          </div>
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${slaRiskCount > 0 ? "bg-red-50 dark:bg-red-950/40 text-red-600" : "bg-[var(--surface2)] text-[var(--muted)]"}`}>
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Main Content */}
      {activeTab === "map" ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden min-h-[480px]">
          <DispatchMapWidget />
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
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
                    {displayJobs.map((job) => (
                      <tr key={job.id} className="hover:bg-[var(--surface2)]/40 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="font-mono font-semibold text-[var(--text)]">
                              #{job.id?.slice(0, 8).toUpperCase()}
                            </span>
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
                            <div className="text-[11px] text-[var(--muted)] mt-0.5">
                              {String(job.scheduled_at).slice(0, 10)} {job.time_slot ? `· ${job.time_slot}` : ""}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <span className={`inline-flex items-center px-2 py-1 rounded-md border text-[11px] font-semibold capitalize whitespace-nowrap ${statusPill(job.status)}`}>
                            {String(job.status || "pending").replace(/_/g, " ")}
                          </span>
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
                          <Select
                            defaultValue={job.installer_id || ""}
                            disabled={isAssigning === job.id}
                            onValueChange={(val) => handleAssign(job.id!, "installer_id", val)}
                          >
                            <SelectTrigger className="h-9 w-44 text-xs bg-[var(--surface)] border-[var(--border2)]">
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
                {displayJobs.map((job) => (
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
                      <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold capitalize shrink-0 ${statusPill(job.status)}`}>
                        {String(job.status || "pending").replace(/_/g, " ")}
                      </span>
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
