"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { safeFormatDate } from "@/lib/date-utils";
import { Timestamp } from "@/components/shared/Timestamp";
import { SmartTimeFilter, type DateFieldOption } from "@/components/shared/SmartTimeFilter";
import {
  PaginationFooter,
  TableViewToolbar,
  useTablePreferences,
  type ColumnOption,
} from "@/components/shared/TableViewControls";
import { matchesTimeRange, type TimeRangeValue } from "@/lib/time-range-filter";
import { calculateInactivityAging } from "@/lib/inactivity-tracker";
import { useTranslation } from "@/hooks/useTranslation";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { MapPin, Search, X, Phone, MessageSquare, FileText, Receipt, ArrowUpRight, GitMerge, ChevronDown, ChevronRight, Users, List } from "lucide-react";
import { MergeLeadModal } from "./MergeLeadModal";
import { matchesLeadSearchQuery, groupLeadsByCustomer, findSuspectedDuplicatePair } from "@/lib/admin/lead-search";
import {
  formatFriendlyLeadStatus,
  getChannelPathMeta,
  getFriendlyBotStateLabel,
  resolveSingleUrgency,
  type ChannelPath,
} from "@/lib/omnichannel/step-map";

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
  updatedAt?: string | null;
  version_count?: number;
  same_phone_count?: number;
  same_phone_total_versions?: number;
  copied_from_lead_id?: string | null;
  site_label?: string | null;
  is_returning_customer?: boolean;
  prior_lead_count?: number;
  technology?: string | null;
  camera_count?: number | null;
  quoteId?: string;
  channel?: string;
  channel_path?: ChannelPath;
  wa_phone?: string | null;
  wa_unread_count?: number;
  wa_bot_state?: string | null;
  wa_window_active?: boolean;
  wa_language?: string | null;
  wa_sync_code?: string | null;
  pin_pending?: boolean;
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
  district?: string | null;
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

const LEAD_DATE_FIELDS: DateFieldOption[] = [
  { id: "created", label: "Created", mode: "leads" },
  { id: "activity", label: "Last Touch", mode: "leads" },
  { id: "survey", label: "Site Survey", mode: "schedule" },
];

const LEAD_COLUMNS: ColumnOption[] = [
  { id: "customer", label: "Customer & Lead", required: true },
  { id: "location", label: "Location & Hub" },
  { id: "signals", label: "Signals & Entity" },
  { id: "value", label: "Value" },
  { id: "status", label: "Stage" },
  { id: "actions", label: "Actions", required: true },
];

export function LeadPipelineTableClient({
  leads,
  currentFilter,
  testLeadsCount,
}: LeadPipelineTableClientProps) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedState, setSelectedState] = useState<string>("all");
  const [selectedDistrict, setSelectedDistrict] = useState<string>("all");
  const [selectedCity, setSelectedCity] = useState<string>("all");
  const [selectedZone, setSelectedZone] = useState<"all" | "local_hub" | "outstation">("all");
  const [selectedChannel, setSelectedChannel] = useState<"all" | "cross" | "web" | "whatsapp" | "needs_reply" | "same_phone">("all");
  const [viewGrouping, setViewGrouping] = useState<"grouped" | "flat">("grouped");
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set());
  const [mergeTargetPhone, setMergeTargetPhone] = useState<string | null>(null);
  const [mergeInitialId, setMergeInitialId] = useState<string>("");
  const [dateField, setDateField] = useState<string>("created");
  const [timeRange, setTimeRange] = useState<TimeRangeValue>({ preset: "all" });
  const [page, setPage] = useState(1);
  const { prefs, updatePrefs, toggleColumn, isColumnVisible } = useTablePreferences(
    "admin-leads-pipeline",
    { pageSize: 20, viewMode: "table", density: "comfortable", hiddenColumns: [] }
  );

  const channelCounts = useMemo(() => {
    let cross = 0;
    let webOnly = 0;
    let waOnly = 0;
    let needsReply = 0;
    let samePhone = 0;
    for (const l of leads) {
      const cp = l.channel_path || (l.channel === "whatsapp" ? "whatsapp" : "web");
      if (cp === "web_to_wa" || cp === "wa_to_web" || cp === "both") cross++;
      else if (cp === "whatsapp") waOnly++;
      else webOnly++;
      if ((l.wa_unread_count || 0) > 0) needsReply++;
      if ((l.same_phone_count || 1) > 1) samePhone++;
    }
    return { cross, webOnly, waOnly, needsReply, samePhone };
  }, [leads]);

  // Cascading Location dropdown options: State -> District -> City (each also works standalone!)
  const stateOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of leads) {
      const s = (l.state || "").trim();
      if (s) counts.set(s, (counts.get(s) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [leads]);

  const districtOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of leads) {
      if (selectedState !== "all" && (l.state || "").trim() !== selectedState) continue;
      const d = (l.district || l.city || "").trim();
      if (d) counts.set(d, (counts.get(d) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [leads, selectedState]);

  const cityOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of leads) {
      if (selectedState !== "all" && (l.state || "").trim() !== selectedState) continue;
      if (selectedDistrict !== "all" && (l.district || l.city || "").trim() !== selectedDistrict) continue;
      const c = (l.city || "").trim();
      if (c) counts.set(c, (counts.get(c) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [leads, selectedState, selectedDistrict]);

  const filteredLeads = useMemo(() => {
    return leads.filter((l) => {
      const cp = l.channel_path || (l.channel === "whatsapp" ? "whatsapp" : "web");
      if (selectedChannel === "cross" && !["web_to_wa", "wa_to_web", "both"].includes(cp)) {
        return false;
      }
      if (selectedChannel === "web" && cp !== "web") {
        return false;
      }
      if (selectedChannel === "whatsapp" && cp !== "whatsapp") {
        return false;
      }
      if (selectedChannel === "needs_reply" && (l.wa_unread_count || 0) <= 0) {
        return false;
      }
      if (selectedChannel === "same_phone" && (l.same_phone_count || 1) <= 1) {
        return false;
      }
      if (selectedState !== "all" && (l.state || "").trim() !== selectedState) {
        return false;
      }
      if (selectedDistrict !== "all" && (l.district || l.city || "").trim() !== selectedDistrict) {
        return false;
      }
      if (selectedCity !== "all" && (l.city || "").trim() !== selectedCity) {
        return false;
      }
      if (selectedZone !== "all" && l.serviceability !== selectedZone) {
        return false;
      }
      if (timeRange.preset !== "all") {
        const dateTarget =
          dateField === "activity"
            ? l.last_contacted_at || l.last_whatsapp_at || l.createdAt
            : dateField === "survey"
              ? l.site_visit_date
              : l.createdAt;
        if (!matchesTimeRange(dateTarget, timeRange)) {
          return false;
        }
      }
      return matchesLeadSearchQuery(l, searchQuery);
    });
  }, [leads, searchQuery, selectedState, selectedDistrict, selectedCity, selectedZone, selectedChannel, timeRange, dateField]);

  const customerGroups = useMemo(() => groupLeadsByCustomer(filteredLeads), [filteredLeads]);

  const toggleGroupExpand = (key: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const totalPages = Math.max(1, Math.ceil((viewGrouping === "grouped" ? customerGroups.length : filteredLeads.length) / prefs.pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedGroups = useMemo(() => {
    const start = (safePage - 1) * prefs.pageSize;
    return customerGroups.slice(start, start + prefs.pageSize);
  }, [customerGroups, safePage, prefs.pageSize]);
  const pagedLeads = useMemo(() => {
    const start = (safePage - 1) * prefs.pageSize;
    return filteredLeads.slice(start, start + prefs.pageSize);
  }, [filteredLeads, safePage, prefs.pageSize]);

  const cellPadY = prefs.density === "compact" ? "py-1.5" : "py-3";

  const hasActiveLocalFilter = Boolean(
    searchQuery.trim() ||
      selectedState !== "all" ||
      selectedDistrict !== "all" ||
      selectedCity !== "all" ||
      selectedZone !== "all" ||
      selectedChannel !== "all" ||
      timeRange.preset !== "all"
  );

  const getStatusBadge = (status: string, isPaid?: boolean) => {
    if (isPaid || status === "WON" || status === "PAID" || status === "BOOKED") {
      return (
        <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold">
          <TranslatedText tKey="adm_leads_tab_won" defaultText="Won / Paid" />
        </Badge>
      );
    }
    switch (status?.toUpperCase()) {
      case "WHATSAPP_IN_PROGRESS":
        return (
          <Badge variant="outline" className="border-emerald-300 dark:border-emerald-800 text-[#0F7B4D] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-[11px] font-semibold whitespace-nowrap">
            WA In Progress
          </Badge>
        );
      case "PARTIAL":
        return (
          <Badge variant="outline" className="border-amber-300 dark:border-amber-800 text-[#B45309] dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 text-[11px] font-semibold whitespace-nowrap">
            Partial Quote
          </Badge>
        );
      case "QUOTED":
      case "GENERATED":
        return (
          <Badge variant="outline" className="border-blue-300 dark:border-blue-800 text-[#0057D9] dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 text-[11px] font-semibold whitespace-nowrap">
            Quoted
          </Badge>
        );
      case "NEW":
        return (
          <Badge variant="secondary" className="text-[11px] font-semibold whitespace-nowrap">
            <TranslatedText tKey="adm_leads_st_new" defaultText="New" />
          </Badge>
        );
      case "CONTACTED":
        return (
          <Badge variant="default" className="bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold whitespace-nowrap">
            <TranslatedText tKey="adm_leads_st_contacted" defaultText="Contacted" />
          </Badge>
        );
      case "SITE_VISIT":
        return (
          <Badge variant="default" className="bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-semibold whitespace-nowrap">
            <TranslatedText tKey="adm_leads_st_survey" defaultText="Site Survey" />
          </Badge>
        );
      case "QUOTATION_SENT":
        return (
          <Badge variant="outline" className="border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 text-[11px] font-semibold whitespace-nowrap">
            <TranslatedText tKey="adm_leads_st_qsent" defaultText="Quote Sent" />
          </Badge>
        );
      case "NEGOTIATION":
        return (
          <Badge variant="outline" className="border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 text-[11px] font-semibold whitespace-nowrap">
            <TranslatedText tKey="adm_leads_st_nego" defaultText="Negotiation" />
          </Badge>
        );
      case "LOST":
        return (
          <Badge variant="destructive" className="text-[11px] font-semibold whitespace-nowrap">
            <TranslatedText tKey="adm_leads_st_lost" defaultText="Lost" />
          </Badge>
        );
      case "ARCHIVED":
        return (
          <Badge variant="outline" className="border-border text-muted-foreground bg-muted text-[11px] font-semibold whitespace-nowrap">
            <TranslatedText tKey="adm_leads_st_arch" defaultText="Archived" />
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-[11px] font-semibold whitespace-nowrap">
            {formatFriendlyLeadStatus(status)}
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
              placeholder={t("adm_leads_search_geo", "Search name, phone, PIN, district, ₹42661, >25k, IP...")}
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

          {stateOptions.length > 0 && (
            <select
              aria-label="Filter by State"
              value={selectedState}
              onChange={(e) => {
                setSelectedState(e.target.value);
                setSelectedDistrict("all");
                setSelectedCity("all");
                setPage(1);
              }}
              className="h-9 px-2.5 rounded-lg border border-border bg-background text-xs font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer max-w-[155px]"
            >
              <option value="all">All States</option>
              {stateOptions.map(([stName, count]) => (
                <option key={stName} value={stName}>
                  {stName} ({count})
                </option>
              ))}
            </select>
          )}

          {districtOptions.length > 0 && (
            <select
              aria-label="Filter by District"
              value={selectedDistrict}
              onChange={(e) => {
                setSelectedDistrict(e.target.value);
                setSelectedCity("all");
                setPage(1);
              }}
              className="h-9 px-2.5 rounded-lg border border-border bg-background text-xs font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer max-w-[160px]"
            >
              <option value="all">All Districts</option>
              {districtOptions.map(([distName, count]) => (
                <option key={distName} value={distName}>
                  {distName} ({count})
                </option>
              ))}
            </select>
          )}

          {cityOptions.length > 0 && (
            <select
              aria-label="Filter by City"
              value={selectedCity}
              onChange={(e) => {
                setSelectedCity(e.target.value);
                setPage(1);
              }}
              className="h-9 px-2.5 rounded-lg border border-border bg-background text-xs font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer max-w-[160px]"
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
            onChange={(e) => {
              setSelectedZone(e.target.value as "all" | "local_hub" | "outstation");
              setPage(1);
            }}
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
                setSelectedState("all");
                setSelectedDistrict("all");
                setSelectedCity("all");
                setSelectedZone("all");
                setSelectedChannel("all");
                setTimeRange({ preset: "all" });
                setPage(1);
              }}
              className="h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              {t("adm_leads_clear_filters", "Reset")}
            </Button>
          )}
        </div>
      </CardHeader>

      <div className="px-6 pb-3 space-y-2.5">
        {/* IST Smart Time Filter + Date-Field Toggle */}
        <SmartTimeFilter
          value={timeRange}
          onChange={(next) => {
            setTimeRange(next);
            setPage(1);
          }}
          dateFields={LEAD_DATE_FIELDS}
          activeDateField={dateField}
          onDateFieldChange={(f) => {
            setDateField(f);
            setPage(1);
          }}
          shownCount={filteredLeads.length}
          totalCount={leads.length}
        />

        {/* Channel Pills + View/Pagination Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
            {(
              [
                { id: "all", label: `All Channels (${leads.length})` },
                { id: "cross", label: `Web + WhatsApp (${channelCounts.cross})` },
                { id: "web", label: `Web Only (${channelCounts.webOnly})` },
                { id: "whatsapp", label: `WhatsApp Only (${channelCounts.waOnly})` },
                { id: "needs_reply", label: `Needs Reply (${channelCounts.needsReply})` },
                { id: "same_phone", label: `Repeat Customers (${channelCounts.samePhone})` },
              ] as const
            ).map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  setSelectedChannel(ch.id);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  selectedChannel === ch.id
                    ? "bg-[#0057D9] border-[#0057D9] text-white"
                    : (ch.id === "needs_reply" && channelCounts.needsReply > 0) ||
                      (ch.id === "same_phone" && channelCounts.samePhone > 0)
                      ? "bg-amber-50 border-amber-300 text-[#B45309] dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300"
                      : "bg-background border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {ch.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => {
                  setViewGrouping("grouped");
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded cursor-pointer transition-colors ${
                  viewGrouping === "grouped"
                    ? "bg-white dark:bg-zinc-900 text-[#0057D9] shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Users className="w-3 h-3" />
                By Customer ({customerGroups.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewGrouping("flat");
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded cursor-pointer transition-colors ${
                  viewGrouping === "flat"
                    ? "bg-white dark:bg-zinc-900 text-[#0057D9] shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <List className="w-3 h-3" />
                All Rows ({filteredLeads.length})
              </button>
            </div>
            <TableViewToolbar
              prefs={prefs}
              onUpdatePrefs={(patch) => {
                updatePrefs(patch);
                if (patch.pageSize) setPage(1);
              }}
              columns={LEAD_COLUMNS}
              onToggleColumn={toggleColumn}
            />
          </div>
        </div>
      </div>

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
                    setSelectedState("all");
                    setSelectedDistrict("all");
                    setSelectedCity("all");
                    setSelectedZone("all");
                    setSelectedChannel("all");
                    setTimeRange({ preset: "all" });
                    setPage(1);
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
            {/* Grouped by Customer View (Default — keeps every exploration visible without forcing Merge!) */}
            {viewGrouping === "grouped" && (
              <div className="space-y-2.5">
                {pagedGroups.map((grp) => {
                  const isMulti = grp.totalQuotes > 1;
                  const isExpanded = !isMulti || expandedGroups.has(grp.groupKey);
                  const latest = grp.latestLead;
                  const best = grp.bestLead;
                  const cleanMobile = grp.phone10;
                  const priceLabel =
                    grp.minTotal > 0 && grp.maxTotal > grp.minTotal
                      ? `₹${Math.round(grp.minTotal).toLocaleString("en-IN")} – ₹${Math.round(grp.maxTotal).toLocaleString("en-IN")}`
                      : grp.maxTotal > 0
                      ? `₹${Math.round(grp.maxTotal).toLocaleString("en-IN")}`
                      : "—";
                  const locText = [latest.city || latest.district, latest.state_abbr || latest.state].filter(Boolean).join(", ");

                  if (!isMulti) {
                    const hasQuote = !!latest.quoteId || (latest.total_payable || 0) > 0;
                    return (
                      <div key={grp.groupKey} className="rounded-xl border border-border bg-background p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-primary/40 transition-colors">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-sm text-foreground">{latest.customer_name}</span>
                            {getStatusBadge(latest.leadStatus, latest.isPaid)}
                            {(latest.version_count || 1) > 1 && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#EFF6FF] dark:bg-blue-950/50 text-[#0057D9] dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                v{latest.version_count}
                              </span>
                            )}
                            {latest.copied_from_lead_id && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                                Copied · #{latest.copied_from_lead_id.slice(0, 6)}
                              </span>
                            )}
                            {(latest.wa_unread_count || 0) > 0 && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-[#B45309] border border-amber-200">
                                • {latest.wa_unread_count} Unread
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
                            <span className="font-mono">{latest.customer_mobile || "—"}</span>
                            {locText && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-primary" />
                                {locText}{latest.pincode ? ` · ${latest.pincode}` : ""}
                              </span>
                            )}
                            {latest.technology && (
                              <span className="font-medium text-foreground/80">
                                {latest.camera_count ? `${latest.camera_count}c ` : ""}{latest.technology}
                              </span>
                            )}
                            <Timestamp value={latest.createdAt} mode="compact" className="font-mono" />
                          </div>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                          <div className="text-right mr-1">
                            <div className="font-bold text-sm tabular-nums text-foreground">{priceLabel}</div>
                            <div className="text-[10px] text-muted-foreground">GST Incl.</div>
                          </div>
                          <Link href={`/admin/leads/${latest.leadId}`}>
                            <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs font-semibold">Details</Button>
                          </Link>
                          {cleanMobile && (
                            <Link
                              href={`/admin/whatsapp?phone=91${cleanMobile}`}
                              className="inline-flex items-center justify-center h-8 w-8 rounded-md text-[#0057D9] bg-[#EFF6FF] border border-blue-200 hover:bg-blue-100"
                              title="Open WhatsApp Chat"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </Link>
                          )}
                          {hasQuote && (
                            <a
                              href={`/api/quote/${latest.quoteId || latest.id}/download`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center justify-center h-8 px-2 rounded-md text-xs font-medium border border-border hover:bg-muted text-foreground"
                            >
                              <FileText className="w-3.5 h-3.5 mr-1" /> Quote
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={grp.groupKey} className="rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-white dark:bg-[#121721] overflow-hidden shadow-xs">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => toggleGroupExpand(grp.groupKey)}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleGroupExpand(grp.groupKey); } }}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#EFF6FF]/60 dark:bg-blue-950/20 hover:bg-[#EFF6FF] dark:hover:bg-blue-950/35 cursor-pointer transition-colors"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="mt-0.5 text-[#0057D9] shrink-0">
                            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </span>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-sm text-[#111827] dark:text-white">{latest.customer_name}</span>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0057D9] text-white">
                                {grp.totalQuotes} Quotes · {grp.totalVersions} Vers
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
                                Best:
                              </span>
                              {getStatusBadge(best.leadStatus, best.isPaid)}
                              {grp.hasUnread && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-[#B45309] border border-amber-200">
                                  • {grp.totalUnread} Unread
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
                              <span className="font-mono">{latest.customer_mobile || "—"}</span>
                              {locText && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-[#0057D9]" />
                                  {locText}{latest.pincode ? ` · ${latest.pincode}` : ""}
                                </span>
                              )}
                              <span>Latest: <Timestamp value={latest.createdAt} mode="compact" className="font-mono" /></span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pl-6 sm:pl-0" onClick={(e) => e.stopPropagation()}>
                          <div className="text-right mr-1">
                            <div className="font-bold text-sm tabular-nums text-[#111827] dark:text-white">{priceLabel}</div>
                            <div className="text-[10px] text-muted-foreground">Price band (GST Incl.)</div>
                          </div>
                          {cleanMobile && (
                            <Link
                              href={`/admin/whatsapp?phone=91${cleanMobile}`}
                              className="inline-flex items-center justify-center h-8 w-8 rounded-md text-[#0057D9] bg-white dark:bg-zinc-900 border border-blue-200 dark:border-blue-800 hover:bg-blue-50"
                              title="Open WhatsApp Chat"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </Link>
                          )}
                        </div>
                      </div>

                      {isExpanded && (() => {
                        const suspectedDup = findSuspectedDuplicatePair(grp.leads);
                        return (
                        <div className="divide-y divide-border/70">
                          {grp.leads.map((lead) => {
                            const hasQuote = !!lead.quoteId || (lead.total_payable || 0) > 0;
                            const qLoc = [lead.city || lead.district, lead.pincode].filter(Boolean).join(" · ");
                            return (
                              <div key={lead.id} className="px-4 py-2.5 pl-9 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-muted/30">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                    <span className="font-mono font-semibold text-foreground">{lead.id.slice(0, 8)}</span>
                                    {getStatusBadge(lead.leadStatus, lead.isPaid)}
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#EFF6FF] dark:bg-blue-950/50 text-[#0057D9] dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                      v{lead.version_count || 1}
                                    </span>
                                    {lead.technology && (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                                        {lead.camera_count ? `${lead.camera_count}c ` : ""}{lead.technology}
                                      </span>
                                    )}
                                    {lead.site_label && (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-[#0F7B4D] border border-emerald-200">
                                        {lead.site_label}
                                      </span>
                                    )}
                                    {lead.copied_from_lead_id && (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-600">
                                        Copied · #{lead.copied_from_lead_id.slice(0, 6)}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-2">
                                    <Timestamp value={lead.createdAt} mode="compact" className="font-mono" />
                                    {qLoc && <span>• {qLoc}</span>}
                                    {lead.area && <span className="truncate max-w-[180px]">• {lead.area}</span>}
                                  </div>
                                </div>
                                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                                  <span className="font-bold text-sm tabular-nums text-foreground mr-1">
                                    ₹{Math.round(lead.total_payable || 0).toLocaleString("en-IN")}
                                  </span>
                                  <Link href={`/admin/leads/${lead.leadId}`}>
                                    <Button variant="outline" size="sm" className="h-7 px-2.5 text-[11px] font-semibold">Details</Button>
                                  </Link>
                                  {hasQuote && (
                                    <a
                                      href={`/api/quote/${lead.quoteId || lead.id}/download`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center justify-center h-7 px-2 rounded-md text-[11px] font-medium border border-border hover:bg-muted text-foreground"
                                    >
                                      <FileText className="w-3 h-3 mr-1" /> Quote
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                          {cleanMobile && (
                            <div className={`px-4 py-2 pl-9 flex flex-wrap items-center justify-between gap-2 text-[11px] ${suspectedDup ? "bg-amber-50/70 dark:bg-amber-950/20" : "bg-muted/20"}`}>
                              {suspectedDup ? (
                                <span className="font-medium text-[#B45309] dark:text-amber-300">
                                  Possible duplicate: {suspectedDup.pincode} · {suspectedDup.cameraCount}c {suspectedDup.technology} (both unpaid)
                                </span>
                              ) : (
                                <span className="text-muted-foreground">
                                  Separate price checks &amp; sites stay independent automatically.
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setMergeTargetPhone(cleanMobile);
                                  setMergeInitialId(suspectedDup ? suspectedDup.aId : best.id);
                                }}
                                className={`inline-flex items-center gap-1 font-medium cursor-pointer transition-colors ${
                                  suspectedDup
                                    ? "px-2 py-1 rounded border border-amber-300 bg-white dark:bg-zinc-900 text-[#B45309] hover:bg-amber-50"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                <GitMerge className="w-3 h-3" />
                                <span>{suspectedDup ? "Combine duplicate deal" : "Combine same deal"}</span>
                              </button>
                            </div>
                          )}
                        </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Mobile & Portrait Tablet Card View (< lg), or Desktop Cards Grid Mode */}
            <div className={viewGrouping === "flat" ? `grid grid-cols-1 md:grid-cols-2 gap-3 ${prefs.viewMode === "cards" ? "lg:grid-cols-3" : "lg:hidden"}` : "hidden"}>
              {pagedLeads.map((lead) => {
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
                          <Timestamp value={lead.createdAt} mode="compact" />
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        {lead.pin_pending && !lead.isPaid ? (
                          lead.total_payable > 0 ? (
                            <>
                              <div className="font-bold text-sm tabular-nums text-muted-foreground">
                                ₹{lead.total_payable.toLocaleString("en-IN")}
                              </div>
                              <div className="text-[10px] font-semibold text-[#B45309] dark:text-amber-300">
                                Locked (No PIN)
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="font-bold text-sm text-muted-foreground">—</div>
                              <div className="text-[10px] font-semibold text-[#B45309] dark:text-amber-300">
                                Awaiting PIN
                              </div>
                            </>
                          )
                        ) : (
                          <>
                            <div className="font-bold text-sm tabular-nums text-foreground">
                              ₹{lead.total_payable.toLocaleString("en-IN")}
                            </div>
                            <div className="text-[10px] text-muted-foreground">GST Incl.</div>
                          </>
                        )}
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
                          <Link
                            href={`/admin/whatsapp?phone=91${cleanMobile}`}
                            className="inline-flex items-center justify-center min-h-[38px] px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-xs font-semibold text-[#0F7B4D] dark:text-emerald-300 shrink-0"
                            aria-label="Open Omnichannel Chat"
                          >
                            <MessageSquare className="w-3.5 h-3.5 mr-1 shrink-0" /> Chat
                          </Link>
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

            {/* Desktop Stitch Table (>= lg when flat mode and table viewMode) */}
            <div className={`${viewGrouping === "flat" && prefs.viewMode === "table" ? "hidden lg:block" : "hidden"} rounded-xl border border-border overflow-x-auto`}>
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <TranslatedText tKey="adm_leads_th_cust_firm" defaultText="Customer & Lead" />
                    </TableHead>
                    {isColumnVisible("location") && (
                      <TableHead className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <TranslatedText tKey="adm_leads_th_location" defaultText="Location & Hub" />
                      </TableHead>
                    )}
                    {isColumnVisible("signals") && (
                      <TableHead className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <TranslatedText tKey="adm_leads_th_type" defaultText="Signals & Entity" />
                      </TableHead>
                    )}
                    {isColumnVisible("value") && (
                      <TableHead className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">
                        <TranslatedText tKey="adm_leads_th_value" defaultText="Value (GST Incl.)" />
                      </TableHead>
                    )}
                    {isColumnVisible("status") && (
                      <TableHead className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <TranslatedText tKey="adm_leads_th_status" defaultText="Stage" />
                      </TableHead>
                    )}
                    <TableHead className="px-3 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <TranslatedText tKey="adm_leads_th_actions" defaultText="Actions" />
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedLeads.map((lead) => {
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
                        <TableCell className={`px-3 ${cellPadY} align-top`}>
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
                              <Timestamp value={lead.createdAt} mode="compact" className="font-mono" />
                              <span className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded border leading-none ${aging.badge_color}`}>
                                {ageNode}
                              </span>
                              {(lead.version_count || 1) > 1 && (
                                <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#EFF6FF] dark:bg-blue-950/50 text-[#0057D9] dark:text-blue-300 border border-blue-200 dark:border-blue-800 leading-none">
                                  v{lead.version_count}
                                </span>
                              )}
                              {(lead.same_phone_count || 1) > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchQuery(cleanMobile || lead.customer_mobile || "");
                                    setViewGrouping("grouped");
                                    setPage(1);
                                  }}
                                  title="View all quotes built by this customer"
                                  className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#EFF6FF] dark:bg-blue-950/50 text-[#0057D9] dark:text-blue-300 border border-blue-200 dark:border-blue-800 leading-none hover:bg-blue-100 cursor-pointer"
                                >
                                  {lead.same_phone_count} Quotes · {lead.same_phone_total_versions || lead.same_phone_count}v
                                </button>
                              )}
                              {lead.copied_from_lead_id && (
                                <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 leading-none">
                                  Copied · #{lead.copied_from_lead_id.slice(0, 6)}
                                </span>
                              )}
                              {lead.is_returning_customer && !lead.copied_from_lead_id && (
                                <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 leading-none">
                                  Returning
                                </span>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className={`px-3 ${cellPadY} align-top`} title={lead.location_label || undefined} hidden={!isColumnVisible("location")}>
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
                          ) : lead.pin_pending ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 border border-amber-200 dark:border-amber-800 whitespace-nowrap">
                              PIN Pending
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>

                        <TableCell className={`px-3 ${cellPadY} align-top`} hidden={!isColumnVisible("signals")}>
                          <div className="flex flex-wrap gap-1 items-start max-w-[190px]">
                            {(() => {
                              const cp = lead.channel_path || (lead.channel === "whatsapp" ? "whatsapp" : "web");
                              const meta = getChannelPathMeta(cp);
                              return (
                                <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${meta.className}`}>
                                  {meta.shortLabel}
                                </span>
                              );
                            })()}
                            {(lead.wa_unread_count || 0) > 0 && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 border border-amber-200 dark:border-amber-800 whitespace-nowrap">
                                • {lead.wa_unread_count} Unread
                              </span>
                            )}
                            {lead.wa_bot_state && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50/70 dark:bg-emerald-950/30 text-[#0F7B4D] dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 whitespace-nowrap">
                                {getFriendlyBotStateLabel(lead.wa_bot_state)}
                              </span>
                            )}
                            {lead.wa_language && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-secondary text-muted-foreground border border-border whitespace-nowrap">
                                {lead.wa_language}
                              </span>
                            )}
                            {lead.wa_sync_code && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-blue-50/60 dark:bg-blue-950/30 text-[#0057D9] dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60 whitespace-nowrap">
                                #{lead.wa_sync_code}
                              </span>
                            )}
                            {isB2B && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 whitespace-nowrap">
                                B2B {lead.gstin ? `(${lead.gstin.slice(0, 2)})` : ""}
                              </span>
                            )}
                            {lead.competitor_quote_received && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 whitespace-nowrap">
                                <TranslatedText tKey="adm_leads_b_pm" defaultText="Price Match" />
                              </span>
                            )}
                            {(() => {
                              // Strictly ONE non-duplicate urgency badge per row
                              const urgency = resolveSingleUrgency(tl, lead.priority);
                              if (!urgency) return null;
                              const cls =
                                urgency.tone === "crimson"
                                  ? "bg-red-50 dark:bg-red-950/40 text-[#B91C1C] dark:text-red-300 border-red-200 dark:border-red-800"
                                  : urgency.tone === "amber"
                                    ? "bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800"
                                    : urgency.tone === "blue"
                                      ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                                      : "bg-secondary text-muted-foreground border-border";
                              return (
                                <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${cls}`}>
                                  {urgency.label}
                                </span>
                              );
                            })()}
                            {lead.partner_id && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 whitespace-nowrap">
                                {lead.partner_id}
                              </span>
                            )}
                            {hasSurvey && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 whitespace-nowrap">
                                Survey {safeFormatDate(lead.site_visit_date, "dd MMM")}
                              </span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className={`px-3 ${cellPadY} align-top text-right whitespace-nowrap`} hidden={!isColumnVisible("value")}>
                          {lead.pin_pending && !lead.isPaid ? (
                            lead.total_payable > 0 ? (
                              <>
                                <div className="font-bold text-sm tabular-nums text-muted-foreground">
                                  ₹{lead.total_payable.toLocaleString("en-IN")}
                                </div>
                                <div className="inline-flex items-center px-1.5 py-0.5 mt-0.5 rounded text-[9px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                  Locked (No PIN)
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="font-bold text-sm text-muted-foreground">—</div>
                                <div className="text-[10px] font-semibold text-[#B45309] dark:text-amber-300">
                                  Awaiting PIN
                                </div>
                              </>
                            )
                          ) : (
                            <>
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
                            </>
                          )}
                        </TableCell>

                        <TableCell className={`px-3 ${cellPadY} align-top`} hidden={!isColumnVisible("status")}>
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

                        <TableCell className={`px-3 ${cellPadY} align-top text-right whitespace-nowrap`}>
                          <div className="flex items-center justify-end gap-1">
                            <Link href={`/admin/leads/${lead.leadId}`}>
                              <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs font-semibold">
                                <TranslatedText tKey="adm_leads_btn_details" defaultText="Details" />
                              </Button>
                            </Link>
                            {cleanMobile && (
                              <Link
                                href={`/admin/whatsapp?phone=91${cleanMobile}`}
                                className="inline-flex items-center justify-center h-8 w-8 rounded-md text-xs font-semibold text-[#0057D9] dark:text-blue-300 bg-[#EFF6FF] dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-950/60 transition-colors"
                                aria-label="Open Omnichannel Inbox Chat"
                                title="Open in Unified Omnichannel Inbox"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </Link>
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

            <PaginationFooter
              page={safePage}
              pageSize={prefs.pageSize}
              totalItems={viewGrouping === "grouped" ? customerGroups.length : filteredLeads.length}
              onPageChange={setPage}
            />
          </div>
        )}
      </CardContent>
      {mergeTargetPhone && (
        <MergeLeadModal
          isOpen={Boolean(mergeTargetPhone)}
          initialLeadId={mergeInitialId}
          candidates={leads.filter(
            (l) => String(l.customer_mobile || "").replace(/\D/g, "").slice(-10) === mergeTargetPhone
          )}
          onClose={() => setMergeTargetPhone(null)}
          onMerged={() => {
            setMergeTargetPhone(null);
            window.location.reload();
          }}
        />
      )}
    </Card>
  );
}
