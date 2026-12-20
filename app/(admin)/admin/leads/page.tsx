import React, { Suspense } from "react";
import Link from "next/link";
import { toIsoStringSafe } from "@/lib/date-utils";
import { extractLeadLocation } from "@/lib/geo/pincode-resolver";
import { Button } from "@/components/ui/button";
import { adminDb } from "@/lib/firebase-admin";
import { requireAdmin } from "@/lib/auth-server";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { LeadPipelineTableClient, type LeadListRow } from "@/components/admin/leads/LeadPipelineTableClient";
import { LeadsHubClient } from "@/components/admin/leads/LeadsHubClient";
import { ChannelHandoffsTab } from "@/components/admin/leads/ChannelHandoffsTab";
import { PageHeader } from "@/components/admin/PageHeader";
import { normalizePhoneNumber } from "@/lib/whatsapp/deduplication";
import { computeChannelPath } from "@/lib/omnichannel/step-map";
import { listChannelHandoffsAndFuzzyFlags } from "@/lib/omnichannel/journey-handoff";
import { AlertTriangle, CheckCircle2, Users } from "lucide-react";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams?: Promise<{ show_test?: string; filter?: string; tab?: string }>;
}) {
  await requireAdmin();
  const params = searchParams ? await searchParams : {};
  const showTest = params.show_test === "true";
  const filterParam = params.filter || "";
  const tabParam = params.tab || "pipeline";

  let isQuotaFallback = false;
  let leadsDocs: any[] = [];
  let quotesDocs: any[] = [];

  // 1. Fetch quotes and leads with strict limit and quota-detection
  try {
    const snap = await adminDb.collection("leads").orderBy("created_at", "desc").limit(50).get();
    leadsDocs = snap.docs;
  } catch (err: any) {
    if (err?.code === 8 || err?.message?.includes("Quota exceeded") || err?.message?.includes("RESOURCE_EXHAUSTED")) {
      isQuotaFallback = true;
    }
    try {
      const snap2 = await adminDb.collection("leads").limit(50).get();
      leadsDocs = snap2.docs;
    } catch (err2: any) {
      if (err2?.code === 8 || err2?.message?.includes("Quota exceeded") || err2?.message?.includes("RESOURCE_EXHAUSTED")) {
        isQuotaFallback = true;
      }
    }
  }

  try {
    const snapQ = await adminDb.collection("quotes").orderBy("created_at", "desc").limit(50).get();
    quotesDocs = snapQ.docs;
  } catch (err: any) {
    if (err?.code === 8 || err?.message?.includes("Quota exceeded") || err?.message?.includes("RESOURCE_EXHAUSTED")) {
      isQuotaFallback = true;
    }
    try {
      const snapQ2 = await adminDb.collection("quotes").limit(50).get();
      quotesDocs = snapQ2.docs;
    } catch (_) {}
  }

  // Fetch WhatsApp sessions & handoff ledger in parallel for exact canonical phone unification
  const waByPhone = new Map<string, Record<string, any>>();
  const waByLeadId = new Map<string, Record<string, any>>();
  const [waSessionsSnap, handoffData] = await Promise.all([
    adminDb.collection("whatsapp_sessions").limit(200).get().catch(() => null),
    listChannelHandoffsAndFuzzyFlags().catch(() => ({
      summary: {
        totalSwitches: 0,
        webToWaCount: 0,
        waToWebCount: 0,
        resumedCount: 0,
        resumeRatePct: 0,
        medianLatencyMs: null,
        fuzzyFlagCount: 0,
        convertedCount: 0,
      },
      transitions: [],
      fuzzyFlags: [],
    })),
  ]);
  waSessionsSnap?.docs.forEach((sDoc: any) => {
    const s = sDoc.data() || {};
    const canonical = normalizePhoneNumber(s.phone_number || sDoc.id);
    if (canonical.length === 12) waByPhone.set(canonical, s);
    if (s.lead_id) waByLeadId.set(String(s.lead_id), s);
  });

  // Fetch active City Hub pincode coverage for live Hub vs Outstation badges
  const activeHubPincodes = new Set<string>();
  try {
    const hubsSnap = await adminDb.collection("hubs").get();
    hubsSnap.docs.forEach((hDoc: any) => {
      const h = hDoc.data();
      if (h?.is_active === false) return;
      const pins = [...(h?.pincodes || []), ...(h?.pincode_coverage || [])];
      pins.forEach((p: unknown) => {
        const clean = String(p || "").replace(/\D/g, "");
        if (clean.length === 6) activeHubPincodes.add(clean);
      });
    });
  } catch (_) {}

  // Index quotes by ID for fast lookup
  const quotesMap = new Map<string, FirebaseFirestore.DocumentData>();
  quotesDocs.forEach((d: any) => quotesMap.set(d.id, d.data()));

  const handledQuoteIds = new Set<string>();

  // Process leads and link their quotes
  let resolvedLeads: LeadListRow[] = [];

  if (leadsDocs.length > 0) {
    resolvedLeads = await Promise.all(leadsDocs.map(async (doc: any) => {
      const data = doc.data();
      const qId = data.last_quote_id || data.latest_quote_id || data.won_quote_id || data.quote_id || data.quoteId || doc.id;
      
      let quoteData: any = qId ? quotesMap.get(qId) : null;
      if (!quoteData) {
        quoteData = quotesMap.get(doc.id);
      }
      if (!quoteData && qId) {
        try {
          const sub = await adminDb.collection("leads").doc(doc.id).collection("quotes").doc(qId).get();
          if (sub.exists) quoteData = sub.data();
        } catch (_) {}
      }

      if (qId) handledQuoteIds.add(qId);
      handledQuoteIds.add(doc.id);

      const isPaid = quoteData?.status === "PAID" || quoteData?.status === "BOOKED" || quoteData?.payment_status === "advance_paid" || !!quoteData?.payment_id || !!data.payment_id || !!data.advance_paid;
      const isSiteVisit = data.status === "site_visit" || quoteData?.status === "site_visit" || !!data.site_visit_date;

      let computedLeadStatus = data.status || quoteData?.status || "NEW";
      if (isPaid) computedLeadStatus = "WON";
      else if (isSiteVisit && computedLeadStatus === "NEW") computedLeadStatus = "SITE_VISIT";
      if (typeof computedLeadStatus === "string") computedLeadStatus = computedLeadStatus.toUpperCase();

      let total_payable = quoteData?.total_payable ?? quoteData?.pricingSnapshot?.total_payable ?? quoteData?.finalPrice ?? data.total_payable ?? 0;
      if (total_payable <= 0) {
        try {
          const { getOrCreateLeadQuote } = await import("@/lib/baseline-quote");
          const synthesized = await getOrCreateLeadQuote(doc.id);
          if (synthesized.quoteData?.total_payable) {
            total_payable = synthesized.quoteData.total_payable;
            quoteData = synthesized.quoteData;
          }
        } catch (_) {}
      }
      const selectedPlan = quoteData?.plan_type || quoteData?.selectedPlan || data.selectedPlan || quoteData?.pricingSnapshot?.selectedPlan || "Standard";
      const customerMobile = data.mobile_number || data.customer_mobile || quoteData?.customer_mobile || quoteData?.billing_details?.phone || "";
      const canonicalPhone = customerMobile ? normalizePhoneNumber(String(customerMobile)) : "";
      const waSession =
        waByLeadId.get(doc.id) ||
        (canonicalPhone.length === 12 ? waByPhone.get(canonicalPhone) : undefined);
      const loc = extractLeadLocation(data, quoteData, activeHubPincodes);
      const originCh = String(data.origin_channel || data.channel || quoteData?.channel || "web");
      const usedChs = Array.isArray(data.channels_used) ? data.channels_used : [];
      const waUnread = Number(waSession?.unread_count || 0);
      const waState = waSession?.state ? String(waSession.state) : null;
      const waLastCustMs = Date.parse(String(waSession?.last_customer_message_iso || ""));
      const waWindowActive =
        !Number.isNaN(waLastCustMs) && Date.now() - waLastCustMs < 24 * 60 * 60 * 1000;
      const channelPath = computeChannelPath({
        originChannel: originCh,
        hasWeb: originCh !== "whatsapp" || usedChs.includes("web") || Boolean(quoteData),
        hasWhatsApp: Boolean(waSession) || originCh === "whatsapp" || usedChs.includes("whatsapp"),
        waUnread,
        twoWayCount: usedChs.length,
      });
      const pinPending =
        !loc.pincode &&
        (waState === "ASK_FAST_PINCODE" || waState === "ASK_PINCODE" || !data.address?.pincode);

      return {
        id: doc.id,
        leadId: doc.id,
        quoteId: qId,
        customer_name: data.customer_name || quoteData?.customer_name || data.billing_details?.contact_name || data.billing_details?.company_name || "Unknown",
        customer_mobile: customerMobile,
        source: data.source || quoteData?.source || "wizard",
        total_payable,
        selectedPlan,
        status: quoteData?.status || data.status || (isPaid ? "PAID" : "GENERATED"),
        leadStatus: computedLeadStatus,
        isPaid,
        is_business: !!(data.is_b2b || data.billing_details?.is_business || quoteData?.billing_details?.is_business),
        company_name: data.company_name || data.billing_details?.company_name || quoteData?.billing_details?.company_name || null,
        gstin: data.gst_number || data.billing_details?.gstin || quoteData?.billing_details?.gstin || null,
        site_visit_date: toIsoStringSafe(data.site_visit_date),
        site_visit_slot: data.site_visit_slot || null,
        cash_approval_requested: Boolean(data.cash_approval_requested || quoteData?.cash_approval_requested),
        cash_collection_approved: Boolean(data.cash_collection_approved || quoteData?.cash_collection_approved),
        cash_requested_amount: data.cash_requested_amount || quoteData?.cash_requested_amount || 0,
        createdAt: toIsoStringSafe(data.created_at || data.createdAt) || new Date().toISOString(),
        channel: data.channel || quoteData?.channel || "web",
        channel_path: channelPath,
        wa_phone: waSession ? canonicalPhone || normalizePhoneNumber(String(waSession.phone_number || "")) : null,
        wa_unread_count: waUnread,
        wa_bot_state: waState,
        wa_window_active: waSession ? waWindowActive : undefined,
        wa_language: waSession?.language ? String(waSession.language).toUpperCase() : null,
        wa_sync_code: data.last_sync_code || waSession?.last_sync_code || null,
        pin_pending: pinPending,
        partner_id: data.partner_id || quoteData?.partner_id || null,
        competitor_quote_received: Boolean(data.competitor_quote_received || quoteData?.competitor_quote_received),
        timeline: data.timeline || data.wizard_answers?.q_timeline || data.wizard_answers?.timeline || quoteData?.timeline || null,
        priority: data.priority || quoteData?.priority || null,
        last_visited_at: data.last_visited_at || null,
        last_called_at: data.last_called_at || null,
        last_whatsapp_at: data.last_whatsapp_at || null,
        last_contacted_at: data.last_contacted_at || data.last_visited_at || data.last_called_at || data.last_whatsapp_at || null,
        pincode: loc.pincode || null,
        city: loc.city || null,
        state: loc.state || null,
        state_abbr: loc.stateAbbr || null,
        area: loc.area || null,
        location_label: loc.fullLabel || null,
        serviceability: loc.serviceability,
      };
    }));
  }

  // Append any standalone quotes (e.g. manual quotes) that were not already linked to a lead
  const standaloneQuotes: LeadListRow[] = [];
  quotesDocs.forEach((qDoc: any) => {
    if (handledQuoteIds.has(qDoc.id)) return;
    const qData = qDoc.data();
    if (qData.lead_id && leadsDocs.some((l: any) => l.id === qData.lead_id)) return;

    const isPaid = qData.status === "PAID" || qData.status === "BOOKED" || !!qData.payment_id || !!qData.advance_paid;
    let computedLeadStatus = qData.leadStatus || qData.status || "NEW";
    if (isPaid) computedLeadStatus = "WON";
    if (typeof computedLeadStatus === "string") computedLeadStatus = computedLeadStatus.toUpperCase();
    const loc = extractLeadLocation(qData, qData, activeHubPincodes);

    standaloneQuotes.push({
      id: qDoc.id,
      leadId: qData.lead_id || qData.leadId || qDoc.id,
      quoteId: qDoc.id,
      customer_name: qData.customer_name || qData.billing_details?.customer_name || qData.billing_details?.contact_name || "Direct Quotation",
      customer_mobile: qData.customer_mobile || qData.billing_details?.phone || "",
      source: qData.source || "manual",
      total_payable: qData.total_payable || qData.pricingSnapshot?.total_payable || 0,
      selectedPlan: qData.selectedPlan || qData.plan_type || "Standard",
      status: qData.status || (isPaid ? "PAID" : "GENERATED"),
      leadStatus: computedLeadStatus,
      isPaid,
      is_business: !!(qData.billing_details?.is_business),
      company_name: qData.billing_details?.company_name || null,
      gstin: qData.billing_details?.gstin || null,
      site_visit_date: toIsoStringSafe(qData.site_visit_date),
      site_visit_slot: qData.site_visit_slot || null,
      timeline: qData.timeline || qData.wizard_answers?.q_timeline || qData.wizard_answers?.timeline || null,
      priority: qData.priority || null,
      createdAt: toIsoStringSafe(qData.created_at || qData.createdAt) || new Date().toISOString(),
      pincode: loc.pincode || null,
      city: loc.city || null,
      state: loc.state || null,
      state_abbr: loc.stateAbbr || null,
      area: loc.area || null,
      location_label: loc.fullLabel || null,
      serviceability: loc.serviceability,
    });
  });

  let leads = [...resolvedLeads, ...standaloneQuotes];

  // If live leads returned empty (e.g. quota exhausted or clean database), load cached leads fallback
  if (leads.length === 0) {
    try {
      const cachePath = path.resolve(process.cwd(), "lib/leads-cache.json");
      if (fs.existsSync(cachePath)) {
        const cached = JSON.parse(fs.readFileSync(cachePath, "utf8"));
        if (Array.isArray(cached) && cached.length > 0) {
          leads = cached.map((item: any) => {
            const loc = extractLeadLocation(item, item, activeHubPincodes);
            return {
              ...item,
              pincode: item.pincode ?? (loc.pincode || null),
              city: item.city ?? (loc.city || null),
              state: item.state ?? (loc.state || null),
              state_abbr: item.state_abbr ?? (loc.stateAbbr || null),
              area: item.area ?? (loc.area || null),
              location_label: item.location_label ?? (loc.fullLabel || null),
              serviceability: item.serviceability ?? loc.serviceability,
            };
          });
          isQuotaFallback = true;
        }
      }
    } catch (_) {}
  }

  leads.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const isTestLead = (l: LeadListRow) => {
    const qId = (l.quoteId || l.id || "").toUpperCase();
    const name = (l.customer_name || "").toLowerCase();
    const phone = (l.customer_mobile || "").trim();
    return (
      qId.startsWith("QT-E2E-") ||
      qId.startsWith("QT-ADMIN-") ||
      qId.startsWith("QT-CRM-") ||
      qId.startsWith("TEST-") ||
      qId.startsWith("LEAD-CRM-") ||
      qId.startsWith("LEAD-TEST-") ||
      qId.includes("CAPSTONE") ||
      name.includes("test user") ||
      name.includes("e2e test") ||
      name.includes("e2e lifecycle") ||
      name.includes("crm test") ||
      name.includes("test wizard") ||
      name.includes("test payment") ||
      name.includes("prospective client") ||
      name.includes("manual walk-in") ||
      name.includes("dummy") ||
      phone === "9999999999" ||
      phone.startsWith("999999999") ||
      phone === "7777777777" ||
      phone === "0000000000" ||
      phone === "1234567890"
    );
  };

  const totalAllLeads = leads.length;
  const testLeads = leads.filter(isTestLead);
  const genuineLeads = leads.filter((l) => !isTestLead(l));
  const wonLeads = leads.filter((l) => l.isPaid || l.leadStatus === "WON");
  const surveyLeads = leads.filter((l) => !!l.site_visit_date || l.leadStatus === "SITE_VISIT");

  // Determine current active filter
  let currentFilter = filterParam;
  if (!currentFilter) {
    if (showTest) currentFilter = "all";
    else if (genuineLeads.length > 0) currentFilter = "genuine";
    else currentFilter = "all";
  }

  let displayLeads = leads;
  if (currentFilter === "genuine") {
    displayLeads = genuineLeads;
  } else if (currentFilter === "won") {
    displayLeads = wonLeads;
  } else if (currentFilter === "survey") {
    displayLeads = surveyLeads;
  } else if (currentFilter === "test") {
    displayLeads = testLeads;
  }
  displayLeads = displayLeads.filter((l) => l.leadStatus !== "ARCHIVED" && l.status !== "ARCHIVED");

  const pipelineNode = (
    <div className="space-y-4">
      {isQuotaFallback && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm leading-snug"><TranslatedText tKey="adm_dash_quota_t" defaultText="Firestore Free Spark Quota Active — Showing Cached Telemetry" /></p>
            <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5 leading-relaxed">
              <TranslatedText tKey="adm_dash_quota_d" defaultText="Google Cloud Firestore daily read quota has reached the 50k reads limit on the Spark Plan. Displaying cached operational metrics so you can navigate the system smoothly." />
            </p>
          </div>
        </div>
      )}

      {/* ── 1-Click Interactive Pipeline Tabs (Mobile Scrollable) ── */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <Link href="/admin/leads?filter=genuine" className="shrink-0">
          <Button 
            variant={currentFilter === "genuine" ? "default" : "outline"} 
            size="sm" 
            className="h-9 px-3.5 text-xs font-semibold whitespace-nowrap leading-snug"
          >
            <TranslatedText tKey="adm_leads_tab_genuine" defaultText="Genuine Clients" /> ({genuineLeads.length})
          </Button>
        </Link>
        <Link href="/admin/leads?filter=all" className="shrink-0">
          <Button 
            variant={currentFilter === "all" ? "default" : "outline"} 
            size="sm" 
            className="h-9 px-3.5 text-xs font-semibold whitespace-nowrap leading-snug"
          >
            <TranslatedText tKey="adm_leads_tab_all" defaultText="All Pipeline" /> ({totalAllLeads})
          </Button>
        </Link>
        <Link href="/admin/leads?filter=won" className="shrink-0">
          <Button 
            variant={currentFilter === "won" ? "default" : "outline"} 
            size="sm" 
            className="h-9 px-3.5 text-xs font-semibold whitespace-nowrap leading-snug"
          >
            <TranslatedText tKey="adm_leads_tab_won" defaultText="Won / Paid" /> ({wonLeads.length})
          </Button>
        </Link>
        <Link href="/admin/leads?filter=survey" className="shrink-0">
          <Button 
            variant={currentFilter === "survey" ? "default" : "outline"} 
            size="sm" 
            className="h-9 px-3.5 text-xs font-semibold whitespace-nowrap leading-snug"
          >
            <TranslatedText tKey="adm_leads_tab_survey" defaultText="Site Surveys" /> ({surveyLeads.length})
          </Button>
        </Link>
        {testLeads.length > 0 && (
          <Link href="/admin/leads?filter=test" className="shrink-0">
            <Button 
              variant={currentFilter === "test" ? "default" : "outline"} 
              size="sm" 
              className="h-9 px-3.5 text-xs font-semibold whitespace-nowrap leading-snug border-dashed"
            >
              <TranslatedText tKey="adm_leads_tab_test" defaultText="Test Records" /> ({testLeads.length})
            </Button>
          </Link>
        )}
      </div>

      <LeadPipelineTableClient
        leads={displayLeads}
        currentFilter={currentFilter}
        testLeadsCount={testLeads.length}
      />
    </div>
  );

  const crossChannelCount = leads.filter((l) =>
    ["web_to_wa", "wa_to_web", "both"].includes(l.channel_path || "")
  ).length;

  const handoffsNode = (
    <ChannelHandoffsTab
      initialSummary={handoffData.summary}
      initialTransitions={handoffData.transitions}
      initialFuzzyFlags={handoffData.fuzzyFlags}
    />
  );

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Users}
        title={<TranslatedText tKey="adm_leads_title" defaultText="Customer Journeys" />}
        description={
          <TranslatedText
            tKey="adm_leads_desc"
            defaultText="Unified Website + WhatsApp quotation journeys synced by canonical mobile number (91XXXXXXXXXX)"
          />
        }
        badge={`${leads.length} Journeys`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {!isQuotaFallback && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#0F7B4D] dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7B4D] shrink-0" />
                {crossChannelCount} Web ↔ WA Synced
              </span>
            )}
            <Link href="/admin/wizard" className="shrink-0">
              <Button size="sm" className="h-9 px-3.5 text-xs font-semibold rounded-lg bg-[#0057D9] hover:bg-[#0044AD] text-white">
                <TranslatedText tKey="adm_leads_new_manual" defaultText="+ Quotation Studio" />
              </Button>
            </Link>
          </div>
        }
      />

      {/* Compact Identity Sync Banner */}
      <div className="rounded-lg border border-[#E2E6ED] dark:border-zinc-800 bg-white dark:bg-[#121721] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-[#475569] dark:text-zinc-300">
          <span className="w-2 h-2 rounded-full bg-[#0057D9] shrink-0" />
          <span>
            Unified by canonical phone <span className="font-mono font-semibold text-[#0F172A] dark:text-white">91XXXXXXXXXX</span> · Website + WhatsApp sessions merged automatically ·{" "}
            <strong className="text-[#0F172A] dark:text-white">{crossChannelCount}</strong> cross-channel journeys
          </span>
        </div>
        <Link
          href="/admin/leads?tab=handoffs"
          className="font-semibold text-[#0057D9] dark:text-blue-400 hover:underline whitespace-nowrap"
        >
          Fuzzy Flags ({handoffData.fuzzyFlags.length}) →
        </Link>
      </div>

      <Suspense fallback={pipelineNode}>
        <LeadsHubClient
          pipelineContent={pipelineNode}
          handoffsContent={handoffsNode}
          leadsCount={leads.length}
          handoffsCount={handoffData.summary.totalSwitches + handoffData.fuzzyFlags.length}
          defaultTab={tabParam}
        />
      </Suspense>
    </div>
  );
}
