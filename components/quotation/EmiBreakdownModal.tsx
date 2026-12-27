"use client";

import React, { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { X, Check, CreditCard, ShieldCheck, Lock, ChevronRight, Info, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/hooks/useTranslation";
import { calculateEmiPlans, type RazorpayLiveEmiSnapshot } from "@/lib/emi";
import type { AppSettings } from "@/types";

interface EmiBreakdownModalProps {
  isOpen: boolean;
  onClose: () => void;
  totalAmount: number;
  packageName?: string;
  settings?: Partial<AppSettings> | null;
  liveEmi?: RazorpayLiveEmiSnapshot | null;
  amountLabel?: string;
  defaultTenure?: number | null;
  onProceed?: (selectedTenure: number, estimatedMonthly: number) => void;
}

export function EmiBreakdownModal({
  isOpen,
  onClose,
  totalAmount,
  packageName,
  settings,
  liveEmi,
  amountLabel,
  defaultTenure,
  onProceed,
}: EmiBreakdownModalProps) {
  const { t } = useTranslation();
  const displayPackageName = packageName || t("emi_pkg_default", "CCTV Security Package");
  const [mounted, setMounted] = useState(false);

  const summary = useMemo(
    () => calculateEmiPlans(totalAmount, settings, liveEmi),
    [totalAmount, settings, liveEmi]
  );

  const resolveInitialTenure = () => {
    if (defaultTenure && summary.plans.some((p) => p.months === defaultTenure && p.eligible)) {
      return defaultTenure;
    }
    return summary.headlinePlan?.months ?? 12;
  };

  const [selectedTenure, setSelectedTenure] = useState<number>(resolveInitialTenure);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  // Re-sync selected tenure whenever modal opens or eligibility changes
  useEffect(() => {
    if (isOpen) {
      setSelectedTenure(resolveInitialTenure());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, summary.principal, defaultTenure]);

  // Lock body scroll & handle Escape key when modal is open
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !mounted) return null;

  const activePlan =
    summary.plans.find((p) => p.months === selectedTenure && p.eligible) ||
    summary.headlinePlan;

  const displayAmountLabel = amountLabel || t("emi_total_lbl", "Total:");
  const cardBanks = summary.banks.filter((b) => b.kind === "card");
  const cardlessBanks = summary.banks.filter((b) => b.kind === "cardless");

  const getPlanBadge = (months: number, isNoCost: boolean, selectCardsOnly: boolean) => {
    if (isNoCost) return t("emi_b_nocost", "No Cost • Select Cards");
    if (months === 3) return t("emi_b3_std", "Fastest Payoff");
    if (months === 6) return t("emi_b6_std", "Popular");
    if (months === 9) return t("emi_b9", "Balanced Outflow");
    if (months === 12) return t("emi_b12_std", "Most Chosen");
    if (selectCardsOnly) return t("emi_b18", "Lowest Monthly • Select Cards");
    return "";
  };

  const getPlanDescription = (
    months: number,
    isNoCost: boolean,
    interest: number,
    ratePct: number,
    estimatedGstOnInterest: number
  ) => {
    if (isNoCost) {
      return t(
        "emi_d_nocost",
        "₹0 interest on select cards via Razorpay Offer (bank bills 18% GST on interest separately)."
      );
    }
    return t(
      "emi_d_std",
      "Est. interest ₹{int} (~{rate}% p.a. reducing){gst}.",
      {
        int: interest.toLocaleString("en-IN"),
        rate: String(ratePct),
        gst:
          estimatedGstOnInterest > 0
            ? ` + ~₹${estimatedGstOnInterest.toLocaleString("en-IN")} bank GST on interest`
            : "",
      }
    );
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
      aria-modal="true"
      aria-labelledby="emi-modal-title"
      role="dialog"
    >
      <div
        className="relative w-full max-w-lg max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] bg-white dark:bg-zinc-900 rounded-3xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950 text-white p-4 sm:p-5 relative shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 text-white/70 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
            aria-label={t("emi_close_aria", "Close EMI details")}
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center flex-wrap gap-2 mb-1">
            <span className="p-1 rounded-lg bg-amber-400 text-slate-950">
              <CreditCard className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
              {t("emi_badge", "Affordable Payment Plans")}
            </span>
            {summary.dataSource === "razorpay_methods" && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-300/30">
                {summary.dataMode === "test"
                  ? "Live Razorpay Rates · Test Mode"
                  : "Live Razorpay Rates"}
              </span>
            )}
          </div>

          <h3 id="emi-modal-title" className="text-xl sm:text-2xl font-black tracking-tight text-white pr-8">
            {t("emi_title", "Flexible EMI Options")}
          </h3>
          <p className="text-xs text-blue-200/90 mt-0.5 leading-snug">
            {displayPackageName} • {displayAmountLabel}{" "}
            <strong className="text-white font-bold tabular-nums">
              ₹{summary.principal.toLocaleString("en-IN")}
            </strong>
          </p>
        </div>

        {/* Scrollable Middle Content */}
        <div className="p-3.5 sm:p-5 space-y-3 overflow-y-auto flex-1 min-h-0">
          {!summary.eligible ? (
            <div className="rounded-2xl p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5 text-xs text-amber-950 dark:text-amber-100 leading-relaxed">
                <p className="font-bold">
                  {summary.tier === "disabled"
                    ? t("emi_disabled_title", "EMI is currently unavailable")
                    : t(
                        "emi_min_title",
                        "Order below ₹{min} EMI threshold",
                        { min: summary.config.emi_limited_min_amount.toLocaleString("en-IN") }
                      )}
                </p>
                <p>
                  {summary.tier === "disabled"
                    ? t(
                        "emi_disabled_desc",
                        "You can book with a ₹500 token advance or pay in full via UPI/Card (2% instant discount)."
                      )
                    : t(
                        "emi_min_desc",
                        "Indian banks require at least ₹{lim} for select-card EMI and ₹{std}+ for most Credit/Debit Card EMI plans. For ₹{amt}, please pay via UPI/Card or book with a ₹500 token advance.",
                        {
                          lim: summary.config.emi_limited_min_amount.toLocaleString("en-IN"),
                          std: summary.config.emi_min_order_amount.toLocaleString("en-IN"),
                          amt: summary.principal.toLocaleString("en-IN"),
                        }
                      )}
                </p>
              </div>
            </div>
          ) : (
            <>
              {summary.tier === "limited" && (
                <div className="rounded-2xl p-2.5 sm:p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2 text-[11px] text-amber-950 dark:text-amber-100 leading-snug">
                  <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    {t(
                      "emi_limited_notice",
                      "Limited EMI availability for orders under ₹{std}: HDFC (₹1,000+), ICICI (₹1,500+) & Axio only. Axis, SBI & Kotak typically require ₹{std}+.",
                      { std: summary.config.emi_min_order_amount.toLocaleString("en-IN") }
                    )}
                  </span>
                </div>
              )}

              {/* Plan Selection Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-zinc-700 dark:text-zinc-300">
                <span>{t("emi_select_tenure", "Select EMI Tenure")}</span>
                <span className="text-[11px] font-normal text-zinc-500">
                  {t("emi_gst_incl", "Hardware + Wiring + GST Included")}
                </span>
              </div>

              {/* Plans Radio Group */}
              <div className="space-y-2" role="radiogroup" aria-label={t("emi_select_tenure", "Select EMI Tenure")}>
                {summary.plans.map((p) => {
                  const isSelected = activePlan?.months === p.months && p.eligible;
                  const badgeText = getPlanBadge(p.months, p.isNoCost, p.selectCardsOnly);
                  return (
                    <div
                      key={p.months}
                      role="radio"
                      aria-checked={isSelected}
                      aria-disabled={!p.eligible}
                      tabIndex={p.eligible ? 0 : -1}
                      onClick={() => p.eligible && setSelectedTenure(p.months)}
                      onKeyDown={(e) => {
                        if (p.eligible && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          setSelectedTenure(p.months);
                        }
                      }}
                      className={`p-3 rounded-2xl border transition-all flex flex-col justify-between ${
                        !p.eligible
                          ? "bg-zinc-50/50 dark:bg-zinc-900/40 border-zinc-200/70 dark:border-zinc-800 opacity-60 cursor-not-allowed"
                          : isSelected
                          ? "bg-blue-50/90 dark:bg-blue-950/60 border-blue-600 ring-2 ring-blue-500/25 shadow-xs cursor-pointer"
                          : "bg-zinc-50/70 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-700 hover:border-blue-400 dark:hover:border-blue-600 cursor-pointer"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                              isSelected
                                ? "border-blue-600 bg-blue-600 text-white"
                                : "border-zinc-300 dark:border-zinc-600"
                            }`}
                          >
                            {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs sm:text-sm font-black text-zinc-900 dark:text-white">
                                {t("emi_months_n", "{n} Months", { n: String(p.months) })}
                              </span>
                              {!p.eligible ? (
                                <span className="text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                                  ₹{p.minAmountRequired.toLocaleString("en-IN")}+ min
                                </span>
                              ) : badgeText ? (
                                <span
                                  className={`text-[9px] sm:text-[10px] font-black uppercase px-2 py-0.5 rounded-full shrink-0 ${
                                    p.isNoCost
                                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300/60"
                                      : "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                                  }`}
                                >
                                  {badgeText}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          {p.eligible ? (
                            <div className="text-sm sm:text-base font-black text-blue-700 dark:text-blue-400">
                              ₹{p.monthly.toLocaleString("en-IN")}
                              <span className="text-[10px] font-medium text-zinc-500">
                                {t("emi_mo_suffix", "/mo")}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-zinc-400">—</span>
                          )}
                        </div>
                      </div>

                      {p.eligible && (
                        <div className="mt-1.5 pt-1.5 border-t border-zinc-200/60 dark:border-zinc-800 flex items-start justify-between gap-2 text-[10px] sm:text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span className="leading-snug">
                            {getPlanDescription(
                              p.months,
                              p.isNoCost,
                              p.interest,
                              p.annualRatePct,
                              p.estimatedGstOnInterest
                            )}
                            {summary.dataSource === "razorpay_methods" && p.lowestRateBankName && !p.isNoCost && (
                              <span className="block text-[9.5px] text-zinc-400 dark:text-zinc-500 mt-0.5">
                                Lowest rate via {p.lowestRateBankName}
                                {typeof p.bankCount === "number" && p.bankCount > 1
                                  ? ` · ${p.bankCount} banks eligible`
                                  : ""}
                              </span>
                            )}
                          </span>
                          <span className="font-semibold text-zinc-700 dark:text-zinc-300 shrink-0 ml-2 tabular-nums">
                            {t("emi_total_lbl", "Total:")} ₹{p.totalCost.toLocaleString("en-IN")}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Supported Banks with Eligibility */}
              <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-2xl p-2.5 sm:p-3 border border-zinc-200/80 dark:border-zinc-800 space-y-2">
                <div>
                  <span className="text-[10px] sm:text-[11px] font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5">
                    {summary.debitEmiEnabled
                      ? t("emi_banks_lbl", "Supported Banks & Cards (Credit & Debit Card EMI):")
                      : "Supported Banks & Cards (Credit Card EMI):"}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {cardBanks.map((b) => (
                      <span
                        key={b.code}
                        title={
                          b.eligible
                            ? `${b.name} (Min ₹${b.minAmount.toLocaleString("en-IN")}${b.processingFeeLabel ? ` · ${b.processingFeeLabel}` : ""})`
                            : `${b.name} requires ₹${b.minAmount.toLocaleString("en-IN")}+ order`
                        }
                        className={`text-[9px] sm:text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                          b.eligible
                            ? "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 shadow-2xs"
                            : "bg-zinc-100/70 dark:bg-zinc-900/30 border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400 line-through"
                        }`}
                      >
                        {b.name}
                        {!b.eligible ? ` (₹${b.minAmount.toLocaleString("en-IN")}+)` : ""}
                      </span>
                    ))}
                  </div>
                </div>

                {cardlessBanks.length > 0 && (
                  <div>
                    <span className="text-[9px] sm:text-[10px] font-bold text-indigo-700 dark:text-indigo-300 block mb-1">
                      {t("emi_cardless_lbl", "Cardless EMI (subject to mobile/PAN eligibility):")}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {cardlessBanks.map((b) => (
                        <span
                          key={b.code}
                          className={`text-[9px] sm:text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                            b.eligible
                              ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
                              : "bg-zinc-100/70 dark:bg-zinc-900/30 border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400"
                          }`}
                        >
                          {b.name}
                          {!b.eligible ? ` (₹${b.minAmount.toLocaleString("en-IN")}+)` : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {summary.paylaterProviders.length > 0 && (
                  <div>
                    <span className="text-[9px] sm:text-[10px] font-bold text-amber-800 dark:text-amber-300 block mb-1">
                      Pay Later options at Razorpay checkout:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {summary.paylaterProviders.map((p) => (
                        <span
                          key={p.code}
                          className="text-[9px] sm:text-[10px] font-semibold px-2 py-0.5 rounded-md border bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                        >
                          {p.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Honest Disclaimer + Reassurance */}
              <div className="rounded-2xl p-2.5 sm:p-3 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-[10px] sm:text-[11px] text-emerald-950 dark:text-emerald-200 leading-snug space-y-1">
                  <p>
                    <span className="font-bold">{t("emi_zero_title", "Paperless Checkout via Razorpay:")}</span>{" "}
                    {t("emi_zero_desc_pre", "Select EMI at checkout via Razorpay. You can also reserve your installation for just")}{" "}
                    <strong>{t("emi_token_bold", "₹500 token advance")}</strong>{" "}
                    {t("emi_zero_desc_post", "and pay the rest after testing!")}
                  </p>
                  <p className="text-[10px] text-emerald-900/80 dark:text-emerald-300/80">
                    {t(
                      "emi_disclaimer",
                      "Indicative estimates only. Final tenure, interest rate, processing fee (if any), and 18% GST on interest are set by your bank on Razorpay. Personal cards only (corporate cards may not support EMI). 2% upfront discount does not apply with EMI."
                    )}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Pinned Footer */}
        <div className="p-3 sm:p-4 bg-zinc-50 dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-zinc-500 dark:text-zinc-400">
            <Lock className="w-3.5 h-3.5 text-zinc-400" />
            <span>
              {t("emi_secured_by", "Secured by")} <strong>Razorpay</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={onClose}
              className="rounded-full text-xs font-semibold px-3 py-1.5 min-h-[34px] h-auto whitespace-normal leading-tight cursor-pointer"
            >
              {t("emi_close", "Close")}
            </Button>
            {onProceed && summary.eligible && activePlan && (
              <Button
                size="sm"
                onClick={() => {
                  onClose();
                  onProceed(activePlan.months, activePlan.monthly);
                }}
                className="bg-blue-600 hover:bg-blue-700 text-white rounded-full text-xs font-bold shadow-md flex items-center gap-1 px-4 py-1.5 min-h-[34px] h-auto whitespace-normal leading-tight cursor-pointer"
              >
                <span>
                  {t("emi_proceed_tenure", "Proceed ({n}m EMI)", { n: String(activePlan.months) })}
                </span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
