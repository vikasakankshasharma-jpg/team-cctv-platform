import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import type { Lead, PricingResult } from "@/types";
import { serializeDoc, toPlainSerializable } from "@/lib/serialization";
import { ReportsClient } from "@/components/admin/ReportsClient";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Analytics & Transactions | Intelligence Hub",
  description: "Deep dive into sales trends, conversion metrics, and transaction ledgers.",
};

export const dynamic = "force-dynamic";

export default async function ReportsAdminPage() {
  await requireAdmin();

  let allLeads: Lead[] = [];
  let allProducts: any[] = [];
  const promoterMap: Record<string, { name: string, business_name?: string }> = {};

  try {
    // 1. Fetch recent Leads with limit to preserve quota
    const leadsSnapshot = await adminDb.collection("leads")
      .orderBy("created_at", "desc")
      .limit(60)
      .get();

    allLeads = leadsSnapshot.docs.map(doc => serializeDoc<Lead>(doc));

    // 2. Fetch active products
    const productsSnapshot = await adminDb.collection("products").where("is_active", "==", true).limit(50).get();
    allProducts = productsSnapshot.docs.map(doc => serializeDoc<any>(doc));

    // 3. Fetch promoters
    const promotersSnapshot = await adminDb.collection("promoters").limit(50).get();
    promotersSnapshot.docs.forEach(doc => {
      const data = doc.data();
      promoterMap[doc.id] = { name: data.name, business_name: data.business_name };
    });
  } catch (err) {
    console.warn("⚠️ Failed to load reports data from Firestore, loading local fallback snapshot:", err);
    try {
      const fs = await import("fs");
      const path = await import("path");
      const cachePath = path.resolve(process.cwd(), "lib", "leads-cache.json");
      if (fs.existsSync(cachePath)) {
        allLeads = JSON.parse(fs.readFileSync(cachePath, "utf8"));
      }
    } catch (_) {}
  }

  // 4. Batch fetch quotes only for top leads
  const fetchPromises = allLeads.slice(0, 30).map(async (leadData) => {
    let quoteData: PricingResult | null = null;
    
    if (leadData.status !== "new" && leadData.status !== "contacted" && leadData.id) {
      try {
        const quotesSnapshot = await adminDb.collection("leads").doc(leadData.id).collection("quotes")
          .orderBy("created_at", "desc")
          .limit(1)
          .get();
        
        if (!quotesSnapshot.empty) {
          quoteData = serializeDoc<PricingResult>(quotesSnapshot.docs[0]);
        }
      } catch (_) {}
    }
    
    return { lead: leadData, quote: quoteData };
  });

  const results = await Promise.all(fetchPromises);

  const reportEntries = results.map(res => {
    const promoter = res.lead.promoter_id ? promoterMap[res.lead.promoter_id] : null;
    return {
      ...res,
      lead: {
        ...res.lead,
        promoter_name: promoter?.name || null,
        promoter_business: promoter?.business_name || null
      } as any
    };
  });

  return (
    <ReportsClient 
      data={reportEntries} 
      products={allProducts as any[]}
      promoters={Object.entries(promoterMap).map(([id, p]) => ({ id, ...p }))}
    />
  );
}
