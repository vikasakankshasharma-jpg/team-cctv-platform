"use client";

import { useState } from "react";
import { PackageCheck, KeyRound, CheckCircle2, AlertCircle, Clock, Shield, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/hooks/useTranslation";
import { reportPublicDeliveryFailure } from "@/app/actions/dispatch";
import { RoleHelpDrawer } from "@/components/help/RoleHelpDrawer";
import { ActionHelpTooltip } from "@/components/help/ActionHelpTooltip";

export default function PublicDeliveryClient({ quoteId, quote }: { quoteId: string; quote: any }) {
  const { t } = useTranslation();
  const [otp, setOtp] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(quote.delivery_status === "DELIVERED");
  const [isFailed, setIsFailed] = useState(quote.delivery_status === "FAILED");
  const [failureReason, setFailureReason] = useState(quote.delivery_failure_reason || "");
  const [isFailureModalOpen, setIsFailureModalOpen] = useState(false);
  const [selectedReason, setSelectedReason] = useState("");
  const [isReportingFailure, setIsReportingFailure] = useState(false);

  // Rule 9: Strict Zero-Cash Authority — 90% milestone must be cleared online before handover OTP
  const paymentStatus = String(quote.payment_status || "").toLowerCase();
  const isOnlineCleared =
    paymentStatus === "delivery_paid" ||
    paymentStatus === "paid" ||
    paymentStatus === "captured" ||
    paymentStatus === "completed" ||
    quote.payment_preference === "online_all" ||
    quote.payment_preference === "advance_paid_waived";
  const needsPaymentConfirmation = !isOnlineCleared;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 4) {
      toast.error(t("pdel_err_otp", "Please enter a valid 4-digit OTP"));
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/delivery/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteId,
          otp,
          token: quote.delivery_token,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || t("pdel_err_verify", "Failed to verify OTP"));
      }

      setIsSuccess(true);
      toast.success(t("pdel_ok", "Delivery confirmed successfully!"));
    } catch (err: any) {
      toast.error(err.message || t("werr_title", "Something went wrong"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReportFailure = async () => {
    if (!selectedReason) {
      toast.error("Please select a failure reason");
      return;
    }
    setIsReportingFailure(true);
    try {
      const res = await reportPublicDeliveryFailure(quote.delivery_token, selectedReason);
      if (res.success) {
        toast.success("Delivery issue reported successfully");
        setIsFailed(true);
        setFailureReason(selectedReason);
        setIsFailureModalOpen(false);
      } else {
        toast.error(res.error || "Failed to record issue");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to submit");
    } finally {
      setIsReportingFailure(false);
    }
  };

  const FAILURE_REASONS = [
    "Customer Not Available / Phone Switched Off",
    "Address Incomplete or Incorrect",
    "Customer Refused Delivery",
    "Package Damaged in Transit",
  ];

  if (isFailed) {
    return (
      <div className="w-full max-w-md bg-white dark:bg-[#121721] rounded-xl p-6 border border-[#E2E6ED] dark:border-slate-800 text-center space-y-4">
        <div className="mx-auto w-14 h-14 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl flex items-center justify-center">
          <AlertCircle className="w-7 h-7 text-[#B91C1C] dark:text-red-400" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-[#111827] dark:text-white">{t("pdel_fail_title", "Delivery Exception")}</h2>
          <p className="text-sm text-[#6B7280] dark:text-slate-400 mt-1">
            Reason: <strong className="text-[#B91C1C] dark:text-red-400">{failureReason || "Package Not Delivered"}</strong>
          </p>
        </div>
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          Please return the package to the TEAM CCTV Hub. Dispatch support has been alerted.
        </div>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <div className="w-full max-w-md bg-white dark:bg-[#121721] rounded-xl p-6 border border-[#E2E6ED] dark:border-slate-800 text-center space-y-3">
        <div className="mx-auto w-14 h-14 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl flex items-center justify-center">
          <CheckCircle2 className="w-7 h-7 text-[#0F7B4D] dark:text-emerald-400" />
        </div>
        <h2 className="text-xl font-bold text-[#111827] dark:text-white">{t("pdel_confirmed", "Delivery Confirmed ✓")}</h2>
        <p className="text-sm text-[#6B7280] dark:text-slate-400">{t("pdel_confirmed_desc", "Thank you! The material delivery has been verified.")}</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md bg-white dark:bg-[#121721] rounded-xl p-5 sm:p-6 border border-[#E2E6ED] dark:border-slate-800 space-y-5">
      {/* Brand header */}
      <div className="flex items-center justify-between pb-3.5 border-b border-[#E2E6ED] dark:border-slate-800">
        <div className="flex items-center gap-2 text-[#0057D9] dark:text-blue-400">
          <Shield className="w-5 h-5" />
          <span className="text-sm font-bold tracking-tight text-[#111827] dark:text-white">TEAM CCTV Dispatch</span>
        </div>
        <div className="flex items-center gap-2">
          <RoleHelpDrawer helpRole="logistics" compact className="!h-7 !px-2" />
          <span className="text-[11px] font-mono font-semibold text-[#6B7280] dark:text-slate-400 bg-[#F7F8FA] dark:bg-[#0B0E14] border border-[#E2E6ED] dark:border-slate-800 px-2 py-0.5 rounded">
            #{String(quoteId).slice(0, 8).toUpperCase()}
          </span>
        </div>
      </div>

      {/* Recipient card */}
      <div className="bg-[#F7F8FA] dark:bg-[#0B0E14] rounded-xl p-4 border border-[#E2E6ED] dark:border-slate-800 flex items-start gap-3">
        <div className="bg-[#EFF6FF] dark:bg-blue-950/50 border border-[#0057D9]/20 p-2.5 rounded-lg shrink-0">
          <PackageCheck className="w-5 h-5 text-[#0057D9] dark:text-blue-400" />
        </div>
        <div className="min-w-0">
          <h3 className="font-bold text-[#111827] dark:text-white text-sm">{quote.customer_name}</h3>
          <p className="text-xs text-[#6B7280] dark:text-slate-400 leading-relaxed mt-0.5">{quote.address}</p>
        </div>
      </div>

      {/* Strict Zero-Cash Rule 9 Banner */}
      <div className="bg-red-50 dark:bg-red-950/30 text-[#B91C1C] dark:text-red-300 border border-red-200 dark:border-red-900/60 rounded-lg p-3 text-xs font-semibold flex items-start gap-2">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{t("pdel_no_cash", "Zero Cash Authority: Do NOT collect cash or UPI directly. Online payment only.")}</span>
        <ActionHelpTooltip pageId="delivery-handover" actionId="del-otp" className="ml-auto shrink-0" />
      </div>

      {needsPaymentConfirmation ? (
        <div className="space-y-3">
          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg p-4 flex gap-2.5 text-amber-900 dark:text-amber-200">
            <Clock className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309] dark:text-amber-400" />
            <div className="text-xs space-y-1">
              <p className="font-bold">PAYMENT_REQUIRED — Handover Locked</p>
              <p className="leading-relaxed">
                {t("pdel_wait_pay", "The customer must complete their 90% milestone payment online before handover OTP can be verified.")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsFailureModalOpen(true)}
            className="w-full min-h-[44px] py-2.5 px-4 bg-[#F3F4F6] dark:bg-slate-800 hover:bg-[#E5E7EB] dark:hover:bg-slate-700 text-[#111827] dark:text-slate-200 font-semibold rounded-lg text-xs transition-colors cursor-pointer"
          >
            {t("del_report_failure", "Report Delivery Issue")}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#374151] dark:text-slate-300">
              <KeyRound className="w-3.5 h-3.5 shrink-0 text-[#0057D9] dark:text-blue-400" />
              {t("pdel_ask_pin", "Ask customer for 4-digit Delivery PIN")}
            </label>
            <Input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
              className="text-center text-3xl tracking-[0.6em] font-mono tabular-nums h-14 rounded-xl bg-[#F7F8FA] dark:bg-[#0B0E14] border-[#CBD5E1] dark:border-slate-700 focus:border-[#0057D9] focus:ring-[#0057D9]/20"
              required
            />
          </div>

          <Button
            type="submit"
            className="w-full min-h-[48px] text-sm font-semibold rounded-lg bg-[#0057D9] hover:bg-[#0044AD] text-white cursor-pointer"
            disabled={isSubmitting || otp.length !== 4}
          >
            {isSubmitting ? t("pdel_verifying", "Verifying...") : t("pdel_verify_btn", "Verify Handover OTP")}
          </Button>

          <button
            type="button"
            onClick={() => setIsFailureModalOpen(true)}
            className="w-full min-h-[44px] py-2.5 px-4 bg-[#F3F4F6] dark:bg-slate-800 hover:bg-[#E5E7EB] dark:hover:bg-slate-700 text-[#374151] dark:text-slate-200 font-semibold rounded-lg text-xs transition-colors cursor-pointer"
          >
            {t("del_report_failure", "Report Delivery Issue")}
          </button>
        </form>
      )}

      {/* Failure Reporting Modal */}
      {isFailureModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl w-full max-w-md overflow-hidden">
            <div className="bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between border-b border-red-200 dark:border-red-900/60">
              <div className="flex items-center gap-2 text-[#B91C1C] dark:text-red-400">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <h3 className="font-bold text-sm">Report Delivery Issue</h3>
              </div>
              <button onClick={() => setIsFailureModalOpen(false)} className="p-1.5 rounded-lg hover:bg-red-100 dark:hover:bg-red-950/60 text-[#B91C1C] dark:text-red-400 cursor-pointer" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-[#6B7280] dark:text-slate-400">
                Select why the package could not be delivered to <strong className="text-[#111827] dark:text-white">{quote.customer_name}</strong>:
              </p>

              <div className="space-y-2">
                {FAILURE_REASONS.map((reason) => (
                  <label
                    key={reason}
                    className={`flex items-center gap-3 p-3 min-h-[44px] rounded-lg border cursor-pointer transition-colors ${
                      selectedReason === reason
                        ? "border-[#B91C1C] bg-red-50 dark:bg-red-950/30"
                        : "border-[#E2E6ED] dark:border-slate-800 hover:bg-[#F7F8FA] dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="failure_reason"
                      value={reason}
                      checked={selectedReason === reason}
                      onChange={(e) => setSelectedReason(e.target.value)}
                      className="accent-[#B91C1C] shrink-0"
                    />
                    <span className={`text-xs font-medium ${selectedReason === reason ? "text-[#B91C1C] dark:text-red-300 font-semibold" : "text-[#111827] dark:text-slate-200"}`}>
                      {reason}
                    </span>
                  </label>
                ))}
              </div>

              <Button
                type="button"
                onClick={handleReportFailure}
                disabled={isReportingFailure || !selectedReason}
                className="w-full min-h-[48px] bg-[#B91C1C] hover:bg-red-800 text-white font-semibold rounded-lg text-sm cursor-pointer"
              >
                {isReportingFailure ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Submitting...
                  </span>
                ) : "Submit Issue Report"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
