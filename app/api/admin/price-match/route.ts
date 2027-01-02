import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { verifySession } from "@/lib/auth-server";
import { normalizeStorageUrl } from "@/lib/storage-url";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await verifySession();
  if (!session.isAuthenticated || session.role !== "super_admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const snapshot = await adminDb.collectionGroup("price_match_requests").get();

    // Collect unique parent lead refs & salesperson refs for single batched enrichment (no N+1)
    const leadIdSet = new Set<string>();
    const spIdSet = new Set<string>();

    const rawDocs = snapshot.docs.map((doc) => {
      const data = doc.data() as Record<string, any>;
      const leadId = String(data.lead_id || doc.ref.parent.parent?.id || "").trim();
      if (leadId) leadIdSet.add(leadId);
      const spId = String(data.salesperson_id || "").trim();
      if (spId && !data.uploaded_by_name) spIdSet.add(spId);
      return { doc, data, leadId, spId };
    });

    const leadMap = new Map<string, Record<string, any>>();
    if (leadIdSet.size > 0) {
      const refs = Array.from(leadIdSet).map((id) => adminDb.collection("leads").doc(id));
      const snaps = await adminDb.getAll(...refs).catch(() => []);
      for (const s of snaps) {
        if (s.exists) leadMap.set(s.id, (s.data() || {}) as Record<string, any>);
      }
    }

    const spMap = new Map<string, string>();
    if (spIdSet.size > 0) {
      const spRefs = Array.from(spIdSet).map((id) => adminDb.collection("salespeople").doc(id));
      const spSnaps = await adminDb.getAll(...spRefs).catch(() => []);
      for (const s of spSnaps) {
        if (s.exists) {
          const d = (s.data() || {}) as Record<string, any>;
          const label = String(d.name || d.full_name || "").trim();
          if (label) spMap.set(s.id, label);
        }
      }
    }

    const requests = rawDocs.map(({ doc, data, leadId, spId }) => {
      const lead = leadMap.get(leadId) || {};
      const rawCompPrice = Number(data.competitor_total ?? data.competitor_price ?? 0);
      const competitorTotal = Number.isFinite(rawCompPrice) && rawCompPrice > 0 ? rawCompPrice : null;

      const rawOurPrice = Number(
        data.selected_package_price ?? lead.total_payable ?? lead.quoted_amount ?? 0
      );
      const ourPackagePrice = Number.isFinite(rawOurPrice) && rawOurPrice > 0 ? rawOurPrice : null;

      const customerName = String(
        data.customer_name ||
          lead.customer_name ||
          lead.billing_details?.contact_name ||
          "Customer"
      ).trim();

      const mobileDigits = String(
        data.customer_mobile || lead.mobile_number || lead.customer_mobile || ""
      ).replace(/\D/g, "");
      const customerMobile = mobileDigits.length >= 10 ? mobileDigits.slice(-10) : null;

      const customerPincode =
        String(
          lead.geo_pincode ||
            lead.address?.pincode ||
            lead.wizard_answers?.lead_pincode ||
            lead.wizard_answers?.pincode ||
            ""
        )
          .replace(/\D/g, "")
          .slice(0, 6) || null;

      const customerCity = String(lead.geo_city || lead.address?.city || "").trim() || null;

      const uploadedByRole: "customer" | "salesperson" =
        data.uploaded_by === "customer"
          ? "customer"
          : data.uploaded_by === "salesperson" || Boolean(spId)
          ? "salesperson"
          : "customer";

      const spName = spId ? spMap.get(spId) || "" : "";
      const uploadedByName = String(
        data.uploaded_by_name ||
          spName ||
          (uploadedByRole === "salesperson" ? "Salesperson" : customerName)
      ).trim();

      const competitorName = String(
        data.competitor_name ||
          (typeof data.notes === "string" && data.notes.toLowerCase().includes("local")
            ? "Local Dealer Quote"
            : "Competitor Quotation")
      ).trim();

      const createdAtIso =
        (data.created_at as any)?.toDate?.()?.toISOString() ||
        (typeof data.created_at === "string" ? data.created_at : null);
      const reviewedAtIso =
        (data.reviewed_at as any)?.toDate?.()?.toISOString() ||
        (typeof data.reviewed_at === "string" ? data.reviewed_at : null);

      return {
        id: doc.id,
        ...data,
        lead_id: leadId,
        competitor_name: competitorName,
        competitor_total: competitorTotal,
        our_package_price: ourPackagePrice,
        our_package_title: String(
          data.selected_package_title || lead.selected_package_title || ""
        ).trim() || null,
        customer_name: customerName,
        customer_mobile: customerMobile,
        customer_city: customerCity,
        customer_pincode: customerPincode,
        uploaded_by: uploadedByRole,
        uploaded_by_name: uploadedByName,
        requires_manager_approval: Boolean(data.requires_manager_approval),
        discount_requested: Number(data.discount_requested || 0) || null,
        discount_percent: Number(data.discount_percent || 0) || null,
        is_demo: Boolean(
          data.is_demo ||
            lead.is_demo ||
            doc.id.startsWith("DEMO_") ||
            leadId.startsWith("DEMO_")
        ),
        demo_batch: data.demo_batch || lead.demo_batch || null,
        ...(data.competitor_quote_url
          ? { competitor_quote_url: normalizeStorageUrl(data.competitor_quote_url) }
          : {}),
        created_at: createdAtIso,
        reviewed_at: reviewedAtIso,
      };
    });

    requests.sort((a, b) => {
      const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return dateB - dateA;
    });

    return NextResponse.json({ requests });
  } catch (error: any) {
    console.error("Error fetching admin price match requests:", error);
    return NextResponse.json(
      { error: "Failed to fetch price match requests" },
      { status: 500 }
    );
  }
}
