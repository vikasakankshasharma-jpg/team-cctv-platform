// Force rebuild
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";
import { revalidateTag } from "next/cache";
import { adminDb } from "@/lib/firebase-admin";
import { StagedProduct } from "@/types";
import { FieldValue } from "firebase-admin/firestore";
import { normalizeVendorUrl } from "@/lib/vendor/vendor-url";
import { normalizeVendorPid, extractModelCode, resolveActiveSupplierOffer } from "@/lib/vendor/pid-matcher";
import { extractPackSize } from "@/lib/vendor/pack-pricing";
import { buildLooseRateFields } from "@/lib/vendor/loose-rate-sync";
import { mergeSpecKnowledge, deriveProductCapabilitiesFromSpecs, normalizeSpecDocId } from "@/lib/vendor/spec-brain";

function toMillis(ts: any): number {
  if (!ts) return 0;
  if (typeof ts?.toMillis === "function") return ts.toMillis();
  if (typeof ts?._seconds === "number") return ts._seconds * 1000;
  if (typeof ts === "string" || typeof ts === "number") {
    const parsed = new Date(ts).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export async function GET(request: Request) {
  try { await requireAdminApi(); } catch { return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } }); }
  try {
    const db = adminDb;
    const snapshot = await db.collection("staged_products").where("status", "==", "pending").get();
    
    const rawProducts: Record<string, any>[] = snapshot.docs.map(doc => ({
      id: doc.id,
      ...(doc.data() as Record<string, any>)
    }));

    // Deduplicate pending staged items by normalized Vendor PID (keep newest)
    const byPid = new Map<string, any>();
    const unkeyed: any[] = [];
    for (const item of rawProducts) {
      const pid = normalizeVendorPid(item.vendor_product_id);
      if (!pid) {
        unkeyed.push(item);
        continue;
      }
      const existing = byPid.get(pid);
      if (!existing) {
        byPid.set(pid, item);
      } else {
        const itemTime = toMillis(item.updated_at) || toMillis(item.created_at);
        const existingTime = toMillis(existing.updated_at) || toMillis(existing.created_at);
        if (itemTime >= existingTime) {
          byPid.set(pid, item);
        }
      }
    }

    const products = [...byPid.values(), ...unkeyed];

    return NextResponse.json({ success: true, products });
  } catch (error: any) {
    console.error("Error fetching staged products:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try { await requireAdminApi(); } catch { return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } }); }
  try {
    const body = await request.json();
    const { id, action, updatedProduct } = body;
    const db = adminDb;

    if (action === "approve") {
       const stagedRef = db.collection("staged_products").doc(id);
       const stagedDoc = await stagedRef.get();
       
       if (!stagedDoc.exists) {
           return NextResponse.json({ success: false, error: "Product no longer exists in staging area. Please refresh your page." });
       }
       if (stagedDoc.data()?.status === "approved") {
           return NextResponse.json({ success: false, error: "Product was already approved!" });
       }

       // Move to live products
       if (!updatedProduct) throw new Error("Missing product data to approve");
       
       const display_name = updatedProduct.raw_title;
       if (!display_name) throw new Error("Missing product title");

       const technical_name = display_name.toLowerCase().replace(/[^a-z0-9]/g, "_");

           if (updatedProduct.vendor_product_id) {
               const existingLiveDocsByVendorId = await db.collection("products")
                    .where("vendor_product_id", "==", updatedProduct.vendor_product_id)
                    .where("is_deleted", "==", false)
                    .get();
               if (!existingLiveDocsByVendorId.empty) {
                   return NextResponse.json({ 
                       success: false, 
                       error: "Strict Block: A product with this exact Vendor Product ID already exists in the live catalog. Duplicates are not allowed."
                   });
               }
           }

           if (!body.forceApprove) {
               const existingLiveDocsByName = await db.collection("products")
                    .where("technical_name", "==", technical_name)
                    .where("is_deleted", "==", false)
                    .get();
                    
               if (!existingLiveDocsByName.empty) {
                   return NextResponse.json({ 
                       success: false, 
                       error: "A product with an identical name already exists in your live catalog.",
                       isDuplicateWarning: true
                   });
               }
           }

       // Milestone 66 Canonical Ex-GST Storage -> Derive 18% GST-Paid retail breakdown cleanly
       const unit_price = Number(updatedProduct.unit_price || updatedProduct.base_cost || 0);
       const margin_percentage = Number(updatedProduct.margin_percentage || 20);
       const base_cost = updatedProduct.base_cost && updatedProduct.base_cost < unit_price
           ? Number(updatedProduct.base_cost)
           : Math.round(unit_price / (1 + margin_percentage / 100));

       const retailGstPaid = Math.round(unit_price * 1.18);
       const taxable_base = unit_price;
       const total_gst = Math.round((retailGstPaid - taxable_base) * 100) / 100;
       const cgst_9 = Math.round((total_gst / 2) * 100) / 100;
       const sgst_9 = Math.round((total_gst - cgst_9) * 100) / 100;
        const normalizedPid = normalizeVendorPid(updatedProduct.vendor_product_id);
        const normalizedUrl = normalizeVendorUrl(updatedProduct.vendor_product_url || stagedDoc.data()?.vendor_product_url) || null;
        const resolvedVendorId = String(updatedProduct.vendor_id || stagedDoc.data()?.vendor_id || "default_mcw").trim();
        const resolvedVendorName = String(updatedProduct.vendor_name || stagedDoc.data()?.vendor_name || "Mega Compu World").trim();
        const resolvedModelCode = String(updatedProduct.model_code || stagedDoc.data()?.model_code || extractModelCode(display_name) || "").trim() || null;
        const resolvedPackSize = extractPackSize(updatedProduct.pack_size ? updatedProduct : display_name);

        const initialOffer = normalizedPid
          ? {
              [resolvedVendorId]: {
                vendor_id: resolvedVendorId,
                vendor_name: resolvedVendorName,
                vendor_pid: normalizedPid,
                ...(normalizedUrl ? { vendor_url: normalizedUrl } : {}),
                base_cost,
                unit_price,
                in_stock: updatedProduct.in_stock !== false,
                last_synced_at: new Date().toISOString(),
              },
            }
          : undefined;

        // Derive canonical customer features & structured hardware capabilities from Spec Brain
        const specKbSnap = await db.collection("specification_knowledge").get();
        const mergedKnowledge = mergeSpecKnowledge(
          specKbSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
        );
        const derivedCaps = deriveProductCapabilitiesFromSpecs(
          Array.isArray(updatedProduct.technologies) ? updatedProduct.technologies : [],
          mergedKnowledge,
          updatedProduct
        );

        const liveProductData = {
            ...derivedCaps.structuredHints,
            display_name,
            ...(resolvedPackSize ? { pack_size: resolvedPackSize } : {}),
            price_updated_at: FieldValue.serverTimestamp(),
            price_update_source: "Staging",
            price_storage_basis: "ex_gst",
            technical_name,
            category: updatedProduct.category,
            brand: updatedProduct.brand || null,
            model_code: resolvedModelCode,
            technologies: updatedProduct.technologies || [],
            features: derivedCaps.features,
            base_cost,
            unit_price,
            margin_percentage,
            ...buildLooseRateFields({
              ...updatedProduct,
              base_cost,
              unit_price,
              margin_percentage,
            }),
            taxable_base,
            cgst_9,
            sgst_9,
            total_gst,
            is_gst_reconciled: Math.abs(taxable_base + total_gst - retailGstPaid) < 0.01,
            image_url: updatedProduct.image_url || "",
            resolution_mp: updatedProduct.resolution_mp || null,
            channels: updatedProduct.channels || null,
            storage_capacity: updatedProduct.storage_capacity || null,
            is_surveillance_grade: updatedProduct.is_surveillance_grade || false,
            is_cctv_eligible: true,
            rack_u_height: updatedProduct.rack_u_height || null,
            cable_length_m: updatedProduct.cable_length_m || null,
            power_voltage_v: updatedProduct.power_voltage_v || null,
            power_amperage_a: updatedProduct.power_amperage_a || null,
            power_wattage_w: updatedProduct.power_wattage_w || null,
            vendor_product_id: normalizedPid || null,
            vendor_pid: normalizedPid || null,
            vendor_product_url: normalizedUrl,
            vendor_id: updatedProduct.vendor_id || null,
            active_supplier_vendor_id: resolvedVendorId,
            supplier_selection_mode: "auto_lowest_in_stock",
            ...(initialOffer ? { vendor_offers: initialOffer } : {}),
            internal_sku: updatedProduct.internal_sku || null,
            is_active: updatedProduct.in_stock !== false,
            stock_status: updatedProduct.in_stock !== false ? "in_stock" : "out_of_stock",
            is_deleted: false,
            updated_at: new Date().toISOString()
        };

       const liveRef = db.collection("products").doc();
       await liveRef.set(liveProductData);

       // ── AI LEARNING: Save specifications to Knowledge Base (preserving existing rich metadata) ──
       if (Array.isArray(updatedProduct.technologies) && updatedProduct.technologies.length > 0) {
           const batch = db.batch();
           for (const tech of updatedProduct.technologies) {
               const cleanTech = String(tech || "").trim();
               const techId = normalizeSpecDocId(cleanTech);
               if (techId) {
                   const kbRef = db.collection("specification_knowledge").doc(techId);
                   const known = mergedKnowledge.find((k) => k.id === techId);
                   batch.set(kbRef, {
                       spec_name: known?.spec_name || cleanTech,
                       categories: FieldValue.arrayUnion(updatedProduct.category),
                       ...(known ? {
                         nature: known.nature,
                         maps_to_feature: known.maps_to_feature || "",
                         where_used: known.where_used,
                         product_impact: known.product_impact,
                         aliases: known.aliases,
                       } : {}),
                       updated_at: new Date().toISOString()
                   }, { merge: true });
               }
           }
           await batch.commit();
       }

       // Mark staged as approved
       await db.collection("staged_products").doc(id).update({ status: "approved" });

       try {
         // @ts-ignore
         revalidateTag("catalog");
         // @ts-ignore
         revalidateTag("products");
       } catch {}

       return NextResponse.json({ success: true, liveId: liveRef.id });
    } else if (action === "link_existing") {
       const { targetProductId, updatedProduct } = body;
       if (!targetProductId) {
         return NextResponse.json({ success: false, error: "targetProductId is required to link supplier." }, { status: 400 });
       }
       const stagedRef = db.collection("staged_products").doc(id);
       const stagedDoc = await stagedRef.get();
       if (!stagedDoc.exists) {
         return NextResponse.json({ success: false, error: "Staged item no longer exists." }, { status: 404 });
       }
       const staged = stagedDoc.data() || {};
       const prodRef = db.collection("products").doc(String(targetProductId));
       const prodDoc = await prodRef.get();
       if (!prodDoc.exists) {
         return NextResponse.json({ success: false, error: "Target catalog product not found." }, { status: 404 });
       }

       const existing = prodDoc.data() || {};
       const nextOffers: Record<string, any> = { ...(existing.vendor_offers || {}) };

       // Preserve existing legacy vendor as an offer if not yet recorded in vendor_offers
       const legacyPid = normalizeVendorPid(existing.vendor_product_id || existing.vendor_pid);
       const legacyVendorId = String(existing.vendor_id || "default_mcw").trim();
       if (legacyPid && !nextOffers[legacyVendorId]) {
         nextOffers[legacyVendorId] = {
           vendor_id: legacyVendorId,
           vendor_name: existing.vendor_name || (legacyVendorId === "default_mcw" ? "Mega Compu World" : legacyVendorId),
           vendor_pid: legacyPid,
           ...(existing.vendor_product_url ? { vendor_url: existing.vendor_product_url } : {}),
           base_cost: Number(existing.base_cost || 0),
           unit_price: Number(existing.unit_price || 0),
           in_stock: existing.is_active !== false,
           last_synced_at: new Date().toISOString(),
         };
       }

       const linkVendorId = String(updatedProduct?.vendor_id || staged.vendor_id || "custom_vendor").trim();
       const linkVendorName = String(updatedProduct?.vendor_name || staged.vendor_name || linkVendorId).trim();
       const linkPid = normalizeVendorPid(updatedProduct?.vendor_product_id || staged.vendor_product_id);
       if (!linkPid) {
         return NextResponse.json({ success: false, error: "Vendor PID/SKU is required to link supplier." }, { status: 400 });
       }
       const linkUrl = normalizeVendorUrl(updatedProduct?.vendor_product_url || staged.vendor_product_url);
       const linkBaseCost = Number(updatedProduct?.base_cost ?? staged.base_cost ?? 0);
       const linkMargin = Number(updatedProduct?.margin_percentage ?? existing.margin_percentage ?? 20);
       const linkUnitPrice = Number(updatedProduct?.unit_price ?? staged.unit_price ?? Math.round(linkBaseCost * (1 + linkMargin / 100)));
       const linkInStock = (updatedProduct?.in_stock ?? staged.in_stock) !== false;

       nextOffers[linkVendorId] = {
         vendor_id: linkVendorId,
         vendor_name: linkVendorName,
         vendor_pid: linkPid,
         ...(linkUrl ? { vendor_url: linkUrl } : {}),
         base_cost: linkBaseCost,
         unit_price: linkUnitPrice,
         in_stock: linkInStock,
         last_synced_at: new Date().toISOString(),
       };

       const mode = existing.supplier_selection_mode === "manual_pinned" ? "manual_pinned" : "auto_lowest_in_stock";
       const activeOffer = resolveActiveSupplierOffer(nextOffers, mode, existing.active_supplier_vendor_id || existing.vendor_id);
       const resolvedModel = String(
         existing.model_code || staged.model_code || extractModelCode(staged.raw_title || existing.display_name) || ""
       ).trim() || null;

       const productUpdate: Record<string, any> = {
         vendor_offers: nextOffers,
         supplier_selection_mode: mode,
         ...(resolvedModel ? { model_code: resolvedModel } : {}),
         updated_at: new Date().toISOString(),
       };

       if (activeOffer) {
         const gstRate = Number(existing.gst_rate ?? 18);
         const retailGstPaid = Math.round(activeOffer.unit_price * (1 + gstRate / 100));
         const taxable_base = activeOffer.unit_price;
         const total_gst = Math.round((retailGstPaid - taxable_base) * 100) / 100;
         const cgst_9 = Math.round((total_gst / 2) * 100) / 100;
         const sgst_9 = Math.round((total_gst - cgst_9) * 100) / 100;

         productUpdate.active_supplier_vendor_id = activeOffer.vendor_id;
         productUpdate.vendor_id = activeOffer.vendor_id;
         productUpdate.vendor_product_id = activeOffer.vendor_pid;
         productUpdate.vendor_pid = activeOffer.vendor_pid;
         if (activeOffer.vendor_url) productUpdate.vendor_product_url = activeOffer.vendor_url;
         productUpdate.base_cost = activeOffer.base_cost;
         productUpdate.unit_price = activeOffer.unit_price;
         productUpdate.price_storage_basis = "ex_gst";
         productUpdate.taxable_base = taxable_base;
         productUpdate.cgst_9 = cgst_9;
         productUpdate.sgst_9 = sgst_9;
         productUpdate.total_gst = total_gst;
         productUpdate.is_gst_reconciled = Math.abs(taxable_base + total_gst - retailGstPaid) < 0.01;
         productUpdate.is_active = activeOffer.in_stock !== false;
         productUpdate.stock_status = activeOffer.in_stock !== false ? "in_stock" : "out_of_stock";
         productUpdate.price_updated_at = FieldValue.serverTimestamp();
         productUpdate.price_update_source = "Multi-Vendor Link";
         if ((updatedProduct as any)?.loose_margin_percentage !== undefined) {
           productUpdate.loose_margin_percentage = Number((updatedProduct as any).loose_margin_percentage);
         }
         Object.assign(productUpdate, buildLooseRateFields({ ...existing, ...productUpdate }));
       }

       await prodRef.update(productUpdate);
       await stagedRef.update({
         status: "approved",
         linked_product_id: String(targetProductId),
         updated_at: FieldValue.serverTimestamp(),
       });

       try {
         // @ts-ignore
         revalidateTag("catalog");
         // @ts-ignore
         revalidateTag("products");
       } catch {}

       return NextResponse.json({
         success: true,
         linkedProductId: String(targetProductId),
         activeSupplierVendorId: productUpdate.active_supplier_vendor_id,
       });
    } else if (action === "update_specs") {
       const { technologies } = body;
       if (!id || !Array.isArray(technologies)) {
         return NextResponse.json({ success: false, error: "Missing staged product id or technologies array." }, { status: 400 });
       }
       const stagedRef = db.collection("staged_products").doc(id);
       const stagedDoc = await stagedRef.get();
       if (!stagedDoc.exists) {
         return NextResponse.json({ success: false, error: "Staged item no longer exists." }, { status: 404 });
       }
       const cleanTechs = Array.from(new Set(technologies.map((t: any) => String(t || "").trim()).filter(Boolean)));
       const specKbSnap = await db.collection("specification_knowledge").get();
       const mergedKnowledge = mergeSpecKnowledge(
         specKbSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
       );
       const derivedCaps = deriveProductCapabilitiesFromSpecs(cleanTechs, mergedKnowledge, stagedDoc.data());
       await stagedRef.update({
         technologies: cleanTechs,
         features: derivedCaps.features,
         updated_at: FieldValue.serverTimestamp(),
       });
       return NextResponse.json({ success: true, technologies: cleanTechs, features: derivedCaps.features });
    } else if (action === "reject") {
       const stagedRef = db.collection("staged_products").doc(id);
       const stagedDoc = await stagedRef.get();
       if (!stagedDoc.exists) {
           return NextResponse.json({ success: false, error: "Product no longer exists in staging area." });
       }
       await stagedRef.update({ status: "rejected" });
       return NextResponse.json({ success: true });
    } else if (action === "bulk_reject") {
       const { ids } = body;
       if (!Array.isArray(ids) || ids.length === 0) return NextResponse.json({ success: false, error: "No IDs provided" });
       const batches = [];
       let batch = db.batch();
       let count = 0;
       for (const i of ids) {
           batch.set(db.collection("staged_products").doc(i), { status: "rejected" }, { merge: true });
           count++;
           if (count === 500) {
               batches.push(batch.commit());
               batch = db.batch();
               count = 0;
           }
       }
       if (count > 0) batches.push(batch.commit());
       await Promise.all(batches);
       return NextResponse.json({ success: true });
    } else if (action === "clear_all") {
       const snapshot = await db.collection("staged_products").get();
       const deleteBatches = [];
       let deleteBatch = db.batch();
       let deleteCount = 0;
       snapshot.docs.forEach((doc) => {
           deleteBatch.delete(doc.ref);
           deleteCount++;
           if (deleteCount === 500) {
               deleteBatches.push(deleteBatch.commit());
               deleteBatch = db.batch();
               deleteCount = 0;
           }
       });
       if (deleteCount > 0) deleteBatches.push(deleteBatch.commit());
       await Promise.all(deleteBatches);
       return NextResponse.json({ success: true });
    }

    throw new Error("Invalid action");
  } catch (error: any) {
    console.error("Error updating staged product:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
