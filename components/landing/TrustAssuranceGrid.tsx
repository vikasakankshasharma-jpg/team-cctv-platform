"use client";

import React, { useState } from "react";
import { CreditCard, ShieldCheck, Wrench, Calendar, ArrowRight } from "lucide-react";
import { SiteVisitBookingModal } from "@/components/checkout/SiteVisitBookingModal";
import { useTranslation } from "@/hooks/useTranslation";

export function TrustAssuranceGrid() {
  const { t } = useTranslation();
  const [isSurveyModalOpen, setIsSurveyModalOpen] = useState(false);

  return (
    <section className="py-10 md:py-14 px-4 sm:px-6 bg-white dark:bg-zinc-950 border-b border-slate-200 dark:border-zinc-800 transition-colors">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {/* Assurance 1: Sealed Genuine Brands + GST */}
          <div className="flex items-start gap-3.5 p-4 sm:p-5 rounded-xl bg-slate-50/80 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-200 dark:border-emerald-900/40">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {t("tag_genuine_title", "100% Sealed Brand Boxes")}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
                {t(
                  "tag_genuine_desc",
                  "Factory-sealed CP Plus, Hikvision & Prama cameras, real WD Purple/SkyHawk hard disk & official 18% GST bill."
                )}
              </p>
            </div>
          </div>

          {/* Assurance 2: Site Visit Rule (Free >= Rs 15,000) */}
          <div className="flex items-start gap-3.5 p-4 sm:p-5 rounded-xl bg-slate-50/80 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
            <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-200 dark:border-blue-900/40">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {t("tag_survey_title", "Site Visit (Free ₹15,000+)")}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed mb-2">
                {t(
                  "tag_survey_desc",
                  "Free engineer visit for setups ₹15,000+. Under ₹15k, get free photo/video advice on WhatsApp or a ₹500 adjustable visit."
                )}
              </p>
              <button
                type="button"
                onClick={() => setIsSurveyModalOpen(true)}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer min-h-[36px]"
              >
                <span>{t("tag_book_survey", "Book Site Visit")}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Assurance 3: Easy Monthly EMI */}
          <div className="flex items-start gap-3.5 p-4 sm:p-5 rounded-xl bg-slate-50/80 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
            <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-200 dark:border-blue-900/40">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {t("tag_emi_title", "Easy Monthly EMI")}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
                {t("tag_emi_desc", "Flexible 3 to 18 month installment plans starting from ₹712/mo on your full setup (subject to bank approval).")}
              </p>
            </div>
          </div>

          {/* Assurance 4: Pure Copper Wire & Clean Fitting */}
          <div className="flex items-start gap-3.5 p-4 sm:p-5 rounded-xl bg-slate-50/80 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
            <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-200 dark:border-indigo-900/40">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {t("tag_labor_title", "No Extra Fitting Charge")}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
                {t(
                  "tag_labor_desc",
                  "15m/camera cable-laying labor, neat installation & phone app setup included across 18,000+ PIN codes."
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Safe 3-Step Payment Strip */}
        <div className="mt-4 sm:mt-5 rounded-xl border border-emerald-200 dark:border-emerald-800/40 bg-emerald-50/70 dark:bg-emerald-950/20 px-4 py-3.5 sm:px-6 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-emerald-900 dark:text-emerald-200">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-xs sm:text-sm font-bold">
              {t("escrow_strip_title", "Safe 3-Step Payment — Never Pay 100% Before Checking")}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <div className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-emerald-200/80 dark:border-zinc-800">
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">1. ₹500</span>{" "}
              {t("escrow_step_1", "Booking Token (Counted in Bill)")}
            </div>
            <div className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-emerald-200/80 dark:border-zinc-800">
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">2. 90%</span>{" "}
              {t("escrow_step_2", "When Sealed Boxes Arrive (OTP)")}
            </div>
            <div className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-emerald-200/80 dark:border-zinc-800">
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">3. 10%</span>{" "}
              {t("escrow_step_3", "After Live Cameras Work on Phone")}
            </div>
          </div>
        </div>
      </div>

      {isSurveyModalOpen && (
        <SiteVisitBookingModal
          isOpen={isSurveyModalOpen}
          onClose={() => setIsSurveyModalOpen(false)}
          quoteId="HOMEPAGE_DIRECT"
          leadId="HOMEPAGE_DIRECT"
          customerName=""
          customerMobile=""
          initialAddress=""
        />
      )}
    </section>
  );
}
