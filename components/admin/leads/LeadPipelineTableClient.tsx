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
import { MapPin, Search, X } from "lucide-react";
import { HorizontalTableSlider } from "@/components/admin/HorizontalTableSlider";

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
        <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700 text-white">
          <TranslatedText tKey="adm_leads_tab_won" defaultText="Won / Paid" />
        </Badge>
      );
    }
    switch (status?.toUpperCase()) {
      case "NEW":
        return (
          <Badge variant="secondary">
            <TranslatedText tKey="adm_leads_st_new" defaultText="New" />
          </Badge>
        );
      case "CONTACTED":
        return (
          <Badge variant="default" className="bg-blue-600 hover:bg-blue-700">
            <TranslatedText tKey="adm_leads_st_contacted" defaultText="Contacted" />
          </Badge>
        );
      case "SITE_VISIT":
        return (
          <Badge variant="default" className="bg-purple-600 hover:bg-purple-700 text-white">
            <TranslatedText tKey="adm_leads_st_survey" defaultText="Site Survey" />
          </Badge>
        );
      case "QUOTATION_SENT":
        return (
          <Badge variant="outline" className="border-blue-400 text-blue-700 bg-blue-50">
            <TranslatedText tKey="adm_leads_st_qsent" defaultText="Quote Sent" />
          </Badge>
        );
      case "NEGOTIATION":
        return (
          <Badge variant="outline" className="border-amber-400 text-amber-700 bg-amber-50">
            <TranslatedText tKey="adm_leads_st_nego" defaultText="Negotiation" />
          </Badge>
        );
      case "LOST":
        return (
          <Badge variant="destructive">
            <TranslatedText tKey="adm_leads_st_lost" defaultText="Lost" />
          </Badge>
        );
      case "ARCHIVED":
        return (
          <Badge variant="outline" className="border-zinc-400 text-zinc-500 bg-zinc-100 dark:bg-zinc-800">
            <TranslatedText tKey="adm_leads_st_arch" defaultText="Archived" />
          </Badge>
        );
      default:
        return (
          <Badge variant="outline">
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
          <HorizontalTableSlider>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead><TranslatedText tKey="adm_leads_th_qid" defaultText="Quote ID" /></TableHead>
                  <TableHead><TranslatedText tKey="adm_leads_th_date" defaultText="Date" /></TableHead>
                  <TableHead><TranslatedText tKey="adm_leads_th_cust_firm" defaultText="Customer / Firm" /></TableHead>
                  <TableHead><TranslatedText tKey="adm_leads_th_location" defaultText="Location" /></TableHead>
                  <TableHead><TranslatedText tKey="adm_leads_th_mobile" defaultText="Mobile" /></TableHead>
                  <TableHead><TranslatedText tKey="adm_leads_th_type" defaultText="Type / Entity" /></TableHead>
                  <TableHead><TranslatedText tKey="adm_leads_th_value" defaultText="Value" /></TableHead>
                  <TableHead><TranslatedText tKey="adm_leads_th_status" defaultText="Status" /></TableHead>
                  <TableHead className="text-right"><TranslatedText tKey="adm_leads_th_actions" defaultText="Actions" /></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLeads.map((lead) => {
                  const hasSurvey = !!lead.site_visit_date;
                  const isB2B = lead.is_business || !!lead.gstin || !!lead.company_name;
                  const hasLocation = Boolean(lead.city || lead.pincode);

                  return (
                    <TableRow key={lead.id} className="hover:bg-muted/30 transition-colors">
                      <TableCell className="font-mono text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        {lead.id}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {safeFormatDate(lead.createdAt, "MMM d, yyyy")}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-sm text-foreground">
                            {lead.customer_name}
                          </span>
                          {(() => {
                            const lastTouch = lead.last_contacted_at || lead.createdAt;
                            const aging = calculateInactivityAging(lastTouch, 10);
                            let ageNode: React.ReactNode = aging.badge_text;
                            if (aging.health === "never" && aging.days_inactive === null) {
                              ageNode = <TranslatedText tKey="adm_leads_age_never" defaultText="⚠️ Never Contacted" />;
                            } else if (aging.days_inactive === 0) {
                              ageNode = <TranslatedText tKey="adm_leads_age_today" defaultText="🟢 Today" />;
                            } else if (aging.days_inactive === 1) {
                              ageNode = <TranslatedText tKey="adm_leads_age_yest" defaultText="🟢 Yesterday" />;
                            } else if (aging.health === "overdue" && aging.days_inactive !== null) {
                              ageNode = <TranslatedText tKey="adm_leads_age_overdue" defaultText="🔴 {days}d Inactive" params={{ days: String(aging.days_inactive) }} />;
                            } else if (aging.health === "due" && aging.days_inactive !== null) {
                              ageNode = <TranslatedText tKey="adm_leads_age_due" defaultText="🟡 Due ({days}d)" params={{ days: String(aging.days_inactive) }} />;
                            } else if (aging.days_inactive !== null) {
                              ageNode = <TranslatedText tKey="adm_leads_age_days_ago" defaultText="🟢 {days}d ago" params={{ days: String(aging.days_inactive) }} />;
                            }
                            return (
                              <span className={`inline-block text-[9px] font-semibold px-2 py-0.5 rounded-md mt-1 border w-fit leading-snug ${aging.badge_color}`}>
                                {ageNode}
                              </span>
                            );
                          })()}
                          {lead.company_name && lead.company_name !== lead.customer_name && (
                            <span className="text-xs text-muted-foreground font-semibold">
                              {lead.company_name}
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {/* ── Option A: Compact Location Column (City, State + PIN Code + Hub Badge) ── */}
                      <TableCell className="min-w-[148px]" title={lead.location_label || undefined}>
                        {hasLocation ? (
                          <div className="flex flex-col gap-1 items-start">
                            <div className="flex items-center gap-1 text-xs font-semibold text-foreground leading-snug">
                              <MapPin className="w-3 h-3 text-primary shrink-0" />
                              <span className="truncate max-w-[140px]">
                                {lead.city || lead.state || "India"}
                                {lead.state_abbr && lead.city && lead.state_abbr !== lead.city
                                  ? `, ${lead.state_abbr}`
                                  : ""}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1">
                              {lead.pincode && (
                                <span className="font-mono text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-muted text-foreground border border-border/80 leading-none">
                                  {lead.pincode}
                                </span>
                              )}
                              {lead.serviceability === "local_hub" && (
                                <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800 leading-none">
                                  ● Hub
                                </span>
                              )}
                              {lead.serviceability === "outstation" && (
                                <span className="inline-flex items-center gap-0.5 text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800 leading-none">
                                  ● Outstation
                                </span>
                              )}
                            </div>

                            {lead.area && (
                              <span className="text-[10px] text-muted-foreground truncate max-w-[145px] leading-tight">
                                {lead.area}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>

                      <TableCell className="text-xs font-medium whitespace-nowrap">
                        {lead.customer_mobile || "—"}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1 items-start">
                          {lead.channel === "whatsapp" ? (
                            <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white text-[9px] font-bold">
                              💬 WhatsApp
                            </Badge>
                          ) : (
                            <span className="text-[10px] text-zinc-400 font-semibold">
                              <TranslatedText tKey="adm_leads_ch_web" defaultText="🌐 Web" />
                            </span>
                          )}
                          {lead.competitor_quote_received && (
                            <Badge className="bg-amber-500 text-white text-[9px] font-black uppercase leading-snug">
                              <TranslatedText tKey="adm_leads_b_pm" defaultText="📸 Price Match" />
                            </Badge>
                          )}
                          {(() => {
                            const tl = (lead.timeline || "").toLowerCase();
                            if (tl === "asap" || tl.includes("immediately") || lead.priority === "HOT") {
                              return (
                                <Badge className="bg-red-500 hover:bg-red-600 text-white text-[9px] font-black uppercase whitespace-normal leading-snug">
                                  <TranslatedText tKey="adm_leads_tl_asap" defaultText="⚡ ASAP (1-2 Days)" />
                                </Badge>
                              );
                            }
                            if (tl === "week" || tl.includes("week")) {
                              return (
                                <Badge className="bg-orange-500 hover:bg-orange-600 text-white text-[9px] font-bold whitespace-normal leading-snug">
                                  <TranslatedText tKey="adm_leads_tl_week" defaultText="📅 Within a Week" />
                                </Badge>
                              );
                            }
                            if (tl === "month" || tl.includes("month")) {
                              return (
                                <Badge className="bg-blue-600 hover:bg-blue-700 text-white text-[9px] font-bold whitespace-normal leading-snug">
                                  <TranslatedText tKey="adm_leads_tl_month" defaultText="🗓️ This Month" />
                                </Badge>
                              );
                            }
                            if (tl === "research" || tl.includes("plan")) {
                              return (
                                <Badge variant="outline" className="border-zinc-300 text-zinc-600 text-[9px] whitespace-normal leading-snug">
                                  <TranslatedText tKey="adm_leads_tl_plan" defaultText="🔍 Planning" />
                                </Badge>
                              );
                            }
                            return null;
                          })()}
                          {lead.partner_id && (
                            <Badge variant="outline" className="border-purple-300 text-purple-700 bg-purple-50 text-[9px] font-bold">
                              🤝 {lead.partner_id}
                            </Badge>
                          )}
                          {isB2B ? (
                            <Badge variant="outline" className="border-blue-300 bg-blue-50 text-blue-800 text-[10px] font-bold">
                              🏢 B2B {lead.gstin ? `(${lead.gstin.slice(0, 2)}...)` : ""}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              <TranslatedText tKey="adm_leads_ent_personal" defaultText="👤 Personal" />
                            </span>
                          )}
                          {hasSurvey && (
                            <Badge variant="outline" className="border-purple-300 bg-purple-50 text-purple-800 text-[10px] font-bold leading-snug">
                              <TranslatedText tKey="adm_leads_survey_tag" defaultText="📅 Survey" />: {safeFormatDate(lead.site_visit_date, "dd MMM")}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="font-bold text-sm whitespace-nowrap">
                        ₹{lead.total_payable.toLocaleString("en-IN")}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1 items-start">
                          {getStatusBadge(lead.leadStatus, lead.isPaid)}
                          {lead.cash_approval_requested && !lead.cash_collection_approved && (
                            <Badge className="bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-bold whitespace-nowrap leading-snug">
                              <TranslatedText tKey="adm_leads_cash_req" defaultText="💵 Cash Req" />: ₹{lead.cash_requested_amount?.toLocaleString("en-IN")}
                            </Badge>
                          )}
                          {lead.cash_collection_approved && (
                            <Badge variant="outline" className="border-emerald-500 text-emerald-700 bg-emerald-50 text-[10px] font-bold whitespace-nowrap leading-snug">
                              <TranslatedText tKey="adm_leads_cash_ok" defaultText="✓ Cash Allowed" />
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link href={`/admin/leads/${lead.leadId}`}>
                            <Button variant="ghost" size="sm" className="h-8 text-xs font-semibold leading-snug">
                              <TranslatedText tKey="adm_leads_btn_details" defaultText="Details" />
                            </Button>
                          </Link>
                          {lead.customer_mobile && (
                            <a
                              href={`https://wa.me/91${lead.customer_mobile.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(
                                `Hi ${lead.customer_name},\n\nI am contacting you from TEAM CCTV regarding your quotation inquiry for a security system.\n\nAre you available for a quick discussion?`
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center justify-center px-2 py-1 rounded-md text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 transition-colors"
                              aria-label="WhatsApp"
                            >
                              💬
                            </a>
                          )}
                          {lead.quoteId || lead.status === "GENERATED" || lead.status === "QUOTED" || lead.isPaid ? (
                            <a
                              href={`/api/quote/${lead.quoteId || lead.id}/download`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center justify-center px-2.5 py-1 rounded-md text-xs font-medium border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap leading-snug"
                            >
                              <TranslatedText tKey="adm_leads_btn_quote" defaultText="Quote" />
                            </a>
                          ) : (
                            <Button
                              disabled
                              variant="outline"
                              size="sm"
                              className="h-8 px-2.5 text-xs font-medium opacity-50 whitespace-nowrap leading-snug"
                            >
                              <TranslatedText tKey="adm_leads_btn_quote" defaultText="Quote" />
                            </Button>
                          )}
                          {lead.isPaid && (
                            <a
                              href={`/api/invoice/${lead.quoteId || lead.id}/download`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center justify-center px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap leading-snug"
                            >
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
          </HorizontalTableSlider>
        )}
      </CardContent>
    </Card>
  );
}
