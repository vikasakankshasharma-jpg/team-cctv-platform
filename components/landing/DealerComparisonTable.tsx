"use client";

import React, { useState } from "react";
import { CheckCircle2, XCircle, AlertTriangle, ShieldCheck, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useTranslation } from "@/hooks/useTranslation";

type CompetitorTab = "dealer" | "broker" | "box";

export function DealerComparisonTable() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<CompetitorTab>("dealer");

  const mobileComparisons: Record<
    CompetitorTab,
    { themTitle: string; rows: { title: string; us: string; them: string }[] }
  > = {
    dealer: {
      themTitle: t("comp_offline_title", "Local CCTV Mechanic / Shop"),
      rows: [
        {
          title: t("comp_item1_t", "Brand Choice"),
          us: t("comp_item1_u", "Compare 6+ genuine brands side-by-side in 2 minutes"),
          them: t("comp_item1_d", "Pushes only whatever 1 brand stock is lying in their shop"),
        },
        {
          title: t("comp_item4_t", "18% GST Bill & Hard Disk"),
          us: t("comp_item4_u", "Official 18% GST bill + real 24×7 CCTV hard disk (WD Purple / SkyHawk)"),
          them: t("comp_item4_d", "Handwritten slip; often slips in cheap old computer hard disk"),
        },
        {
          title: t("comp_item5_t", "Clear Wire & Fitting Cost"),
          us: t("comp_item5_u", "Every item listed upfront with 15m/camera cable-laying labor included"),
          them: t("comp_item5_d", "Unclear verbal rate — adds extra wire & fitting bills later on-site"),
        },
        {
          title: t("comp_item3_t", "Advance Payment Safety"),
          us: t("comp_item3_u", "₹500 token → 90% only when boxes reach home → 10% after live phone check"),
          them: t("comp_item3_d", "Demands 50% to 80% cash advance before work starts"),
        },
        {
          title: t("comp_item6_t", "Site Visit Before Order"),
          us: t("comp_item6_u", "Free engineer site visit on setups ₹15,000+ (Free WhatsApp check under ₹15k)"),
          them: t("comp_item6_d", "Charges ₹300–₹500 visit fee upfront just to inspect"),
        },
      ],
    },
    broker: {
      themTitle: t("comp_col_broker_title", "Call & Lead Websites"),
      rows: [
        {
          title: t("comp_item1_t", "Zero Spam Calls"),
          us: t("comp_us_row2", "Zero spam calls — exact GST-paid prices right on screen"),
          them: t("comp_broker_1", "10–15 dealers keep calling your phone for weeks"),
        },
        {
          title: t("comp_item5_t", "Clear Price Upfront"),
          us: t("comp_item5_u", "Every item listed upfront with 15m/camera cable-laying labor included"),
          them: t("comp_broker_2", "Refuses clear rates without sending someone home first"),
        },
        {
          title: t("comp_item4_t", "Hardware & Wire Quality"),
          us: t("comp_us_row3", "Real 24×7 CCTV hard disk (WD Purple / SkyHawk) + pure copper wire"),
          them: t("comp_broker_3", "Unknown middlemen with mixed wire & hard disk quality"),
        },
        {
          title: t("comp_item3_t", "Safe Payment & Warranty"),
          us: t("comp_us_row5", "₹500 token → 90% on sealed delivery (OTP) → 10% after live phone test"),
          them: t("comp_broker_4", "Zero company guarantee if technician stops picking up"),
        },
      ],
    },
    box: {
      themTitle: t("comp_col_box_title", "Online Camera Box Only"),
      rows: [
        {
          title: t("comp_item1_t", "Complete Working Setup"),
          us: t("comp_us_row1", "6+ trusted brands side-by-side (CP Plus, Hikvision, Dahua, Prama)"),
          them: t("comp_box_1", "Sells loose camera boxes — no recorder, wire & power match"),
        },
        {
          title: t("comp_item5_t", "Doorstep Fitting & Phone App"),
          us: t("comp_us_row4", "15m/camera cable labor & mobile app setup included in price"),
          them: t("comp_box_2", "No technician included — you hunt and pay extra for fitting"),
        },
        {
          title: t("comp_item4_t", "Right Parts Guarantee"),
          us: t("comp_us_row3", "Real 24×7 CCTV hard disk (WD Purple / SkyHawk) + pure copper wire"),
          them: t("comp_box_3", "Easy to buy wrong DVR/NVR or mismatched connectors"),
        },
        {
          title: t("comp_item3_t", "Pay After Checking"),
          us: t("comp_us_row5", "₹500 token → 90% on sealed delivery (OTP) → 10% after live phone test"),
          them: t("comp_box_4", "100% money paid upfront before seeing how cameras look at home"),
        },
      ],
    },
  };

  const activeMobile = mobileComparisons[activeTab];

  return (
    <section
      id="compare-quotes"
      className="py-10 md:py-14 px-4 sm:px-6 bg-[#f8fafc] dark:bg-zinc-950/50 border-b border-slate-200 dark:border-zinc-800 transition-colors"
    >
      <div className="max-w-7xl mx-auto">
        {/* Section Heading */}
        <div className="text-center max-w-3xl mx-auto mb-7 sm:mb-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-blue-600 dark:text-blue-400 text-xs font-semibold mb-2.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t("comp_badge", "Why People Compare Here First")}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
            {t("comp_heading", "How We Compare to Other Ways of Getting a Quote")}
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 mt-2 font-medium">
            {t(
              "comp_sub",
              "See why checking exact brand rates online saves you from hidden wire bills, wrong hard disks, and spam calls."
            )}
          </p>
        </div>

        {/* Desktop (lg+): 4-Column Comparison Matrix */}
        <div className="hidden lg:grid lg:grid-cols-4 gap-4 items-stretch">
          {/* Col 1: Local Shop */}
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 flex flex-col justify-between">
            <div>
              <div className="pb-3.5 mb-3.5 border-b border-slate-100 dark:border-zinc-800">
                <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  {t("comp_offline_tag", "Typical Offline Market")}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {t("comp_offline_title", "Local Shop / Electrician")}
                </h3>
              </div>
              <ul className="space-y-3 text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                {[
                  t("comp_item1_d"),
                  t("comp_item4_d"),
                  t("comp_item5_d"),
                  t("comp_item3_d"),
                  t("comp_item6_d"),
                ].map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-5 pt-3 border-t border-slate-100 dark:border-zinc-800 text-[11px] font-medium text-slate-500">
              {t("comp_offline_warn", "Higher risk of hidden wire bills and unclear warranty")}
            </div>
          </div>

          {/* Col 2: Call Websites */}
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 flex flex-col justify-between">
            <div>
              <div className="pb-3.5 mb-3.5 border-b border-slate-100 dark:border-zinc-800">
                <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                  {t("comp_col_broker_tag", "JustDial / Directories")}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {t("comp_col_broker_title", "Call & Lead Websites")}
                </h3>
              </div>
              <ul className="space-y-3 text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                {[
                  t("comp_broker_1"),
                  t("comp_broker_2"),
                  t("comp_broker_3"),
                  t("comp_broker_4"),
                ].map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-5 pt-3 border-t border-slate-100 dark:border-zinc-800 text-[11px] font-medium text-slate-500">
              {t("comp_item2_d", "Asks 100% cash upfront — no easy monthly EMI")}
            </div>
          </div>

          {/* Col 3: Amazon / Flipkart Box Only */}
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 flex flex-col justify-between">
            <div>
              <div className="pb-3.5 mb-3.5 border-b border-slate-100 dark:border-zinc-800">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  {t("comp_col_box_tag", "Amazon / Flipkart")}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {t("comp_col_box_title", "Online Camera Box Only")}
                </h3>
              </div>
              <ul className="space-y-3 text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                {[
                  t("comp_box_1"),
                  t("comp_box_2"),
                  t("comp_box_3"),
                  t("comp_box_4"),
                ].map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-5 pt-3 border-t border-slate-100 dark:border-zinc-800 text-[11px] font-medium text-slate-500">
              {t("comp_box_2", "You still pay extra locally for fitting")}
            </div>
          </div>

          {/* Col 4: CCTVQuotation.com (Highlighted Solution) */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border-2 border-[#2563eb] p-5 flex flex-col justify-between shadow-sm">
            <div>
              <div className="pb-3.5 mb-3.5 border-b border-blue-100 dark:border-blue-900/40 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-[#2563eb] dark:text-blue-400">
                    {t("comp_us_tag", "Direct Company Platform")}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    CCTVQuotation.com
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                  {t("comp_us_badge", "Checked")}
                </span>
              </div>
              <ul className="space-y-3 text-xs font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                {[
                  t("comp_us_row1"),
                  t("comp_us_row2"),
                  t("comp_us_row3"),
                  t("comp_us_row4"),
                  t("comp_us_row5"),
                  t("comp_item6_u"),
                ].map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-5 pt-3.5 border-t border-blue-100 dark:border-blue-900/40 space-y-2.5">
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{t("comp_us_warranty", "Genuine Brand Warranty + 1-Yr Service Support")}</span>
              </div>
              <Link
                href="/wizard"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
              >
                <span>{t("get_quote", "Get Free Quote")}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Mobile & Tablet (< lg): 3-Tab Switcher + Crisp Comparison Cards */}
        <div className="lg:hidden space-y-4">
          <div className="grid grid-cols-3 gap-1.5 bg-slate-200/70 dark:bg-zinc-900 p-1 rounded-xl border border-slate-200 dark:border-zinc-800">
            {[
              { id: "dealer" as CompetitorTab, label: t("comp_tab_dealer", "vs Local Shop") },
              { id: "broker" as CompetitorTab, label: t("comp_tab_broker", "vs Call Sites") },
              { id: "box" as CompetitorTab, label: t("comp_tab_box", "vs Online Box") },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] px-2 py-2 rounded-lg text-xs font-bold transition-colors text-center leading-tight cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-[#0F172A] dark:bg-[#2563eb] text-white shadow-xs"
                    : "text-slate-700 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-zinc-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeMobile.rows.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-2"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {idx + 1}. {item.title}
                </div>

                {/* Competitor issue */}
                <div className="px-3 py-2 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/40 flex items-start gap-2 text-xs text-slate-700 dark:text-zinc-300">
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-semibold">{activeMobile.themTitle}:</strong> {item.them}
                  </span>
                </div>

                {/* Our clear benefit */}
                <div className="px-3 py-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/40 flex items-start gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{item.us}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
