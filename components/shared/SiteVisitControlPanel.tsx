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
  const [recommending, setRecommending] = useState(false);
  const [recommendData, setRecommendData] = useState<any | null>(null);
  const [showAllBackups, setShowAllBackups] = useState(false);
  const [requestingOvertimeFor, setRequestingOvertimeFor] = useState<string | null>(null);

  const handleAutoFindNearest = async () => {
    setRecommending(true);
    try {
      const pincode = lead?.location?.pincode || lead?.address?.pincode || lead?.detected_pincode || lead?.pincode || "";
      const res = await fetch("/api/admin/dispatch/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId,
          pincode,
          jobType: "survey",
          cameraCount: Number(lead?.camera_count || 4),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to calculate nearest team");
      }
      setRecommendData(data);
      if (data.summary_line) {
        setNearestTech(data.summary_line);
      }
      if (data.recommended_member?.travel_fee) {
        const tf = data.recommended_member.travel_fee;
        if (!tf.in_free_ring && tf.customer_travel_surcharge > 0) {
          setRemoteSurcharge(tf.customer_travel_surcharge);
          setRemoteInstallerPayout(tf.installer_travel_payout);
        }
      }
      toast.success("Nearest 3-tier team & shift availability updated!");
    } catch (err: any) {
      toast.error(err?.message || "Could not auto-find team");
    } finally {
      setRecommending(false);
    }
  };

  const handleRequestOvertime = async (installerId: string, suggestedDate?: string) => {
    setRequestingOvertimeFor(installerId);
    try {
      const res = await fetch("/api/admin/dispatch/overtime-consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId,
          installerId,
          suggestedDate,
          note: "Customer requested nearby visit past daytime shift end.",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Request failed");
      toast.success(`After-hours consent request sent to ${data.installer_name}. Default stays ${data.suggested_date} morning.`);
      if (onUpdated) onUpdated();
    } catch (err: any) {
      toast.error(err?.message || "Failed to send overtime request");
    } finally {
      setRequestingOvertimeFor(null);
    }
  };

  const effectiveTotal = Number(quoteTotalPayable || lead?.total_payable || 0);
  const paidVisitAmt = Number(lead?.visit_amount_paid || 0);
  const adjustment = calculateVisitFeeAdjustment({
    quoteTotalPayable: effectiveTotal,
    paidVisitAmount: paidVisitAmt,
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
    return <Badge variant="outline">₹{minFreeOrder.toLocaleString("en-IN")}+ Free Adjustment Policy</Badge>;
  };

  return (
    <Card className="border-border bg-card shadow-xs rounded-xl">
      <CardHeader className="pb-3 border-b border-border">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base font-bold text-foreground flex items-center gap-2">
            <MapPin className="w-4 h-4 text-primary shrink-0" />
            <span>Site Visit Fee, Remote Tech Allowance &amp; Order Adjustment</span>
          </CardTitle>
          {statusBadge()}
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-4 text-xs">
        {/* Live Adjustment Preview */}
        {(paidVisitAmt > 0 || visitCharge > 0 || remoteSurcharge > 0) && (
          <div className={`p-3 rounded-xl border ${
            paidVisitAmt > 0 && adjustment.eligible_for_adjustment
              ? "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-900/60 dark:text-emerald-200"
              : "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-900/60 dark:text-amber-200"
          }`}>
            <div className="font-bold mb-1 flex items-center justify-between flex-wrap gap-2">
              <span>
                {paidVisitAmt > 0
                  ? `Customer Paid Visit Fee: ₹${paidVisitAmt.toLocaleString("en-IN")}`
                  : `Quoted Visit Charge: ₹${visitCharge.toLocaleString("en-IN")} (Not Paid Yet)`}
              </span>
              {effectiveTotal > 0 && (
                <span>
                  Quote Total: ₹{effectiveTotal.toLocaleString("en-IN")} (Min Free: ₹{minFreeOrder.toLocaleString("en-IN")})
                </span>
              )}
            </div>
            {paidVisitAmt > 0 && (adjustment.reason_en || adjustment.reason_hi) ? (
              <p className="leading-relaxed opacity-90">{adjustment.reason_en || adjustment.reason_hi}</p>
            ) : lead?.is_reference_quote || lead?.service_status === "waitlist" || lead?.coverage_status === "out_of_coverage" ? (
              <p className="leading-relaxed opacity-90">
                Waitlist / Remote location — visit fee has NOT been paid yet. Confirm local partner availability before promising a ₹{visitCharge.toLocaleString("en-IN")} visit or adjustment.
              </p>
            ) : (
              <p className="leading-relaxed opacity-90">
                Preview only (not paid yet): if customer pays ₹{visitCharge.toLocaleString("en-IN")} for a paid visit, setups of ₹{minFreeOrder.toLocaleString("en-IN")}+ qualify for 100% adjustment.
              </p>
            )}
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
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[10px] font-bold uppercase text-muted-foreground">
                    Nearest Technician / Hub Consult Summary
                  </label>
                  <button
                    type="button"
                    disabled={recommending}
                    onClick={handleAutoFindNearest}
                    className="text-[10px] font-bold text-[#0057D9] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {recommending ? <Loader2 className="w-3 h-3 animate-spin" /> : "⚡"}
                    Auto-Find Nearest
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="Click Auto-Find Nearest or enter summary..."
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

            {recommendData && (
              <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-foreground">
                    Smart 3-Tier Team Match (Owned &gt; Alliance &gt; Freelancer)
                  </span>
                  <Badge
                    className={
                      recommendData.scheduling_recommendation === "same_day"
                        ? "bg-emerald-600 text-white text-[10px]"
                        : recommendData.scheduling_recommendation === "next_day"
                        ? "bg-amber-600 text-white text-[10px]"
                        : "bg-rose-600 text-white text-[10px]"
                    }
                  >
                    {recommendData.scheduling_recommendation === "same_day"
                      ? `Same-Day Fits (${recommendData.suggested_date})`
                      : recommendData.scheduling_recommendation === "next_day"
                      ? `Next-Day Default (${recommendData.suggested_date} AM)`
                      : "Unmapped Location"}
                  </Badge>
                </div>

                <div className="space-y-1.5">
                  {(() => {
                    const allRanked: any[] = Array.isArray(recommendData.backup_bench) && recommendData.backup_bench.length > 0
                      ? recommendData.backup_bench
                      : [
                          ...(recommendData.same_day_matches || []),
                          ...(recommendData.overtime_consent_matches || []),
                          ...(recommendData.next_day_matches || []),
                        ];
                    const visible = showAllBackups ? allRanked : allRanked.slice(0, 3);
                    return (
                      <>
                        {visible.map((m: any) => (
                          <div
                            key={m.id}
                            className="flex flex-wrap items-center justify-between gap-2 bg-background border border-border rounded-lg px-2.5 py-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-foreground">{m.name}</span>
                              <Badge variant="outline" className="ml-1.5 text-[9px] py-0">
                                {m.team_label}{m.team_size > 1 ? ` ×${m.team_size}` : ""}
                              </Badge>
                              <span className="ml-1.5 text-muted-foreground font-mono">
                                {m.road_distance_km !== null ? `${m.road_distance_km} km` : "PIN"}
                                {" · "}
                                {m.travel_fee?.in_free_ring ? "₹0 travel" : `+₹${m.travel_fee?.customer_travel_surcharge}`}
                                {" · "}
                                {m.effort?.scope_label ? `${m.effort.scope_label} · ` : ""}
                                {m.shift?.remaining_crew_minutes !== undefined
                                  ? `${m.shift.remaining_crew_minutes}m free`
                                  : `${m.open_jobs_today} open`}
                              </span>
                              <div className="text-[10px] text-muted-foreground mt-0.5">{m.shift?.reason}</div>
                            </div>
                            {m.shift?.status === "needs_overtime_consent" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={requestingOvertimeFor === m.id}
                                onClick={() => handleRequestOvertime(m.id, m.shift?.suggested_date)}
                                className="h-7 text-[10px] font-bold border-amber-400 text-amber-700"
                              >
                                {requestingOvertimeFor === m.id ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : null}
                                Ask After-Hours Opt-In
                              </Button>
                            )}
                          </div>
                        ))}
                        {allRanked.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setShowAllBackups((v) => !v)}
                            className="text-[10px] font-bold text-[#0057D9] hover:underline cursor-pointer"
                          >
                            {showAllBackups
                              ? "Show top 3 only"
                              : `Show all ${allRanked.length} distance-ranked backup teams →`}
                          </button>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
            )}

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
              <span>Surface: <strong className="capitalize">{surveyReport.surface_type || "Brick / Plaster"}</strong></span>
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
