import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";

export async function GET() {
  try {
    await requireAdminApi();
    let inventory: any[] = [];
    let isFromDb = false;

    try {
      const [prodSnapshot, invSnapshot] = await Promise.all([
        adminDb.collection("products").get(),
        adminDb.collection("inventory").get(),
      ]);

      const invByKey = new Map<string, any>();
      invSnapshot.docs.forEach((doc) => {
        const data = doc.data() || {};
        invByKey.set(doc.id, data);
        if (data.productId) invByKey.set(String(data.productId), data);
        if (data.internal_sku) invByKey.set(String(data.internal_sku), data);
      });

      const activeProducts = prodSnapshot.docs.filter((doc) => doc.data()?.is_deleted !== true);

      if (activeProducts.length > 0) {
        inventory = activeProducts.map((doc) => {
          const product = doc.data() || {};
          const inv =
            invByKey.get(doc.id) ||
            (product.internal_sku ? invByKey.get(String(product.internal_sku)) : undefined) ||
            {};
          const gstRate = product.gst_rate !== undefined ? Number(product.gst_rate) : 18;
          const preGstCost = Number(product.base_cost ?? inv.costPrice ?? 0);
          const gstPaidCost = Number.isFinite(preGstCost) && preGstCost > 0
            ? Math.round(preGstCost * (1 + gstRate / 100))
            : 0;
          const availableQty = Number(inv.availableQty ?? product.stock_quantity ?? 0);
          const reservedQty = Number(inv.reservedQty ?? 0);
          const minStockLevel = Number(inv.minStockLevel ?? 5);

          return {
            id: doc.id,
            displayName: product.display_name || product.technical_name || "Hardware Component",
            category: product.category || inv.category || "accessories",
            brand: product.brand || inv.brand || "Standard",
            availableQty: Number.isFinite(availableQty) ? availableQty : 0,
            reservedQty: Number.isFinite(reservedQty) ? reservedQty : 0,
            minStockLevel: Number.isFinite(minStockLevel) ? minStockLevel : 5,
            costPrice: gstPaidCost,
          };
        });
        inventory.sort((a, b) => a.displayName.localeCompare(b.displayName));
        isFromDb = true;
      }
    } catch (dbErr) {
      console.warn("⚠️ Firestore inventory lookup failed:", dbErr);
    }

    return NextResponse.json({
      success: true,
      data: inventory,
      is_fallback: !isFromDb
    });
  } catch (error: any) {
    if (error?.message === "Unauthorized") {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
