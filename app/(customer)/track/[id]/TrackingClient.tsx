"use client";

import { 
  CheckCircle2, 
  MapPin, 
  Package, 
  Phone, 
  ShieldCheck, 
  Truck, 
  Wrench, 
  Download, 
  FileText, 
  ExternalLink,
  Receipt,
  IndianRupee,
  Clock,
  Eye,
  EyeOff
} from "lucide-react";
import Link from "next/link";
import { useTranslation } from "@/hooks/useTranslation";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { PaymentStagesWidget } from "@/components/shared/PaymentStagesWidget";
import { PwaInstallBanner } from "@/components/shared/PwaInstallBanner";
import { InteractivePageTour } from "@/components/tour/InteractivePageTour";
import { saveLastCustomerTrackingId } from "@/lib/auth-lock-policy";
import { trackBookingTour } from "@/components/tour/tours/track-booking-tour";
import { trackTourEvent } from "@/lib/analytics/tour-analytics";

import { toast } from "sonner";
import { getWhatsAppUniversalUrl, SUPPORT_WHATSAPP_NUMBER } from "@/lib/whatsapp";
import { calculateVisitFeeAdjustment } from "@/lib/geo/site-visit-policy";
import { formatAddressSafe } from "@/lib/utils";

interface TrackingClientProps {
  lead: any;
  job: any;
  quote: any;
  invoice?: any;
  survey?: any;
}

export default function TrackingClient({ lead, job, quote, invoice, survey }: TrackingClientProps) {
  const [pinRevealed, setPinRevealed] = useState(false);
  const [payingVisit, setPayingVisit] = useState(false);
  const { t } = useTranslation();

  // Determine current step index
  let currentStep = 1; // 1: Order Confirmed
  if (job) currentStep = 2; // 2: Equipment Ready / Dispatching
  if (job?.status === "dispatched" || job?.status === "in_progress" || lead.assigned_to_installer_id || lead.status === "site_visit") currentStep = 3; // 3: Installer En-Route
  if (lead.status === "won" && (lead.installation_proof_url || lead.install_status === "COMPLETED")) currentStep = 4; // 4: Completed

  const steps = [
    { num: 1, label: t("track_step_1", "Order Confirmed"), desc: t("track_step_1_desc", "Booking verified & hardware mapped."), icon: ShieldCheck },
    { num: 2, label: t("track_step_2", "Equipment Ready"), desc: t("track_step_2_desc", "Hardware packaged & dispatched from hub."), icon: Package },
    { num: 3, label: t("track_step_3", "Installer on the Way"), desc: t("track_step_3_desc", "Field technician scheduled for your site."), icon: Truck },
    { num: 4, label: t("track_step_4", "Installation Complete"), desc: t("track_step_4_desc", "Cameras mounted & testing verified."), icon: Wrench },
  ];

  const targetQuoteId = quote?.id || lead?.latest_quote_id || lead?.won_quote_id || lead?.id;

  useEffect(() => {
    const refId = lead?.id || targetQuoteId;
    if (refId) {
      saveLastCustomerTrackingId(String(refId));
    }
  }, [lead?.id, targetQuoteId]);
  const totalAmount = quote?.total_payable || quote?.pricingSnapshot?.total_payable || lead?.total_payable || 0;
  const visitCreditApplied =
    (quote?.visit_fee_adjustment_mode || lead?.visit_adjustment_mode) !== "refund_to_source"
      ? Number(quote?.visit_fee_credit_applied ?? lead?.visit_fee_credit_applied ?? 0)
      : 0;
  const effectiveTotalAmount = Math.max(0, totalAmount - visitCreditApplied);
  const isAdvancePaid = (quote?.amount_paid || 0) >= 500 || lead?.booking_amount > 0 || lead?.payment_status === "advance_paid" || quote?.status === "BOOKED";
  const isFullyPaid = quote?.status === "PAID" || quote?.payment_status === "paid" || lead?.payment_status === "paid";
  const amountPaid = quote?.amount_paid || (isAdvancePaid ? 500 : 0);
  const amountDue = isFullyPaid ? 0 : Math.max(0, effectiveTotalAmount - amountPaid);

  const visitCharge = Number(lead?.visit_charge ?? survey?.visit_charge ?? 0);
  const visitPaid = Number(quote?.visit_amount_paid ?? lead?.visit_amount_paid ?? survey?.visit_amount_paid ?? 0);
  const visitPayStatus = lead?.visit_payment_status ?? survey?.visit_payment_status ?? null;
  const remoteInstallTravel = Number(quote?.remote_install_travel_surcharge ?? lead?.remote_install_travel_surcharge ?? survey?.remote_install_travel_surcharge ?? 0);
  const minFreeSurvey = Number(quote?.min_amount_for_free_survey ?? lead?.min_amount_for_free_survey ?? survey?.min_amount_for_free_survey ?? 15000);
  const showVisitTransparencyCard = Boolean(
    survey || visitCharge > 0 || visitPaid > 0 || remoteInstallTravel > 0 ||
    lead?.coverage_status === "out_of_coverage" || survey?.status === "coverage_review_pending"
  );
  const visitAdjustment = calculateVisitFeeAdjustment({
    quoteTotalPayable: totalAmount,
    paidVisitAmount: visitPaid,
    minAmountForFreeSurvey: minFreeSurvey,
    adjustVisitFeeOnOrder: lead?.adjust_visit_fee_on_order !== false,
    adjustmentMode: (quote?.visit_fee_adjustment_mode || lead?.visit_adjustment_mode || "discount_adjustment") as any,
    visitPaidAt: lead?.visit_paid_at || null,
    validityDays: lead?.visit_credit_validity_days ?? 15,
  });
  const sameDayInstallBonus = Boolean(quote?.same_day_install_bonus_applied || lead?.same_day_install_bonus);
  const surveyReport = lead?.site_survey_report || survey?.site_survey_report || null;

  const handlePayVisitFee = async () => {
    if (lead?.visit_payment_link) {
      window.location.href = lead.visit_payment_link;
      return;
    }
    try {
      setPayingVisit(true);
      const res = await fetch("/api/payment/razorpay-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteId: targetQuoteId || lead.id,
          leadId: lead.id,
          paymentType: "site_visit_fee",
        }),
      });
      const data = await res.json();
      if (res.ok && data.payment_url) {
        window.location.href = data.payment_url;
      } else {
        throw new Error(data.error || "Unable to open visit payment link");
      }
    } catch (err: any) {
      toast.error(err?.message || "Payment link failed");
    } finally {
      setPayingVisit(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B0E14] py-5 md:py-10 px-4 sm:px-6 font-sans">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-2xl mx-auto space-y-4 sm:space-y-5"
      >

        {/* Quick escape to Home / New Quote when opened via installed tracking PWA */}
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/?preview=1"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#0057D9] dark:text-slate-400 dark:hover:text-blue-400 transition-colors min-h-[36px]"
          >
            <span>←</span>
            <span>{t("ps_return_homepage", "Back to Home / New Quote")}</span>
          </Link>
          <InteractivePageTour
            config={trackBookingTour}
            translate={(key) => t(key)}
            onTourEvent={trackTourEvent}
            renderTrigger={(openTour) => (
              <button
                type="button"
                onClick={openTour}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E6ED] dark:border-slate-700 bg-white dark:bg-[#121721] text-[11px] font-semibold text-[#111827] dark:text-slate-200 hover:bg-[#F3F4F6] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="How this page works"
              >
                <span aria-hidden="true">💡</span>
                <span>{t("tour_guide", "Guide")}</span>
              </button>
            )}
          />
        </div>

        {/* Header */}
        <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-5 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/50 border border-[#0057D9]/20 text-[#0057D9] dark:text-blue-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#111827] dark:text-white leading-snug">
              {t("track_installation", "Track Your Installation")}
            </h1>
            <p className="text-[#6B7280] dark:text-slate-400 font-mono text-xs tabular-nums mt-0.5 truncate">
              {t("track_order_ref", "Order Reference: #{id}", { id: lead.id?.substring(0, 10).toUpperCase() || "" })}
            </p>
          </div>
        </div>

        {/* ── FINANCIAL & DOCUMENT ACTIONS BAR ── */}
        <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-[#E2E6ED] dark:border-slate-800">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-slate-400">{t("track_total_cost", "Total Setup Cost")}</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#111827] dark:text-white">
                ₹{totalAmount.toLocaleString("en-IN")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdvancePaid && !isFullyPaid && (
                <div className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-semibold tabular-nums">
                  {t("track_adv_due", "₹{paid} Advance Paid • Balance Due: ₹{due}", {
                    paid: amountPaid.toLocaleString("en-IN"),
                    due: amountDue.toLocaleString("en-IN")
                  })}
                </div>
              )}
              {isFullyPaid && (
                <div className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[#0F7B4D] dark:text-emerald-300 text-xs font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {t("track_fully_paid", "Fully Paid")}
                </div>
              )}
            </div>
          </div>

          {/* Quick Document Download Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {(isAdvancePaid || isFullyPaid || invoice) && targetQuoteId && (
              <a
                href={`/api/invoice/${targetQuoteId}/download`}
                target="_blank"
                rel="noreferrer"
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#0F7B4D] hover:bg-[#0B613D] text-white text-xs font-semibold transition-colors whitespace-normal text-center leading-snug"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{isFullyPaid ? t("track_dl_inv", "Download Tax Invoice") : t("track_dl_rec", "Download Advance Receipt")}</span>
              </a>
            )}

            {targetQuoteId && (
              <Link
                href={`/quote/${lead.id}/review/${targetQuoteId}`}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg border border-[#E2E6ED] dark:border-slate-700 hover:bg-[#F3F4F6] dark:hover:bg-slate-800 text-[#111827] dark:text-slate-200 text-xs font-semibold transition-colors whitespace-normal text-center leading-snug"
              >
                <FileText className="w-4 h-4 text-[#6B7280] shrink-0" />
                <span>{t("track_view_q", "View Full Quotation")}</span>
              </Link>
            )}

            {targetQuoteId && (
              <a
                href={`/api/quote/${targetQuoteId}/download`}
                target="_blank"
                rel="noreferrer"
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg border border-[#E2E6ED] dark:border-slate-700 hover:bg-[#F3F4F6] dark:hover:bg-slate-800 text-[#111827] dark:text-slate-200 text-xs font-semibold transition-colors whitespace-normal text-center leading-snug"
              >
                <Download className="w-4 h-4 text-[#6B7280] shrink-0" />
                <span>{t("track_q_pdf", "Quote PDF")}</span>
              </a>
            )}
          </div>
        </div>

        {/* OTP Secure Box (Only visible when active & installer assigned, but not yet completed) */}
        {lead.completion_pin && currentStep >= 2 && currentStep < 4 && (
          <div
            className="bg-white dark:bg-[#121721] border border-emerald-300 dark:border-emerald-800/70 rounded-xl p-5 text-center relative overflow-hidden"
            data-tour="track-otp-signoff"
          >
            <div className="absolute top-0 left-0 w-full h-1 bg-[#0F7B4D]" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#0F7B4D] dark:text-emerald-400 mb-1.5">{t("track_secret_pin", "Secret Completion PIN")}</h2>
            <p className="text-[#6B7280] dark:text-slate-400 text-xs sm:text-sm mb-4 max-w-sm mx-auto leading-relaxed">
              {t("track_pin_desc", "Please give this 6-digit PIN to your installer only after the installation is fully completed and you are happy with it.")}
            </p>
            <div className="inline-flex items-center justify-center gap-2 bg-[#F7F8FA] dark:bg-[#0B0E14] p-3 rounded-xl border border-[#E2E6ED] dark:border-slate-800">
              {lead.completion_pin.split('').map((digit: string, i: number) => (
                <div key={i} className="w-10 h-12 sm:w-12 sm:h-14 bg-white dark:bg-[#121721] border border-[#CBD5E1] dark:border-slate-700 rounded-lg flex items-center justify-center text-2xl font-bold font-mono tabular-nums text-[#111827] dark:text-white select-none">
                  {pinRevealed ? digit : "●"}
                </div>
              ))}
            </div>
            <div>
              <button
                onClick={() => { setPinRevealed(!pinRevealed); if (!pinRevealed) setTimeout(() => setPinRevealed(false), 10000); }}
                className="mt-3.5 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold border transition-colors bg-emerald-50 dark:bg-emerald-950/40 text-[#0F7B4D] dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 cursor-pointer"
              >
                {pinRevealed ? <><EyeOff className="w-4 h-4 shrink-0" /> {t("track_hide_pin", "Hide PIN")}</> : <><Eye className="w-4 h-4 shrink-0" /> {t("track_show_pin", "Tap to Reveal PIN")}</>}
              </button>
            </div>
            {pinRevealed && <p className="text-[11px] text-[#6B7280] mt-2">{t("track_pin_auto", "PIN will auto-hide in 10 seconds")}</p>}

            {lead.assigned_installer_name && (
              <div data-tour="track-technician-contact" className="mt-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#0F7B4D] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 py-2 px-3.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0" /> {t("track_installer_assigned", "Installer Assigned:")} {lead.assigned_installer_name}
              </div>
            )}
          </div>
        )}

        {/* Transparent Site Visit, Travel Allowance & Fee Adjustment Card */}
        {showVisitTransparencyCard && (
          <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>साइट विज़िट व लोकेशन ट्रैवल पारदर्शिता</span>
              </h2>
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                visitPayStatus === "adjusted_in_quote" || visitPayStatus === "paid"
                  ? "bg-emerald-100 text-emerald-800"
                  : visitPayStatus === "refunded"
                    ? "bg-blue-100 text-blue-800"
                    : visitPayStatus === "pending_payment"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-indigo-100 text-indigo-800"
              }`}>
                {visitPayStatus === "adjusted_in_quote"
                  ? `₹${visitPaid} विज़िट शुल्क बिल में एडजस्ट`
                  : visitPayStatus === "refunded"
                    ? `₹${lead?.visit_fee_refunded_amount || visitPaid} रिफंड किया गया`
                    : visitPayStatus === "paid"
                      ? `₹${visitPaid} विज़िट शुल्क प्राप्त`
                      : visitPayStatus === "pending_payment"
                        ? `कस्टम साइट विज़िट: ₹${visitCharge}`
                        : (survey?.status === "coverage_review_pending" || lead?.coverage_status === "out_of_coverage")
                          ? "बैकएंड उपलब्धता जांच जारी"
                          : "फ्री साइट सर्वे (₹15,000+ सेटअप)"}
              </span>
            </div>

            {(survey?.status === "coverage_review_pending" || lead?.coverage_status === "out_of_coverage") && visitPayStatus !== "pending_payment" && visitPaid === 0 && (
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                आपका क्षेत्र हमारे डायरेक्ट फ्री कवरेज एरिया से बाहर है। हमारी बैकएंड टीम आपके नजदीकी उपलब्ध टेक्नीशियन से बात करके विज़िट की उपलब्धता व सटीक शुल्क आपको WhatsApp / कॉल पर कन्फर्म करेगी।
              </p>
            )}

            {lead?.nearest_hub_or_tech_summary && (
              <p className="text-xs text-indigo-900 dark:text-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/30 p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-900/40">
                👷 <strong>टेक्नीशियन जानकारी:</strong> {lead.nearest_hub_or_tech_summary}
              </p>
            )}

            {remoteInstallTravel > 0 && (
              <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2.5 rounded-xl border border-amber-200 dark:border-amber-900/50 space-y-1">
                <p>
                  🚗 <strong>दूरस्थ लोकेशन इंस्टॉलेशन ट्रैवल व समय शुल्क: ₹{remoteInstallTravel.toLocaleString("en-IN")}</strong> — यदि आप बाद में सेटअप बुक करते हैं, तो यह शुल्क टेक्नीशियन की यात्रा के लिए अलग से बिल में पारदर्शी रहेगा।
                </p>
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {sameDayInstallBonus
                    ? "⚡ 1-चक्कर (Same-Day) बचत लागू: सर्वे व इंस्टॉलेशन एक ही विज़िट में होने से डबल ट्रैवल चार्ज माफ कर दिया गया है!"
                    : "💡 बचत टिप: यदि आप पहले से कोटेशन चुनकर सर्वे और इंस्टॉलेशन एक ही चक्कर में करवाएं, तो अलग से दूसरा ट्रैवल खर्च बच सकता है!"}
                </p>
              </div>
            )}

            {visitPaid > 0 && visitAdjustment.reason_hi && (
              <div className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/50 space-y-1">
                <p>✅ {visitAdjustment.reason_hi}</p>
                {visitAdjustment.visit_credit_expires_at && (
                  <p className="text-[11px] font-bold">
                    ⏳ क्रेडिट वैधता: {new Date(visitAdjustment.visit_credit_expires_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} तक ({visitAdjustment.validity_days} दिन)
                  </p>
                )}
              </div>
            )}

            {surveyReport && (
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 space-y-1.5 text-xs">
                <div className="font-bold text-zinc-900 dark:text-zinc-100">
                  📋 टेक्नीशियन साइट निरीक्षण रिपोर्ट ({surveyReport.submitted_by_installer_name || "Engineer"})
                </div>
                <div className="flex flex-wrap gap-3 text-zinc-600 dark:text-zinc-300">
                  {Number(surveyReport.actual_cable_meters || 0) > 0 && (
                    <span>केबल माप: <strong>{surveyReport.actual_cable_meters}m</strong></span>
                  )}
                  <span>सीढ़ी: <strong>{surveyReport.ladder_required ? "जरूरी (>12ft)" : "सामान्य"}</strong></span>
                  {surveyReport.surface_type && <span>दीवार प्रकार: <strong className="capitalize">{surveyReport.surface_type}</strong></span>}
                </div>
                {surveyReport.survey_remarks && <p className="text-[11px] italic text-zinc-500">"{surveyReport.survey_remarks}"</p>}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {visitPayStatus === "pending_payment" && visitCharge > 0 && (
                <button
                  type="button"
                  disabled={payingVisit}
                  onClick={handlePayVisitFee}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                >
                  <IndianRupee className="w-3.5 h-3.5" />
                  <span>{payingVisit ? "लिंक खुल रहा है..." : `₹${visitCharge.toLocaleString("en-IN")} साइट विज़िट शुल्क भरें`}</span>
                </button>
              )}
              <a
                href={getWhatsAppUniversalUrl(SUPPORT_WHATSAPP_NUMBER, `नमस्ते TEAM CCTV, मेरे ऑर्डर/विज़िट (${lead.id}) के बारे में साइट फोटो/सवाल शेयर करना है।`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition-colors"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>WhatsApp पर फोटो/सवाल भेजें</span>
              </a>
            </div>
          </div>
        )}

        {/* Payment Stages Timeline */}
        <PaymentStagesWidget quoteId={targetQuoteId} lead={lead} quote={quote} />

        {/* Progress Stepper */}
        <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-5 sm:p-6">
          <div data-tour="track-stage-stepper" className="flex items-center justify-between gap-2 pb-4 mb-5 border-b border-[#E2E6ED] dark:border-slate-800">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#111827] dark:text-white tracking-tight">{t("track_milestones_title", "Order Milestones")}</h2>
              <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">{t("track_milestones_sub", "Live installation progress")}</p>
            </div>
            <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#EFF6FF] dark:bg-blue-950/60 text-[#0057D9] dark:text-blue-300 border border-[#0057D9]/20 whitespace-nowrap">
              {t("track_live_progress", "Live Progress")}
            </span>
          </div>
          <div className="relative">
            <div className="absolute left-[21px] top-[24px] bottom-[24px] w-px bg-[#E2E6ED] dark:bg-slate-800" />
            <div className="space-y-6 relative">
              {steps.map((step, idx) => {
                const isCompleted = currentStep > step.num;
                const isCurrent = currentStep === step.num;
                const isPending = currentStep < step.num;
                const Icon = step.icon;

                return (
                  <div key={idx} className="flex items-start gap-4">
                    <div className={`relative z-10 flex items-center justify-center w-11 h-11 rounded-lg border shrink-0 transition-colors ${isCompleted ? 'bg-[#0F7B4D] border-[#0F7B4D] text-white' : isCurrent ? 'bg-[#0057D9] border-[#0057D9] text-white' : 'bg-[#F3F4F6] dark:bg-slate-900 border-[#E2E6ED] dark:border-slate-800 text-[#9CA3AF] dark:text-slate-600'}`}>
                      {isCompleted ? <CheckCircle2 className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
                    </div>
                    <div className="pt-0.5 min-w-0">
                      <h3 className={`font-semibold text-sm sm:text-base leading-snug ${isPending ? 'text-[#9CA3AF] dark:text-slate-500' : 'text-[#111827] dark:text-white'}`}>
                        {step.label}
                      </h3>
                      <p className={`text-xs sm:text-sm mt-0.5 leading-relaxed ${isPending ? 'text-[#9CA3AF] dark:text-slate-600' : 'text-[#6B7280] dark:text-slate-400'}`}>{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Post-Booking App Install Card */}
        <PwaInstallBanner role="customer" />

        {/* Summary Card */}
        <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-4 sm:p-5 flex items-start gap-3.5">
          <div className="p-2.5 bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-slate-800 rounded-lg shrink-0">
            <MapPin className="w-4 h-4 text-[#6B7280] dark:text-slate-400" />
          </div>
          <div className="min-w-0">
            <h4 className="font-semibold text-[11px] text-[#6B7280] dark:text-slate-400 uppercase tracking-wider mb-1">{t("track_service_address", "Service Address")}</h4>
            <p className="text-sm text-[#374151] dark:text-slate-300 leading-relaxed">
              <span className="text-[#111827] dark:text-white font-semibold">{lead.customer_name}</span><br/>
              {formatAddressSafe(lead.address) || lead.detected_city || t("track_address_not_provided", "Address not provided")}<br/>
              <span className="font-mono text-xs">{lead.mobile_number}</span>
            </p>
          </div>
        </div>

        {/* Help */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 pb-4">
          <a href="https://wa.me/919772699395?text=Hi!%20I%20need%20help%20with%20my%20installation%20or%20need%20to%20reschedule." target="_blank" rel="noreferrer" className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-700 text-[#111827] dark:text-slate-200 font-semibold text-xs hover:bg-[#F3F4F6] dark:hover:bg-slate-800 transition-colors">
            <Phone className="w-4 h-4 shrink-0 text-[#0F7B4D]" />
            {t("track_reschedule", "Reschedule / Cancel Booking")}
          </a>
          <p className="text-xs text-[#6B7280] dark:text-slate-400 text-center">
            {t("track_need_help", "Need help? Contact support at")} <a href="tel:18001234567" className="text-[#0057D9] dark:text-blue-400 font-semibold font-mono hover:underline">1800-123-4567</a>
          </p>
        </div>

      </motion.div>
    </div>
  );
}
