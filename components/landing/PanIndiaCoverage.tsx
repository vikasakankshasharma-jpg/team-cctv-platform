"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, ArrowRight, FileCheck2 } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useI18nStore } from "@/lib/i18n/store";
import { getStateLanguage } from "@/lib/i18n/mapping";

export function PanIndiaCoverage() {
  const { t } = useTranslation();
  const router = useRouter();
  const [pincode, setPincode] = useState("");
  const [pincodeError, setPincodeError] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);

  const handlePincodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPincodeError("");

    const clean = pincode.trim().replace(/\D/g, "");
    if (clean.length !== 6) {
      setPincodeError(t("pan_pincode_invalid", "Please enter a valid 6-digit Indian PIN code."));
      return;
    }

    setIsVerifying(true);
    try {
      const res = await fetch(`/api/pincode/${clean}`);
      const data = await res.json();

      if (data && data.state) {
        useI18nStore.getState().setLocaleFromPincode(getStateLanguage(data.state));
      }

      router.push(`/wizard?pincode=${clean}`);
    } catch {
      router.push(`/wizard?pincode=${clean}`);
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <section
      id="pan-india-coverage"
      className="py-10 md:py-12 px-4 sm:px-6 bg-[#f8fafc] dark:bg-[#050B14] border-b border-slate-200 dark:border-zinc-800/80 transition-colors"
    >
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-stretch">
        {/* Card 1: PIN Code Availability & Quote Launcher */}
        <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex flex-col justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {t("pan_pincode_title", "Check Technician & Rates in Your Area")}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                {t(
                  "pan_pincode_sub",
                  "Enter your 6-digit PIN code to check technician dates and compare CP Plus, Hikvision & Prama prices."
                )}
              </p>
            </div>
          </div>

          <div>
            <form onSubmit={handlePincodeSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <input
                type="text"
                value={pincode}
                onChange={(e) => {
                  setPincode(e.target.value.replace(/\D/g, "").slice(0, 6));
                  setPincodeError("");
                }}
                aria-label={t("pan_pin_placeholder", "Enter 6-digit PIN code")}
                placeholder={t("pan_pin_placeholder", "e.g. 302001")}
                maxLength={6}
                className="flex-1 min-h-[44px] px-3.5 rounded-lg bg-slate-50 dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 text-slate-900 dark:text-white text-sm font-semibold tracking-wider placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 text-center sm:text-left"
              />
              <button
                type="submit"
                disabled={isVerifying || pincode.length !== 6}
                className="min-h-[44px] px-5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <span>{isVerifying ? t("pan_checking", "Checking...") : t("pan_pincode_btn", "Check PIN")}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
            {pincodeError && (
              <p className="text-xs text-rose-600 font-semibold mt-2">{pincodeError}</p>
            )}
          </div>
        </div>

        {/* Card 2: Already Got a Dealer Quote? (Price Match & Hard Disk Check) */}
        <div className="p-5 sm:p-6 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 flex flex-col justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-700/40 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {t("pan_pm_title", "Already Got a Dealer or Online Quote?")}
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                {t(
                  "pan_pm_desc",
                  "Check if their rate includes pure copper cable, a real CCTV hard disk & 18% GST — or get a better matched price."
                )}
              </p>
            </div>
          </div>

          <div>
            <Link
              href="/wizard?intent=price_match"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-700/60 hover:bg-amber-100/60 dark:hover:bg-zinc-800 text-slate-900 dark:text-white font-bold text-xs sm:text-sm transition-colors"
            >
              <span>{t("pan_pm_btn", "Compare My Quote →")}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
