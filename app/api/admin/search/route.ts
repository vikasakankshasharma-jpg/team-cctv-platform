import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireAdmin } from "@/lib/auth-server";
import { extractLeadLocation } from "@/lib/geo/pincode-resolver";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.toLowerCase().trim() || "";

    if (q.length < 2) {
      return NextResponse.json({ success: true, data: { leads: [], franchises: [], products: [] } });
    }

    // Parallel searches for maximum performance
    const [leadsSnap, franchiseSnap] = await Promise.all([
      adminDb.collection("leads")
        .orderBy("customer_name")
        .startAt(q)
        .endAt(q + "\uf8ff")
        .limit(5)
        .get(),
      adminDb.collection("franchise_dealers")
        .orderBy("company_name")
        .startAt(q.toUpperCase()) // Franchises often capitalized
        .endAt(q.toUpperCase() + "\uf8ff")
        .limit(5)
        .get()
    ]);

    // Fallback for case-insensitive mobile or pincode search if q is numeric
    let mobileLeads: any[] = [];
    let pincodeLeads: any[] = [];
    if (/^\d+$/.test(q)) {
      const [mSnap, pSnap] = await Promise.all([
        adminDb.collection("leads")
          .where("mobile_number", ">=", q)
          .where("mobile_number", "<=", q + "\uf8ff")
          .limit(5)
          .get(),
        adminDb.collection("leads")
          .where("address.pincode", ">=", q)
          .where("address.pincode", "<=", q + "\uf8ff")
          .limit(5)
          .get(),
      ]);
      mobileLeads = mSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      pincodeLeads = pSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }

    const leads = [
      ...leadsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })),
      ...mobileLeads,
      ...pincodeLeads,
    ]
      .filter((v, i, a) => a.findIndex(t => t.id === v.id) === i) // Deduplicate
      .map((l) => {
        const loc = extractLeadLocation(l);
        return {
          ...l,
          resolved_city: loc.city || null,
          resolved_pincode: loc.pincode || null,
        };
      });

    const franchises = franchiseSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    return NextResponse.json({
      success: true,
      data: {
        leads,
        franchises,
        products: [] // Future expansion
      }
    });

  } catch (error) {
    console.error("OmniSearch API Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
