"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/firebase-client";
import { 
  FileText, 
  Download, 
  MapPin, 
  Calendar, 
  ShieldCheck, 
  Clock, 
  CheckCircle2, 
  ExternalLink, 
  LogOut, 
  Package, 
  Truck, 
  Copy, 
  Check, 
  PhoneCall, 
  MessageSquare, 
  Layers,
  ChevronRight
, CreditCard, User
} from "lucide-react";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { PaymentStagesWidget } from "@/components/shared/PaymentStagesWidget";
import { SystemStatusWidget } from "@/components/shared/SystemStatusWidget";
import { LeadStatusBadge } from "@/components/shared/LeadStatusBadge";
import { Headphones } from "lucide-react";
import { SUPPORT_CALL_NUMBER, SUPPORT_WHATSAPP_NUMBER, formatSupportPhoneDisplay, getWhatsAppUniversalUrl } from "@/lib/whatsapp";
import { InteractivePageTour } from "@/components/tour/InteractivePageTour";
import { customerDashboardTour } from "@/components/tour/tours/customer-dashboard-tour";
import { trackTourEvent } from "@/lib/analytics/tour-analytics";

export interface CustomerQuoteItem {
  quoteId: string;
  leadId: string;
  createdAt: string;
  totalPayable: number;
  originalTotal?: number;
  discountAmount?: number;
  paymentType?: string;
  amountPaid?: number;
  amountDue?: number;
  status: string;
  cameraCount?: number;
  propertyType?: string;
  siteAddress?: string;
  isPaid: boolean;
  customerName?: string;
  rawLead?: any;
  rawQuote?: any;
}

interface CustomerDashboardProps {
  user: {
    uid: string;
    mobile?: string;
    name?: string;
  };
  quotes: CustomerQuoteItem[];
}

import { SupportChatbot } from "@/components/customer/SupportChatbot";
import { useTranslation } from "@/hooks/useTranslation";

export function CustomerDashboardClient({ user, quotes }: CustomerDashboardProps) {
  const { t, locale } = useTranslation();
  const dateLocale = locale === "en" ? "en-IN" : `${locale}-IN`;
  const safeUser = user || { uid: "", name: "", mobile: "" };
  const safeQuotes = Array.isArray(quotes) ? quotes : [];
  const router = useRouter();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  
  const [loggingOut, setLoggingOut] = useState(false);
  const [visibleBooked, setVisibleBooked] = useState(5);
  const [visibleUnbooked, setVisibleUnbooked] = useState(5);
  const [visibleInvoiced, setVisibleInvoiced] = useState(5);
  
  const invoicedQuotes = safeQuotes.filter(q => q && q.isPaid && (q.amountDue ?? 0) <= 0);
  const bookedQuotes = safeQuotes.filter(q => q && q.isPaid && (q.amountDue ?? 0) > 0);
  const unbookedQuotes = safeQuotes.filter(q => q && !q.isPaid);

  const [activeTab, setActiveTab] = useState<'active' | 'pending' | 'invoiced'>(
    bookedQuotes.length > 0 ? 'active' : unbookedQuotes.length > 0 ? 'pending' : invoicedQuotes.length > 0 ? 'invoiced' : 'pending'
  );

  const handleCopy = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      const { clearAllSnapshots } = await import("@/lib/client/snapshot-cache");
      await clearAllSnapshots().catch(() => {});
      await auth?.signOut?.().catch(() => {});
      try {
        localStorage.removeItem("team_last_tracking_v1");
      } catch {
        // Ignore storage error
      }
      await fetch("/api/customer/auth/logout", { method: "POST" });
      window.location.replace("/?preview=1");
    } catch (err) {
      console.error("Logout error:", err);
      setLoggingOut(false);
    }
  };

  const totalQuotesCount = safeQuotes.length;
  const paidQuotesCount = bookedQuotes.length + invoicedQuotes.length;

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B0E14] py-4 md:py-6 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-4 sm:space-y-5">

        {/* Top Bar: Profile & Logout */}
        <div className="bg-white dark:bg-[#121721] rounded-xl p-4 sm:p-5 border border-[#E2E6ED] dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 w-full sm:w-auto min-w-0">
            <div className="w-11 h-11 rounded-lg bg-[#0057D9] text-white flex items-center justify-center font-bold text-base shrink-0">
              {String(safeUser.name || "C").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-xl font-bold text-[#111827] dark:text-white break-words leading-snug">
                  {safeUser.name || t("dash_valued_client", "Valued Client")}
                </h1>
                <span className="bg-[#EFF6FF] dark:bg-blue-950/50 text-[#0057D9] dark:text-blue-400 border border-[#0057D9]/20 text-[10px] font-semibold uppercase px-2 py-0.5 rounded whitespace-nowrap">
                  {t("dash_role_customer", "Customer")}
                </span>
                <InteractivePageTour
                  config={customerDashboardTour}
                  translate={(key) => t(key)}
                  onTourEvent={trackTourEvent}
                  renderTrigger={(openTour) => (
                    <button
                      type="button"
                      onClick={openTour}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E6ED] dark:border-slate-700 bg-white dark:bg-[#0B0E14] text-[11px] font-semibold text-[#111827] dark:text-slate-200 hover:bg-[#F3F4F6] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      aria-label="How this page works"
                    >
                      <span aria-hidden="true">💡</span>
                      <span>{t("tour_guide", "Guide")}</span>
                    </button>
                  )}
                />
              </div>
              <p className="text-xs font-mono text-[#6B7280] dark:text-slate-400 mt-0.5 truncate">
                {safeUser.mobile ? `+91 ${safeUser.mobile}` : t("dash_auth_customer", "Authenticated Customer")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
            <Link
              href="/wizard"
              className="flex-1 sm:flex-none inline-flex items-center justify-center min-h-[40px] bg-[#0057D9] hover:bg-[#0044AD] text-white px-3.5 rounded-lg font-semibold text-xs transition-colors whitespace-nowrap"
            >
              {t("dash_nav_new_quote", "+ New Quotation")}
            </Link>
            <button
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-[#E2E6ED] dark:border-slate-700 hover:bg-[#F3F4F6] dark:hover:bg-slate-800 text-[#374151] dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>{loggingOut ? t("dash_nav_logging_out", "Signing out...") : t("dash_nav_logout", "Log Out")}</span>
            </button>
          </div>
        </div>

        {/* Metrics Grid — compact 3-up on all sizes */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-3 sm:p-4">
            <div className="flex items-center gap-1.5 text-[#6B7280] dark:text-slate-400">
              <FileText className="w-3.5 h-3.5 text-[#0057D9] shrink-0 hidden sm:block" />
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider leading-tight">{t("dash_metric_total_quotes", "Quotations")}</span>
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#111827] dark:text-white mt-1.5">
              {totalQuotesCount}
            </div>
            <p className="hidden sm:block text-xs text-[#6B7280] mt-0.5">{t("dash_metric_total_desc", "Lifetime generated estimates")}</p>
          </div>

          <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-3 sm:p-4">
            <div className="flex items-center gap-1.5 text-[#6B7280] dark:text-slate-400">
              <Truck className="w-3.5 h-3.5 text-[#0F7B4D] shrink-0 hidden sm:block" />
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider leading-tight">{t("dash_metric_active_bookings", "Bookings")}</span>
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F7B4D] dark:text-emerald-400 mt-1.5">
              {bookedQuotes.length}
            </div>
            <p className="hidden sm:block text-xs text-[#6B7280] mt-0.5">{t("dash_metric_active_desc", "Confirmed with advance")}</p>
          </div>

          <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl p-3 sm:p-4">
            <div className="flex items-center gap-1.5 text-[#6B7280] dark:text-slate-400">
              <Download className="w-3.5 h-3.5 text-[#111827] dark:text-slate-300 shrink-0 hidden sm:block" />
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider leading-tight">{t("dash_metric_tax_invoices", "Invoices")}</span>
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#111827] dark:text-white mt-1.5">
              {invoicedQuotes.length}
            </div>
            <p className="hidden sm:block text-xs text-[#6B7280] mt-0.5">{t("dash_metric_tax_desc", "Official GST tax invoices")}</p>
          </div>
        </div>

        {/* Quotations & Bookings Section */}
        <div className="bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-slate-800 rounded-xl overflow-hidden">

          {/* Section Header with Filters */}
          <div className="p-4 sm:p-5 border-b border-[#E2E6ED] dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#111827] dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0057D9]" />
                <span>{t("dash_section_title", "Your Quotations & Orders")}</span>
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
                {t("dash_section_desc", "Review details, download official PDFs, or track live installation milestones.")}
              </p>
            </div>

            <div data-tour="cust-invoices" className="flex items-center gap-1 border-b border-[#E2E6ED] dark:border-slate-800 w-full sm:w-auto overflow-x-auto scrollbar-none shrink-0">
              <button
                onClick={() => setActiveTab('active')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'active'
                    ? 'border-[#0F7B4D] text-[#0F7B4D] dark:text-emerald-400'
                    : 'border-transparent text-[#6B7280] hover:text-[#111827] dark:hover:text-white'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t("dash_tab_active", `Active (${bookedQuotes.length})`, { count: String(bookedQuotes.length) })}
              </button>
              <button
                onClick={() => setActiveTab('pending')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'pending'
                    ? 'border-[#B45309] text-[#B45309] dark:text-amber-400'
                    : 'border-transparent text-[#6B7280] hover:text-[#111827] dark:hover:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {t("dash_tab_pending", `Quotes (${unbookedQuotes.length})`, { count: String(unbookedQuotes.length) })}
              </button>
              <button
                onClick={() => setActiveTab('invoiced')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'invoiced'
                    ? 'border-[#0057D9] text-[#0057D9] dark:text-blue-400'
                    : 'border-transparent text-[#6B7280] hover:text-[#111827] dark:hover:text-white'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                {t("dash_tab_invoiced", `Invoiced (${invoicedQuotes.length})`, { count: String(invoicedQuotes.length) })}
              </button>
            </div>
          </div>

          {activeTab === 'active' && (
            <div>
          {/* Active Bookings / Installations */}
          <div className="bg-zinc-50 dark:bg-zinc-800/20 px-6 py-3 border-b border-zinc-100 dark:border-zinc-800">
             <h3 className="text-sm font-black text-zinc-900 dark:text-white flex items-center gap-2 uppercase tracking-widest">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" /> {t("dash_tab_active", `Active Bookings (${bookedQuotes.length})`, { count: String(bookedQuotes.length) })}
             </h3>
          </div>
          
          {bookedQuotes.length === 0 ? (
            <div className="p-5 md:p-12 text-center border-b border-zinc-100 dark:border-zinc-800">
              <div className="w-16 h-16 bg-zinc-100 dark:bg-zinc-800 text-zinc-400 rounded-3xl flex items-center justify-center mx-auto mb-4">
                <FileText className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-white mb-1">
                {t("dash_no_active", "No active bookings currently underway.")}
              </h3>

            </div>
          ) : (
            <div className="flex flex-col gap-6 p-4 sm:p-6 bg-zinc-50/40 dark:bg-zinc-950/40">
              {bookedQuotes.slice(0, visibleBooked).map((q: any) => (
                <div key={q.quoteId} className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm hover:shadow-md transition-all relative overflow-hidden group">
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-zinc-200 dark:bg-zinc-800 group-hover:bg-blue-500 transition-colors" />
                  <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10 pl-2 sm:pl-0">
                    
                    {/* Left Details */}
                    <div className="space-y-3 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono text-xs font-black bg-zinc-100 dark:bg-zinc-800 px-3 py-1 rounded-lg text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                          {q.quoteId}
                          <button
                            onClick={() => handleCopy(q.quoteId)}
                            title={t("dash_copy_qid", "Copy Quote ID")}
                            aria-label={t("dash_copy_qid", "Copy Quote ID")}
                            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                          >
                            {copiedId === q.quoteId ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </span>

<LeadStatusBadge lead={q.rawLead} quote={q.rawQuote} />

                        {q.propertyType && (
                          <span className="text-xs text-zinc-500 font-bold uppercase tracking-wider">
                            • {q.propertyType}
                          </span>
                        )}
                        {q.cameraCount ? (
                          <span className="text-xs text-zinc-500 font-bold">
                            • {t("dash_cameras_count", `${q.cameraCount} Cameras`, { count: String(q.cameraCount) })}
                          </span>
                        ) : null}
                      </div>

                      {q.siteAddress && (
                        <div className="flex items-start gap-1.5 text-sm text-zinc-700 dark:text-zinc-300 font-medium">
                           <MapPin className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                           <span>{q.siteAddress}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-zinc-400" />
                          {new Date(q.createdAt).toLocaleString(dateLocale, {
                            timeZone: "Asia/Kolkata",
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: true,
                          })} IST
                        </span>
                        <span>•</span>
                        <span className="flex flex-col items-end">
                          <span className="text-base sm:text-lg font-black text-zinc-900 dark:text-white">
                            ₹{q.totalPayable?.toLocaleString("en-IN") || "—"}
                          </span>
                          {(q.amountDue ?? 0) > 0 && q.isPaid && (
                            <span className="text-[10px] text-red-500 font-bold -mt-0.5">
                              {t("dash_balance", `Balance: ₹${(q.amountDue ?? 0).toLocaleString("en-IN")}`, { amount: (q.amountDue ?? 0).toLocaleString("en-IN") })}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>

                    {/* System Status Tracker */}
                    {q.isPaid && q.rawLead && (
                      <div className="border-t border-zinc-100 dark:border-zinc-800/50 mt-4 pt-2 mb-4">
                        <p className="text-[10px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest mb-1">{t("dash_order_progress", "Order Progress")}</p>
                        <SystemStatusWidget lead={q.rawLead} job={null} />
                      </div>
                    )}

                    {/* Right Actions */}
                    <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
                      
                      <div className="flex flex-row items-center gap-2 w-full sm:w-auto">
                        {/* Review / View Quote */}
                        <Link
                          href={`/quote/${q.leadId}/review/${q.quoteId}`}
                          className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-black transition-all whitespace-normal text-center leading-snug"
                        >
                          <FileText className="w-4 h-4 text-zinc-500 shrink-0" />
                          <span>{t("dash_btn_view_quote", "View Quote")}</span>
                        </Link>

                        {/* Download Quote */}
                        <a
                          href={`/api/quote/${q.quoteId}/download`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-black transition-all whitespace-normal text-center leading-snug"
                        >
                          <Download className="w-4 h-4 text-zinc-500 shrink-0" />
                          <span>{t("dash_btn_download_pdf", "Download PDF")}</span>
                        </a>
                      </div>

                      {/* Track Booking */}
                      {q.isPaid && (
                        <Link
                          href={`/track/${q.leadId}`}
                          className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900 text-xs font-black transition-all whitespace-normal text-center leading-snug"
                        >
                          <Truck className="w-4 h-4 shrink-0" />
                          <span>{t("dash_btn_track_status", "Track Status")}</span>
                        </Link>
                      )}

                      {/* Update existing unpaid quote (keeps same timeline as v+1) or Copy as template for another site */}
                      <div className="flex flex-row items-center gap-2 w-full sm:w-auto">
                        {!q.isPaid && (
                          <Link
                            href={`/wizard?mode=update&leadId=${encodeURIComponent(q.leadId)}`}
                            className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 rounded-xl bg-[#0057D9] hover:bg-[#0044AD] text-white text-xs font-bold transition-all whitespace-normal text-center leading-snug"
                          >
                            <Layers className="w-3.5 h-3.5 shrink-0" />
                            <span>{t("dash_btn_update_quote", "Update Quote")}</span>
                          </Link>
                        )}
                        <Link
                          href={`/wizard?mode=copy&fromLeadId=${encodeURIComponent(q.leadId)}`}
                          className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-bold transition-all whitespace-normal text-center leading-snug"
                        >
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                          <span>{t("dash_btn_copy_new_site", "Copy for New Site")}</span>
                        </Link>
                      </div>
                      
                      {/* Pay Balance link removed - users should use PaymentStagesWidget inside accordion */}

                      {/* Download Invoice / Receipt (if paid) */}
                      {q.isPaid && (
                        <a
                          href={`/api/invoice/${q.quoteId}/download`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition-all whitespace-normal text-center leading-snug"
                        >
                          <Download className="w-4 h-4 shrink-0" />
                          <span>{(q.amountDue ?? 0) > 0 ? t("dash_btn_booking_receipt", "Booking Receipt") : t("dash_btn_tax_invoice", "Tax Invoice")}</span>
                        </a>
                      )}
                    </div>

                  </div>
                  {/* Payment Stages Timeline */}
                  {q.rawLead && q.rawQuote && (
                    <div className="mt-6 border-t border-zinc-100 dark:border-zinc-800 pt-6">
                      <PaymentStagesWidget quoteId={q.quoteId} lead={q.rawLead} quote={q.rawQuote} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {visibleBooked < bookedQuotes.length && (
            <div className="p-4 bg-white dark:bg-zinc-900 border-b border-zinc-100 dark:border-zinc-800 text-center">
              <button
                onClick={() => setVisibleBooked(prev => prev + 5)}
                className="inline-flex items-center gap-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 px-6 py-2.5 rounded-xl font-bold text-xs transition-colors"
              >
                {t("dash_load_more_bookings", "Load More Bookings ({count} remaining)", { count: String(bookedQuotes.length - visibleBooked) })}
              </button>
            </div>
          )}
            </div>
          )}

          
          {/* Pending Quotations */}
          {activeTab === 'pending' && (
            <div>
          <div className="bg-zinc-50 dark:bg-zinc-800/20 px-6 py-3 border-y border-zinc-100 dark:border-zinc-800">
             <h3 className="text-sm font-black text-zinc-900 dark:text-white flex items-center gap-2 uppercase tracking-widest">
                <Clock className="w-4 h-4 text-amber-500" /> {t("dash_tab_pending", `Pending Quotations (${unbookedQuotes.length})`, { count: String(unbookedQuotes.length) })}
             </h3>
          </div>
          
          {unbookedQuotes.length === 0 ? (
            <div className="p-5 md:p-12 text-center border-b border-zinc-100 dark:border-zinc-800">
              <div className="w-16 h-16 bg-zinc-100 dark:bg-zinc-800 text-zinc-400 rounded-3xl flex items-center justify-center mx-auto mb-4">
                <FileText className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-white mb-1">
                {t("dash_no_pending_short", "No pending quotations.")}
              </h3>
              <Link
                href="/wizard"
                className="inline-flex items-center gap-2 mt-4 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-bold text-xs shadow-md transition-all whitespace-normal text-center leading-snug"
              >
                {t("dash_get_free_quote", "Get Free Instant Quote")}
                <ChevronRight className="w-4 h-4 shrink-0" />
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-6 p-4 sm:p-6 bg-zinc-50/40 dark:bg-zinc-950/40">
              {unbookedQuotes.slice(0, visibleUnbooked).map((q: any) => (
                <div key={q.quoteId} className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm hover:shadow-md transition-all relative overflow-hidden group">
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-zinc-200 dark:bg-zinc-800 group-hover:bg-amber-500 transition-colors" />
                  <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10 pl-2 sm:pl-0">
                    
                    {/* Left Details */}
                    <div className="space-y-3 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono text-xs font-black bg-zinc-100 dark:bg-zinc-800 px-3 py-1 rounded-lg text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                          {q.quoteId}
                          <button
                            onClick={() => handleCopy(q.quoteId)}
                            title={t("dash_copy_qid", "Copy Quote ID")}
                            aria-label={t("dash_copy_qid", "Copy Quote ID")}
                            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                          >
                            {copiedId === q.quoteId ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </span>

<LeadStatusBadge lead={q.rawLead} quote={q.rawQuote} />

                        {q.propertyType && (
                          <span className="text-xs text-zinc-500 font-bold uppercase tracking-wider">
                            • {q.propertyType}
                          </span>
                        )}
                        {q.cameraCount ? (
                          <span className="text-xs text-zinc-500 font-bold">
                            • {t("dash_cameras_count", `${q.cameraCount} Cameras`, { count: String(q.cameraCount) })}
                          </span>
                        ) : null}
                      </div>

                      {q.siteAddress && (
                        <div className="flex items-start gap-1.5 text-sm text-zinc-700 dark:text-zinc-300 font-medium">
                           <MapPin className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                           <span>{q.siteAddress}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-zinc-400" />
                          {new Date(q.createdAt).toLocaleString(dateLocale, {
                            timeZone: "Asia/Kolkata",
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: true,
                          })} IST
                        </span>
                        <span>•</span>
                        <span className="flex flex-col items-end">
                          <span className="text-base sm:text-lg font-black text-zinc-900 dark:text-white">
                            ₹{q.totalPayable?.toLocaleString("en-IN") || "—"}
                          </span>
                          {(q.amountDue ?? 0) > 0 && q.isPaid && (
                            <span className="text-[10px] text-red-500 font-bold -mt-0.5">
                              {t("dash_balance", `Balance: ₹${(q.amountDue ?? 0).toLocaleString("en-IN")}`, { amount: (q.amountDue ?? 0).toLocaleString("en-IN") })}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Right Actions */}
                    <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
                      
                      <div className="flex flex-row items-center gap-2 w-full sm:w-auto">
                        {/* Review / View Quote */}
                        <Link
                          href={`/quote/${q.leadId}/review/${q.quoteId}`}
                          className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-black transition-all whitespace-normal text-center leading-snug"
                        >
                          <FileText className="w-4 h-4 text-zinc-500 shrink-0" />
                          <span>{t("dash_btn_view_quote", "View Quote")}</span>
                        </Link>

                        {/* Download Quote */}
                        <a
                          href={`/api/quote/${q.quoteId}/download`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-black transition-all whitespace-normal text-center leading-snug"
                        >
                          <Download className="w-4 h-4 text-zinc-500 shrink-0" />
                          <span>{t("dash_btn_download_pdf", "Download PDF")}</span>
                        </a>
                      </div>

                      {/* Track Booking */}
                      {q.isPaid && (
                        <Link
                          href={`/track/${q.leadId}`}
                          className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900 text-xs font-black transition-all whitespace-normal text-center leading-snug"
                        >
                          <Truck className="w-4 h-4 shrink-0" />
                          <span>{t("dash_btn_track_status", "Track Status")}</span>
                        </Link>
                      )}

                      {/* Update existing unpaid quote (keeps same timeline as v+1) or Copy as template for another site */}
                      <div className="flex flex-row items-center gap-2 w-full sm:w-auto">
                        {!q.isPaid && (
                          <Link
                            href={`/wizard?mode=update&leadId=${encodeURIComponent(q.leadId)}`}
                            className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 rounded-xl bg-[#0057D9] hover:bg-[#0044AD] text-white text-xs font-bold transition-all whitespace-normal text-center leading-snug"
                          >
                            <Layers className="w-3.5 h-3.5 shrink-0" />
                            <span>{t("dash_btn_update_quote", "Update Quote")}</span>
                          </Link>
                        )}
                        <Link
                          href={`/wizard?mode=copy&fromLeadId=${encodeURIComponent(q.leadId)}`}
                          className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-bold transition-all whitespace-normal text-center leading-snug"
                        >
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                          <span>{t("dash_btn_copy_new_site", "Copy for New Site")}</span>
                        </Link>
                      </div>
                      
                      {/* Pay Balance link removed - users should use PaymentStagesWidget inside accordion */}

                      {/* Download Invoice / Receipt (if paid) */}
                      {q.isPaid && (
                        <a
                          href={`/api/invoice/${q.quoteId}/download`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition-all whitespace-normal text-center leading-snug"
                        >
                          <Download className="w-4 h-4 shrink-0" />
                          <span>{(q.amountDue ?? 0) > 0 ? t("dash_btn_booking_receipt", "Booking Receipt") : t("dash_btn_tax_invoice", "Tax Invoice")}</span>
                        </a>
                      )}
                    </div>

                  </div>
                  
                  {/* Unbooked Teaser Banner */}
                  <div className="mt-5 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 rounded-xl p-4 sm:p-5 border border-blue-100 dark:border-blue-900/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="bg-gradient-to-r from-indigo-500 to-blue-500 text-white text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full shadow-sm">
                          {t("dash_special_offer", "Special Offer 🎉")}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-zinc-900 dark:text-white">{t("dash_offer_title", "Get 2% Instant Discount on Full Payment, or choose Easy EMIs!")}</h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">{t("dash_offer_desc", "Choose a payment option that suits you.")}</p>
                    </div>
                    <Link
                      href={`/quote/${q.leadId}/review/${q.quoteId}`}
                      className="shrink-0 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-100 px-4 py-2.5 rounded-lg text-xs font-bold transition-all shadow-md flex items-center gap-1.5"
                    >
                      {t("dash_btn_select_plan", "Select Payment Plan")} <ChevronRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
          {visibleUnbooked < unbookedQuotes.length && (
            <div className="p-4 bg-white dark:bg-zinc-900 border-t border-zinc-100 dark:border-zinc-800 text-center">
              <button
                onClick={() => setVisibleUnbooked(prev => prev + 5)}
                className="inline-flex items-center gap-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 px-6 py-2.5 rounded-xl font-bold text-xs transition-colors"
              >
                {t("dash_load_more_quotes", "Load More Quotations ({count} remaining)", { count: String(unbookedQuotes.length - visibleUnbooked) })}
              </button>
            </div>
          )}

            </div>
          )}

          {activeTab === 'invoiced' && (
            <div>
              {/* Invoiced Quotes */}
              <div className="bg-zinc-50 dark:bg-zinc-800/20 px-6 py-3 border-b border-zinc-100 dark:border-zinc-800">
                <h3 className="text-sm font-black text-zinc-900 dark:text-white flex items-center gap-2 uppercase tracking-widest">
                  <Download className="w-4 h-4 text-indigo-500" /> {t("dash_subhead_invoiced", `Fully Invoiced & Completed (${invoicedQuotes.length})`, { count: String(invoicedQuotes.length) })}
                </h3>
              </div>
              
              {invoicedQuotes.length === 0 ? (
                <div className="p-5 md:p-12 text-center border-b border-zinc-100 dark:border-zinc-800">
                  <div className="w-16 h-16 bg-zinc-100 dark:bg-zinc-800 text-zinc-400 rounded-3xl flex items-center justify-center mx-auto mb-4">
                    <FileText className="w-8 h-8" />
                  </div>
                  <h3 className="text-base font-bold text-zinc-900 dark:text-white mb-1">
                    {t("dash_no_invoiced", "No fully invoiced orders yet.")}
                  </h3>
                </div>
              ) : (
                <div className="flex flex-col gap-6 p-4 sm:p-6 bg-zinc-50/40 dark:bg-zinc-950/40">
                  {invoicedQuotes.slice(0, visibleInvoiced).map((q: any) => (
                    <div key={q.quoteId} className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm hover:shadow-md transition-all relative overflow-hidden group">
                      <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-zinc-200 dark:bg-zinc-800 group-hover:bg-indigo-500 transition-colors" />
                      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10 pl-2 sm:pl-0">
                        {/* Left Details */}
                        <div className="space-y-3 flex-1">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="font-mono text-xs font-black bg-zinc-100 dark:bg-zinc-800 px-3 py-1 rounded-lg text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                              {q.quoteId}
                              <button onClick={() => handleCopy(q.quoteId)} title={t("dash_copy_qid", "Copy Quote ID")} aria-label={t("dash_copy_qid", "Copy Quote ID")}>
                                {copiedId === q.quoteId ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-zinc-400 hover:text-zinc-600 dark:text-zinc-500 dark:hover:text-zinc-300" />}
                              </button>
                            </span>
                            <LeadStatusBadge lead={q.rawLead} quote={q.rawQuote} />
                          </div>
                          
                          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400">
                            {q.propertyType && <span className="font-bold uppercase tracking-wider">• {q.propertyType}</span>}
                            {q.cameraCount ? <span className="font-bold">• {t("dash_cameras_count", `${q.cameraCount} Cameras`, { count: String(q.cameraCount) })}</span> : null}
                          </div>

                          {q.siteAddress && (
                            <div className="flex items-start gap-1.5 text-sm text-zinc-700 dark:text-zinc-300 font-medium">
                              <MapPin className="w-4 h-4 text-indigo-500 mt-0.5 shrink-0" />
                              <span>{q.siteAddress}</span>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" />
                              {new Date(q.createdAt).toLocaleString(dateLocale, { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })} IST
                            </span>
                            <span className="flex items-center gap-1 font-bold text-zinc-700 dark:text-zinc-300">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                              ₹{q.totalPayable?.toLocaleString("en-IN") || "—"}
                            </span>
                            {q.discountAmount > 0 && (
                              <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                                {t("dash_saved_2pct", "Saved ₹{amt} (2% Off)", { amt: q.discountAmount.toLocaleString("en-IN") })}
                              </span>
                            )}
                            <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 rounded uppercase">{t("track_fully_paid", "Fully Paid")}</span>
                          </div>
                        </div>

                        {/* Right Actions */}
                        <div className="flex flex-wrap lg:flex-nowrap items-center gap-3 w-full lg:w-auto">
                          <Link href={`/quote/${q.leadId}/review/${q.quoteId}`} className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-black transition-all whitespace-normal text-center leading-snug">
                            <ExternalLink className="w-4 h-4 shrink-0" /> {t("dash_view_details", "View Details")}
                          </Link>
                          <a href={`/api/invoice/${q.quoteId}/download`} target="_blank" rel="noreferrer" className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-900 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-xs font-black transition-all whitespace-normal text-center leading-snug">
                            <Download className="w-4 h-4 shrink-0" /> {t("dash_btn_tax_invoice", "Tax Invoice")}
                          </a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {visibleInvoiced < invoicedQuotes.length && (
                <div className="p-4 bg-white dark:bg-zinc-900 border-t border-zinc-100 dark:border-zinc-800 text-center">
                  <button onClick={() => setVisibleInvoiced(prev => prev + 5)} className="inline-flex items-center gap-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 px-6 py-2.5 rounded-xl font-bold text-xs transition-colors">
                    {t("dash_load_more", `Load More (${invoicedQuotes.length - visibleInvoiced} remaining)`, { count: String(invoicedQuotes.length - visibleInvoiced) })}
                  </button>
                </div>
              )}
            </div>
          )}

        </div>

        {/* VIP Support Banner */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-2xl sm:rounded-3xl p-5 sm:p-8 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 sm:gap-6 shadow-lg">
          <div>
            <h3 className="text-lg sm:text-xl font-black mb-1 sm:mb-2">{t("dash_help_title", "Need help with your CCTV installation?")}</h3>
            <p className="text-blue-100 text-xs sm:text-sm max-w-xl">
              {t("dash_help_desc", "Our engineering coordination desk is available 7 days a week. Call or message us for site survey rescheduling, hardware upgrades, or warranty queries.")}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
            <a
              href={`tel:+${SUPPORT_CALL_NUMBER}`}
              className="flex-1 sm:flex-none text-center bg-white hover:bg-blue-50 text-blue-800 px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl font-black text-xs transition-all shadow"
            >
              {t("dash_help_call", "Call: {phone}", { phone: formatSupportPhoneDisplay() })}
            </a>
            <a
              href={getWhatsAppUniversalUrl(SUPPORT_WHATSAPP_NUMBER, t("dash_wa_prefill", "Hi TEAM CCTV, I need support with my CCTV installation."))}
              target="_blank"
              rel="noreferrer"
              className="flex-1 sm:flex-none text-center bg-emerald-500 hover:bg-emerald-600 text-white px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl font-black text-xs transition-all shadow flex items-center justify-center gap-1.5"
            >
              <MessageSquare className="w-4 h-4" />
              {t("dash_help_whatsapp", "WhatsApp")}
            </a>
          </div>
        </div>

      </div>
      <SupportChatbot />
    </div>
  );
}


