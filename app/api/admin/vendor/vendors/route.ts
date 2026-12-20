import { NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { ApiResponse } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  try { await requireAdminApi(); } catch { return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } }); }
  try {
    if (!adminDb) {
      return ApiResponse.error("Database not initialized", "INTERNAL_ERROR", 500);
    }

    const snapshot = await adminDb.collection("vendors").orderBy("name").get();
    const vendors = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    return ApiResponse.success({ vendors });
  } catch (error: any) {
    console.error("Error fetching vendors:", error);
    return ApiResponse.error(error.message, "INTERNAL_ERROR", 500);
  }
}

export async function POST(request: NextRequest) {
  try { await requireAdminApi(); } catch { return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } }); }
  try {
    const body = await request.json();
    const {
      name,
      prefix,
      website_domain,
      extractor_preset,
      price_source_mode,
      source_gst_mode,
      source_price_role,
    } = body;

    if (!name || !prefix) {
      return ApiResponse.badRequest("Name and prefix are required");
    }

    if (!adminDb) {
      return ApiResponse.error("Database not initialized", "INTERNAL_ERROR", 500);
    }

    const cleanDomain = String(website_domain || "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "");

    const payload = {
      name: String(name).trim(),
      prefix: String(prefix).trim().toUpperCase(),
      website_domain: cleanDomain || null,
      extractor_preset: extractor_preset === "megajaipur" || cleanDomain.includes("megajaipur.com") ? "megajaipur" : "generic_auto",
      price_source_mode: price_source_mode === "dealer_b2b" ? "dealer_b2b" : "retail_public",
      source_gst_mode: source_gst_mode === "pre_gst" ? "pre_gst" : "gst_paid",
      source_price_role: source_price_role === "purchase_cost" ? "purchase_cost" : "customer_selling",
      status: "active",
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };

    const docRef = await adminDb.collection("vendors").add(payload);

    return ApiResponse.success({
      vendor: {
        id: docRef.id,
        ...payload,
      },
    });
  } catch (error: any) {
    console.error("Error creating vendor:", error);
    return ApiResponse.error(error.message, "INTERNAL_ERROR", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try { await requireAdminApi(); } catch { return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } }); }
  try {
    const body = await request.json();
    const { id, name, prefix, website_domain, extractor_preset, price_source_mode, source_gst_mode, source_price_role } = body;
    if (!id) return ApiResponse.badRequest("Vendor id is required");
    if (!adminDb) return ApiResponse.error("Database not initialized", "INTERNAL_ERROR", 500);

    const updates: Record<string, any> = { updated_at: serverTimestamp() };
    if (name !== undefined) updates.name = String(name).trim();
    if (prefix !== undefined) updates.prefix = String(prefix).trim().toUpperCase();
    if (website_domain !== undefined) {
      const cleanDomain = String(website_domain || "")
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/\/.*$/, "");
      updates.website_domain = cleanDomain || null;
      if (extractor_preset === undefined) {
        updates.extractor_preset = cleanDomain.includes("megajaipur.com") ? "megajaipur" : "generic_auto";
      }
    }
    if (extractor_preset === "megajaipur" || extractor_preset === "generic_auto") {
      updates.extractor_preset = extractor_preset;
    }
    if (price_source_mode === "retail_public" || price_source_mode === "dealer_b2b") {
      updates.price_source_mode = price_source_mode;
    }
    if (source_gst_mode === "pre_gst" || source_gst_mode === "gst_paid") {
      updates.source_gst_mode = source_gst_mode;
    }
    if (source_price_role === "customer_selling" || source_price_role === "purchase_cost") {
      updates.source_price_role = source_price_role;
    }

    await adminDb.collection("vendors").doc(String(id)).set(updates, { merge: true });
    return ApiResponse.success({ id, updates });
  } catch (error: any) {
    console.error("Error updating vendor:", error);
    return ApiResponse.error(error.message, "INTERNAL_ERROR", 500);
  }
}
