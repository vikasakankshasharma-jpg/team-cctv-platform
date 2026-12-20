"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { safeFormatDate } from "@/lib/date-utils";
import { calculateInactivityAging } from "@/lib/inactivity-tracker";
import { useTranslation } from "@/hooks/useTranslation";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { MapPin, Search, X, Phone, MessageSquare, FileText, Receipt, ArrowUpRight } from "lucide-react";

export type LeadListRow = {
  id: string;
  leadId?: string;
  customer_name: string;
  customer_mobile: string;
  source: string;
  total_payable: number;
  selectedPlan: string;
  status: string;
  leadStatus: string;
  isPaid?: boolean;
  is_business?: boolean;
  company_name?: string | null;
  gstin?: string | null;
  site_visit_date?: string | null;
  site_visit_slot?: string | null;
  cash_approval_requested?: boolean;
  cash_collection_approved?: boolean;
  cash_requested_amount?: number;
  createdAt: string;
  quoteId?: string;
  channel?: string;
  partner_id?: string | null;
  competitor_quote_received?: boolean;
  timeline?: string | null;
  priority?: string | null;
  last_visited_at?: string | null;
  last_called_at?: string | null;
  last_whatsapp_at?: string | null;
  last_contacted_at?: string | null;
  // Option A Geo / Location metadata
  pincode?: string | null;
  city?: string | null;
  state?: string | null;
  state_abbr?: string | null;
  area?: string | null;
  location_label?: string | null;
  serviceability?: "local_hub" | "outstation" | "none";
};

interface LeadPipelineTableClientProps {
  leads: LeadListRow[];
  currentFilter: string;
  testLeadsCount: number;
}

export function LeadPipelineTableClient({
  leads,
  currentFilter,
  testLeadsCount,
}: LeadPipelineTableClientProps) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCity, setSelectedCity] = useState<string>("all");
  const [selectedZone, setSelectedZone] = useState<"all" | "local_hub" | "outstation">("all");

  // Build unique City options with counts for quick territory filtering
  const cityOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of leads) {
      const c = (l.city || "").trim();
      if (c) {
        counts.set(c, (counts.get(c) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((l) => {
      if (selectedCity !== "all" && (l.city || "").trim() !== selectedCity) {
        return false;
      }
      if (selectedZone !== "all" && l.serviceability !== selectedZone) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        l.id,
        l.quoteId,
        l.customer_name,
        l.company_name,
        l.customer_mobile,
        l.city,
        l.state,
        l.pincode,
        l.area,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [leads, searchQuery, selectedCity, selectedZone]);

  const hasActiveLocalFilter = Boolean(searchQuery.trim() || selectedCity !== "all" || selectedZone !== "all");

  const getStatusBadge = (status: string, isPaid?: boolean) => {
    if (isPaid || status === "WON" || status === "PAID" || status === "BOOKED") {
      return (
        <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold">
          <TranslatedText tKey="adm_leads_tab_won" defaultText="Won / Paid" />
        </Badge>
      );
    }
    switch (status?.toUpperCase()) {
      case "NEW":
        return (
          <Badge variant="secondary" className="text-[11px] font-semibold">
            <TranslatedText tKey="adm_leads_st_new" defaultText="New" />
          </Badge>
        );
      case "CONTACTED":
        return (
          <Badge variant="default" className="bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold">
            <TranslatedText tKey="adm_leads_st_contacted" defaultText="Contacted" />
          </Badge>
        );
      case "SITE_VISIT":
        return (
          <Badge variant="default" className="bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-semibold">
            <TranslatedText tKey="adm_leads_st_survey" defaultText="Site Survey" />
          </Badge>
        );
      case "QUOTATION_SENT":
        return (
          <Badge variant="outline" className="border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 text-[11px] font-semibold">
            <TranslatedText tKey="adm_leads_st_qsent" defaultText="Quote Sent" />
          </Badge>
        );
      case "NEGOTIATION":
        return (
          <Badge variant="outline" className="border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 text-[11px] font-semibold">
            <TranslatedText tKey="adm_leads_st_nego" defaultText="Negotiation" />
          </Badge>
        );
      case "LOST":
        return (
          <Badge variant="destructive" className="text-[11px] font-semibold">
            <TranslatedText tKey="adm_leads_st_lost" defaultText="Lost" />
          </Badge>
        );
      case "ARCHIVED":
        return (
          <Badge variant="outline" className="border-border text-muted-foreground bg-muted text-[11px] font-semibold">
            <TranslatedText tKey="adm_leads_st_arch" defaultText="Archived" />
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-[11px] font-semibold">
            {status || <TranslatedText tKey="adm_leads_st_new" defaultText="New" />}
          </Badge>
        );
    }
  };

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 space-y-0 pb-4">
        <div className="min-w-0">
          <CardTitle className="leading-snug">
            {currentFilter === "genuine" ? (
              <TranslatedText tKey="adm_leads_card_genuine" defaultText="Genuine Client Inquiries" />
            ) : currentFilter === "won" ? (
              <TranslatedText tKey="adm_leads_card_won" defaultText="Won / Paid Deals" />
            ) : currentFilter === "survey" ? (
              <TranslatedText tKey="adm_leads_card_survey" defaultText="Site Survey Bookings" />
            ) : currentFilter === "test" ? (
              <TranslatedText tKey="adm_leads_card_test" defaultText="Test & Synthetic Records" />
            ) : (
              <TranslatedText tKey="adm_leads_card_all" defaultText="All Leads & Inquiries" />
            )}{" "}
            ({hasActiveLocalFilter ? `${filteredLeads.length} / ${leads.length}` : leads.length})
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            {currentFilter === "genuine" && testLeadsCount > 0 ? (
              <TranslatedText
                tKey="adm_leads_sub_filter_test"
                defaultText="Hiding {count} test records. Open Test Records or All Pipeline tab to view them."
                params={{ count: String(testLeadsCount) }}
              />
            ) : currentFilter === "test" ? (
              <TranslatedText tKey="adm_leads_sub_test_only" defaultText="Displaying synthetic and verification test records." />
            ) : (
              <TranslatedText
                tKey="adm_leads_sub_showing"
                defaultText="Showing {count} lead records."
                params={{ count: String(filteredLeads.length) }}
              />
            )}
          </p>
        </div>

        {/* ── Quick Search + City / PIN Code Filter Controls ── */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 sm:flex-initial min-w-[210px]">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("adm_leads_search_geo", "Search name, mobile, city or PIN...")}
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {cityOptions.length > 0 && (
            <select
              aria-label="Filter by City"
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-border bg-background text-xs font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer max-w-[165px]"
            >
              <option value="all">{t("adm_leads_all_cities", "All Cities")}</option>
              {cityOptions.map(([cityName, count]) => (
                <option key={cityName} value={cityName}>
                  {cityName} ({count})
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by Service Area"
            value={selectedZone}
            onChange={(e) => setSelectedZone(e.target.value as "all" | "local_hub" | "outstation")}
            className="h-9 px-2.5 rounded-lg border border-border bg-background text-xs font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
          >
            <option value="all">{t("adm_leads_all_zones", "All Areas")}</option>
            <option value="local_hub">🟢 {t("adm_leads_zone_hub", "Local Hub")}</option>
            <option value="outstation">🟡 {t("adm_leads_zone_out", "Outstation")}</option>
          </select>

          {hasActiveLocalFilter && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchQuery("");
                setSelectedCity("all");
                setSelectedZone("all");
              }}
              className="h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              {t("adm_leads_clear_filters", "Reset")}
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent>
        {filteredLeads.length === 0 ? (
          <div className="text-center py-12 px-4">
            <p className="text-muted-foreground text-sm">
              {hasActiveLocalFilter
                ? t("adm_leads_no_geo_match", "No leads match the selected city, PIN code, or search query.")
                : <TranslatedText tKey="adm_leads_empty_tab" defaultText="No leads found for this filter tab." />}
            </p>
            <div className="mt-4">
              {hasActiveLocalFilter ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCity("all");
                    setSelectedZone("all");
                  }}
                >
                  {t("adm_leads_clear_filters", "Clear City & Search Filters")}
                </Button>
              ) : (
                <Link href="/admin/leads?filter=all">
                  <Button variant="outline" size="sm">
                    <TranslatedText tKey="adm_leads_show_all" defaultText="Show All Pipeline Leads" />
                  </Button>
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Mobile & Portrait Tablet Card View (< lg) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
              {filteredLeads.map((lead) => {
                const hasSurvey = !!lead.site_visit_date;
                const isB2B = lead.is_business || !!lead.gstin || !!lead.company_name;
                const hasLocation = Boolean(lead.city || lead.pincode);
                const lastTouch = lead.last_contacted_at || lead.createdAt;
                const aging = calculateInactivityAging(lastTouch, 10);
                const cleanMobile = lead.customer_mobile ? lead.customer_mobile.replace(/\D/g, "").slice(-10) : "";
                const hasQuote = Boolean(lead.quoteId || lead.status === "GENERATED" || lead.status === "QUOTED" || lead.isPaid);

                return (
                  <div key={lead.id} className="rounded-xl border border-border bg-card p-3.5 space-y-3 shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-sm text-foreground truncate">{lead.customer_name}</span>
                          {isB2B && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                              B2B
                            </span>
                          )}
                        </div>
                        {lead.company_name && lead.company_name !== lead.customer_name && (
                          <p className="text-xs text-muted-foreground truncate mt-0.5">{lead.company_name}</p>
                        )}
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono mt-1">
                          <span className="truncate max-w-[120px]">{lead.id}</span>
                          <span>•</span>
                          <span>{safeFormatDate(lead.createdAt, "dd MMM")}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-sm tabular-nums text-foreground">
                          ₹{lead.total_payable.toLocaleString("en-IN")}
                        </div>
                        <div className="text-[10px] text-muted-foreground">GST Incl.</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {getStatusBadge(lead.leadStatus, lead.isPaid)}
                      <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md border leading-snug ${aging.badge_color}`}>
                        {aging.badge_text}
                      </span>
                      {hasLocation && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-secondary text-foreground border border-border">
                          <MapPin className="w-3 h-3 text-primary shrink-0" />
                          {lead.city || lead.state || "India"}{lead.pincode ? ` (${lead.pincode})` : ""}
                        </span>
                      )}
                      {hasSurvey && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                          Survey: {safeFormatDate(lead.site_visit_date, "dd MMM")}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 border-t border-border">
                      <Link href={`/admin/leads/${lead.leadId}`} className="flex-1 min-w-0">
                        <Button variant="outline" size="sm" className="w-full min-h-[38px] px-2.5 text-xs font-semibold">
                          Details <ArrowUpRight className="w-3.5 h-3.5 ml-1 shrink-0" />
                        </Button>
                      </Link>
                      {cleanMobile && (
                        <>
                          <a
                            href={`tel:+91${cleanMobile}`}
                            className="inline-flex items-center justify-center min-h-[38px] px-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground shrink-0"
                            aria-label="Call Customer"
                          >
                            <Phone className="w-3.5 h-3.5 sm:mr-1 text-primary" />
                            <span className="hidden sm:inline">Call</span>
                          </a>
                          <a
                            href={`https://wa.me/91${cleanMobile}?text=${encodeURIComponent(
                              `Hi ${lead.customer_name},\n\nI am contacting you from TEAM CCTV regarding your quotation inquiry for a security system.\n\nAre you available for a quick discussion?`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center justify-center min-h-[38px] px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-xs font-semibold text-emerald-700 dark:text-emerald-300 shrink-0"
                            aria-label="WhatsApp"
                          >
                            <MessageSquare className="w-3.5 h-3.5 mr-1 shrink-0" /> WA
                          </a>
                        </>
                      )}
                      {hasQuote && (
                        <a
                          href={`/api/quote/${lead.quoteId || lead.id}/download`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center min-h-[38px] px-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground shrink-0"
                        >
                          <FileText className="w-3.5 h-3.5 mr-1 shrink-0" /> PDF
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop 6-Column Stitch Table (>= lg) */}
            <div className="hidden lg:block rounded-xl border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <TranslatedText tKey="adm_leads_th_cust_firm" defaultText="Customer & Lead" />
                    </TableHead>
                    <TableHead className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <TranslatedText tKey="adm_leads_th_location" defaultText="Location & Hub" />
                    </TableHead>
                    <TableHead className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <TranslatedText tKey="adm_leads_th_type" defaultText="Signals & Entity" />
                    </TableHead>
                    <TableHead className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">
                      <TranslatedText tKey="adm_leads_th_value" defaultText="Value (GST Incl.)" />
                    </TableHead>
                    <TableHead className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <TranslatedText tKey="adm_leads_th_status" defaultText="Stage" />
                    </TableHead>
                    <TableHead className="px-3 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <TranslatedText tKey="adm_leads_th_actions" defaultText="Actions" />
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLeads.map((lead) => {
                    const hasSurvey = !!lead.site_visit_date;
                    const isB2B = lead.is_business || !!lead.gstin || !!lead.company_name;
                    const hasLocation = Boolean(lead.city || lead.pincode);
                    const lastTouch = lead.last_contacted_at || lead.createdAt;
                    const aging = calculateInactivityAging(lastTouch, 10);
                    const cleanMobile = lead.customer_mobile ? lead.customer_mobile.replace(/\D/g, "").slice(-10) : "";

                    let ageNode: React.ReactNode = aging.badge_text;
                    if (aging.health === "never" && aging.days_inactive === null) {
                      ageNode = <TranslatedText tKey="adm_leads_age_never" defaultText="Never Contacted" />;
                    } else if (aging.days_inactive === 0) {
                      ageNode = <TranslatedText tKey="adm_leads_age_today" defaultText="Today" />;
                    } else if (aging.days_inactive === 1) {
                      ageNode = <TranslatedText tKey="adm_leads_age_yest" defaultText="Yesterday" />;
                    } else if (aging.health === "overdue" && aging.days_inactive !== null) {
                      ageNode = <TranslatedText tKey="adm_leads_age_overdue" defaultText="{days}d Inactive" params={{ days: String(aging.days_inactive) }} />;
                    } else if (aging.health === "due" && aging.days_inactive !== null) {
                      ageNode = <TranslatedText tKey="adm_leads_age_due" defaultText="Due ({days}d)" params={{ days: String(aging.days_inactive) }} />;
                    } else if (aging.days_inactive !== null) {
                      ageNode = <TranslatedText tKey="adm_leads_age_days_ago" defaultText="{days}d ago" params={{ days: String(aging.days_inactive) }} />;
                    }

                    const tl = (lead.timeline || "").toLowerCase();
                    const hasQuote = Boolean(lead.quoteId || lead.status === "GENERATED" || lead.status === "QUOTED" || lead.isPaid);

                    return (
                      <TableRow key={lead.id} className="hover:bg-muted/30 transition-colors">
                        <TableCell className="px-3 py-3 align-top">
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <span className="font-semibold text-sm text-foreground leading-snug truncate max-w-[190px]">
                              {lead.customer_name}
                            </span>
                            {lead.company_name && lead.company_name !== lead.customer_name && (
                              <span className="text-xs text-muted-foreground font-medium truncate max-w-[190px]">
                                {lead.company_name}
                              </span>
                            )}
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono tabular-nums mt-0.5">
                              <span>{lead.customer_mobile || "—"}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5 flex-wrap">
                              <span className="font-mono truncate max-w-[95px]" title={lead.id}>{lead.id}</span>
                              <span>•</span>
                              <span>{safeFormatDate(lead.createdAt, "dd MMM yy")}</span>
                              <span className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded border leading-none ${aging.badge_color}`}>
                                {ageNode}
                              </span>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="px-3 py-3 align-top" title={lead.location_label || undefined}>
                          {hasLocation ? (
                            <div className="flex flex-col gap-1 items-start">
                              <div className="flex items-center gap-1 text-xs font-semibold text-foreground leading-snug">
                                <MapPin className="w-3 h-3 text-primary shrink-0" />
                                <span className="truncate max-w-[130px]">
                                  {lead.city || lead.state || "India"}
                                  {lead.state_abbr && lead.city && lead.state_abbr !== lead.city
                                    ? `, ${lead.state_abbr}`
                                    : ""}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1">
                                {lead.pincode && (
                                  <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-muted text-foreground border border-border leading-none">
                                    {lead.pincode}
                                  </span>
                                )}
                                {lead.serviceability === "local_hub" && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800 leading-none">
                                    Hub
                                  </span>
                                )}
                                {lead.serviceability === "outstation" && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800 leading-none">
                                    Outstation
                                  </span>
                                )}
                              </div>
                              {lead.area && (
                                <span className="text-[11px] text-muted-foreground truncate max-w-[135px] leading-tight">
                                  {lead.area}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>

                        <TableCell className="px-3 py-3 align-top">
                          <div className="flex flex-wrap gap-1 items-start max-w-[180px]">
                            {lead.channel === "whatsapp" ? (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                WhatsApp
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-secondary text-muted-foreground border border-border">
                                <TranslatedText tKey="adm_leads_ch_web" defaultText="Web" />
                              </span>
                            )}
                            {isB2B ? (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                B2B {lead.gstin ? `(${lead.gstin.slice(0, 2)})` : ""}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-secondary text-muted-foreground border border-border">
                                <TranslatedText tKey="adm_leads_ent_personal" defaultText="Personal" />
                              </span>
                            )}
                            {lead.competitor_quote_received && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                <TranslatedText tKey="adm_leads_b_pm" defaultText="Price Match" />
                              </span>
                            )}
                            {(tl === "asap" || tl.includes("immediately") || lead.priority === "HOT") && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                                <TranslatedText tKey="adm_leads_tl_asap" defaultText="ASAP" />
                              </span>
                            )}
                            {(tl === "week" || tl.includes("week")) && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800">
                                <TranslatedText tKey="adm_leads_tl_week" defaultText="This Week" />
                              </span>
                            )}
                            {(tl === "month" || tl.includes("month")) && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                <TranslatedText tKey="adm_leads_tl_month" defaultText="This Month" />
                              </span>
                            )}
                            {(tl === "research" || tl.includes("plan")) && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-secondary text-muted-foreground border border-border">
                                <TranslatedText tKey="adm_leads_tl_plan" defaultText="Planning" />
                              </span>
                            )}
                            {lead.partner_id && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                {lead.partner_id}
                              </span>
                            )}
                            {hasSurvey && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                Survey {safeFormatDate(lead.site_visit_date, "dd MMM")}
                              </span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="px-3 py-3 align-top text-right whitespace-nowrap">
                          <div className="font-bold text-sm tabular-nums text-foreground">
                            ₹{lead.total_payable.toLocaleString("en-IN")}
                          </div>
                          {lead.selectedPlan &&
                            !["standard", "value", "pro", "elite", "essential", "premium", "smart plus", "pro elite", "recommended"].includes(
                              lead.selectedPlan.toLowerCase()
                            ) && (
                              <div className="text-[11px] text-muted-foreground truncate max-w-[120px] ml-auto" title={lead.selectedPlan}>
                                {lead.selectedPlan}
                              </div>
                            )}
                          <div className="text-[10px] text-muted-foreground">GST Incl.</div>
                        </TableCell>

                        <TableCell className="px-3 py-3 align-top">
                          <div className="flex flex-col gap-1 items-start">
                            {getStatusBadge(lead.leadStatus, lead.isPaid)}
                            {lead.cash_approval_requested && !lead.cash_collection_approved && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 whitespace-nowrap">
                                Cash Req: ₹{lead.cash_requested_amount?.toLocaleString("en-IN")}
                              </span>
                            )}
                            {lead.cash_collection_approved && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                                Cash Allowed
                              </span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="px-3 py-3 align-top text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <Link href={`/admin/leads/${lead.leadId}`}>
                              <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs font-semibold">
                                <TranslatedText tKey="adm_leads_btn_details" defaultText="Details" />
                              </Button>
                            </Link>
                            {cleanMobile && (
                              <a
                                href={`https://wa.me/91${cleanMobile}?text=${encodeURIComponent(
                                  `Hi ${lead.customer_name},\n\nI am contacting you from TEAM CCTV regarding your quotation inquiry for a security system.\n\nAre you available for a quick discussion?`
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center justify-center h-8 w-8 rounded-md text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 transition-colors"
                                aria-label="WhatsApp"
                                title="WhatsApp Customer"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {hasQuote ? (
                              <a
                                href={`/api/quote/${lead.quoteId || lead.id}/download`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center justify-center h-8 px-2 rounded-md text-xs font-medium border border-border hover:bg-muted text-foreground transition-colors"
                                title="Download Quote PDF"
                              >
                                <FileText className="w-3.5 h-3.5 mr-1" />
                                <TranslatedText tKey="adm_leads_btn_quote" defaultText="Quote" />
                              </a>
                            ) : (
                              <Button
                                disabled
                                variant="outline"
                                size="sm"
                                className="h-8 px-2 text-xs font-medium opacity-45"
                              >
                                <TranslatedText tKey="adm_leads_btn_quote" defaultText="Quote" />
                              </Button>
                            )}
                            {lead.isPaid && (
                              <a
                                href={`/api/invoice/${lead.quoteId || lead.id}/download`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center justify-center h-8 px-2 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                              >
                                <Receipt className="w-3.5 h-3.5 mr-1" />
                                {((lead as any).amount_due ?? 0) > 0 ? (
                                  <TranslatedText tKey="adm_leads_btn_receipt" defaultText="Receipt" />
                                ) : (
                                  <TranslatedText tKey="adm_leads_btn_invoice" defaultText="Invoice" />
                                )}
                              </a>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
