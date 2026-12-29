import fs from "fs";
import path from "path";
import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";
import type { Lead, PricingResult } from "@/types";

export interface AdminReportsSnapshotPayload {
  reportEntries: { lead: any; quote: PricingResult | null }[];
  products: any[];
  promoters: { id: string; name: string; business_name?: string }[];
  isQuotaFallback: boolean;
  serverTime: string;
}

/**
 * Optimized loader for /admin/reports.
 *
 * Eliminates:
 *  - 3 sequential top-level Firestore queries (now parallel via Promise.all)
 *  - Up to 30 per-lead subcollection quote queries (now joins top-level `quotes`
 *    + a single `adminDb.getAll(...)` batch for any missing `last_quote_id`).
 */
export async function loadAdminReportsSnapshot(): Promise<{
  payload: AdminReportsSnapshotPayload;
  etag: string;
}> {
  let allLeads: Lead[] = [];
  let allProducts: any[] = [];
  const promoterMap: Record<string, { name: string; business_name?: string }> = {};
  const quotesById = new Map<string, PricingResult>();
  const quotesByLeadId = new Map<string, PricingResult>();
  let isQuotaFallback = false;

  try {
    const [leadsSnap, productsSnap, promotersSnap, quotesSnap] = await Promise.all([
      adminDb.collection("leads").orderBy("created_at", "desc").limit(150).get(),
      adminDb.collection("products").where("is_active", "==", true).limit(500).get(),
      adminDb.collection("promoters").limit(500).get(),
      adminDb
        .collection("quotes")
        .orderBy("created_at", "desc")
        .limit(150)
        .get()
        .catch(() => ({ docs: [] as any[] })),
    ]);

    allLeads = leadsSnap.docs.map((doc) => toPlainJson(serializeDoc<Lead>(doc)));
    allProducts = productsSnap.docs.map((doc) => toPlainJson(serializeDoc<any>(doc)));
    promotersSnap.docs.forEach((doc) => {
      const data = doc.data();
      promoterMap[doc.id] = { name: String(data.name || ""), business_name: data.business_name };
    });
    quotesSnap.docs.forEach((doc: any) => {
      const q = toPlainJson(serializeDoc<PricingResult>(doc));
      quotesById.set(doc.id, q);
      const lId = (q as any).lead_id || (q as any).leadId;
      if (lId && !quotesByLeadId.has(String(lId))) {
        quotesByLeadId.set(String(lId), q);
      }
    });
  } catch (err) {
    console.warn("Failed to load reports snapshot from Firestore, loading fallback cache:", err);
    isQuotaFallback = true;
    try {
      const cachePath = path.resolve(process.cwd(), "lib", "leads-cache.json");
      if (fs.existsSync(cachePath)) {
        allLeads = JSON.parse(fs.readFileSync(cachePath, "utf8"));
      }
    } catch {
      // Ignore fallback file read error
    }
  }

  const topLeads = allLeads.slice(0, 30);

  // Batch fetch missing lead-quote docs via ONE getAll() RPC instead of 30 queries
  const missingRefs: { leadId: string; ref: FirebaseFirestore.DocumentReference }[] = [];
  for (const leadData of topLeads) {
    if (!leadData.id || leadData.status === "new" || leadData.status === "contacted") continue;
    const ld = leadData as any;
    const qId = ld.last_quote_id || ld.latest_quote_id || ld.won_quote_id || ld.quote_id;
    const hit = (qId ? quotesById.get(String(qId)) : null) || quotesByLeadId.get(String(leadData.id));
    if (!hit && qId) {
      missingRefs.push({
        leadId: String(leadData.id),
        ref: adminDb.collection("leads").doc(String(leadData.id)).collection("quotes").doc(String(qId)),
      });
    }
  }

  const subQuotesByLeadId = new Map<string, PricingResult>();
  if (missingRefs.length > 0 && typeof adminDb.getAll === "function") {
    try {
      const snaps = await adminDb.getAll(...missingRefs.map((m) => m.ref));
      snaps.forEach((snap: any, idx: number) => {
        if (snap?.exists) {
          subQuotesByLeadId.set(
            missingRefs[idx].leadId,
            toPlainJson(serializeDoc<PricingResult>(snap))
          );
        }
      });
    } catch {
      // Non-blocking
    }
  }

  const reportEntries = topLeads.map((leadData) => {
    const ld = leadData as any;
    const qId = ld.last_quote_id || ld.latest_quote_id || ld.won_quote_id || ld.quote_id;
    const quoteData =
      (qId ? quotesById.get(String(qId)) : null) ||
      (leadData.id ? quotesByLeadId.get(String(leadData.id)) : null) ||
      (leadData.id ? subQuotesByLeadId.get(String(leadData.id)) : null) ||
      null;
    const promoter = leadData.promoter_id ? promoterMap[leadData.promoter_id] : null;
    return {
      lead: {
        ...leadData,
        promoter_name: promoter?.name || null,
        promoter_business: promoter?.business_name || null,
      },
      quote: quoteData,
    };
  });

  const payload: AdminReportsSnapshotPayload = {
    reportEntries,
    products: allProducts,
    promoters: Object.entries(promoterMap).map(([id, p]) => ({ id, ...p })),
    isQuotaFallback,
    serverTime: new Date().toISOString(),
  };

  const etag = computeSnapshotEtag({
    isQuotaFallback,
    entries: reportEntries.map((r) => [r.lead?.id, r.lead?.status, (r.quote as any)?.total_payable || 0]),
    productCount: allProducts.length,
    promoterCount: payload.promoters.length,
  });

  return { payload, etag };
}
