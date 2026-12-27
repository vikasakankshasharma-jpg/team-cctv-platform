import { revalidateTag } from "next/cache";
import { requireRoleApi } from "@/lib/auth-server";
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { buildLooseRateFields } from "@/lib/vendor/loose-rate-sync";
import { Product } from "@/types";

export const dynamic = "force-dynamic";

/**
 * GET: Fetch all products for the admin dashboard.
 */
export async function GET(req: NextRequest) { console.log('GET /api/admin/products STARTED');
  const session = await requireRoleApi(["super_admin", "admin", "inventory_admin", "sales_manager", "sales_staff", "dispatch_coordinator", "internal_accountant"]).catch(() => null);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const [prodSnap, addonSnap] = await Promise.all([
      adminDb.collection("products").get(),
      adminDb.collection("addons").get()
    ]);

    const items: Product[] = [];
    
    prodSnap.forEach(doc => {
      const data = doc.data() as any;
      if (data.is_deleted === true) return;
      if (!Array.isArray(data.technologies)) {
        data.technologies = data.technology ? [data.technology] : ["Common"];
      }
      items.push({ id: doc.id, ...data } as Product);
    });

    addonSnap.forEach(doc => {
      const data = doc.data();
      if (data.is_deleted === true) return;
      // Map Addon to Product-like structure for the dashboard
      items.push({ 
        id: doc.id, 
        ...data,
        unit_price: data.price || data.unit_price || 0,
        category: data.category || "accessory", // Default to accessory if not set
        technologies: data.technology ? [data.technology] : ["Common"]
      } as any as Product);
    });

    // Sort by category then name
    items.sort((a, b) => {
      const catA = a.category || "";
      const catB = b.category || "";
      if (catA !== catB) return catA.localeCompare(catB);
      return (a.display_name || "").localeCompare(b.display_name || "");
    });

    return NextResponse.json({ success: true, products: items });
  } catch (error) {
    console.error("Error fetching items:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch items" }, { status: 500 });
  }
}

import { createAuditLog, getRequestMetadata } from "@/lib/audit-logs";
import { normalizeVendorPid, resolveActiveSupplierOffer } from "@/lib/vendor/pid-matcher";
import { normalizeVendorUrl } from "@/lib/vendor/vendor-url";
import { resolveVendorSyncMode, shouldSyncVendorStock } from "@/lib/vendor/sync-policy";

/**
 * POST: Create a new product.
 */
export async function POST(req: NextRequest) {
  const session = await requireRoleApi(["super_admin", "admin", "inventory_admin", "catalog"]).catch(() => null);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { ip, ua } = getRequestMetadata(req);
    const normalizedPid = normalizeVendorPid(body.vendor_product_id || body.vendor_pid);
    const normalizedVendorUrl = normalizeVendorUrl(body.vendor_product_url);

    // Enforce Vendor PID uniqueness across active catalog products
    if (normalizedPid) {
      const existingByPid = await adminDb
        .collection("products")
        .where("vendor_product_id", "==", normalizedPid)
        .get();
      const hasActiveDuplicate = existingByPid.docs.some((d) => d.data()?.is_deleted !== true);
      if (hasActiveDuplicate) {
        return NextResponse.json(
          { success: false, error: `Duplicate blocked: A product with Vendor PID ${normalizedPid} already exists in the catalog.` },
          { status: 409 }
        );
      }
    }

    const product: Product = {
      ...body,
      ...(normalizedPid ? { vendor_product_id: normalizedPid, vendor_pid: normalizedPid } : {}),
      ...(normalizedVendorUrl ? { vendor_product_url: normalizedVendorUrl } : {}),
      price_storage_basis: body.price_storage_basis || "ex_gst",
      is_active: body.is_active ?? true,
      is_deleted: body.is_deleted ?? false,
      created_at: new Date(),
      updated_at: new Date(),
      price_updated_at: new Date(),
      last_synced_at: new Date(),
      last_sync_status: body.last_sync_status || "manual",
      price_update_source: body.price_update_source || "Manual"
    };

    // Default compression to H.264 for safer side if not specified
    if (product.category === "recorder") {
      if (!product.compression) product.compression = "H.264";
      if (!product.hdd_slots) product.hdd_slots = 1;
    }

    // Calculate unit_price if base_cost and margin_percentage exist
    if (product.base_cost !== undefined && product.margin_percentage !== undefined) {
      const calculatedPrice = product.base_cost + (product.base_cost * (product.margin_percentage / 100));
      product.unit_price = Math.round(calculatedPrice); // Round to nearest rupee
    }

    // Auto-sync per-meter (/m) or per-piece (/pc) rates using separate loose_margin_percentage if set
    Object.assign(product, buildLooseRateFields(product));

    let docRef;
    if (product.id) {
      // If client provided an ID (e.g., technical_name), use it
      docRef = adminDb.collection("products").doc(product.id);
      const docId = product.id;
      delete product.id; // Don't store id inside the document fields
      await docRef.set(product);
      product.id = docId;
    } else {
      docRef = await adminDb.collection("products").add(product);
      product.id = docRef.id;
    }

    // Log the action
    await createAuditLog({
      action: "PRODUCT_CREATE",
      actor_id: session.user?.uid || "system",
      actor_email: session.user?.email || "unknown",
      resource_id: product.id,
      resource_type: "product",
      metadata: { display_name: product.display_name, category: product.category },
      ip_address: ip,
      user_agent: ua
    });

    // @ts-ignore
    revalidateTag("catalog");
    // @ts-ignore
    revalidateTag("products");
    return NextResponse.json({ success: true, product });
  } catch (error) {
    console.error("Error creating product:", error);
    return NextResponse.json({ success: false, error: "Failed to create product" }, { status: 500 });
  }
}

/**
 * PATCH: Update an existing product.
 */
export async function PATCH(req: NextRequest) {
  const session = await requireRoleApi(["super_admin", "admin", "inventory_admin", "catalog"]).catch(() => null);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { id, ...updates } = body;
    const { ip, ua } = getRequestMetadata(req);

    if (!id) {
      return NextResponse.json({ success: false, error: "Product ID is required" }, { status: 400 });
    }

    // Enforce Vendor PID uniqueness on update (and allow clearing PID cleanly)
    if (updates.vendor_product_id !== undefined || updates.vendor_pid !== undefined) {
      const normalizedPid = normalizeVendorPid(updates.vendor_product_id || updates.vendor_pid);
      if (normalizedPid) {
        const existingByPid = await adminDb
          .collection("products")
          .where("vendor_product_id", "==", normalizedPid)
          .get();
        const hasDuplicate = existingByPid.docs.some((d) => d.id !== id && d.data()?.is_deleted !== true);
        if (hasDuplicate) {
          return NextResponse.json(
            { success: false, error: `Duplicate blocked: Another active product already uses Vendor PID ${normalizedPid}.` },
            { status: 409 }
          );
        }
        updates.vendor_product_id = normalizedPid;
        updates.vendor_pid = normalizedPid;
      } else {
        const { FieldValue } = await import("firebase-admin/firestore");
        updates.vendor_product_id = FieldValue.delete();
        updates.vendor_pid = FieldValue.delete();
      }
    }
    if (updates.vendor_product_url !== undefined) {
      const normalizedUrl = normalizeVendorUrl(updates.vendor_product_url);
      if (normalizedUrl) {
        updates.vendor_product_url = normalizedUrl;
      } else {
        const { FieldValue } = await import("firebase-admin/firestore");
        updates.vendor_product_url = FieldValue.delete();
      }
    }

    // Re-calculate unit_price if cost/margin is updated
    if (updates.base_cost !== undefined || updates.margin_percentage !== undefined) {
      // We might only be receiving partial updates, so we should fetch the current state to be safe,
      // but assuming the client sends all necessary fields for calculation:
      const cost = updates.base_cost;
      const margin = updates.margin_percentage;
      if (cost !== undefined && margin !== undefined) {
         updates.unit_price = Math.round(cost + (cost * (margin / 100)));
      }
    }

    updates.updated_at = new Date();

    const prodRef = adminDb.collection("products").doc(id);
    const prodDoc = await prodRef.get();
    if (prodDoc.exists) {
      const prev = prodDoc.data() || {};

      // Synchronize 3-state vendor_sync_mode <-> legacy include_in_auto_sync
      if (updates.vendor_sync_mode !== undefined) {
        const modeRaw = String(updates.vendor_sync_mode).trim().toLowerCase();
        if (modeRaw === "full" || modeRaw === "price_only" || modeRaw === "manual_lock") {
          updates.vendor_sync_mode = modeRaw;
          updates.include_in_auto_sync = modeRaw !== "manual_lock";
        } else {
          delete updates.vendor_sync_mode;
        }
      } else if (updates.include_in_auto_sync !== undefined) {
        if (updates.include_in_auto_sync === false) {
          updates.vendor_sync_mode = "manual_lock";
        } else {
          updates.vendor_sync_mode = prev.vendor_sync_mode === "price_only" ? "price_only" : "full";
        }
      }

      // Protect intentional manual deactivation from auto-reactivation during vendor sync
      if (updates.is_active !== undefined && updates.manually_deactivated === undefined) {
        if (updates.is_active === false && updates.vendor_status !== "delisted_deactivated") {
          updates.manually_deactivated = true;
        } else if (updates.is_active === true) {
          updates.manually_deactivated = false;
          if (prev.vendor_status === "delisted_deactivated" || prev.vendor_status === "missing_review_pending") {
            updates.vendor_status = "active";
            updates.vendor_missing_streak = 0;
          }
        }
      }

      const effectiveSyncMode = resolveVendorSyncMode({ ...prev, ...updates });
      const effectiveManualOff = updates.manually_deactivated ?? prev.manually_deactivated;
      const allowStockMutation = shouldSyncVendorStock(effectiveSyncMode, effectiveManualOff);

      // Unlink a secondary/mistaken vendor offer cleanly
      if (updates.unlink_vendor_id) {
        const unlinkId = String(updates.unlink_vendor_id).trim();
        delete updates.unlink_vendor_id;
        const nextOffers: Record<string, any> = { ...(prev.vendor_offers || {}) };
        delete nextOffers[unlinkId];
        updates.vendor_offers = nextOffers;
        const remainingKeys = Object.keys(nextOffers);
        if (remainingKeys.length > 0) {
          const nextMode = prev.supplier_selection_mode === "manual_pinned" ? "manual_pinned" : "auto_lowest_in_stock";
          const nextPinned = prev.active_supplier_vendor_id === unlinkId ? undefined : prev.active_supplier_vendor_id;
          const chosen = resolveActiveSupplierOffer(nextOffers, nextMode, nextPinned);
          if (chosen) {
            const gstRate = Number(prev.gst_rate ?? 18);
            const retailGstPaid = Math.round(chosen.unit_price * (1 + gstRate / 100));
            const taxable_base = chosen.unit_price;
            const total_gst = Math.round((retailGstPaid - taxable_base) * 100) / 100;
            const cgst_9 = Math.round((total_gst / 2) * 100) / 100;
            const sgst_9 = Math.round((total_gst - cgst_9) * 100) / 100;
            updates.active_supplier_vendor_id = chosen.vendor_id;
            updates.vendor_id = chosen.vendor_id;
            updates.vendor_product_id = chosen.vendor_pid || "";
            updates.vendor_pid = chosen.vendor_pid || "";
            if (chosen.vendor_url) updates.vendor_product_url = chosen.vendor_url;
            updates.base_cost = chosen.base_cost;
            updates.unit_price = chosen.unit_price;
            updates.taxable_base = taxable_base;
            updates.cgst_9 = cgst_9;
            updates.sgst_9 = sgst_9;
            updates.total_gst = total_gst;
            updates.is_gst_reconciled = Math.abs(taxable_base + total_gst - retailGstPaid) < 0.01;
            if (allowStockMutation) {
              updates.is_active = chosen.in_stock !== false;
              updates.stock_status = chosen.in_stock !== false ? "in_stock" : "out_of_stock";
            }
          }
        } else if (prev.active_supplier_vendor_id === unlinkId) {
          updates.active_supplier_vendor_id = null;
        }
      }

      // Multi-vendor supplier switching (Auto-Lowest In-Stock vs Manual Pinned Supplier)
      if (
        (updates.supplier_selection_mode !== undefined || updates.active_supplier_vendor_id !== undefined) &&
        prev.vendor_offers &&
        Object.keys(prev.vendor_offers).length > 0
      ) {
        const nextMode =
          updates.supplier_selection_mode === "manual_pinned"
            ? "manual_pinned"
            : updates.supplier_selection_mode === "auto_lowest_in_stock"
            ? "auto_lowest_in_stock"
            : prev.supplier_selection_mode === "manual_pinned"
            ? "manual_pinned"
            : "auto_lowest_in_stock";
        const pinnedId = updates.active_supplier_vendor_id || prev.active_supplier_vendor_id || prev.vendor_id;
        const chosen = resolveActiveSupplierOffer(prev.vendor_offers, nextMode, pinnedId);
        if (chosen) {
          const gstRate = Number(prev.gst_rate ?? 18);
          const retailGstPaid = Math.round(chosen.unit_price * (1 + gstRate / 100));
          const taxable_base = chosen.unit_price;
          const total_gst = Math.round((retailGstPaid - taxable_base) * 100) / 100;
          const cgst_9 = Math.round((total_gst / 2) * 100) / 100;
          const sgst_9 = Math.round((total_gst - cgst_9) * 100) / 100;

          updates.supplier_selection_mode = nextMode;
          updates.active_supplier_vendor_id = chosen.vendor_id;
          updates.vendor_id = chosen.vendor_id;
          updates.vendor_product_id = chosen.vendor_pid;
          updates.vendor_pid = chosen.vendor_pid;
          if (chosen.vendor_url) updates.vendor_product_url = chosen.vendor_url;
          updates.base_cost = chosen.base_cost;
          updates.unit_price = chosen.unit_price;
          updates.taxable_base = taxable_base;
          updates.cgst_9 = cgst_9;
          updates.sgst_9 = sgst_9;
          updates.total_gst = total_gst;
          updates.is_gst_reconciled = Math.abs(taxable_base + total_gst - retailGstPaid) < 0.01;
          if (allowStockMutation) {
            updates.is_active = chosen.in_stock !== false;
            updates.stock_status = chosen.in_stock !== false ? "in_stock" : "out_of_stock";
          }
          updates.price_update_source = nextMode === "manual_pinned" ? "Manual Supplier Pin" : "Auto Lowest Supplier";
        }
      }

      const priceChanged =
        (updates.unit_price !== undefined && Number(updates.unit_price) !== Number(prev.unit_price)) ||
        (updates.base_cost !== undefined && Number(updates.base_cost) !== Number(prev.base_cost));
      const looseSettingsChanged =
        updates.loose_margin_percentage !== undefined ||
        updates.manual_loose_rate_override !== undefined ||
        updates.per_meter_price !== undefined ||
        updates.per_piece_price !== undefined ||
        updates.cable_length_m !== undefined;

      if (priceChanged || looseSettingsChanged) {
        Object.assign(updates, buildLooseRateFields({ ...prev, ...updates }));
      }
      if (priceChanged) {
        updates.price_updated_at = new Date();
        updates.last_synced_at = new Date();
        updates.last_sync_status = updates.price_update_source && updates.price_update_source !== "Manual" ? "updated" : "manual";
        updates.price_update_source = updates.price_update_source || "Manual";
        updates.price_storage_basis = updates.price_storage_basis || "ex_gst";
        if (prev.unit_price !== undefined) {
          updates.previous_unit_price = Number(prev.unit_price);
        }
      }
      await prodRef.update(updates);
    } else {
      const addonRef = adminDb.collection("addons").doc(id);
      const addonDoc = await addonRef.get();
      if (addonDoc.exists) {
        const prev = addonDoc.data() || {};
        const priceChanged =
          (updates.unit_price !== undefined && Number(updates.unit_price) !== Number(prev.unit_price)) ||
          (updates.base_cost !== undefined && Number(updates.base_cost) !== Number(prev.base_cost));
        if (priceChanged) {
          updates.price_updated_at = new Date();
          updates.price_update_source = updates.price_update_source || "Manual";
        }
        await addonRef.update(updates);
      } else {
        return NextResponse.json({ success: false, error: "Product not found" }, { status: 404 });
      }
    }

    // Log the action
    await createAuditLog({
      action: "PRODUCT_UPDATE",
      actor_id: session.user?.uid || "system",
      actor_email: session.user?.email || "unknown",
      resource_id: id,
      resource_type: "product",
      metadata: { updated_fields: Object.keys(updates) },
      ip_address: ip,
      user_agent: ua
    });

      // @ts-ignore
      revalidateTag("catalog");
      // @ts-ignore
      revalidateTag("products");
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating product:", error);
    return NextResponse.json({ success: false, error: "Failed to update product" }, { status: 500 });
  }
}

console.log('API Hit: /api/admin/products');

/**
 * DELETE: Delete a product or multiple products.
 */
export async function DELETE(req: NextRequest) {
  const session = await requireRoleApi(["super_admin", "admin", "inventory_admin", "catalog"]).catch(() => null);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const ids = searchParams.get("ids");
    
    if (id) {
      await Promise.all([
        adminDb.collection("products").doc(id).delete(),
        adminDb.collection("addons").doc(id).delete()
      ]);
      // @ts-ignore
      revalidateTag("catalog");
      return NextResponse.json({ success: true });
    } else if (ids) {
      const idArray = ids.split(",");
      const batch = adminDb.batch();
      idArray.forEach(docId => {
        batch.delete(adminDb.collection("products").doc(docId));
        batch.delete(adminDb.collection("addons").doc(docId));
      });
      await batch.commit();
      // @ts-ignore
      revalidateTag("catalog");
      return NextResponse.json({ success: true });
    }
    
    return NextResponse.json({ success: false, error: "Missing id or ids parameter" }, { status: 400 });
  } catch (error) {
    console.error("Error deleting products:", error);
    return NextResponse.json({ success: false, error: "Failed to delete" }, { status: 500 });
  }
}



