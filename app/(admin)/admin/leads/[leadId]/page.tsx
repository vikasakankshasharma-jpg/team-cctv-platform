"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FollowUpManager } from "@/components/admin/leads/FollowUpManager";
import { QuoteVersionHistory } from "@/components/admin/leads/QuoteVersionHistory";
import { QuotationProfitBreakupCard } from "@/components/admin/leads/QuotationProfitBreakupCard";
import { CompleteQuoteModal } from "@/components/admin/leads/CompleteQuoteModal";
import { QuotationRevisionModal } from "@/components/admin/leads/QuotationRevisionModal";
import { DeleteQuoteModal } from "@/components/admin/leads/DeleteQuoteModal";
import { PriceMatchReviewModal } from "@/components/admin/PriceMatchReviewModal";
import { normalizeStorageUrl } from "@/lib/storage-url";
import { RefundDialog } from "@/components/admin/RefundDialog";
import { SiteVisitControlPanel } from "@/components/shared/SiteVisitControlPanel";
import LeadIntelligencePanel from "@/components/admin/leads/LeadIntelligencePanel";
import { CustomerJourneyBlueprint } from "@/components/admin/leads/CustomerJourneyBlueprint";
import { DualChannelSyncCard } from "@/components/admin/leads/DualChannelSyncCard";
import DispatchPanel from "@/components/admin/leads/DispatchPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  FileText, 
  Download, 
  Calendar, 
  MapPin, 
  Building2, 
  Phone, 
  MessageSquare, 
  ShieldCheck, 
  CheckCircle2, 
  Clock, 
  Truck,
  Zap,
  Trash2,
  Layers,
  RotateCcw,
  Lock,
  Banknote,
  Tag
} from "lucide-react";
import { format } from "date-fns";
import { safeFormatDate, isPastDateIST } from "@/lib/date-utils";
import { Timestamp } from "@/components/shared/Timestamp";
import { formatLocationDisplay } from "@/lib/geo/pincode-resolver";
import { formatPincodeSafe } from "@/lib/utils";
import Link from "next/link";
import { toast } from "sonner";
import { useTranslation } from "@/hooks/useTranslation";

export default function LeadDetailPage() {
  const { t } = useTranslation();
  const params = useParams();
  const quoteId = params.leadId as string;

  const [lead, setLead] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Modals for quotation lifecycle management
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showRevisionModal, setShowRevisionModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showPriceMatchModal, setShowPriceMatchModal] = useState(false);
  const [showRefundModal, setShowRefundModal] = useState(false);

  useEffect(() => {
    fetchLead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteId]);

  const fetchLead = async () => {
    try {
      const res = await fetch(`/api/crm/quotes/${quoteId}`);
      const data = await res.json();
      if (data.success) {
        setLead(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const updateLeadStatus = async (newStatus: string) => {
    try {
      await fetch(`/api/crm/quotes/${quoteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadStatus: newStatus })
      });
      fetchLead(); // refresh
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleCashApproval = async (approved: boolean, reason?: string) => {
    try {
      const res = await fetch(`/api/admin/leads/${quoteId}/approve-cash`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          approved, 
          reason: reason || (approved ? "Authorized by Admin Desk" : "Revoked by Admin") 
        })
      });
      if (res.ok) {
        toast.success(approved ? t("adm_ld_toast_cash_ok", "Cash collection authorized for field staff!") : t("adm_ld_toast_cash_rev", "Cash collection revoked."));
        fetchLead();
      } else {
        toast.error(t("adm_ld_toast_cash_err", "Failed to update cash authority"));
      }
    } catch {
      toast.error(t("adm_ld_toast_cash_net", "Network error updating cash authority"));
    }
  };

  if (loading) return <div className="p-4 md:p-8 text-center text-muted-foreground">{t("adm_ld_loading", "Loading lead details...")}</div>;
  if (!lead) return <div className="p-4 md:p-8 text-center text-muted-foreground">{t("adm_ld_not_found", "Lead not found.")}</div>;

  const billing = lead.billing_details;
  const isB2B = billing?.is_business || !!billing?.gstin || !!billing?.company_name;
  const isPaid = lead.isPaid || lead.leadStatus === "WON" || lead.status === "PAID" || lead.status === "BOOKED";
  const hasSiteVisit = !!lead.site_visit_date || lead.leadStatus === "SITE_VISIT" || lead.status === "site_visit";

  const getStatusLabel = (st?: string) => {
    switch (st || "NEW") {
      case "NEW": return t("adm_leads_st_new", "New");
      case "CONTACTED": return t("adm_leads_st_contacted", "Contacted");
      case "SITE_VISIT": return t("adm_leads_st_survey", "Site Survey");
      case "FOLLOW_UP": return t("adm_ld_st_fu", "Follow-up");
      case "QUOTATION_SENT": return t("adm_leads_st_qsent", "Quote Sent");
      case "NEGOTIATION": return t("adm_leads_st_nego", "Negotiation");
      case "WON": return t("adm_leads_tab_won", "Won / Paid");
      case "LOST": return t("adm_leads_st_lost", "Lost");
      case "ARCHIVED": return t("adm_leads_st_arch", "Archived");
      default: return st || t("adm_leads_st_new", "New");
    }
  };

  const getPmStatusLabel = (st?: string) => {
    if (st === "approved") return t("adm_ld_pm_app", "Approved");
    if (st === "counter_offered") return t("adm_ld_pm_cnt", "Counter Offered");
    return t("adm_ld_pm_pend", "Pending Review");
  };

  return (
    <div className="space-y-5">
      
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-card p-4 sm:p-5 rounded-xl border border-border shadow-xs">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              {lead.customer_name || billing?.contact_name || t("adm_ld_unk_cust", "Customer")}
            </h1>
            {isPaid ? (
              <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold whitespace-normal leading-snug">
                {t("adm_leads_tab_won", "Won / Paid")}
              </Badge>
            ) : hasSiteVisit ? (
              <Badge className="bg-purple-600 hover:bg-purple-700 text-white font-semibold whitespace-normal leading-snug">
                {t("adm_leads_st_survey", "Site Survey")}
              </Badge>
            ) : (
              <Badge variant="secondary" className="font-semibold whitespace-normal leading-snug">
                {getStatusLabel(lead.leadStatus)}
              </Badge>
            )}
            {isB2B && (
              <Badge variant="outline" className="border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold text-xs whitespace-normal leading-snug">
                {t("adm_ld_b2b_firm", "GST Firm (B2B)")}
              </Badge>
            )}
            {lead.competitor_quote_url && (
              <Badge className="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs whitespace-normal leading-snug">
                {t("adm_ld_comp_att", "Competitor Quote Attached")}
              </Badge>
            )}
            {(() => {
              const tl = (lead.timeline || lead.wizard_answers?.timeline || lead.wizard_answers?.q_timeline || "").toLowerCase();
              if (tl === "asap" || tl.includes("immediately") || lead.priority === "HOT") {
                return (
                  <Badge className="bg-red-600 hover:bg-red-700 text-white font-semibold text-xs whitespace-normal leading-snug">
                    {t("adm_leads_tl_asap", "ASAP (1-2 Days)")}
                  </Badge>
                );
              }
              if (tl === "week" || tl.includes("week")) {
                return (
                  <Badge variant="outline" className="border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold text-xs whitespace-normal leading-snug">
                    {t("adm_leads_tl_week", "Within a Week")}
                  </Badge>
                );
              }
              if (tl === "month" || tl.includes("month")) {
                return (
                  <Badge variant="outline" className="border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold text-xs whitespace-normal leading-snug">
                    {t("adm_leads_tl_month", "This Month")}
                  </Badge>
                );
              }
              if (tl === "research" || tl.includes("plan")) {
                return (
                  <Badge variant="outline" className="border-border text-muted-foreground font-semibold text-xs whitespace-normal leading-snug">
                    {t("adm_leads_tl_plan", "Planning")}
                  </Badge>
                );
              }
              return null;
            })()}
          </div>
          <div className="text-xs sm:text-sm text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono">{lead.customer_mobile || t("adm_ld_no_mob", "No Mobile")}</span>
            <span>•</span>
            <span>{t("adm_ld_src", "Source:")} <strong className="capitalize font-semibold text-foreground">{String(lead.source || "wizard").replace(/_/g, " ")}</strong></span>
            <span>•</span>
            <span className="font-mono">ID: {quoteId}</span>
            {(lead.created_at || lead.createdAt) && (
              <>
                <span>•</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] sm:text-xs">
                  <Clock className="w-3 h-3 shrink-0 opacity-75" />
                  <span>Created:</span>
                  <Timestamp value={lead.created_at || lead.createdAt} mode="compact" />
                </span>
              </>
            )}
            {(lead.updated_at || lead.updatedAt) &&
              (lead.updated_at || lead.updatedAt) !== (lead.created_at || lead.createdAt) && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] sm:text-xs">
                    <span>Updated:</span>
                    <Timestamp value={lead.updated_at || lead.updatedAt} mode="relative" />
                  </span>
                </>
              )}
            {lead.address?.pincode && (
              <>
                <span>•</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  {formatLocationDisplay({
                    area: lead.address?.area || lead.address?.landmark1,
                    city: lead.address?.city,
                    district: lead.address?.district,
                    state: lead.address?.state,
                    pincode: lead.address?.pincode
                  })}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Action Buttons & Status Selector */}
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          
          {/* Quick PDF Actions */}
          <a
            href={`/api/quote/${quoteId}/download`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-bold transition-all"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{t("adm_ld_q_pdf", "Quote PDF")}</span>
          </a>

          {isPaid && (
            <a
              href={`/api/invoice/${quoteId}/download`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>{(lead.amount_due ?? 0) > 0 ? t("adm_ld_book_rcpt", "Booking Receipt") : t("adm_ld_tax_inv", "Tax Invoice")}</span>
            </a>
          )}

          {lead.customer_mobile && (
            <a
              href={`https://wa.me/91${String(lead.customer_mobile).replace(/\D/g, "")}?text=${encodeURIComponent(
                t("adm_ld_wa_msg", "Hi {name}, this is regarding your CCTV quotation (ID: {id}) with TEAM CCTV.", {
                  name: lead.customer_name || t("adm_ld_cust_fb", "Customer"),
                  id: quoteId
                })
              )}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-xs font-bold transition-all"
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span>WhatsApp</span>
            </a>
          )}

          {/* Complete Uncompleted Quote Action */}
          {!isPaid && (
            <Button
              size="sm"
              onClick={() => setShowCompleteModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[2.25rem] h-auto rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all whitespace-normal leading-snug"
            >
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span>{t("adm_ld_comp_q", "Complete Quote")}</span>
            </Button>
          )}

          {/* Create Revision for Completed Quotes */}
          {isPaid && (
            <Button
              size="sm"
              onClick={() => setShowRevisionModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[2.25rem] h-auto rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all whitespace-normal leading-snug"
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>{t("adm_qvh_create_btn", "Create Revision (v{ver})", { ver: String((lead.currentVersion || 1) + 1) })}</span>
            </Button>
          )}

          {/* Process Multi-Stage Refund */}
          {isPaid && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowRefundModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[2.25rem] h-auto rounded-xl border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-700 dark:text-rose-400 text-xs font-bold shadow-xs transition-all whitespace-normal leading-snug"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>{t("adm_ld_refund_btn", "Process Refund")}</span>
            </Button>
          )}

          {/* Delete / Archive Button */}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowDeleteModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[2.25rem] h-auto rounded-xl border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-700 dark:text-red-400 text-xs font-bold transition-all whitespace-normal leading-snug"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>{t("adm_ld_del_btn", "Delete")}</span>
          </Button>

          {/* Status Dropdown */}
          <div className="flex items-center gap-2 ml-auto lg:ml-0">
            <span className="text-xs font-bold text-muted-foreground">{t("adm_ld_status_lbl", "Status:")}</span>
            <Select value={lead.leadStatus || "NEW"} onValueChange={updateLeadStatus}>
              <SelectTrigger className="w-[155px] min-h-[2.25rem] h-auto py-1.5 text-xs font-semibold">
                <SelectValue placeholder={t("adm_leads_th_status", "Status")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NEW">{t("adm_leads_st_new", "New")}</SelectItem>
                <SelectItem value="CONTACTED">{t("adm_leads_st_contacted", "Contacted")}</SelectItem>
                <SelectItem value="SITE_VISIT">{t("adm_leads_st_survey", "Site Survey")}</SelectItem>
                <SelectItem value="FOLLOW_UP">{t("adm_ld_st_fu", "Follow-up")}</SelectItem>
                <SelectItem value="QUOTATION_SENT">{t("adm_leads_st_qsent", "Quote Sent")}</SelectItem>
                <SelectItem value="NEGOTIATION">{t("adm_leads_st_nego", "Negotiation")}</SelectItem>
                <SelectItem value="WON">{t("adm_leads_tab_won", "Won / Paid")}</SelectItem>
                <SelectItem value="LOST">{t("adm_leads_st_lost", "Lost")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Dual-Channel 6-Step Progress & Web ↔ WhatsApp Session Reconciliation */}
      <DualChannelSyncCard
        lead={{ ...lead, leadId: lead.leadId || quoteId }}
        isPaid={isPaid}
        hasSiteVisit={hasSiteVisit}
        onSynced={fetchLead}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Price Match / Competitor Quote Attached Card */}
          {lead.competitor_quote_url && (
            <Card className="border-amber-300 dark:border-amber-800 bg-gradient-to-br from-amber-50/70 via-white to-orange-50/30 dark:from-amber-950/20 dark:via-zinc-900 dark:to-orange-950/10 shadow-sm overflow-hidden">
              <CardHeader className="pb-3 border-b border-amber-200 dark:border-amber-900/40">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <CardTitle className="text-base font-black text-amber-900 dark:text-amber-300 flex items-center gap-2">
                    <Tag className="w-4 h-4 shrink-0 text-amber-600" />
                    <span>{t("adm_ld_pm_desk", "Competitor Price Match Deal Desk")}</span>
                  </CardTitle>
                  <Badge className={`font-bold text-xs uppercase px-2.5 py-1 whitespace-normal leading-snug ${
                    lead.price_match_status === "approved"
                      ? "bg-emerald-600 text-white"
                      : lead.price_match_status === "counter_offered"
                      ? "bg-purple-600 text-white"
                      : "bg-amber-500 text-white"
                  }`}>
                    {t("adm_ld_status_lbl", "Status:")} {getPmStatusLabel(lead.price_match_status)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                {/* Side-by-Side Comparison Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Competitor Offer */}
                  <div className="p-3.5 rounded-xl bg-amber-100/60 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60">
                    <p className="text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-400">{t("adm_ld_comp_quote", "Competitor Quote")}</p>
                    <p className="text-base font-extrabold text-amber-950 dark:text-amber-100 mt-0.5">
                      {lead.competitor_total ? `₹${Number(lead.competitor_total).toLocaleString("en-IN")}` : t("adm_ld_amt_ns", "Amount Not Specified")}
                    </p>
                    <p className="text-xs text-amber-800/80 dark:text-amber-300/80 truncate mt-0.5 font-medium">
                      {t("adm_ld_vendor_pfx", "Vendor: {name}", { name: lead.competitor_name || t("adm_ld_local_comp", "Local Competitor") })}
                    </p>
                  </div>

                  {/* Our Target Package */}
                  <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60">
                    <p className="text-[10px] font-black uppercase tracking-wider text-blue-800 dark:text-blue-400">{t("adm_ld_our_target", "Our Matching Target")}</p>
                    <p className="text-base font-extrabold text-blue-950 dark:text-blue-100 mt-0.5">
                      {lead.selected_package_price || lead.total_payable
                        ? `₹${Number(lead.selected_package_price || lead.total_payable).toLocaleString("en-IN")}`
                        : "₹" + Number(lead.pricing_breakdown?.total_payable || 0).toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs text-blue-800/80 dark:text-blue-300/80 truncate mt-0.5 font-medium">
                      {lead.selected_package_title || t("adm_ld_std_pkg", "Matched Hardware Package")}
                    </p>
                  </div>
                </div>

                {/* Difference / Price Delta banner if both amounts available */}
                {lead.competitor_total && (lead.selected_package_price || lead.total_payable) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 text-xs font-semibold">
                    <span className="text-zinc-600 dark:text-zinc-400">{t("adm_ld_price_var", "Price Variance to Match:")}</span>
                    <span className="text-red-600 dark:text-red-400 font-bold">
                      -₹{Math.max(0, Number(lead.selected_package_price || lead.total_payable) - Number(lead.competitor_total)).toLocaleString("en-IN")}
                    </span>
                  </div>
                )}

                {/* Equipment Advantages Banner */}
                <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/40 text-[11px] text-emerald-900 dark:text-emerald-300 space-y-1">
                  <p className="font-bold">{t("adm_ld_qual_adv", "TEAM CCTV Quality Advantage:")}</p>
                  <p className="text-emerald-800 dark:text-emerald-400">
                    {t("adm_ld_adv_1", "• 100% Solid Pure Copper Cables (prevents video loss)")}
                    <br />
                    {t("adm_ld_adv_2", "• Genuine Western Digital Purple Surveillance HDD")}
                    <br />
                    {t("adm_ld_adv_3", "• Dedicated Mobile App Setup & Remote Support")}
                  </p>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200/60 dark:border-amber-900/30">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => setShowPriceMatchModal(true)}
                      className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl min-h-[2rem] h-auto py-1.5 whitespace-normal leading-snug"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                      {t("adm_ld_rev_split", "Review in Split-Screen")}
                    </Button>
                    <a
                      href={normalizeStorageUrl(lead.competitor_quote_url)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-800 hover:bg-amber-100/50 text-amber-900 dark:text-amber-200 text-xs font-semibold transition-all"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      {t("adm_ld_pdf_file", "PDF File")}
                    </a>
                  </div>

                  {/* WhatsApp Counter Offer Dispatch */}
                  {lead.customer_mobile && (
                    <a
                      href={`https://wa.me/91${lead.customer_mobile.replace(/\D/g, "")}?text=${encodeURIComponent(
                        t("adm_ld_wa_pm_msg", "Namaste {name}!\nWe reviewed your competitor quote{comp}.\nWe are ready to match with our 100% Pure Solid Copper Cable & Genuine Surveillance Storage setup!\n\nView and confirm your updated quotation here:\n{url}\n\nRegards,\nTEAM CCTV", {
                          name: lead.customer_name || "Ji",
                          comp: lead.competitor_total
                            ? t("adm_ld_wa_pm_comp", " of ₹{amt}", { amt: Number(lead.competitor_total).toLocaleString("en-IN") })
                            : "",
                          url: `https://cctvquotation.com/quote/${quoteId}`
                        })
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all"
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      {t("adm_ld_wa_pitch", "WhatsApp Pitch")}
                    </a>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Site Visit Schedule Card (if booked) */}
          {hasSiteVisit && (
            <Card className="border-purple-200 dark:border-purple-900/50 bg-gradient-to-br from-purple-50/60 to-white dark:from-purple-950/20 dark:to-zinc-900 shadow-sm">
              <CardHeader className="pb-3 border-b border-purple-100 dark:border-purple-900/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base font-black text-purple-900 dark:text-purple-300 flex items-center gap-2">
                    <Calendar className="w-4 h-4 shrink-0 text-purple-600" />
                    <span>{t("adm_ld_sv_sched", "Physical Site Survey Scheduled")}</span>
                  </CardTitle>
                  <Badge className="bg-purple-600 text-white text-[10px] font-black uppercase whitespace-normal leading-snug">
                    {t("adm_ld_zero_adv", "Zero Advance Booking")}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3 bg-white dark:bg-zinc-800 rounded-xl border border-purple-100 dark:border-purple-900/30">
                    <span className="text-muted-foreground font-semibold uppercase tracking-wider text-[10px] block mb-1">
                      {t("adm_ld_pref_slot", "Preferred Date & Slot")}
                    </span>
                    <p className="font-bold text-zinc-900 dark:text-white text-sm">
                      {safeFormatDate(lead.site_visit_date, "EEEE, dd MMMM yyyy", t("adm_ld_date_tbd", "Date TBD"))}
                    </p>
                    {isPastDateIST(lead.site_visit_date) && (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                        ⚠️ {t("adm_ld_survey_overdue", "Survey Date Expired (Action Needed)")}
                      </span>
                    )}
                    <p className="text-purple-700 dark:text-purple-400 font-bold mt-0.5">
                      ⏰ {lead.site_visit_slot || "10:00 AM - 01:00 PM"}
                    </p>
                  </div>

                  <div className="p-3 bg-white dark:bg-zinc-800 rounded-xl border border-purple-100 dark:border-purple-900/30">
                    <span className="text-muted-foreground font-semibold uppercase tracking-wider text-[10px] block mb-1">
                      {t("adm_ld_sv_addr", "Survey Location & Address")}
                    </span>
                    <p className="font-medium text-zinc-900 dark:text-white line-clamp-2">
                      {typeof lead.address === "string" 
                        ? (lead.address.includes("Unknown") ? formatLocationDisplay({ pincode: lead.address }) : lead.address)
                        : formatLocationDisplay({
                            area: lead.address?.area || lead.address?.landmark1,
                            city: lead.address?.city,
                            district: lead.address?.district,
                            state: lead.address?.state,
                            pincode: lead.address?.pincode,
                          }) || billing?.address_line1 || t("adm_ld_addr_rec", "Customer address on record")}
                    </p>
                    {formatPincodeSafe(lead.address) && (
                      <p className="text-zinc-500 font-bold mt-1">PIN: {formatPincodeSafe(lead.address)}</p>
                    )}
                  </div>
                </div>

                {lead.special_notes && (
                  <div className="p-3 bg-purple-50/80 dark:bg-purple-950/30 rounded-xl border border-purple-200 dark:border-purple-900/50 text-xs">
                    <span className="font-bold text-purple-900 dark:text-purple-300 block mb-0.5">
                      {t("adm_ld_cust_notes", "Customer Special Instructions:")}
                    </span>
                    <p className="text-purple-800 dark:text-purple-200 italic">"{lead.special_notes}"</p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <Link href="/admin/dispatch">
                    <Button size="sm" variant="outline" className="min-h-[2rem] h-auto py-1.5 text-xs font-bold border-purple-300 text-purple-800 hover:bg-purple-100 dark:text-purple-300 whitespace-normal leading-snug">
                      <Truck className="w-3.5 h-3.5 mr-1 shrink-0" />
                      {t("adm_ld_view_disp", "View in Dispatch Center")}
                    </Button>
                  </Link>
                  <Link href="/admin/bookings">
                    <Button size="sm" className="min-h-[2rem] h-auto py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold whitespace-normal leading-snug">
                      {t("adm_ld_mng_book", "Manage Bookings")}
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Site Visit Fee, Custom Remote Visit Quote & Adjustment Control */}
          <SiteVisitControlPanel
            leadId={lead.leadId || lead.id || quoteId}
            lead={lead}
            quoteTotalPayable={Number(lead.total_payable || lead.pricingSnapshot?.total_payable || 0)}
            isAdmin={true}
            onUpdated={fetchLead}
            onReviseFromSurvey={() => setShowRevisionModal(true)}
          />

          {/* Billing & GST Firm Information Card */}
          <Card className="shadow-sm">
            <CardHeader className="pb-3 border-b">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Building2 className="w-4 h-4 shrink-0 text-blue-600" />
                  <span>{t("adm_ld_bill_tax", "Billing & Tax Details")}</span>
                </CardTitle>
                {isB2B ? (
                  <Badge className="bg-blue-600 text-white text-xs font-bold whitespace-normal leading-snug">
                    {t("adm_ld_reg_gst", "🏢 Registered GST Firm (B2B)")}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-xs font-bold text-zinc-600 whitespace-normal leading-snug">
                    {t("adm_ld_pers_b2c", "👤 Personal Consumer (B2C)")}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {billing ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-muted-foreground font-semibold block mb-0.5">
                      {isB2B ? t("adm_ld_firm_legal", "Company / Firm Legal Name") : t("adm_ld_billed_name", "Billed Customer Name")}
                    </span>
                    <p className="font-bold text-sm text-foreground">
                      {billing.company_name || billing.contact_name || lead.customer_name}
                    </p>
                  </div>

                  {isB2B && (
                    <div>
                      <span className="text-muted-foreground font-semibold block mb-0.5">
                        {t("adm_ld_gstin_lbl", "GSTIN (Buyer Tax ID)")}
                      </span>
                      <p className="font-mono font-black text-sm text-blue-700 dark:text-blue-400">
                        {billing.gstin || "—"}
                      </p>
                      {billing.state_code && (
                        <p className="text-[11px] text-zinc-500 font-semibold">
                          {t("adm_ld_state_code", "State Code: {code} ({state})", {
                            code: String(billing.state_code),
                            state: String(billing.state || "Rajasthan")
                          })}
                        </p>
                      )}
                    </div>
                  )}

                  <div>
                    <span className="text-muted-foreground font-semibold block mb-0.5">
                      {t("adm_ld_bill_addr", "Billing Address")}
                    </span>
                    <p className="font-medium text-foreground">
                      {[billing.address_line1, billing.address_line2, billing.city, billing.state, billing.pincode]
                        .filter(Boolean)
                        .join(", ") || "—"}
                    </p>
                  </div>

                  <div>
                    <span className="text-muted-foreground font-semibold block mb-0.5">
                      {t("adm_ld_prim_mob", "Primary Contact & Mobile")}
                    </span>
                    <p className="font-medium text-foreground">
                      {billing.contact_name || lead.customer_name} • {billing.contact_mobile || lead.customer_mobile}
                    </p>
                    {billing.email && (
                      <p className="text-zinc-500 font-medium">{billing.email}</p>
                    )}
                  </div>

                  {billing.pan && (
                    <div>
                      <span className="text-muted-foreground font-semibold block mb-0.5">{t("adm_ld_pan_num", "PAN Number")}</span>
                      <p className="font-mono font-bold">{billing.pan}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-4 text-center text-xs text-muted-foreground bg-zinc-50 dark:bg-zinc-800/40 rounded-xl border border-dashed">
                  <p className="font-medium">{t("adm_ld_no_gst_t", "No formal GST firm details provided yet.")}</p>
                  <p className="text-[11px] mt-0.5">{t("adm_ld_no_gst_d", "Customer will fill B2B/B2C billing overview before final payment checkout.")}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Lead Intelligence */}
          <LeadIntelligencePanel lead={lead} onUpdate={fetchLead} />

          {/* Customer Selection Journey & Requirement Blueprint */}
          <CustomerJourneyBlueprint
            lead={lead}
            onEditRequirements={() => setShowCompleteModal(true)}
            isPaid={isPaid}
          />

          {/* Quotation Profitability & Margin Breakup Intelligence */}
          <QuotationProfitBreakupCard quote={lead} />

          {/* Quotation Version History & Changelog */}
          <Card>
            <CardContent className="pt-6">
              <QuoteVersionHistory 
                currentQuote={lead} 
                versions={lead.versions || []}
                onCreateRevision={() => setShowRevisionModal(true)}
                onRefresh={fetchLead}
              />
            </CardContent>
          </Card>

          {/* Follow-up Manager */}
          <Card>
            <CardContent className="pt-6">
              <FollowUpManager 
                quoteId={quoteId} 
                followUps={lead.follow_ups || []} 
                onAdded={fetchLead}
              />
            </CardContent>
          </Card>
        </div>

        {/* Right Sidebar Column */}
        <div className="space-y-6">
          {isPaid ? (
            <Card className="border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/20 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-emerald-800 dark:text-emerald-300 flex items-center gap-2 text-base font-bold">
                  <ShieldCheck className="w-5 h-5 shrink-0 text-emerald-600" />
                  <span>{t("adm_ld_ord_conf_t", "Order Confirmed & Paid")}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-emerald-900 dark:text-emerald-200 space-y-3">
                <p>{t("adm_ld_ord_conf_d", "This quotation has been booked with advance payment. Equipment allocation is active.")}</p>
                <div className="pt-2 flex flex-col gap-2">
                  <Button
                    onClick={() => setShowRevisionModal(true)}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 min-h-[2.5rem] h-auto py-2.5 rounded-xl shadow-xs whitespace-normal leading-snug"
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span>{t("adm_qvh_create_btn", "Create Revision (v{ver})", { ver: String((lead.currentVersion || 1) + 1) })}</span>
                  </Button>
                  <a
                    href={`/api/invoice/${quoteId}/download`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full text-center bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-3 rounded-xl transition-all shadow-sm leading-snug"
                  >
                    {(lead.amount_due ?? 0) > 0
                      ? t("adm_ld_dl_book_pdf", "Download Booking Receipt PDF")
                      : t("adm_ld_dl_inv_pdf", "Download Tax Invoice PDF")}
                  </a>
                  <Link href={`/track/${lead.leadId || quoteId}`}>
                    <Button variant="outline" className="w-full min-h-[2.25rem] h-auto py-2 text-xs font-bold border-emerald-300 whitespace-normal leading-snug">
                      {t("adm_ld_view_tracker", "View Customer Tracker")}
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-foreground text-base font-bold">{t("adm_ld_nego_t", "Negotiate & Close Deal")}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-3">
                <p>{t("adm_ld_nego_d", "Convert this active quote into a deal with commercial margin controls and custom discounts.")}</p>
                <div className="flex flex-col gap-2">
                  <Button
                    onClick={() => setShowCompleteModal(true)}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 min-h-[2.5rem] h-auto py-2.5 rounded-lg shadow-xs whitespace-normal leading-snug"
                  >
                    <Zap className="w-3.5 h-3.5 shrink-0" />
                    <span>{t("adm_ld_fin_q_btn", "Complete & Finalize Quote").replace(/^⚡\s*/, "")}</span>
                  </Button>
                  <Link href={`/admin/leads/${quoteId}/deal`}>
                    <Button variant="outline" className="w-full min-h-[2.25rem] h-auto py-2 text-xs font-semibold border-primary/30 text-primary hover:bg-primary/5 whitespace-normal leading-snug rounded-lg">
                      {t("adm_ld_conv_deal", "Convert to Deal")}
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          )}

          {isPaid && (
            <DispatchPanel lead={lead} onUpdate={fetchLead} />
          )}

          {/* Admin Cash Collection Authority Card */}
          <Card className={lead.cash_collection_approved ? "border-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/20" : lead.cash_approval_requested ? "border-amber-400 bg-amber-50/50 dark:bg-amber-950/20 ring-2 ring-amber-400/30" : "border-zinc-200"}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-zinc-900 dark:text-zinc-100">
                  <Banknote className="w-4 h-4 shrink-0 text-emerald-600" /> {t("adm_ld_cash_gate", "Cash Authority Gate")}
                </span>
                {lead.cash_collection_approved ? (
                  <Badge className="bg-emerald-600 text-white text-[10px] font-bold">{t("adm_ld_cash_auth", "Authorized")}</Badge>
                ) : lead.cash_approval_requested ? (
                  <Badge className="bg-amber-600 text-white text-[10px] font-bold">{t("adm_ld_cash_pend", "Request Pending")}</Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] text-zinc-500 font-bold">{t("adm_ld_cash_lock", "Locked")}</Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {lead.cash_collection_approved ? (
                <>
                  <p className="text-emerald-900 dark:text-emerald-200 font-medium">
                    {t("adm_ld_cash_active_txt", "✓ Field cash collection is active for this job.")}
                  </p>
                  {lead.cash_approved_by && (
                    <p className="text-[11px] text-muted-foreground">
                      {t("adm_ld_auth_by", "Authorized by:")} <strong className="text-foreground">{lead.cash_approved_by}</strong>
                    </p>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleToggleCashApproval(false)}
                    className="w-full min-h-[2rem] h-auto py-1.5 text-xs font-bold text-red-600 border-red-200 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-950/30 whitespace-normal leading-snug"
                  >
                    {t("adm_ld_cash_revoke", "Revoke Cash Authority")}
                  </Button>
                </>
              ) : lead.cash_approval_requested ? (
                <>
                  <div className="p-3 bg-amber-100/80 dark:bg-amber-950/40 rounded-xl space-y-1.5 border border-amber-300 dark:border-amber-800/40">
                    <p className="font-bold text-amber-950 dark:text-amber-200 text-xs">
                      {t("adm_ld_cash_req_txt", "Technician requested to collect ₹{amt} in cash.", {
                        amt: (lead.cash_requested_amount || 0).toLocaleString("en-IN")
                      })}
                    </p>
                    <p className="text-[11px] text-amber-900 dark:text-amber-300">
                      {t("adm_ld_reason_pfx", "Reason:")} "{lead.cash_requested_reason || t("adm_ld_cust_pref_cash", "Customer prefers cash")}"
                    </p>
                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                      {t("adm_ld_req_by", "Requested by:")} {lead.cash_requested_by_installer_name || t("adm_ld_field_tech", "Field Technician")}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleToggleCashApproval(true)}
                      className="min-h-[2rem] h-auto py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-normal leading-snug"
                    >
                      {t("adm_ld_approve", "✓ Approve")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleToggleCashApproval(false, "Rejected by Admin")}
                      className="min-h-[2rem] h-auto py-1.5 text-red-600 border-red-200 hover:bg-red-50 text-xs font-bold whitespace-normal leading-snug"
                    >
                      {t("adm_ld_reject", "Reject")}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-muted-foreground leading-relaxed">
                    {t("adm_ld_cash_dis_desc", "Physical cash collection is disabled. Technicians must use the On-Screen Dynamic UPI QR code.")}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleToggleCashApproval(true)}
                    className="w-full min-h-[2rem] h-auto py-1.5 text-xs font-bold text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-normal leading-snug"
                  >
                    {t("adm_ld_cash_grant", "Grant Cash Collection Authority")}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold">{t("adm_ld_milestone", "Lifecycle Milestone")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-3">
                  <div className="h-2 w-2 rounded-full bg-green-500 shrink-0" />
                  <p>{t("adm_ld_ms_qgen", "Quotation Generated")}</p>
                </div>
                {hasSiteVisit && (
                  <div className="flex items-center gap-3">
                    <div className="h-2 w-2 rounded-full bg-purple-500 shrink-0" />
                    <p className="font-bold text-purple-700 dark:text-purple-400">
                      {t("adm_ld_ms_sv", "Site Survey Booked ({date})", {
                        date: safeFormatDate(lead.site_visit_date, "dd MMM yyyy", t("adm_ld_pending", "Pending"))
                      })}
                    </p>
                  </div>
                )}
                {isPaid && (
                  <div className="flex items-center gap-3">
                    <div className="h-2 w-2 rounded-full bg-emerald-600 shrink-0" />
                    <p className="font-bold text-emerald-700 dark:text-emerald-400">{t("adm_ld_ms_adv", "Advance Paid & Invoice Issued")}</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Modals for Complete, Revision, and Delete */}
      <CompleteQuoteModal
        isOpen={showCompleteModal}
        onClose={() => setShowCompleteModal(false)}
        leadId={lead.leadId || quoteId}
        quoteId={lead.quoteId || quoteId}
        customerName={lead.customer_name || t("adm_ld_cust_fb", "Customer")}
        customerMobile={lead.customer_mobile || ""}
        initialRequirement={lead.requirementSnapshot}
        onSuccess={() => fetchLead()}
      />

      <QuotationRevisionModal
        isOpen={showRevisionModal}
        onClose={() => setShowRevisionModal(false)}
        leadId={lead.leadId || quoteId}
        parentQuoteId={lead.quoteId || quoteId}
        currentVersion={lead.currentVersion || 1}
        initialRequirements={{
          ...(lead.requirementSnapshot || {}),
          ...(lead.site_survey_report?.actual_cable_meters
            ? { total_cable_length_meters: lead.site_survey_report.actual_cable_meters }
            : {}),
          ...(lead.site_survey_report?.recommended_camera_count
            ? { camera_count: lead.site_survey_report.recommended_camera_count }
            : {}),
        }}
        initialFlags={{
          ...(lead.site_surcharge_flags || {}),
          ...(lead.site_survey_report?.ladder_required ? { requiresLadderFee: true } : {}),
          ...(lead.site_survey_report?.surface_type === "marble" ? { requiresMarbleSurcharge: true } : {}),
          ...(lead.site_survey_report?.surface_type === "metal" ? { requiresMetalSurcharge: true } : {}),
          ...(lead.site_survey_report?.surface_type === "furnished" ? { requiresFurnishedSurcharge: true } : {}),
          ...(lead.site_survey_report?.surface_type === "heavy_drilling" ? { requiresHeavyDrillingSurcharge: true } : {}),
        }}
        onSuccess={() => fetchLead()}
      />

      {showPriceMatchModal && lead?.competitor_quote_url && (
        <PriceMatchReviewModal
          leadId={lead.leadId || quoteId}
          leadName={lead.customer_name || t("adm_ld_cust_fb", "Customer")}
          request={{
            id: lead.price_match_request_id || "req",
            lead_id: lead.leadId || quoteId,
            competitor_quote_url: normalizeStorageUrl(lead.competitor_quote_url),
            competitor_name: lead.competitor_name,
            competitor_total: lead.competitor_total,
            our_original_total: Number(lead.selected_package_price || lead.total_payable || 0),
            notes: lead.notes,
            status: lead.price_match_status || "pending",
            uploaded_by: "customer",
            uploaded_by_name: lead.customer_name || t("adm_ld_cust_fb", "Customer"),
            created_at: lead.created_at || new Date().toISOString()
          }}
          onClose={() => setShowPriceMatchModal(false)}
          onReviewed={() => {
            setShowPriceMatchModal(false);
            fetchLead();
          }}
        />
      )}

      <DeleteQuoteModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        quoteId={quoteId}
        customerName={lead.customer_name || t("adm_ld_cust_fb", "Customer")}
        isCompleted={isPaid}
        onSuccess={() => {}}
      />

      {showRefundModal && (
        <RefundDialog
          quoteId={lead.quoteId || quoteId}
          amount={Math.max(0, (lead.amount_paid ?? lead.total_payable ?? 0) - (lead.refund_amount ?? 0))}
          paymentId={lead.installation_payment_id || lead.delivery_payment_id || lead.razorpay_payment_id}
          quoteData={lead}
          onClose={() => setShowRefundModal(false)}
          onSuccess={() => {
            setShowRefundModal(false);
            fetchLead();
          }}
        />
      )}
    </div>
  );
}
