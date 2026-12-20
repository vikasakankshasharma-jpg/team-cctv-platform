import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";

export async function GET() {
  try {
    await requireAdminApi();

    const snapshot = await adminDb.collection("products").get();

    const matrix = snapshot.docs
      .filter((doc) => doc.data().is_deleted !== true)
      .map((doc) => {
        const p = doc.data();
        const policy = p.warrantyPolicy || {};

        return {
          id: doc.id,
          sku: p.sku || p.vendor_product_id || doc.id,
          name: p.display_name || p.technical_name || p.name || p.sku || doc.id,
          brand: p.brand || "",
          category: p.category || "Uncategorized",
          isSerialized: Boolean(p.isSerialized),
          supplierWarrantyMonths: Number(policy.supplierWarrantyMonths || 0),
          customerWarrantyMonths: Number(policy.customerWarrantyMonths || p.warrantyMonths || 0),
          installationWarrantyDays: Number(policy.installationWarrantyDays || 0),
          customerWarrantyType: policy.customerWarrantyType || "NONE",
          warrantyStartsFrom: policy.warrantyStartsFrom || "INSTALLATION_DATE",
        };
      });

    matrix.sort((a, b) => {
      const catCmp = String(a.category).localeCompare(String(b.category));
      if (catCmp !== 0) return catCmp;
      return String(a.name).localeCompare(String(b.name));
    });

    return NextResponse.json({ success: true, data: matrix });
  } catch (error: any) {
    if (error?.message === "Unauthorized") {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
