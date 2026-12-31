import fs from "fs";
import path from "path";
import { adminDb } from "@/lib/firebase-admin";
import { toIsoStringSafe } from "@/lib/date-utils";
import { extractLeadLocation } from "@/lib/geo/pincode-resolver";
import { normalizePhoneNumber } from "@/lib/whatsapp/deduplication";
import { computeChannelPath } from "@/lib/omnichannel/step-map";
import { listChannelHandoffsAndFuzzyFlags } from "@/lib/omnichannel/journey-handoff";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";
import { collectMissingParentLeadIds } from "@/lib/admin/lead-quote-join";
import type { LeadListRow } from "@/components/admin/leads/LeadPipelineTableClient";

export interface AdminLeadsSnapshotPayload {
  leads: LeadListRow[];
  handoffData: {
    summary: {
      totalSwitches: number;
      webToWaCount: number;
      waToWebCount: number;
      resumedCount: number;
      resumeRatePct: number;
      medianLatencyMs: number | null;
      fuzzyFlagCount: number;
      convertedCount: number;
    };
    transitions: any[];
    fuzzyFlags: any[];
  };
  crossChannelCount: number;
  industrialLeadsCount?: number;
  activeTotalLeads?: number;
  nextLeadsCursorId?: string | null;
  hasMoreLeads?: boolean;
  isQuotaFallback: boolean;
  serverTime: string;
}

const EMPTY_HANDOFF_DATA: AdminLeadsSnapshotPayload["handoffData"] = {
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
};

/**
 * Optimized server-side loader for Customer Journeys (/admin/leads).
 *
 * Key speed & quota fixes over the previous inline SSR render:
 *  1. Batches missing lead-quote subcollection reads into a single `adminDb.getAll(...)` RPC
 *     instead of up to 50 individual sequential/parallel reads.
 *  2. Removes `getOrCreateLeadQuote()` synthesis/write side-effects from the list view
 *     (quote synthesis runs strictly on lead detail or price-match submission).
 *  3. Runs independent top-level Firestore queries in parallel.
 *  4. Returns a deterministic weak ETag so repeat opens receive HTTP 304 Not Modified.
 */
export async function loadAdminLeadsSnapshot(options?: {
  cursorId?: string | null;
  limit?: number;
}): Promise<{
  payload: AdminLeadsSnapshotPayload;
  etag: string;
}> {
  let isQuotaFallback = false;
  const cursorId = String(options?.cursorId || "").trim() || null;
  const pageLimit = Math.max(10, Math.min(100, Number(options?.limit || 50)));
  const isPaginating = Boolean(cursorId);

  const isQuotaError = (err: any) =>
    err?.code === 8 ||
    Boolean(err?.message?.includes?.("Quota exceeded")) ||
    Boolean(err?.message?.includes?.("RESOURCE_EXHAUSTED"));

  let leadsQuery: FirebaseFirestore.Query = adminDb
    .collection("leads")
    .orderBy("created_at", "desc");
  if (cursorId) {
    const cursorSnap = await adminDb.collection("leads").doc(cursorId).get().catch(() => null);
    if (cursorSnap?.exists) {
      leadsQuery = leadsQuery.startAfter(cursorSnap);
    }
  }

  const [leadsSnap, quotesSnap, waSessionsSnap, hubsSnap, handoffData, indCountSnap, rawLeadsCnt, mergedLeadsCnt, lostLeadsCnt, archivedLeadsCnt] = await Promise.all([
    leadsQuery
      .limit(pageLimit)
      .get()
      .catch(async (err: any) => {
        if (isQuotaError(err)) isQuotaFallback = true;
        if (isPaginating) return { docs: [] as any[] };
        return adminDb
          .collection("leads")
          .limit(pageLimit)
          .get()
          .catch((err2: any) => {
            if (isQuotaError(err2)) isQuotaFallback = true;
            return { docs: [] as any[] };
          });
      }),
    isPaginating
      ? Promise.resolve({ docs: [] as any[] })
      : adminDb
          .collection("quotes")
          .orderBy("created_at", "desc")
          .limit(50)
          .get()
          .catch(async (err: any) => {
            if (isQuotaError(err)) isQuotaFallback = true;
            return adminDb
              .collection("quotes")
              .limit(50)
              .get()
              .catch(() => ({ docs: [] as any[] }));
          }),
    adminDb.collection("whatsapp_sessions").limit(200).get().catch(() => null),
    adminDb.collection("hubs").get().catch(() => null),
    isPaginating ? Promise.resolve(EMPTY_HANDOFF_DATA) : listChannelHandoffsAndFuzzyFlags().catch(() => EMPTY_HANDOFF_DATA),
    isPaginating ? Promise.resolve(null) : adminDb.collection("industrial_leads").count().get().catch(() => null),
    adminDb.collection("leads").count().get().catch(() => null),
    adminDb.collection("leads").where("status", "==", "merged").count().get().catch(() => null),
    adminDb.collection("leads").where("status", "==", "lost").count().get().catch(() => null),
    adminDb.collection("leads").where("status", "==", "archived").count().get().catch(() => null),
  ]);
  const industrialLeadsCount = indCountSnap?.data?.()?.count ?? 0;
  const activeTotalLeads = rawLeadsCnt
    ? Math.max(
        0,
        rawLeadsCnt.data().count -
          (mergedLeadsCnt?.data()?.count || 0) -
          (lostLeadsCnt?.data()?.count || 0) -
          (archivedLeadsCnt?.data()?.count || 0)
      )
    : undefined;

  const leadsDocs: any[] = leadsSnap?.docs || [];
  const nextLeadsCursorId = leadsDocs.length === pageLimit ? String(leadsDocs[leadsDocs.length - 1]?.id || "") || null : null;
  const hasMoreLeads = Boolean(nextLeadsCursorId);
  const quotesDocs: any[] = quotesSnap?.docs || [];

  const waByPhone = new Map<string, Record<string, any>>();
  const waByLeadId = new Map<string, Record<string, any>>();
  waSessionsSnap?.docs.forEach((sDoc: any) => {
    const s = sDoc.data() || {};
    const canonical = normalizePhoneNumber(s.phone_number || sDoc.id);
    if (canonical.length === 12) waByPhone.set(canonical, s);
    if (s.lead_id) waByLeadId.set(String(s.lead_id), s);
  });

  const activeHubPincodes = new Set<string>();
  hubsSnap?.docs.forEach((hDoc: any) => {
    const h = hDoc.data();
    if (h?.is_active === false) return;
    const pins = [...(h?.pincodes || []), ...(h?.pincode_coverage || [])];
    pins.forEach((p: unknown) => {
      const clean = String(p || "").replace(/\D/g, "");
      if (clean.length === 6) activeHubPincodes.add(clean);
    });
  });

  const quotesMap = new Map<string, Record<string, any>>();
  quotesDocs.forEach((d: any) => quotesMap.set(d.id, d.data()));

  // Batch fetch missing subcollection quotes in a single getAll() call (eliminates N+1 waterfall)
  const missingRefs: { leadId: string; ref: FirebaseFirestore.DocumentReference }[] = [];
  for (const doc of leadsDocs) {
    const data = doc.data() || {};
    const qId =
      data.last_quote_id ||
      data.latest_quote_id ||
      data.won_quote_id ||
      data.quote_id ||
      data.quoteId ||
      doc.id;
    const hit = (qId ? quotesMap.get(qId) : null) || quotesMap.get(doc.id);
    if (!hit && qId) {
      missingRefs.push({
        leadId: doc.id,
        ref: adminDb.collection("leads").doc(doc.id).collection("quotes").doc(String(qId)),
      });
    }
  }

  const subQuotesByLeadId = new Map<string, Record<string, any>>();
  if (missingRefs.length > 0 && typeof adminDb.getAll === "function") {
    try {
      const fetchedSnaps = await adminDb.getAll(...missingRefs.map((m) => m.ref));
      fetchedSnaps.forEach((snap: any, idx: number) => {
        if (snap?.exists) {
          subQuotesByLeadId.set(missingRefs[idx].leadId, snap.data());
        }
      });
    } catch {
      // Non-blocking: lead row still renders cleanly using top-level lead data
    }
  }

  const buildResolvedLeadRow = (docId: string, data: Record<string, any>, qId: string, quoteData: any): LeadListRow => {
    const isPaid =
      quoteData?.status === "PAID" ||
      quoteData?.status === "BOOKED" ||
      quoteData?.payment_status === "advance_paid" ||
      !!quoteData?.payment_id ||
      !!data.payment_id ||
      !!data.advance_paid;
    const isSiteVisit =
      data.status === "site_visit" || quoteData?.status === "site_visit" || !!data.site_visit_date;

    let computedLeadStatus = data.status || quoteData?.status || "NEW";
    if (isPaid) computedLeadStatus = "WON";
    else if (isSiteVisit && computedLeadStatus === "NEW") computedLeadStatus = "SITE_VISIT";
    if (typeof computedLeadStatus === "string") {
      computedLeadStatus = computedLeadStatus.toUpperCase();
    }

    const total_payable = Number(
      quoteData?.total_payable ??
        quoteData?.pricingSnapshot?.total_payable ??
        quoteData?.finalPrice ??
        data.total_payable ??
        data.latest_quote_total ??
        data.estimated_value ??
        0
    );

    const selectedPlan =
      quoteData?.plan_type ||
      quoteData?.selectedPlan ||
      data.selectedPlan ||
      quoteData?.pricingSnapshot?.selectedPlan ||
      "Standard";
    const customerMobile =
      data.mobile_number ||
      data.customer_mobile ||
      quoteData?.customer_mobile ||
      quoteData?.billing_details?.phone ||
      "";
    const canonicalPhone = customerMobile ? normalizePhoneNumber(String(customerMobile)) : "";
    const waSession =
      waByLeadId.get(docId) ||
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
      id: docId,
      leadId: docId,
      quoteId: qId,
      customer_name:
        data.customer_name ||
        quoteData?.customer_name ||
        data.billing_details?.contact_name ||
        data.billing_details?.company_name ||
        "Unknown",
      customer_mobile: customerMobile,
      source: data.source || quoteData?.source || "wizard",
      total_payable,
      selectedPlan,
      status: quoteData?.status || data.status || (isPaid ? "PAID" : "GENERATED"),
      leadStatus: computedLeadStatus,
      isPaid,
      is_business: !!(
        data.is_b2b ||
        data.billing_details?.is_business ||
        quoteData?.billing_details?.is_business
      ),
      company_name:
        data.company_name ||
        data.billing_details?.company_name ||
        quoteData?.billing_details?.company_name ||
        null,
      gstin:
        data.gst_number ||
        data.billing_details?.gstin ||
        quoteData?.billing_details?.gstin ||
        null,
      site_visit_date: toIsoStringSafe(data.site_visit_date),
      site_visit_slot: data.site_visit_slot || null,
      cash_approval_requested: Boolean(
        data.cash_approval_requested || quoteData?.cash_approval_requested
      ),
      cash_collection_approved: Boolean(
        data.cash_collection_approved || quoteData?.cash_collection_approved
      ),
      cash_requested_amount: data.cash_requested_amount || quoteData?.cash_requested_amount || 0,
      createdAt: toIsoStringSafe(data.created_at || data.createdAt) || new Date().toISOString(),
      updatedAt: toIsoStringSafe(data.updated_at || data.created_at || data.createdAt) || null,
      version_count: Number(
        quoteData?.version ||
          data.version_count ||
          data.quote_version ||
          (Array.isArray(data.quote_ids) && data.quote_ids.length > 0 ? data.quote_ids.length : 1)
      ),
      copied_from_lead_id: data.copied_from_lead_id || null,
      site_label: data.site_label || null,
      is_returning_customer: Boolean(data.is_returning_customer || Number(data.prior_lead_count || 0) > 0),
      prior_lead_count: Number(data.prior_lead_count || 0),
      channel: data.channel || quoteData?.channel || "web",
      channel_path: channelPath,
      wa_phone: waSession
        ? canonicalPhone || normalizePhoneNumber(String(waSession.phone_number || ""))
        : null,
      wa_unread_count: waUnread,
      wa_bot_state: waState,
      wa_window_active: waSession ? waWindowActive : undefined,
      wa_language: waSession?.language ? String(waSession.language).toUpperCase() : null,
      wa_sync_code: data.last_sync_code || waSession?.last_sync_code || null,
      pin_pending: pinPending,
      partner_id: data.partner_id || quoteData?.partner_id || null,
      competitor_quote_received: Boolean(
        data.competitor_quote_received || quoteData?.competitor_quote_received
      ),
      timeline:
        data.timeline ||
        data.wizard_answers?.q_timeline ||
        data.wizard_answers?.timeline ||
        quoteData?.timeline ||
        null,
      priority: data.priority || quoteData?.priority || null,
      last_visited_at: toIsoStringSafe(data.last_visited_at) || null,
      last_called_at: toIsoStringSafe(data.last_called_at) || null,
      last_whatsapp_at: toIsoStringSafe(data.last_whatsapp_at) || null,
      last_contacted_at:
        toIsoStringSafe(
          data.last_contacted_at ||
            data.last_visited_at ||
            data.last_called_at ||
            data.last_whatsapp_at
        ) || null,
      pincode: loc.pincode || null,
      district: data.detected_district || data.address?.district || data.district || loc.city || null,
      city: loc.city || null,
      state: loc.state || null,
      state_abbr: loc.stateAbbr || null,
      area: loc.area || null,
      location_label: loc.fullLabel || null,
      serviceability: loc.serviceability,
      technology: String(quoteData?.technology || data.technology_choice || "").trim() || null,
      camera_count: Number(data.camera_count || quoteData?.selection?.camera_count || 0) || null,
      is_demo: Boolean(data.is_demo || docId.startsWith("DEMO_")),
      demo_batch: data.demo_batch ? String(data.demo_batch) : null,
    };
  };

  const handledQuoteIds = new Set<string>();
  const resolvedLeads: LeadListRow[] = leadsDocs
    .filter((doc: any) => {
      const d = doc.data() || {};
      return !d.merged_into && String(d.status || "").toLowerCase() !== "merged" && d.is_deleted !== true;
    })
    .map((doc: any) => {
    const data = doc.data() || {};
    const qId =
      data.last_quote_id ||
      data.latest_quote_id ||
      data.won_quote_id ||
      data.quote_id ||
      data.quoteId ||
      doc.id;

    const quoteData: any =
      (qId ? quotesMap.get(qId) : null) ||
      quotesMap.get(doc.id) ||
      subQuotesByLeadId.get(doc.id) ||
      null;

    if (qId) handledQuoteIds.add(String(qId));
    handledQuoteIds.add(doc.id);

    return buildResolvedLeadRow(doc.id, data, qId, quoteData);
  });

  // Hydrate parent leads for newer/revised quotes whose parent lead fell outside the top-50 `leads` query.
  // Prevents revised quotes from appearing as duplicate "standalone" rows with `LOCATION & HUB: —` and `New` status.
  const leadIdSet = new Set(leadsDocs.map((l: any) => l.id));
  const { parentLeadIds, newestQuoteByParentLeadId } = collectMissingParentLeadIds(
    quotesDocs,
    leadIdSet,
    handledQuoteIds
  );
  if (parentLeadIds.length > 0 && typeof adminDb.getAll === "function") {
    try {
      const parentRefs = parentLeadIds.map((id) => adminDb.collection("leads").doc(id));
      const parentSnaps = await adminDb.getAll(...parentRefs);
      parentSnaps.forEach((pSnap: any) => {
        if (!pSnap?.exists) return;
        const pData = pSnap.data() || {};
        const newestQ = newestQuoteByParentLeadId.get(pSnap.id);
        const qId =
          pData.last_quote_id ||
          pData.latest_quote_id ||
          pData.won_quote_id ||
          pData.quote_id ||
          pData.quoteId ||
          newestQ?.id ||
          pSnap.id;
        const quoteData = (qId ? quotesMap.get(String(qId)) : null) || newestQ?.data || null;
        leadIdSet.add(pSnap.id);
        handledQuoteIds.add(pSnap.id);
        if (qId) handledQuoteIds.add(String(qId));
        if (newestQ?.id) handledQuoteIds.add(String(newestQ.id));
        resolvedLeads.push(buildResolvedLeadRow(pSnap.id, pData, String(qId), quoteData));
      });
    } catch {
      // Non-blocking: falls back cleanly to standalone quote row if parent batch lookup fails
    }
  }

  const standaloneQuotes: LeadListRow[] = [];
  quotesDocs.forEach((qDoc: any) => {
    if (handledQuoteIds.has(qDoc.id)) return;
    const qData = qDoc.data() || {};
    const linkedLeadId = String(qData.lead_id || qData.leadId || "").trim();
    if (linkedLeadId && leadIdSet.has(linkedLeadId)) return;

    const isPaid =
      qData.status === "PAID" ||
      qData.status === "BOOKED" ||
      !!qData.payment_id ||
      !!qData.advance_paid;
    let computedLeadStatus = qData.leadStatus || qData.status || "NEW";
    if (isPaid) computedLeadStatus = "WON";
    if (typeof computedLeadStatus === "string") {
      computedLeadStatus = computedLeadStatus.toUpperCase();
    }
    const loc = extractLeadLocation(qData, qData, activeHubPincodes);

    standaloneQuotes.push({
      id: qDoc.id,
      leadId: qData.lead_id || qData.leadId || qDoc.id,
      quoteId: qDoc.id,
      customer_name:
        qData.customer_name ||
        qData.billing_details?.customer_name ||
        qData.billing_details?.contact_name ||
        "Direct Quotation",
      customer_mobile: qData.customer_mobile || qData.billing_details?.phone || "",
      source: qData.source || "manual",
      total_payable: Number(qData.total_payable || qData.pricingSnapshot?.total_payable || 0),
      selectedPlan: qData.selectedPlan || qData.plan_type || "Standard",
      status: qData.status || (isPaid ? "PAID" : "GENERATED"),
      leadStatus: computedLeadStatus,
      isPaid,
      is_business: !!qData.billing_details?.is_business,
      company_name: qData.billing_details?.company_name || null,
      gstin: qData.billing_details?.gstin || null,
      site_visit_date: toIsoStringSafe(qData.site_visit_date),
      site_visit_slot: qData.site_visit_slot || null,
      timeline:
        qData.timeline ||
        qData.wizard_answers?.q_timeline ||
        qData.wizard_answers?.timeline ||
        null,
      priority: qData.priority || null,
      createdAt: toIsoStringSafe(qData.created_at || qData.createdAt) || new Date().toISOString(),
      pincode: loc.pincode || null,
      district: qData.detected_district || qData.district || loc.city || null,
      city: loc.city || null,
      state: loc.state || null,
      state_abbr: loc.stateAbbr || null,
      area: loc.area || null,
      location_label: loc.fullLabel || null,
      serviceability: loc.serviceability,
      technology: String(qData.technology || "").trim() || null,
      camera_count: Number(qData.selection?.camera_count || 0) || null,
      is_demo: Boolean(qData.is_demo || qDoc.id.startsWith("DEMO_")),
      demo_batch: qData.demo_batch ? String(qData.demo_batch) : null,
    });
  });

  let leads = [...resolvedLeads, ...standaloneQuotes];

  // Annotate same-phone repeat counts & total versions across visible active rows (0 extra reads)
  const phoneCounts = new Map<string, number>();
  const phoneVersions = new Map<string, number>();
  for (const row of leads) {
    const p12 = normalizePhoneNumber(String(row.customer_mobile || ""));
    if (p12.length === 12) {
      phoneCounts.set(p12, (phoneCounts.get(p12) || 0) + 1);
      phoneVersions.set(p12, (phoneVersions.get(p12) || 0) + Math.max(1, Number(row.version_count || 1)));
    }
  }
  leads = leads.map((row) => {
    const p12 = normalizePhoneNumber(String(row.customer_mobile || ""));
    return {
      ...row,
      same_phone_count: p12.length === 12 ? (phoneCounts.get(p12) || 1) : 1,
      same_phone_total_versions: p12.length === 12 ? (phoneVersions.get(p12) || 1) : Math.max(1, Number(row.version_count || 1)),
    };
  });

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
    } catch {
      // Ignore fallback file read error
    }
  }

  leads.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const crossChannelCount = leads.filter((l) =>
    ["web_to_wa", "wa_to_web", "both"].includes(l.channel_path || "")
  ).length;

  const cleanHandoff = toPlainJson(handoffData || EMPTY_HANDOFF_DATA);

  const etagFingerprint = {
    isQuotaFallback,
    leads: leads.map((l) => [
      l.id,
      l.leadStatus,
      l.status,
      l.total_payable,
      l.isPaid ? 1 : 0,
      l.wa_unread_count || 0,
      l.wa_bot_state || "",
      l.last_contacted_at || "",
      l.site_visit_date || "",
      l.cash_approval_requested ? 1 : 0,
      l.cash_collection_approved ? 1 : 0,
      l.competitor_quote_received ? 1 : 0,
      l.pincode || "",
      l.location_label || "",
      l.pin_pending ? 1 : 0,
      l.serviceability || "",
      l.version_count || 1,
      l.same_phone_count || 1,
      l.same_phone_total_versions || 1,
      l.district || "",
      l.technology || "",
      l.camera_count || 0,
      l.copied_from_lead_id || "",
      l.is_demo ? 1 : 0,
      l.demo_batch || "",
    ]),
    handoffSummary: cleanHandoff.summary,
    fuzzyLen: cleanHandoff.fuzzyFlags?.length || 0,
    industrialLeadsCount,
    activeTotalLeads,
    hasMoreLeads,
  };

  const payload: AdminLeadsSnapshotPayload = {
    leads,
    handoffData: cleanHandoff,
    crossChannelCount,
    industrialLeadsCount,
    activeTotalLeads,
    nextLeadsCursorId,
    hasMoreLeads,
    isQuotaFallback,
    serverTime: new Date().toISOString(),
  };

  return {
    payload,
    etag: computeSnapshotEtag(etagFingerprint),
  };
}
