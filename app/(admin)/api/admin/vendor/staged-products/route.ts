// Force rebuild
import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { adminDb } from "@/lib/firebase-admin";
import { StagedProduct } from "@/types";
import { FieldValue } from "firebase-admin/firestore";
import { normalizeVendorUrl } from "@/lib/vendor/vendor-url";
import { normalizeVendorPid } from "@/lib/vendor/pid-matcher";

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

       const liveProductData = {
           display_name,
           price_updated_at: FieldValue.serverTimestamp(),
           price_update_source: "Staging",
           price_storage_basis: "ex_gst",
           technical_name,
           category: updatedProduct.category,
           brand: updatedProduct.brand || null,
           technologies: updatedProduct.technologies || [],
           features: updatedProduct.features || [],
           base_cost,
           unit_price,
           margin_percentage,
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
           vendor_product_url: normalizeVendorUrl(updatedProduct.vendor_product_url || stagedDoc.data()?.vendor_product_url) || null,
           vendor_id: updatedProduct.vendor_id || null,
           internal_sku: updatedProduct.internal_sku || null,
           is_active: updatedProduct.in_stock !== false,
           is_deleted: false,
           updated_at: new Date().toISOString()
       };

       const liveRef = db.collection("products").doc();
       await liveRef.set(liveProductData);

       // ── AI LEARNING: Save specifications to Knowledge Base ──
       if (Array.isArray(updatedProduct.technologies) && updatedProduct.technologies.length > 0) {
           const batch = db.batch();
           for (const tech of updatedProduct.technologies) {
               const techId = tech.toLowerCase().replace(/[^a-z0-9]/g, '_');
               if (techId) {
                   const kbRef = db.collection("specification_knowledge").doc(techId);
                   batch.set(kbRef, {
                       spec_name: tech,
                       categories: FieldValue.arrayUnion(updatedProduct.category),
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
