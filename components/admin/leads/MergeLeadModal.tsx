"use client";

import React, { useState } from "react";
import { ArrowLeftRight, CheckCircle2, GitMerge, Loader2, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { LeadListRow } from "./LeadPipelineTableClient";

interface MergeLeadModalProps {
  isOpen: boolean;
  candidates: LeadListRow[];
  initialLeadId: string;
  onClose: () => void;
  onMerged: () => void;
}

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" });
  } catch {
    return "—";
  }
}

export function MergeLeadModal({
  isOpen,
  candidates,
  initialLeadId,
  onClose,
  onMerged,
}: MergeLeadModalProps) {
  const sorted = [...candidates].sort((a, b) => {
    if (a.isPaid && !b.isPaid) return -1;
    if (!a.isPaid && b.isPaid) return 1;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  const defaultPrimary = sorted[0]?.id || initialLeadId;
  const defaultDup = sorted.find((c) => c.id !== defaultPrimary)?.id || "";

  const [primaryId, setPrimaryId] = useState(defaultPrimary);
  const [dupId, setDupId] = useState(defaultDup);
  const [reason, setReason] = useState("Duplicate inquiry from same customer phone");
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen || candidates.length < 2) return null;

  const primary = candidates.find((c) => c.id === primaryId) || sorted[0];
  const dup = candidates.find((c) => c.id === dupId && c.id !== primary?.id) || sorted.find((c) => c.id !== primary?.id);

  const handleSwap = () => {
    if (!primary || !dup) return;
    setPrimaryId(dup.id);
    setDupId(primary.id);
  };

  const handleMerge = async () => {
    if (!primary || !dup) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/leads/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          primaryLeadId: primary.leadId || primary.id,
          duplicateLeadId: dup.leadId || dup.id,
          reason: reason.trim() || "Duplicate inquiry merged by admin",
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`Merged ${dup.id.slice(0, 6)} into ${primary.id.slice(0, 6)} — all quote PDFs kept!`);
        onMerged();
        onClose();
      } else {
        toast.error(data.message || data.error || "Could not merge leads");
      }
    } catch (err: any) {
      toast.error(err?.message || "Network error during merge");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]">
      <div className="relative w-full max-w-xl bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-4 border-b border-[#E2E6ED] dark:border-zinc-800 flex items-center justify-between gap-3 bg-[#F7F8FA] dark:bg-zinc-900/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FFFBEB] dark:bg-amber-950/50 border border-[#FCD34D] dark:border-amber-800 flex items-center justify-center text-[#B45309] shrink-0">
              <GitMerge className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-[#111827] dark:text-white leading-snug">
                Merge Duplicate Leads (Reversible)
              </h3>
              <p className="text-xs text-[#6B7280] dark:text-zinc-400">
                Same phone · {primary?.customer_mobile || "—"} ({candidates.length} leads)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          {/* Primary vs Duplicate selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 relative">
            <div className="p-3.5 rounded-xl border-2 border-[#0F7B4D]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/20 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#0F7B4D] dark:text-emerald-300 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Keep Primary
              </span>
              <select
                value={primary?.id || ""}
                onChange={(e) => setPrimaryId(e.target.value)}
                className="w-full h-8 px-2 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-zinc-900 text-xs font-mono"
              >
                {candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id.slice(0, 6)} · ₹{Math.round(c.total_payable || 0).toLocaleString("en-IN")} · {c.leadStatus}
                  </option>
                ))}
              </select>
              {primary && (
                <p className="text-[11px] text-[#4B5563] dark:text-zinc-300">
                  {primary.customer_name} · {fmtDate(primary.createdAt)} · v{primary.version_count || 1}
                </p>
              )}
            </div>

            <div className="p-3.5 rounded-xl border border-[#FCD34D] bg-[#FFFBEB]/60 dark:bg-amber-950/20 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#B45309] dark:text-amber-300">
                Merge In (Soft-Hidden)
              </span>
              <select
                value={dup?.id || ""}
                onChange={(e) => setDupId(e.target.value)}
                className="w-full h-8 px-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-zinc-900 text-xs font-mono"
              >
                {candidates
                  .filter((c) => c.id !== primary?.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id.slice(0, 6)} · ₹{Math.round(c.total_payable || 0).toLocaleString("en-IN")} · {c.leadStatus}
                    </option>
                  ))}
              </select>
              {dup && (
                <p className="text-[11px] text-[#4B5563] dark:text-zinc-300">
                  {dup.customer_name} · {fmtDate(dup.createdAt)} · v{dup.version_count || 1}
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-center">
            <Button type="button" variant="outline" size="sm" onClick={handleSwap} className="h-7 px-3 text-[11px] gap-1.5">
              <ArrowLeftRight className="w-3 h-3" /> Swap Primary
            </Button>
          </div>

          {/* Safety checklist */}
          <div className="rounded-xl border border-[#E2E6ED] dark:border-zinc-800 bg-[#F7F8FA] dark:bg-zinc-900/40 p-3.5 space-y-1.5 text-[11px] text-[#4B5563] dark:text-zinc-300">
            <p className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7B4D] shrink-0" />
              All quotes saved as immutable sequential versions (every old PDF stays downloadable).
            </p>
            <p className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7B4D] shrink-0" />
              WhatsApp sessions, site surveys, bookings & follow-up tasks re-linked to Primary.
            </p>
            <p className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7B4D] shrink-0" />
              Duplicate marked <code className="px-1 rounded bg-zinc-200 dark:bg-zinc-800">merged_into</code> (never permanently deleted).
            </p>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-[#111827] dark:text-zinc-200">
              Merge Reason (Audit Trail)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#CBD2DF] dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs"
              placeholder="e.g., Accidental double submit 2 minutes apart"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={submitting || !primary || !dup}
            onClick={handleMerge}
            className="bg-[#0057D9] hover:bg-[#0044AD] text-white font-bold gap-1.5"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <GitMerge className="w-3.5 h-3.5" />}
            Merge into Primary
          </Button>
        </div>
      </div>
    </div>
  );
}
