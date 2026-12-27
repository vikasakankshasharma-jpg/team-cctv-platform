import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/products/reactivate-delisted
 * Restores products marked `delisted_deactivated` or `missing_review_pending`
 * back to `is_active: true`, `stock_status: "in_stock"`, `vendor_status: "active"`.
 */
export async function POST(req: NextRequest) {
  const session = await requireRoleApi([
    "super_admin",
    "admin",
    "inventory_admin",
  ]).catch(() => null);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    if (!adminDb) {
      return NextResponse.json({ error: "Database not initialized" }, { status: 500 });
    }

    const body = await req.json().catch(() => ({}));
    const targetIds = Array.isArray(body?.productIds)
      ? new Set<string>(body.productIds.map((id: any) => String(id).trim()).filter(Boolean))
      : null;

    const snap = await adminDb.collection("products").get();
    const toReactivate: { id: string; price_update_source?: string }[] = [];

    snap.forEach((doc) => {
      const d = doc.data() || {};
      if (d.is_deleted === true) return;
      if (d.manually_deactivated === true) return;
      if (targetIds && !targetIds.has(doc.id)) return;
      const isDelistedOrReview =
        d.vendor_status === "delisted_deactivated" ||
        d.vendor_status === "missing_review_pending" ||
        (d.is_active === false && d.price_update_source === "Vendor Missing (0 Stock)");
      if (isDelistedOrReview) {
        toReactivate.push({
          id: doc.id,
          price_update_source: d.price_update_source,
        });
      }
    });

    if (toReactivate.length > 0) {
      const nowIso = new Date().toISOString();
      for (let i = 0; i < toReactivate.length; i += 400) {
        const batch = adminDb.batch();
        for (const item of toReactivate.slice(i, i + 400)) {
          batch.update(adminDb.collection("products").doc(item.id), {
            is_active: true,
            stock_status: "in_stock",
            vendor_status: "active",
            vendor_missing_streak: 0,
            manually_deactivated: false,
            ...(item.price_update_source === "Vendor Missing (0 Stock)" ||
            item.price_update_source === "Vendor Missing Review"
              ? { price_update_source: "Admin Reactivated" }
              : {}),
            updated_at: nowIso,
          });
        }
        await batch.commit();
      }
      revalidateTag("catalog", "max");
      revalidateTag("products", "max");
    }

    return NextResponse.json({
      success: true,
      reactivatedCount: toReactivate.length,
      message:
        toReactivate.length > 0
          ? `Reactivated ${toReactivate.length} vendor-delisted/review product(s).`
          : "No vendor-delisted products found to reactivate.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to reactivate products" },
      { status: 500 }
    );
  }
}
