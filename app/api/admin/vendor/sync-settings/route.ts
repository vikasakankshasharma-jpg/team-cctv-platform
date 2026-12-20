/**
 * @file secure-easy/app/(admin)/api/admin/vendor/sync-settings/route.ts
 * @description Admin API to view and save vendor sync rules & source price interpretation preferences.
 * Note: Scheduled cloud auto-sync is permanently disabled because vendor Cloudflare blocks serverless IPs;
 * all live vendor syncs run via Live Browser Companion Sync or HTML upload.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import type { VendorSyncSettings } from "@/types";

const DEFAULT_SETTINGS: VendorSyncSettings = {
  enabled: false,
  frequency: "manual",
  schedule_time: "03:00",
  schedule_day_of_week: 0,
  drift_threshold_percent: 5,
  auto_apply_safe_updates: true,
  auto_deactivate_missing_zero_stock: true,
  missing_review_only: true,
  history_retention_days: 60,
  price_source_mode: "retail_public",
  source_gst_mode: "gst_paid",
  source_price_role: "customer_selling",
  dismissed_vendor_pids: [],
  dismissed_product_titles: [],
  notify_on_high_drift: true,
};

export async function GET() {
  try { await requireAdminApi(); } catch { return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } }); }
  try {
    if (!adminDb) {
      return NextResponse.json({ success: false, error: "Database not initialized" }, { status: 500 });
    }

    const doc = await adminDb.collection("settings").doc("vendor_sync").get();
    const rawSettings = doc.exists ? (doc.data() as VendorSyncSettings) : DEFAULT_SETTINGS;
    const settings: VendorSyncSettings = {
      ...DEFAULT_SETTINGS,
      ...rawSettings,
      enabled: false,
      frequency: "manual",
    };

    return NextResponse.json({ success: true, settings });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try { await requireAdminApi(); } catch { return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } }); }
  try {
    if (!adminDb) {
      return NextResponse.json({ success: false, error: "Database not initialized" }, { status: 500 });
    }

    const body = await req.json();
    const currentDoc = await adminDb.collection("settings").doc("vendor_sync").get();
    const currentData = currentDoc.exists ? (currentDoc.data() as VendorSyncSettings) : DEFAULT_SETTINGS;

    const updatedSettings: VendorSyncSettings = {
      ...currentData,
      enabled: false,
      frequency: "manual",
      schedule_time: currentData.schedule_time || "03:00",
      schedule_day_of_week: currentData.schedule_day_of_week ?? 0,
      drift_threshold_percent: typeof body.drift_threshold_percent === "number"
        ? Math.max(1, Math.min(100, Math.round(body.drift_threshold_percent)))
        : currentData.drift_threshold_percent,
      auto_apply_safe_updates: typeof body.auto_apply_safe_updates === "boolean" ? body.auto_apply_safe_updates : currentData.auto_apply_safe_updates,
      auto_deactivate_missing_zero_stock: typeof body.auto_deactivate_missing_zero_stock === "boolean" ? body.auto_deactivate_missing_zero_stock : (currentData.auto_deactivate_missing_zero_stock ?? true),
      missing_review_only: typeof body.missing_review_only === "boolean" ? body.missing_review_only : (currentData.missing_review_only ?? true),
      history_retention_days: [30, 60, 90].includes(Number(body.history_retention_days)) ? Number(body.history_retention_days) : (currentData.history_retention_days || 60),
      price_source_mode: body.price_source_mode === "dealer_b2b" ? "dealer_b2b" : (body.price_source_mode === "retail_public" ? "retail_public" : (currentData.price_source_mode || "retail_public")),
      source_gst_mode: body.source_gst_mode === "pre_gst" ? "pre_gst" : (body.source_gst_mode === "gst_paid" ? "gst_paid" : (currentData.source_gst_mode || "gst_paid")),
      source_price_role: body.source_price_role === "purchase_cost" ? "purchase_cost" : (body.source_price_role === "customer_selling" ? "customer_selling" : (currentData.source_price_role || "customer_selling")),
      notification_email: body.notification_email ?? currentData.notification_email,
      notify_on_high_drift: typeof body.notify_on_high_drift === "boolean" ? body.notify_on_high_drift : currentData.notify_on_high_drift,
    };

    await adminDb.collection("settings").doc("vendor_sync").set(updatedSettings, { merge: true });

    return NextResponse.json({
      success: true,
      message: "Sync rules & source price preferences saved.",
      settings: updatedSettings,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
