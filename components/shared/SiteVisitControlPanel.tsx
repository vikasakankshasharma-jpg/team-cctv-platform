"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  MapPin,
  CheckCircle2,
  Send,
  IndianRupee,
  RefreshCw,
  Truck,
  MessageSquare,
  Bell,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { calculateVisitFeeAdjustment } from "@/lib/geo/site-visit-policy";

interface SiteVisitControlPanelProps {
  leadId: string;
  lead: any;
  quoteTotalPayable?: number;
  isAdmin?: boolean;
  onUpdated?: () => void;
  onReviseFromSurvey?: () => void;
}

export function SiteVisitControlPanel({
  leadId,
  lead,
  quoteTotalPayable = 0,
  isAdmin = true,
  onUpdated,
  onReviseFromSurvey,
}: SiteVisitControlPanelProps) {
  const [visitCharge, setVisitCharge] = useState<number>(Number(lead?.visit_charge ?? 500));
  const [installerVisitPayout, setInstallerVisitPayout] = useState<number>(
    Number(lead?.installer_visit_payout ?? Math.round((lead?.visit_charge ?? 500) * 0.85))
  );
  const [remoteSurcharge, setRemoteSurcharge] = useState<number>(
    Number(lead?.remote_install_travel_surcharge ?? 0)
  );
  const [remoteInstallerPayout, setRemoteInstallerPayout] = useState<number>(
    Number(lead?.remote_install_installer_payout ?? 0)
  );
  const [minFreeOrder, setMinFreeOrder] = useState<number>(
    Number(lead?.min_amount_for_free_survey ?? 15000)
  );
  const [adjMode, setAdjMode] = useState<"discount_adjustment" | "refund_to_source">(
    lead?.visit_adjustment_mode === "refund_to_source" ? "refund_to_source" : "discount_adjustment"
  );
  const [adjustOnOrder, setAdjustOnOrder] = useState<boolean>(
    lead?.adjust_visit_fee_on_order !== false
  );
  const [sameDayBonus, setSameDayBonus] = useState<boolean>(
    Boolean(lead?.same_day_install_bonus)
  );
  const [validityDays, setValidityDays] = useState<number>(
    Number(lead?.visit_credit_validity_days ?? 15)
  );
  const [nearestTech, setNearestTech] = useState<string>(lead?.nearest_hub_or_tech_summary || "");
  const [visitNotes, setVisitNotes] = useState<string>(lead?.visit_quote_notes || "");
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [lastWhatsappUrl, setLastWhatsappUrl] = useState<string | null>(null);
  const [lastPaymentUrl, setLastPaymentUrl] = useState<string | null>(lead?.visit_payment_link || null);

  const effectiveTotal = Number(quoteTotalPayable || lead?.total_payable || 0);
  const paidVisitAmt = Number(lead?.visit_amount_paid || 0);
  const adjustment = calculateVisitFeeAdjustment({
    quoteTotalPayable: effectiveTotal,
    paidVisitAmount: paidVisitAmt > 0 ? paidVisitAmt : visitCharge,
    minAmountForFreeSurvey: minFreeOrder,
    adjustVisitFeeOnOrder: adjustOnOrder,
    adjustmentMode: adjMode,
    visitPaidAt: lead?.visit_paid_at || null,
    validityDays,
  });
  const surveyReport = lead?.site_survey_report || null;

  const runAction = async (action: string, extraBody: Record<string, any> = {}) => {
    setLoadingAction(action);
    try {
      const res = await fetch(`/api/admin/leads/${leadId}/visit-quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          visit_charge: visitCharge,
          installer_visit_payout: installerVisitPayout,
          remote_install_travel_surcharge: remoteSurcharge,
          remote_install_installer_payout: remoteInstallerPayout,
          min_amount_for_free_survey: minFreeOrder,
          adjust_visit_fee_on_order: adjustOnOrder,
          visit_adjustment_mode: adjMode,
          same_day_install_bonus: sameDayBonus,
          visit_credit_validity_days: validityDays,
          nearest_hub_or_tech_summary: nearestTech,
          visit_quote_notes: visitNotes,
          quote_total_payable: effectiveTotal,
          ...extraBody,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Operation failed");
      }
      if (data.paymentUrl) setLastPaymentUrl(data.paymentUrl);
      if (data.whatsappFallbackUrl) setLastWhatsappUrl(data.whatsappFallbackUrl);

      toast.success(
        data.whatsappSent
          ? "Updated & customer notified on WhatsApp!"
          : "Updated! Use the WhatsApp button below if instant delivery is needed."
      );
      if (onUpdated) onUpdated();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update site visit policy");
    } finally {
      setLoadingAction(null);
    }
  };

  const statusBadge = () => {
    const st = lead?.visit_payment_status;
    if (st === "adjusted_in_quote") {
      return <Badge className="bg-emerald-600 text-white">Adjusted in Final Order</Badge>;
    }
    if (st === "refunded") {
      return <Badge className="bg-blue-600 text-white">Visit Fee Refunded (₹{lead?.visit_fee_refunded_amount || paidVisitAmt})</Badge>;
    }
    if (st === "paid") {
      return <Badge className="bg-emerald-500 text-white">Visit Fee Paid (₹{paidVisitAmt})</Badge>;
    }
    if (st === "pending_payment") {
      return <Badge className="bg-amber-500 text-white">Custom Visit Quoted (₹{visitCharge}) · Awaiting Pay</Badge>;
    }
    if (lead?.coverage_status === "approved_free_override") {
      return <Badge className="bg-emerald-600 text-white">Approved Free Survey Override</Badge>;
    }
    if (lead?.coverage_status === "out_of_coverage") {
      return <Badge className="bg-amber-600 text-white">Out-of-Coverage · Needs Backend Review</Badge>;
    }
    return <Badge variant="outline">Standard ₹15,000+ Policy</Badge>;
  };

  return (
    <Card className="border-indigo-200 dark:border-indigo-900/50 bg-gradient-to-br from-indigo-50/40 to-white dark:from-indigo-950/20 dark:to-zinc-900 shadow-sm">
      <CardHeader className="pb-3 border-b border-indigo-100 dark:border-indigo-900/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Site Visit Fee, Remote Tech Allowance & Order Adjustment</span>
          </CardTitle>
          {statusBadge()}
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-4 text-xs">
        {/* Live Adjustment Preview */}
        {(paidVisitAmt > 0 || visitCharge > 0 || remoteSurcharge > 0) && (
          <div className={`p-3 rounded-xl border ${
            adjustment.eligible_for_adjustment
              ? "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-900/60 dark:text-emerald-200"
              : "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-900/60 dark:text-amber-200"
          }`}>
            <div className="font-bold mb-1 flex items-center justify-between flex-wrap gap-2">
              <span>
                {paidVisitAmt > 0
                  ? `Customer Paid Visit Fee: ₹${paidVisitAmt.toLocaleString("en-IN")}`
                  : `Quoted Visit Charge: ₹${visitCharge.toLocaleString("en-IN")}`}
              </span>
              {effectiveTotal > 0 && (
                <span>
                  Quote Total: ₹{effectiveTotal.toLocaleString("en-IN")} (Min Free: ₹{minFreeOrder.toLocaleString("en-IN")})
                </span>
              )}
            </div>
            {adjustment.reason_hi && <p className="leading-relaxed opacity-90">{adjustment.reason_hi}</p>}
          </div>
        )}

        {isAdmin ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                  Customer Visit Charge (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={visitCharge}
                  onChange={(e) => {
                    const v = Math.max(0, Number(e.target.value) || 0);
                    setVisitCharge(v);
                    setInstallerVisitPayout(Math.round(v * 0.85));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                  Tech Visit Travel Payout (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={installerVisitPayout}
                  onChange={(e) => setInstallerVisitPayout(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                  Remote Install Travel (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={remoteSurcharge}
                  onChange={(e) => {
                    const v = Math.max(0, Number(e.target.value) || 0);
                    setRemoteSurcharge(v);
                    setRemoteInstallerPayout(Math.round(v * 0.85));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                  Tech Install Payout (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={remoteInstallerPayout}
                  onChange={(e) => setRemoteInstallerPayout(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                  Min Order to Adjust/Free (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={minFreeOrder}
                  onChange={(e) => setMinFreeOrder(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                  If Final Order ≥ Min Threshold
                </label>
                <select
                  value={adjMode}
                  onChange={(e) => setAdjMode(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background font-bold"
                >
                  <option value="discount_adjustment">Adjust / Deduct from Final Bill</option>
                  <option value="refund_to_source">Refund Paid Visit Fee to Customer</option>
                </select>
              </div>
              <div className="flex items-end pb-1.5">
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={adjustOnOrder}
                    onChange={(e) => setAdjustOnOrder(e.target.checked)}
                    className="w-4 h-4 rounded"
                  />
                  Enable Visit Fee Adjustment on Order
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40">
              <div className="flex items-center">
                <label className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sameDayBonus}
                    onChange={(e) => setSameDayBonus(e.target.checked)}
                    className="w-4 h-4 rounded"
                  />
                  Same-Day 1-Trip Survey + Install (Waive Double Remote Travel ₹{remoteSurcharge})
                </label>
              </div>
              <div className="flex items-center gap-2 justify-end">
                <span className="text-[10px] font-bold uppercase text-muted-foreground">Credit Validity (Days):</span>
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={validityDays}
                  onChange={(e) => setValidityDays(Math.max(1, Number(e.target.value) || 15))}
                  className="w-16 px-2 py-1 rounded-lg border border-border bg-background font-bold text-center"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                  Nearest Technician / Hub Consult Summary
                </label>
                <input
                  type="text"
                  placeholder="e.g. Tech Suresh (Dausa Hub, 24 km) available tomorrow 11 AM"
                  value={nearestTech}
                  onChange={(e) => setNearestTech(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                  Customer Transparency Note
                </label>
                <input
                  type="text"
                  placeholder="Optional clear note for customer"
                  value={visitNotes}
                  onChange={(e) => setVisitNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                disabled={!!loadingAction}
                onClick={() => runAction("approve_free_survey")}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5"
              >
                {loadingAction === "approve_free_survey" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Approve Free Survey (₹0) & Notify
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!!loadingAction}
                onClick={() => runAction("quote_custom_visit")}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5"
              >
                {loadingAction === "quote_custom_visit" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Quote Visit ₹{visitCharge} + Remote Travel ₹{remoteSurcharge}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!!loadingAction}
                onClick={() => runAction("mark_visit_paid", { visit_amount_paid: visitCharge || 500 })}
                className="font-bold text-xs gap-1.5 border-emerald-400 text-emerald-700"
              >
                {loadingAction === "mark_visit_paid" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <IndianRupee className="w-3.5 h-3.5" />}
                Mark Visit Fee Paid
              </Button>
              {paidVisitAmt > 0 && lead?.visit_payment_status !== "refunded" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!!loadingAction}
                  onClick={() => runAction("mark_visit_refunded", { visit_fee_refunded_amount: paidVisitAmt })}
                  className="font-bold text-xs gap-1.5 border-blue-400 text-blue-700"
                >
                  {loadingAction === "mark_visit_refunded" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  Mark Visit Refunded (₹{paidVisitAmt})
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!!loadingAction}
                onClick={() => runAction("send_reminder")}
                className="font-bold text-xs gap-1.5"
              >
                {loadingAction === "send_reminder" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5" />}
                Send Booking & Setup Reminder (WhatsApp)
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-800 border border-border">
                <span className="text-[10px] text-muted-foreground uppercase font-bold block">Visit Charge</span>
                <span className="font-black text-sm">₹{Number(lead?.visit_charge ?? 0).toLocaleString("en-IN")}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-800 border border-border">
                <span className="text-[10px] text-muted-foreground uppercase font-bold block">Visit Fee Paid</span>
                <span className="font-black text-sm text-emerald-600">₹{paidVisitAmt.toLocaleString("en-IN")}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-800 border border-border">
                <span className="text-[10px] text-muted-foreground uppercase font-bold block">Remote Install Travel</span>
                <span className="font-black text-sm text-amber-600">₹{remoteSurcharge.toLocaleString("en-IN")}</span>
              </div>
            </div>
            {nearestTech && (
              <div className="p-2.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 text-xs flex items-center gap-2">
                <Truck className="w-4 h-4 text-indigo-600 shrink-0" />
                <span><strong>Nearest Hub / Tech:</strong> {nearestTech}</span>
              </div>
            )}
            <Button
              type="button"
              size="sm"
              disabled={!!loadingAction}
              onClick={() => runAction("send_reminder")}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5"
            >
              {loadingAction === "send_reminder" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5" />}
              Send ₹{paidVisitAmt || visitCharge} Visit Credit & Setup Booking Reminder
            </Button>
          </div>
        )}

        {(lastPaymentUrl || lastWhatsappUrl) && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
            {lastPaymentUrl && (
              <a
                href={lastPaymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-bold text-[11px] hover:bg-blue-100"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Customer Visit Pay Link
              </a>
            )}
            {lastWhatsappUrl && (
              <a
                href={lastWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] hover:bg-emerald-100"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Open WhatsApp Chat (Pre-Filled Breakdown)
              </a>
            )}
          </div>
        )}

        {surveyReport && (
          <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-zinc-900 dark:text-white">
                📋 Installer On-Site Survey Report ({surveyReport.submitted_by_installer_name || "Engineer"})
              </span>
              {onReviseFromSurvey && (
                <Button
                  type="button"
                  size="sm"
                  onClick={onReviseFromSurvey}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] h-7 px-3"
                >
                  Revise Quote v2 from Survey →
                </Button>
              )}
            </div>
            <div className="flex flex-wrap gap-3 text-[11px] text-zinc-600 dark:text-zinc-300">
              <span>Cable Measured: <strong>{surveyReport.actual_cable_meters || 0}m</strong></span>
              {surveyReport.recommended_camera_count && (
                <span>Recommended Cams: <strong>{surveyReport.recommended_camera_count}</strong></span>
              )}
              <span>Ladder &gt;12ft: <strong>{surveyReport.ladder_required ? "Yes" : "No"}</strong></span>
              <span>Surface: <strong className="capitalize">{surveyReport.surface_type || "standard"}</strong></span>
            </div>
            {surveyReport.survey_remarks && (
              <p className="text-[11px] italic text-zinc-500">"{surveyReport.survey_remarks}"</p>
            )}
            {surveyReport.site_photos?.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {surveyReport.site_photos.map((url: string, idx: number) => (
                  <a key={idx} href={url} target="_blank" rel="noopener noreferrer" className="w-12 h-12 rounded-lg overflow-hidden border border-border block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`Site ${idx + 1}`} className="w-full h-full object-cover" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
