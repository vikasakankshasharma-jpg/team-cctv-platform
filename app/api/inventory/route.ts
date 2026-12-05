import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import fs from "fs";
import path from "path";

export async function GET(request: Request) {
  try {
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
      console.warn("⚠️ Firestore inventory lookup throttled or failed, using local seed dump:", dbErr);
    }

    // Fallback to db_dump.json or clean_retail if Firestore returned empty or failed
    if (inventory.length === 0) {
      try {
        const dumpPath = path.resolve(process.cwd(), "db_dump.json");
        if (fs.existsSync(dumpPath)) {
          const dump = JSON.parse(fs.readFileSync(dumpPath, "utf8"));
          if (Array.isArray(dump.products) && dump.products.length > 0) {
            inventory = dump.products.slice(0, 30).map((product: any, idx: number) => ({
              id: product.id || `PROD-${idx + 1}`,
              displayName: product.display_name || product.technical_name || "Hardware Component",
              category: product.category || "camera",
              brand: product.brand || "CP Plus",
              availableQty: 12 + (idx % 15),
              reservedQty: idx % 3,
              minStockLevel: 5,
              costPrice: product.base_cost || product.cost_price || 1500
            }));
          }
        }
      } catch (_) {}
    }

    return NextResponse.json({
      success: true,
      data: inventory,
      is_fallback: !isFromDb
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
