"use client";

import React, { useEffect, useState } from "react";
import { Cable, Copy, MapPin, SlidersHorizontal, X, Zap, ArrowRight, CheckCircle2 } from "lucide-react";
import type { ExistingCustomerQuoteSummary } from "./ExistingQuotesPicker";

export interface QuickSiteAdjustPayload {
  pincode: string;
  siteLabel: string;
  cablingDone: boolean;
  totalCableMeters: number;
  totalPowerWireMeters: number;
}

interface QuickSiteAdjustModalProps {
  isOpen: boolean;
  sourceQuote: ExistingCustomerQuoteSummary | null;
  defaultPincode?: string;
  loading?: boolean;
  onClose: () => void;
  onEditFullSetup: (sourceQuote: ExistingCustomerQuoteSummary, draft: QuickSiteAdjustPayload) => void;
  onGenerateQuote: (sourceQuote: ExistingCustomerQuoteSummary, draft: QuickSiteAdjustPayload) => void;
}

const WIRED_PRESETS = [45, 60, 90, 120, 180];
const WIRELESS_POWER_PRESETS = [0, 20, 40, 60, 90];

export function QuickSiteAdjustModal({
  isOpen,
  sourceQuote,
  defaultPincode = "",
  loading = false,
  onClose,
  onEditFullSetup,
  onGenerateQuote,
}: QuickSiteAdjustModalProps) {
  const tpl = sourceQuote?.template_answers;
  const camCount = Math.max(1, Number(sourceQuote?.camera_count || tpl?.camera_count || 4));
  const tech = String(sourceQuote?.technology_choice || tpl?.technology_preference || "HD");
  const isPureWireless = ["wireless", "wifi", "wi-fi", "4g", "solar"].includes(tech.toLowerCase());
  const oldCableMeters = Number(tpl?.total_cable_length_meters || (tpl?.cabling_done ? 0 : camCount * 15));
  const oldPowerMeters = Number(tpl?.total_power_cable_meters || 0);

  const [siteLabel, setSiteLabel] = useState("");
  const [pincode, setPincode] = useState(defaultPincode || "");
  const [cablingDone, setCablingDone] = useState(Boolean(tpl?.cabling_done));
  const [totalCableMeters, setTotalCableMeters] = useState<number>(isPureWireless ? 0 : Math.max(15, oldCableMeters || camCount * 15));
  const [totalPowerWireMeters, setTotalPowerWireMeters] = useState<number>(oldPowerMeters);
  const [pinError, setPinError] = useState("");

  useEffect(() => {
    if (!isOpen || !sourceQuote) return;
    const t = sourceQuote.template_answers;
    const cams = Math.max(1, Number(sourceQuote.camera_count || t?.camera_count || 4));
    const isWl = ["wireless", "wifi", "wi-fi", "4g", "solar"].includes(
      String(sourceQuote.technology_choice || t?.technology_preference || "HD").toLowerCase()
    );
    const baseCable = Number(t?.total_cable_length_meters || (t?.cabling_done ? 0 : cams * 15));
    setSiteLabel("");
    setPincode(defaultPincode || "");
    setCablingDone(Boolean(t?.cabling_done));
    setTotalCableMeters(isWl ? 0 : Math.max(15, baseCable || cams * 15));
    setTotalPowerWireMeters(Number(t?.total_power_cable_meters || 0));
    setPinError("");
  }, [isOpen, sourceQuote, defaultPincode]);

  if (!isOpen || !sourceQuote) return null;

  const avgPerCam = camCount > 0 ? Math.round((totalCableMeters / camCount) * 10) / 10 : 0;
  const cableDelta = totalCableMeters - (tpl?.cabling_done ? 0 : oldCableMeters);

  const buildDraft = (): QuickSiteAdjustPayload => ({
    pincode: pincode.replace(/\D/g, "").slice(0, 6),
    siteLabel: siteLabel.trim().slice(0, 60),
    cablingDone: isPureWireless ? true : cablingDone,
    totalCableMeters: isPureWireless || cablingDone ? 0 : Math.max(0, Math.round(totalCableMeters)),
    totalPowerWireMeters: isPureWireless ? Math.max(0, Math.round(totalPowerWireMeters)) : 0,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pincode.replace(/\D/g, "");
    if (!/^[1-9]\d{5}$/.test(cleanPin)) {
      setPinError("Please enter a valid 6-digit Indian pincode for this site.");
      return;
    }
    setPinError("");
    onGenerateQuote(sourceQuote, buildDraft());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-[2px]">
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-lg max-h-[90vh] flex flex-col bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Pinned Header */}
        <div className="px-5 py-4 bg-white dark:bg-[#121721] border-b border-[#E2E6ED] dark:border-zinc-800 shrink-0 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EFF6FF] dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-[#0057D9] dark:text-blue-300 text-[11px] font-bold">
              <Copy className="w-3 h-3 shrink-0" />
              Copy for New Site · #{sourceQuote.leadId.slice(0, 6)}
            </span>
            <h2 className="mt-1.5 text-base sm:text-lg font-bold text-[#111827] dark:text-white leading-snug">
              Adjust Pincode & Cable Length
            </h2>
            <p className="text-xs text-[#4B5563] dark:text-zinc-400 mt-0.5">
              Same hardware: <span className="font-semibold text-[#111827] dark:text-zinc-200">{camCount} Cameras · {tech} · {sourceQuote.recording_days === 0 ? "Live View" : `${sourceQuote.recording_days} Days`}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Site Label + New Pincode */}
          <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800 rounded-xl p-4 space-y-3">
            <div>
              <label className="text-xs font-bold text-[#111827] dark:text-zinc-200 block mb-1">
                Site Name <span className="font-normal text-[#6B7280]">(optional)</span>
              </label>
              <input
                type="text"
                value={siteLabel}
                onChange={(e) => setSiteLabel(e.target.value)}
                maxLength={60}
                placeholder="e.g., Shop #2, Godown, 2nd Floor"
                className="w-full h-10 px-3 rounded-lg border border-[#CBD2DF] dark:border-zinc-700 bg-white dark:bg-zinc-900 text-base sm:text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[#111827] dark:text-zinc-200 flex items-center gap-1 mb-1">
                <MapPin className="w-3.5 h-3.5 text-[#0057D9]" />
                New Site 6-Digit Pincode <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={pincode}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setPincode(v);
                  if (pinError) setPinError("");
                }}
                placeholder="e.g., 302017"
                className="w-full h-10 px-3 rounded-lg border border-[#CBD2DF] dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono text-base sm:text-sm"
              />
              {pinError && <p className="text-[11px] text-red-600 font-medium mt-1">{pinError}</p>}
            </div>
          </div>

          {/* Cable Length Card (Technology-Aware) */}
          <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800 rounded-xl p-4 space-y-3">
            {isPureWireless ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#111827] dark:text-white flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-[#0057D9]" />
                    2-Core Power Wire Length <span className="font-normal text-[#6B7280]">(optional)</span>
                  </span>
                  <span className="font-mono text-sm font-bold text-[#0057D9]">{totalPowerWireMeters}m</span>
                </div>
                <p className="text-[11px] text-[#4B5563] dark:text-zinc-400">
                  Wireless cameras need no data cable. Set 0m if power sockets are already near each camera.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {WIRELESS_POWER_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTotalPowerWireMeters(m)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold font-mono cursor-pointer transition-colors ${
                        totalPowerWireMeters === m
                          ? "bg-[#0057D9] border-[#0057D9] text-white"
                          : "bg-zinc-50 dark:bg-zinc-900 border-[#CBD2DF] dark:border-zinc-700 text-[#111827] dark:text-zinc-200"
                      }`}
                    >
                      {m === 0 ? "0m (Socket ready)" : `${m}m`}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={250}
                    step={5}
                    value={Math.min(250, totalPowerWireMeters)}
                    onChange={(e) => setTotalPowerWireMeters(Number(e.target.value))}
                    className="flex-1 accent-[#0057D9]"
                  />
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={totalPowerWireMeters}
                    onChange={(e) => setTotalPowerWireMeters(Math.max(0, Math.min(1000, Number(e.target.value) || 0)))}
                    className="w-20 h-9 px-2 rounded-lg border border-[#CBD2DF] dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono text-sm text-right"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#111827] dark:text-white flex items-center gap-1.5">
                    <Cable className="w-3.5 h-3.5 text-[#0057D9]" />
                    Cable Wiring at New Site
                  </span>
                  {!cablingDone && (
                    <span className="font-mono text-sm font-bold text-[#0057D9]">{totalCableMeters}m</span>
                  )}
                </div>

                {/* New vs Pre-wired Toggle */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCablingDone(false);
                      if (totalCableMeters <= 0) setTotalCableMeters(camCount * 15);
                    }}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      !cablingDone
                        ? "bg-[#EFF6FF] border-[#0057D9] text-[#0057D9] dark:bg-blue-950/40 dark:text-blue-300"
                        : "bg-white dark:bg-zinc-900 border-[#CBD2DF] dark:border-zinc-700 text-[#4B5563]"
                    }`}
                  >
                    New Cabling Needed
                  </button>
                  <button
                    type="button"
                    onClick={() => setCablingDone(true)}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      cablingDone
                        ? "bg-[#ECFDF5] border-[#0F7B4D] text-[#0F7B4D] dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "bg-white dark:bg-zinc-900 border-[#CBD2DF] dark:border-zinc-700 text-[#4B5563]"
                    }`}
                  >
                    Already Wired (0m)
                  </button>
                </div>

                {!cablingDone ? (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {WIRED_PRESETS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setTotalCableMeters(m)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-bold font-mono cursor-pointer transition-colors ${
                            totalCableMeters === m
                              ? "bg-[#0057D9] border-[#0057D9] text-white"
                              : "bg-zinc-50 dark:bg-zinc-900 border-[#CBD2DF] dark:border-zinc-700 text-[#111827] dark:text-zinc-200"
                          }`}
                        >
                          {m}m
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={10}
                        max={500}
                        step={5}
                        value={Math.min(500, Math.max(10, totalCableMeters))}
                        onChange={(e) => setTotalCableMeters(Number(e.target.value))}
                        className="flex-1 accent-[#0057D9]"
                      />
                      <input
                        type="number"
                        min={5}
                        max={2000}
                        value={totalCableMeters}
                        onChange={(e) => setTotalCableMeters(Math.max(0, Math.min(2000, Number(e.target.value) || 0)))}
                        className="w-20 h-9 px-2 rounded-lg border border-[#CBD2DF] dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono text-sm text-right"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#F7F8FA] dark:bg-zinc-900/60 border border-[#E2E6ED] dark:border-zinc-800 rounded-lg px-3 py-2">
                      <span className="text-[#4B5563] dark:text-zinc-300">
                        ~{avgPerCam}m × {camCount} cameras = <strong className="font-mono">{totalCableMeters}m</strong>
                      </span>
                      {cableDelta !== 0 ? (
                        <span className="font-bold text-[#B45309] dark:text-amber-300">
                          Old {oldCableMeters}m → {totalCableMeters}m ({cableDelta > 0 ? `+${cableDelta}` : cableDelta}m)
                        </span>
                      ) : (
                        <span className="text-[#0F7B4D] dark:text-emerald-400 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Same as old quote
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-[#6B7280] dark:text-zinc-400">
                      Not sure? Keep standard 15m/camera — exact cable meters are measured at site survey.
                    </p>
                  </>
                ) : (
                  <p className="text-[11px] text-[#0F7B4D] dark:text-emerald-300 bg-[#ECFDF5] dark:bg-emerald-950/30 border border-[#A7F3D0] dark:border-emerald-800 rounded-lg px-3 py-2">
                    0m new cable — fitting-only installation labor applies.
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {/* Pinned Footer */}
        <div className="px-4 py-3.5 bg-white dark:bg-[#121721] border-t border-[#E2E6ED] dark:border-zinc-800 shrink-0 space-y-2 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0057D9] hover:bg-[#0044AD] disabled:opacity-60 text-sm font-bold text-white cursor-pointer"
          >
            {loading ? "Generating Quote..." : "Generate Quote for This Site"}
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => onEditFullSetup(sourceQuote, buildDraft())}
            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-[#4B5563] dark:text-zinc-400 hover:text-[#0057D9] cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Change cameras or storage too? Edit full setup →
          </button>
        </div>
      </form>
    </div>
  );
}
