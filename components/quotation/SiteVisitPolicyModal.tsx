"use client";

import React from "react";
import { X, CheckCircle2, Smartphone, Wrench, ShieldCheck, MapPin, Sparkles } from "lucide-react";

interface SiteVisitPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  includeSiteVisit?: boolean;
  onToggleSiteVisit?: (include: boolean) => void;
  minFreeAmount?: number;
  visitCharge?: number;
  pincode?: string;
  isOutOfCoverage?: boolean;
}

export function SiteVisitPolicyModal({
  isOpen,
  onClose,
  minFreeAmount = 15000,
  visitCharge = 500,
  pincode,
  isOutOfCoverage = false,
}: SiteVisitPolicyModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[85vh] bg-white dark:bg-zinc-900 rounded-2xl sm:rounded-3xl shadow-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3 bg-gradient-to-r from-blue-50 to-emerald-50/70 dark:from-blue-950/40 dark:to-emerald-950/30">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
              <Wrench className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 shrink-0" />
              <span>Small-Order Surcharge & Site Visit Rules</span>
            </h3>
            <p className="text-[11px] sm:text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              100% upfront pricing — same total on cards, review, PDF & checkout
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/90 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 text-left">
          {/* Scenario 1: Free Site Visit & ₹0 Surcharge */}
          <div className="p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>1. Orders ₹{minFreeAmount.toLocaleString("en-IN")}+ — ₹0 Surcharge</span>
              </span>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-600 text-white shrink-0">
                FREE Visit
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-emerald-800/90 dark:text-emerald-300 leading-relaxed">
              When your hardware & setup subtotal reaches ₹{minFreeAmount.toLocaleString("en-IN")} or more, the small-order surcharge is <strong>completely waived (₹0)</strong> and engineer site visit & survey are included free in active coverage zones.
            </p>
          </div>

          {/* Scenario 2: Automatic ₹500 Small-Order Visit & Dispatch Surcharge */}
          <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-amber-600 shrink-0" />
                <span>2. Below ₹{minFreeAmount.toLocaleString("en-IN")} — Small-Order Surcharge</span>
              </span>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-600 text-white shrink-0">
                ₹{visitCharge} Incl.
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-amber-800/90 dark:text-amber-300 leading-relaxed">
              Orders below ₹{minFreeAmount.toLocaleString("en-IN")} include a <strong>Small-Order Visit & Dispatch Surcharge</strong> (up to ₹{visitCharge}, 18% GST inclusive) shown upfront on every price — zero surprise increase at final quotation. If your gap to ₹{minFreeAmount.toLocaleString("en-IN")} is less than ₹{visitCharge}, the surcharge is <strong>capped at the exact gap</strong> (e.g. a ₹{(minFreeAmount - 200).toLocaleString("en-IN")} order pays only ₹200 instead of ₹{visitCharge}).
            </p>
            <div className="p-2 rounded-xl bg-white/80 dark:bg-zinc-900/70 border border-amber-200/80 dark:border-amber-800/50 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-start gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Automatic Waiver: Upgrade your setup to ₹{minFreeAmount.toLocaleString("en-IN")}+ (e.g., 1TB Surveillance HDD or higher-clarity cameras) and this surcharge drops to ₹0 automatically! Pure wireless self-install (DIY) orders with no technician visit also stay ₹0.
              </span>
            </div>
          </div>

          {/* Scenario 3: Free WhatsApp Guidance Anytime */}
          <div className="p-3.5 rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-blue-600 shrink-0" />
                <span>3. Free WhatsApp Camera Advice</span>
              </span>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-600 text-white shrink-0">
                ₹0
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-blue-800/90 dark:text-blue-300 leading-relaxed">
              Share site photos or short videos on WhatsApp anytime for free camera placement advice and wiring estimates before booking.
            </p>
          </div>

          {/* Scenario 4: Out of Coverage */}
          <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 flex items-start gap-2">
            <MapPin className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
            <p className="text-[11px] text-zinc-700 dark:text-zinc-300 leading-relaxed">
              <strong>{pincode ? `Pincode ${pincode}: ` : "Outside Hub Area: "}</strong>
              {isOutOfCoverage
                ? "Outside our primary hub zone — our dispatch team will confirm technician availability and any extra distance allowance on WhatsApp before dispatch."
                : "Active coverage zone — if your site is outside our standard radius, our dispatch team confirms availability & any travel allowance upfront before booking."}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900 flex items-center justify-between gap-3">
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>100% Transparent · 18% GST Incl.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold cursor-pointer shadow-xs"
          >
            Got it, view quotes
          </button>
        </div>
      </div>
    </div>
  );
}
