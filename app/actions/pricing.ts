"use server";

import { adminDb } from "@/lib/firebase-admin";
import { revalidatePath, revalidateTag } from "next/cache";

import { requireAdmin } from "@/lib/auth-server";

export async function updateProductPrices(changes: { id: string, unit_price: number, base_cost?: number, margin_percentage?: number }[]) {
  const session = await requireAdmin();
  const adminEmail = session.user?.email || "unknown_admin";

  const batch = adminDb.batch();
  const logCollection = adminDb.collection("price_change_log");

  for (const change of changes) {
    const productRef = adminDb.collection("products").doc(change.id);
    const productDoc = await productRef.get();
    const oldData = productDoc.data();

    if (oldData && (oldData.unit_price !== change.unit_price || (change.base_cost !== undefined && oldData.base_cost !== change.base_cost))) {
      // Update product
      batch.update(productRef, {
        unit_price: change.unit_price,
        ...(change.base_cost !== undefined ? { base_cost: change.base_cost } : {}),
        ...(change.margin_percentage !== undefined ? { margin_percentage: change.margin_percentage } : {}),
        price_storage_basis: "ex_gst",
        price_updated_at: new Date(),
        price_update_source: "Pricing Board",
        previous_unit_price: oldData.unit_price,
        updated_at: new Date()
      });

      // Log change
      const logRef = logCollection.doc();
      batch.set(logRef, {
        product_id: change.id,
        product_display_name: oldData.display_name,
        old_price: oldData.unit_price,
        new_price: change.unit_price,
        changed_by: adminEmail,
        created_at: new Date()
      });
    }
  }

  await batch.commit();
  revalidatePath("/admin/pricing");
  try {
    // @ts-ignore
    revalidateTag("catalog");
    // @ts-ignore
    revalidateTag("products");
  } catch {}
  return { success: true };
}
