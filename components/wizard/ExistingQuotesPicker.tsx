"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, Copy, Plus, RefreshCw, Lock, MapPin, X } from "lucide-react";

export interface ExistingCustomerQuoteSummary {
  leadId: string;
  quoteId: string;
  version: number;
  customer_name: string;
  pincode: string;
  city: string;
  state: string;
  site_label?: string | null;
  camera_count: number;
  technology_choice: string;
  recording_days: number;
  total_payable: number;
  status: string;
  isProtectedPaid: boolean;
  created_at: string | null;
  updated_at: string | null;
  copied_from_lead_id?: string | null;
  template_answers?: {
    property_type?: string;
    technology_preference?: string;
    camera_count?: number;
    outdoor_camera_count?: number;
    indoor_camera_count?: number;
    wifi_camera_count?: number;
    recording_days?: number;
    cabling_done?: boolean;
    cabling_mode?: string;
    total_cable_length_meters?: number | null;
    cable_length_meters?: number | null;
    total_power_cable_meters?: number | null;
    power_wiring_option?: string | null;
    wiring_type?: string | null;
    brand_preference?: string;
    resolution_preference?: string;
  };
}

interface ExistingQuotesPickerProps {
  isOpen: boolean;
  customerName: string;
  verifiedMobile: string;
  quotes: ExistingCustomerQuoteSummary[];
  loading?: boolean;
  onUpdateExisting: (leadId: string) => void;
  onCopyForNewSite: (quote: ExistingCustomerQuoteSummary) => void;
  onStartNew: () => void;
  onClose?: () => void;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  } catch {
    return "";
  }
}

export function ExistingQuotesPicker({
  isOpen,
  customerName,
  verifiedMobile,
  quotes,
  loading = false,
  onUpdateExisting,
  onCopyForNewSite,
  onStartNew,
  onClose,
}: ExistingQuotesPickerProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-[2px]">
      <div className="relative w-full max-w-lg max-h-[88vh] flex flex-col bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-white dark:bg-[#121721] border-b border-[#E2E6ED] dark:border-zinc-800 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/50 border border-[#A7F3D0] dark:border-emerald-800/60 text-[#0F7B4D] dark:text-emerald-300 text-[11px] font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                Verified · {verifiedMobile}
              </span>
              <h2 className="mt-2 text-lg font-bold text-[#111827] dark:text-white leading-snug">
                Welcome back{customerName ? `, ${customerName}` : ""}
              </h2>
              <p className="text-xs text-[#4B5563] dark:text-zinc-400 mt-0.5 leading-relaxed">
                Update an existing quote as a new version, copy it as a template for another site, or start fresh.
              </p>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                aria-label="Close"
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Cards */}
        <div className="p-4 space-y-3 overflow-y-auto flex-1">
          {quotes.map((q) => {
            const locText = [q.city, q.state].filter(Boolean).join(", ") || "Site Location";
            const updDate = formatShortDate(q.updated_at || q.created_at);
            const recLabel = q.recording_days === 0 ? "Live View Only" : `${q.recording_days} Days`;

            return (
              <div
                key={q.leadId}
                className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800 rounded-xl p-4 space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {q.isProtectedPaid ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/50 border border-[#A7F3D0] dark:border-emerald-800 text-[#0F7B4D] dark:text-emerald-300 text-[10px] font-bold">
                          <ShieldCheck className="w-3 h-3" />
                          Paid / Order Confirmed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFF6FF] dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-[#0057D9] dark:text-blue-300 text-[10px] font-bold">
                          v{q.version}
                          {updDate ? ` · Updated ${updDate}` : ""}
                        </span>
                      )}
                      {q.site_label && (
                        <span className="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[10px] font-semibold">
                          {q.site_label}
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 font-bold text-sm text-[#111827] dark:text-white flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#0057D9] shrink-0" />
                      <span className="truncate">
                        {locText}
                        {q.pincode ? ` · ${q.pincode}` : ""}
                      </span>
                    </p>
                    <p className="text-xs text-[#4B5563] dark:text-zinc-400 mt-0.5">
                      {q.camera_count} Cameras · {q.technology_choice} · {recLabel}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono font-bold text-base text-[#111827] dark:text-white">
                      ₹{q.total_payable.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[10px] text-[#6B7280] dark:text-zinc-400">
                      {q.isProtectedPaid ? "GST Paid" : "GST Incl."}
                    </p>
                  </div>
                </div>

                {q.isProtectedPaid && (
                  <p className="text-[11px] text-[#B45309] dark:text-amber-300 bg-[#FFFBEB] dark:bg-amber-950/30 border border-[#FCD34D] dark:border-amber-800/50 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                    <Lock className="w-3 h-3 shrink-0" />
                    Invoice locked — edits create a change request.
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                  {q.isProtectedPaid ? (
                    <Link
                      href={`/customer/support?leadId=${encodeURIComponent(q.leadId)}`}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#CBD2DF] dark:border-zinc-700 text-xs font-semibold text-[#111827] dark:text-white hover:bg-zinc-50 dark:hover:bg-zinc-800"
                    >
                      Request Change
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => onUpdateExisting(q.leadId)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0057D9] hover:bg-[#0044AD] disabled:opacity-60 text-xs font-bold text-white"
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      Update Quote (v{q.version + 1})
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onCopyForNewSite(q)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#CBD2DF] dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-60 text-xs font-semibold text-[#111827] dark:text-white"
                  >
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                    Copy for New Site
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Sticky Footer */}
        <div className="px-4 py-3.5 bg-white dark:bg-[#121721] border-t border-[#E2E6ED] dark:border-zinc-800 shrink-0 space-y-2 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={loading}
            onClick={onStartNew}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border-2 border-[#0057D9] text-[#0057D9] dark:text-blue-400 hover:bg-[#EFF6FF] dark:hover:bg-blue-950/30 disabled:opacity-60 text-sm font-bold"
          >
            <Plus className="w-4 h-4 shrink-0" />
            Start New Requirement / Different Site
          </button>
          <p className="text-[10px] text-center text-[#6B7280] dark:text-zinc-500 flex items-center justify-center gap-1">
            <Lock className="w-3 h-3" />
            Only shown after OTP verification
          </p>
        </div>
      </div>
    </div>
  );
}
