import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";
import { extractLeadLocation } from "@/lib/geo/pincode-resolver";

export async function GET(req: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(req.url);
    const rawQ = searchParams.get("q")?.trim() || "";
    const q = rawQ.toLowerCase();

    if (q.length < 2) {
      return NextResponse.json({ success: true, data: { leads: [], products: [], franchises: [] } });
    }

    const qUpper = rawQ.toUpperCase();
    const qTitle = rawQ.charAt(0).toUpperCase() + rawQ.slice(1).toLowerCase();

    // Parallel searches across leads (name/mobile/pincode) and active catalog products
    const [leadsLowerSnap, leadsTitleSnap, productsSnap, hubsSnap] = await Promise.all([
      adminDb.collection("leads")
        .orderBy("customer_name")
        .startAt(q)
        .endAt(q + "\uf8ff")
        .limit(5)
        .get()
        .catch(() => ({ docs: [] })),
      adminDb.collection("leads")
        .orderBy("customer_name")
        .startAt(qTitle)
        .endAt(qTitle + "\uf8ff")
        .limit(5)
        .get()
        .catch(() => ({ docs: [] })),
      adminDb.collection("products")
        .where("is_active", "==", true)
        .limit(250)
        .get()
        .catch(() => ({ docs: [] })),
      adminDb.collection("hubs")
        .limit(50)
        .get()
        .catch(() => ({ docs: [] })),
    ]);

    // Numeric mobile / pincode search
    let mobileLeads: any[] = [];
    let pincodeLeads: any[] = [];
    if (/^\d+$/.test(q)) {
      const [mSnap, pSnap] = await Promise.all([
        adminDb.collection("leads")
          .where("mobile_number", ">=", q)
          .where("mobile_number", "<=", q + "\uf8ff")
          .limit(5)
          .get()
          .catch(() => ({ docs: [] })),
        adminDb.collection("leads")
          .where("address.pincode", ">=", q)
          .where("address.pincode", "<=", q + "\uf8ff")
          .limit(5)
          .get()
          .catch(() => ({ docs: [] })),
      ]);
      mobileLeads = mSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      pincodeLeads = pSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }

    const leads = [
      ...leadsLowerSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })),
      ...leadsTitleSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })),
      ...mobileLeads,
      ...pincodeLeads,
    ]
      .filter((v, i, a) => a.findIndex(t => t.id === v.id) === i)
      .slice(0, 8)
      .map((l) => {
        const loc = extractLeadLocation(l);
        return {
          id: l.id,
          customer_name: l.customer_name || "Unnamed Lead",
          mobile_number: l.mobile_number || "",
          property_type: l.property_type || "",
          status: l.status || "",
          resolved_city: loc.city || null,
          resolved_pincode: loc.pincode || null,
        };
      });

    const products = productsSnap.docs
      .map(doc => ({ id: doc.id, ...(doc.data() as any) }))
      .filter(p => !p.is_deleted)
      .filter(p => {
        const hay = [
          p.display_name,
          p.technical_name,
          p.sku,
          p.brand,
          p.category,
          p.vendor_product_id,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(q) || String(p.vendor_product_id || "").toUpperCase().includes(qUpper);
      })
      .slice(0, 6)
      .map(p => ({
        id: p.id,
        display_name: p.display_name || p.technical_name || p.sku || p.id,
        sku: p.sku || p.vendor_product_id || "",
        brand: p.brand || "",
        category: p.category || "",
        unit_price: Number(p.unit_price || 0),
      }));

    const hubs = hubsSnap.docs
      .map(doc => ({ id: doc.id, ...(doc.data() as any) }))
      .filter(h => `${h.name || ""} ${h.city_name || ""} ${h.manager_name || ""}`.toLowerCase().includes(q))
      .slice(0, 4)
      .map(h => ({
        id: h.id,
        name: h.name || h.city_name || h.id,
        city_name: h.city_name || "",
        manager_name: h.manager_name || "",
      }));

    return NextResponse.json({
      success: true,
      data: {
        leads,
        products,
        franchises: hubs,
      }
    });

  } catch (error: any) {
    if (error?.message === "Unauthorized") {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    console.error("OmniSearch API Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
