/**
 * @file secure-easy/app/(admin)/api/admin/vendor/sync-settings/route.ts
 * @description Admin API to view and customize automated vendor sync schedule & preferences.
 */

import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { parseScheduleTime } from "@/lib/vendor/sync-schedule";
import type { VendorSyncSettings } from "@/types";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

const DEFAULT_SETTINGS: VendorSyncSettings = {
  enabled: false, // Default is paused until admin explicitly turns it on
  frequency: "weekly",
  schedule_time: "03:00",
  schedule_day_of_week: 0, // Sunday
  drift_threshold_percent: 5,
  auto_apply_safe_updates: true,
  auto_deactivate_missing_zero_stock: true,
  history_retention_days: 60,
  price_source_mode: "retail_public",
  source_gst_mode: "gst_paid",
  source_price_role: "customer_selling",
  dismissed_vendor_pids: [],
  dismissed_product_titles: [],
  notify_on_high_drift: true,
};

export async function GET() {
  try {
    if (!adminDb) {
      return NextResponse.json({ success: false, error: "Database not initialized" }, { status: 500 });
    }

    const doc = await adminDb.collection("settings").doc("vendor_sync").get();
    const settings = doc.exists ? (doc.data() as VendorSyncSettings) : DEFAULT_SETTINGS;

    return NextResponse.json({ success: true, settings });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!adminDb) {
      return NextResponse.json({ success: false, error: "Database not initialized" }, { status: 500 });
    }

    const body = await req.json();
    const currentDoc = await adminDb.collection("settings").doc("vendor_sync").get();
    const currentData = currentDoc.exists ? (currentDoc.data() as VendorSyncSettings) : DEFAULT_SETTINGS;

    const normalizedTime = body.schedule_time
      ? parseScheduleTime(body.schedule_time).normalized
      : currentData.schedule_time;
    const rawDay = typeof body.schedule_day_of_week === "number"
      ? body.schedule_day_of_week
      : (currentData.schedule_day_of_week ?? 0);
    const clampedDay = Math.max(0, Math.min(6, Math.trunc(rawDay)));

    const updatedSettings: VendorSyncSettings = {
      ...currentData,
      enabled: typeof body.enabled === "boolean" ? body.enabled : currentData.enabled,
      frequency: body.frequency || currentData.frequency,
      schedule_time: normalizedTime,
      schedule_day_of_week: clampedDay,
      drift_threshold_percent: typeof body.drift_threshold_percent === "number"
        ? Math.max(1, Math.min(100, Math.round(body.drift_threshold_percent)))
        : currentData.drift_threshold_percent,
      auto_apply_safe_updates: typeof body.auto_apply_safe_updates === "boolean" ? body.auto_apply_safe_updates : currentData.auto_apply_safe_updates,
      auto_deactivate_missing_zero_stock: typeof body.auto_deactivate_missing_zero_stock === "boolean" ? body.auto_deactivate_missing_zero_stock : (currentData.auto_deactivate_missing_zero_stock ?? true),
      history_retention_days: [30, 60, 90].includes(Number(body.history_retention_days)) ? Number(body.history_retention_days) : (currentData.history_retention_days || 60),
      price_source_mode: body.price_source_mode === "dealer_b2b" ? "dealer_b2b" : (body.price_source_mode === "retail_public" ? "retail_public" : (currentData.price_source_mode || "retail_public")),
      source_gst_mode: body.source_gst_mode === "pre_gst" ? "pre_gst" : (body.source_gst_mode === "gst_paid" ? "gst_paid" : (currentData.source_gst_mode || "gst_paid")),
      source_price_role: body.source_price_role === "purchase_cost" ? "purchase_cost" : (body.source_price_role === "customer_selling" ? "customer_selling" : (currentData.source_price_role || "customer_selling")),
      notification_email: body.notification_email ?? currentData.notification_email,
      notify_on_high_drift: typeof body.notify_on_high_drift === "boolean" ? body.notify_on_high_drift : currentData.notify_on_high_drift,
    };

    await adminDb.collection("settings").doc("vendor_sync").set(updatedSettings, { merge: true });

    // Mirror vendor_cctv_sync updates to Central Automation Control Plane registry
    const mirroredFreq =
      updatedSettings.frequency === "daily" ||
      updatedSettings.frequency === "weekly" ||
      updatedSettings.frequency === "manual"
        ? updatedSettings.frequency
        : "weekly";
    await adminDb.collection("settings").doc("automation_schedules").set(
      {
        jobs: {
          vendor_cctv_sync: {
            id: "vendor_cctv_sync",
            enabled: updatedSettings.enabled,
            frequency: mirroredFreq,
            schedule_times: [updatedSettings.schedule_time],
            schedule_day_of_week: clampedDay,
            quiet_hours_enforced: false,
          },
        },
      },
      { merge: true }
    );

    const scheduleDesc = updatedSettings.frequency === "weekly"
      ? `WEEKLY (${DAY_NAMES[clampedDay]}) at ${updatedSettings.schedule_time} IST`
      : `${updatedSettings.frequency.toUpperCase()} at ${updatedSettings.schedule_time} IST`;

    return NextResponse.json({
      success: true,
      message: updatedSettings.enabled
        ? `Automated vendor sync is ACTIVE (${scheduleDesc})`
        : "Automated vendor sync is PAUSED (OFF).",
      settings: updatedSettings,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
