/**
 * @file secure-easy/app/api/cron/vendor-cctv-sync/route.ts
 * @description Scheduled Cron Endpoint for Automated CCTV Price & Inventory Ingestion.
 * Triggered daily or weekly via Vercel Cron or GitHub Actions.
 * Fully controlled by Admin in settings/vendor_sync (Enabled/Disabled/Frequency).
 */

import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { extractPackSize } from "@/lib/vendor/pack-pricing";
import { buildLooseRateFields } from "@/lib/vendor/loose-rate-sync";
import { verifyCronRequest } from "@/lib/automation/cron-auth";
import {
  classifyCCTVProduct,
  calculateReverseGST,
  analyzePriceDrift,
} from "@/lib/vendor/cctv-domain-filter";
import {
  buildCatalogIndexMaps,
  matchCatalogProductByVendorScope,
  findSuggestedProductMatchByModel,
  resolveActiveSupplierOffer,
  extractModelCode,
  normalizeVendorPid,
} from "@/lib/vendor/pid-matcher";
import { guessBrand } from "@/lib/vendor/ai-parser";
import {
  normalizeVendorUrl,
  resolveVendorSyncPricing,
  evaluateMissingVendorProduct,
  isProductLinkedToSyncVendor,
  shouldRunMissingVendorDeactivation,
} from "@/lib/vendor/vendor-url";
import { evaluateVendorSyncSchedule } from "@/lib/vendor/sync-schedule";
import {
  hasEquivalentVendorOffer,
  resolveVendorSyncMode,
  shouldSyncVendorPrice,
  shouldSyncVendorStock,
} from "@/lib/vendor/sync-policy";
import type { VendorSyncSettings, VendorSyncRunRecord } from "@/types";

export const maxDuration = 60; // 60 seconds maximum execution

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get("list_pids") === "1") {
    return handleVendorSync(req);
  }
  return NextResponse.json({
    success: true,
    status: "disabled",
    message:
      "Automated cloud vendor sync is permanently disabled. Use Live Browser Companion Sync or HTML upload in /admin/vendor-import.",
  });
}

export async function POST(req: Request) {
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const injectedProducts = Array.isArray(body?.products) ? body.products : undefined;
  const syncOverrides = {
    source_gst_mode: body?.source_gst_mode as "pre_gst" | "gst_paid" | undefined,
    source_price_role: body?.source_price_role as "customer_selling" | "purchase_cost" | undefined,
    is_full_crawl: typeof body?.is_full_crawl === "boolean" ? body.is_full_crawl : undefined,
    crawl_had_failures: typeof body?.crawl_had_failures === "boolean" ? body.crawl_had_failures : undefined,
    single_url: typeof body?.single_url === "string" ? body.single_url : undefined,
    feed_source: (body?.feed_source === "live_browser" ? "live_browser" : undefined) as "live_browser" | "static_snapshot" | undefined,
    vendor_id: typeof body?.vendor_id === "string" && body.vendor_id.trim() ? body.vendor_id.trim() : undefined,
    vendor_name: typeof body?.vendor_name === "string" && body.vendor_name.trim() ? body.vendor_name.trim() : undefined,
  };
  return handleVendorSync(req, injectedProducts, syncOverrides);
}

async function handleVendorSync(
  req: Request,
  injectedProducts?: any[],
  syncOverrides?: {
    source_gst_mode?: "pre_gst" | "gst_paid";
    source_price_role?: "customer_selling" | "purchase_cost";
    is_full_crawl?: boolean;
    crawl_had_failures?: boolean;
    single_url?: string;
    feed_source?: "live_browser" | "static_snapshot";
    vendor_id?: string;
    vendor_name?: string;
  }
) {
  const startedAt = new Date().toISOString();
  const startTimeMs = Date.now();

  try {
    const auth = await verifyCronRequest(req);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const isForceRun = url.searchParams.get("force") === "1" || req.headers.get("x-manual-admin-trigger") === "1";
    const isMasterDispatched = req.headers.get("x-master-dispatch") === "1";
    const isManualTrigger = auth.isManualAdmin || isForceRun;

    if (!adminDb) {
      return NextResponse.json({ error: "Database not initialized" }, { status: 500 });
    }

    // 0. Optional: Return catalog PID list for Live Browser Crawler (authenticated by verifyCronRequest)
    if (url.searchParams.get("list_pids") === "1") {
      const prodSnap = await adminDb.collection("products").get();
      const catalogPids: Array<{
        id: string;
        pid: string;
        display_name: string;
        is_active: boolean;
        include_in_auto_sync: boolean;
        vendor_product_url: string | null;
      }> = [];
      prodSnap.forEach((doc) => {
        const d = doc.data() as any;
        if (d.is_deleted === true) return;
        const pid = normalizeVendorPid(d.vendor_product_id || d.vendor_pid);
        if (pid) {
          catalogPids.push({
            id: doc.id,
            pid,
            display_name: d.display_name || d.technical_name || doc.id,
            is_active: d.is_active !== false,
            include_in_auto_sync: d.include_in_auto_sync !== false,
            vendor_product_url: d.vendor_product_url || null,
          });
        }
      });
      return NextResponse.json({ success: true, count: catalogPids.length, items: catalogPids });
    }

    // 1. Check Admin Sync Settings
    const settingsDoc = await adminDb.collection("settings").doc("vendor_sync").get();
    const settings: VendorSyncSettings = settingsDoc.exists
      ? (settingsDoc.data() as VendorSyncSettings)
      : {
          enabled: false, // Default: paused until admin enables
          frequency: "weekly",
          schedule_time: "03:00",
          schedule_day_of_week: 0, // Sunday
          drift_threshold_percent: 5,
          auto_apply_safe_updates: true,
          dismissed_vendor_pids: [],
          dismissed_product_titles: [],
          notify_on_high_drift: true,
        };

    // 2. Evaluate Enabled Flag, Frequency, IST Day-of-Week & Time Window + Idempotency
    // If dispatched by master-dispatch, scheduleCheck has already been validated against central registry.
    const scheduleCheck = evaluateVendorSyncSchedule(settings, new Date(), isManualTrigger || isMasterDispatched);
    if (!scheduleCheck.shouldRun) {
      return NextResponse.json({
        success: true,
        status: "skipped",
        message: scheduleCheck.reason,
        ist_clock: scheduleCheck.ist,
        settings,
      });
    }

    console.log("[Auto Vendor Sync] Starting scheduled CCTV catalog reconciliation...");

    // 3. Load Live Inventory (Catalog Sovereignty + Vendor-PID-Only Truth)
    const liveProductsSnapshot = await adminDb.collection("products").get();
    const activeCatalogItems: any[] = [];
    liveProductsSnapshot.forEach((doc) => {
      const d = { id: doc.id, ...doc.data() } as any;
      if (d.is_deleted !== true) activeCatalogItems.push(d);
    });
    const catalogMaps = buildCatalogIndexMaps(activeCatalogItems);

    // Load Pending Staged Products for Vendor+PID-based deduplication & in-place price refresh
    const syncVendorId = syncOverrides?.vendor_id;
    const syncVendorKey = syncVendorId || "default_mcw";
    const syncVendorName = syncOverrides?.vendor_name || (syncVendorId ? syncVendorId : "Mega Compu World");
    const stagedPendingSnapshot = await adminDb
      .collection("staged_products")
      .where("status", "==", "pending")
      .get();
    const pendingStagedByPid = new Map<string, string>();
    stagedPendingSnapshot.forEach((doc) => {
      const p = normalizeVendorPid(doc.data()?.vendor_product_id);
      const docVendorKey = String(doc.data()?.vendor_id || "default_mcw").trim();
      const mapKey = `${docVendorKey}:${p}`;
      if (p && !pendingStagedByPid.has(mapKey)) {
        pendingStagedByPid.set(mapKey, doc.id);
      }
      if (p && !syncVendorId && !pendingStagedByPid.has(`default_mcw:${p}`)) {
        pendingStagedByPid.set(`default_mcw:${p}`, doc.id);
      }
    });
    const seenStagePids = new Set<string>();
    const stagedToRefresh: { id: string; data: Record<string, any> }[] = [];

    // 4. Load Dismissed/Blacklisted PIDs
    const dismissedPids = new Set((settings.dismissed_vendor_pids || []).map((p) => p.toUpperCase()));

    // 5. Require verified Live Browser payload (permanently block stale static_snapshot overwrites)
    const isLivePayload = Array.isArray(injectedProducts) && injectedProducts.length > 0;
    if (!isLivePayload) {
      return NextResponse.json({
        success: true,
        status: "disabled",
        message:
          "Cloud/static snapshot auto-sync is permanently disabled. Run Live Browser Companion Sync or upload HTML in /admin/vendor-import.",
      });
    }

    const vendorProducts: any[] = injectedProducts!;
    const feedSource: "live_browser" | "static_snapshot" =
      syncOverrides?.feed_source || "live_browser";
    const isStaleSnapshot = false;

    let exactMatches = 0;
    let safeUpdates = 0;
    let highDriftAlerts = 0;
    let stockChanges = 0;
    let newRecommendations = 0;
    let dismissedSkipped = 0;
    let lockedSkipped = 0;
    let deactivatedZeroStock = 0;
    let keptActiveInStock = 0;
    let rejectedClutter = 0;

    const seenProductIds = new Set<string>();
    const deactivatedItems: NonNullable<VendorSyncRunRecord["deactivated_items"]> = [];
    const inStockDelistedItems: NonNullable<VendorSyncRunRecord["in_stock_delisted_items"]> = [];

    const effectiveSourceGstMode = syncOverrides?.source_gst_mode || settings.source_gst_mode || "gst_paid";
    const effectiveSourcePriceRole = syncOverrides?.source_price_role || settings.source_price_role || "customer_selling";
    const effectiveDriftThreshold = Math.max(1, Math.min(100, Number(settings.drift_threshold_percent ?? 5)));

    const updatedItems: VendorSyncRunRecord["updated_items"] = [];
    const unchangedItems: VendorSyncRunRecord["unchanged_items"] = [];
    const recommendedItems: VendorSyncRunRecord["recommended_items"] = [];

    const productsToUpdate: any[] = [];
    const productsToStage: any[] = [];

    for (const vendorProd of vendorProducts) {
      const rawTitle = vendorProd.title || vendorProd.display_name || vendorProd.raw_title || "";
      if (!rawTitle) continue;

      const pid = normalizeVendorPid(vendorProd.pid || vendorProd.vendor_product_id || vendorProd.mega_pid);
      const inStockFlag = vendorProd.in_stock !== false;
      const inStock = inStockFlag;
      const vendorProductUrl = String(
        vendorProd.vendor_product_url || vendorProd.product_url || vendorProd.url || vendorProd.sourceUrl || ""
      ).trim();
      const livePrice = Number(vendorProd.new_unit_price || vendorProd.unit_price || vendorProd.gross_price || vendorProd.price || 0);
      if (livePrice <= 0 && inStockFlag) continue;

      // Check if product is on Admin Dismissed Blacklist
      if (pid && dismissedPids.has(pid)) {
        dismissedSkipped++;
        continue;
      }

      // Vendor-PID-Only Truth Rule scoped to Vendor:
      // Matches `vendor_offers[vendorId]` first (or legacy `vendor_product_id` for same/default vendor)
      const { matched: existing } = matchCatalogProductByVendorScope(
        { vendorId: syncVendorId || null, vendorPid: pid, rawTitle, internalSku: vendorProd.internal_sku },
        activeCatalogItems
      );

      const cctvClassification = classifyCCTVProduct(
        rawTitle,
        vendorProd.sourceUrl || "",
        existing?.category,
        existing ? { isListedInInventory: true, inventoryCategory: existing.category, matchedId: existing.id } : undefined
      );

      if (existing) {
        seenProductIds.add(existing.id);

        const syncMode = resolveVendorSyncMode(existing);
        const allowPriceSync = shouldSyncVendorPrice(syncMode);
        const allowStockSync = shouldSyncVendorStock(syncMode, existing.manually_deactivated);

        // Per-Product Auto-Sync Lock: skip price/stock overwrites when admin excluded this SKU
        if (!allowPriceSync) {
          lockedSkipped++;
          unchangedItems.push({
            id: existing.id,
            pid: pid || existing.vendor_product_id || "",
            title: existing.display_name,
            unit_price: Number(existing.unit_price || existing.base_cost || 0),
          });
          continue;
        }

        // Product already in inventory (Pre-approved Whitelisted Item)
        const currentPrice = Number(existing.unit_price || existing.base_cost || 0);
        const gstRate = existing.gst_rate !== undefined ? Number(existing.gst_rate) : 18;
        const margin = Number(existing.margin_percentage || 20);
        // Multi-Vendor Offer Tracking + Active Supplier Resolution
        const nextOffers: Record<string, any> = { ...(existing.vendor_offers || {}) };
        const legacyPid = normalizeVendorPid(existing.vendor_product_id || existing.vendor_pid);
        const legacyVendorKey = String(existing.vendor_id || "default_mcw").trim();
        const legacyVendorName = existing.vendor_name || (legacyVendorKey === "default_mcw" ? "Mega Compu World" : legacyVendorKey);
        if (legacyPid && !nextOffers[legacyVendorKey] && !hasEquivalentVendorOffer(nextOffers, legacyVendorName, legacyPid)) {
          nextOffers[legacyVendorKey] = {
            vendor_id: legacyVendorKey,
            vendor_name: legacyVendorName,
            vendor_pid: legacyPid,
            ...(existing.vendor_product_url ? { vendor_url: existing.vendor_product_url } : {}),
            base_cost: Number(existing.base_cost || 0),
            unit_price: Number(existing.unit_price || 0),
            in_stock: existing.is_active !== false,
            last_synced_at: new Date().toISOString(),
          };
        }

        const offerPid = pid || legacyPid;
        const resolvedForOffer = livePrice > 0
          ? resolveVendorSyncPricing({
              rawPrice: livePrice,
              gstRate,
              marginPercent: margin,
              sourceGstMode: effectiveSourceGstMode,
              sourcePriceRole: effectiveSourcePriceRole,
            })
          : null;

        if (offerPid) {
          nextOffers[syncVendorKey] = {
            vendor_id: syncVendorKey,
            vendor_name: syncVendorName,
            vendor_pid: offerPid,
            ...(vendorProductUrl ? { vendor_url: vendorProductUrl } : (nextOffers[syncVendorKey]?.vendor_url ? { vendor_url: nextOffers[syncVendorKey].vendor_url } : {})),
            base_cost: resolvedForOffer ? resolvedForOffer.base_cost : Number(nextOffers[syncVendorKey]?.base_cost ?? existing.base_cost ?? 0),
            unit_price: resolvedForOffer ? resolvedForOffer.unit_price : Number(nextOffers[syncVendorKey]?.unit_price ?? existing.unit_price ?? 0),
            in_stock: inStock,
            last_synced_at: new Date().toISOString(),
            source_mode: settings.price_source_mode || "retail_public",
          };
        }

        const selectionMode = existing.supplier_selection_mode === "manual_pinned" ? "manual_pinned" : "auto_lowest_in_stock";
        const activeOffer = resolveActiveSupplierOffer(
          nextOffers,
          selectionMode,
          existing.active_supplier_vendor_id || existing.vendor_id
        );

        const targetUnitPrice = activeOffer ? activeOffer.unit_price : (resolvedForOffer ? resolvedForOffer.unit_price : currentPrice);
        const targetBaseCost = activeOffer ? activeOffer.base_cost : (resolvedForOffer ? resolvedForOffer.base_cost : Number(existing.base_cost || 0));
        const targetInStock = activeOffer ? activeOffer.in_stock : inStock;
        const targetGstPaid = Math.round(targetUnitPrice * (1 + gstRate / 100));
        const effectiveStockChanged =
          (existing.is_active !== undefined && existing.is_active !== targetInStock) ||
          (existing.stock_status !== undefined && existing.stock_status !== (targetInStock ? "in_stock" : "out_of_stock"));

        if (livePrice <= 0 && !inStock && (!activeOffer || activeOffer.vendor_id === syncVendorKey)) {
          if (!allowStockSync) {
            productsToUpdate.push({
              id: existing.id,
              vendor_offers: nextOffers,
              last_synced_at: serverTimestamp(),
              last_sync_status: "no_change",
              updated_at: serverTimestamp(),
            });
            exactMatches++;
            continue;
          }
          if (effectiveStockChanged || existing.vendor_status !== "out_of_stock" || Number(existing.vendor_missing_streak || 0) > 0) {
            stockChanges++;
            const oosGstPaid = Math.round(currentPrice * (1 + gstRate / 100));
            const oosGstBreakup = calculateReverseGST(oosGstPaid);
            updatedItems.push({
              id: existing.id,
              pid: pid || existing.vendor_product_id || "",
              title: existing.display_name,
              old_price: currentPrice,
              new_price: currentPrice,
              old_gst_paid: oosGstPaid,
              new_gst_paid: oosGstPaid,
              drift_percent: 0,
              drift_status: "STOCK_STATUS_CHANGED",
              taxable_base: oosGstBreakup.taxable_base,
              total_gst: oosGstBreakup.total_gst,
            });
            productsToUpdate.push({
              id: existing.id,
              vendor_offers: nextOffers,
              is_active: false,
              stock_status: "out_of_stock",
              vendor_status: "out_of_stock",
              vendor_missing_streak: 0,
              ...(vendorProductUrl && !existing.vendor_product_url ? { vendor_product_url: vendorProductUrl } : {}),
              price_updated_at: serverTimestamp(),
              last_synced_at: serverTimestamp(),
              last_sync_status: "out_of_stock",
              price_update_source: isLivePayload ? "Vendor Live" : "Vendor Sync",
              updated_at: serverTimestamp(),
            });
          } else {
            productsToUpdate.push({
              id: existing.id,
              vendor_offers: nextOffers,
              last_synced_at: serverTimestamp(),
              last_sync_status: "no_change",
              updated_at: serverTimestamp(),
            });
            exactMatches++;
          }
          continue;
        }

        const drift = analyzePriceDrift(currentPrice, targetUnitPrice, effectiveStockChanged, effectiveDriftThreshold);

        if (drift.status === "NO_CHANGE") {
          exactMatches++;
          unchangedItems.push({
            id: existing.id,
            pid: pid || existing.vendor_product_id || "",
            title: existing.display_name,
            unit_price: currentPrice,
          });
          const needsMetaBackfill =
            (vendorProductUrl && !existing.vendor_product_url) ||
            existing.price_storage_basis !== "ex_gst" ||
            (allowStockSync && (
              existing.is_active !== targetInStock ||
              existing.stock_status !== (targetInStock ? "in_stock" : "out_of_stock") ||
              Number(existing.vendor_missing_streak || 0) > 0 ||
              (existing.vendor_status && existing.vendor_status !== (targetInStock ? "active" : "out_of_stock"))
            )) ||
            !existing.vendor_offers?.[syncVendorKey];
          productsToUpdate.push({
            id: existing.id,
            vendor_offers: nextOffers,
            last_synced_at: serverTimestamp(),
            last_sync_status: "no_change",
            ...(needsMetaBackfill
              ? {
                  ...(activeOffer ? { active_supplier_vendor_id: activeOffer.vendor_id } : {}),
                  ...(vendorProductUrl && !existing.vendor_product_url ? { vendor_product_url: vendorProductUrl } : {}),
                  ...(existing.price_storage_basis !== "ex_gst" ? { price_storage_basis: "ex_gst" } : {}),
                  ...(allowStockSync ? {
                    is_active: targetInStock,
                    stock_status: targetInStock ? "in_stock" : "out_of_stock",
                    vendor_missing_streak: 0,
                    vendor_status: targetInStock ? "active" : "out_of_stock",
                    ...(existing.price_update_source === "Vendor Missing (0 Stock)" || existing.price_update_source === "Vendor Missing Review"
                      ? { price_update_source: isLivePayload ? "Vendor Live" : "Vendor Sync" }
                      : {}),
                  } : {}),
                  updated_at: serverTimestamp(),
                }
              : {}),
          });
        } else {
          if (drift.status === "SAFE_AUTO_UPDATE") safeUpdates++;
          else if (drift.status === "HIGH_DRIFT_ADMIN_APPROVAL") highDriftAlerts++;
          else if (drift.status === "STOCK_STATUS_CHANGED") stockChanges++;

          const oldBaseCost = Number(existing.base_cost || 0);
          const oldBaseCostGstPaid = Math.round(oldBaseCost * (1 + gstRate / 100));
          const shouldAutoApply =
            drift.status === "STOCK_STATUS_CHANGED" ||
            (Boolean(settings.auto_apply_safe_updates) && drift.status === "SAFE_AUTO_UPDATE");

          const retailGstBreakup = calculateReverseGST(targetGstPaid);
          updatedItems.push({
            id: existing.id,
            pid: activeOffer?.vendor_pid || pid || existing.vendor_product_id || "",
            title: existing.display_name,
            old_price: currentPrice,
            new_price: targetUnitPrice,
            old_gst_paid: Math.round(currentPrice * (1 + gstRate / 100)),
            new_gst_paid: targetGstPaid,
            old_base_cost: oldBaseCost,
            old_base_cost_gst_paid: oldBaseCostGstPaid,
            new_base_cost: targetBaseCost,
            new_base_cost_gst_paid: Math.round(targetBaseCost * (1 + gstRate / 100)),
            drift_percent: drift.drift_percent,
            signed_drift_percent: drift.signed_drift_percent,
            drift_status: drift.status,
            auto_applied: shouldAutoApply,
            taxable_base: retailGstBreakup.taxable_base,
            total_gst: retailGstBreakup.total_gst,
          });

          // Apply strictly when within admin threshold & auto-apply enabled (or stock status flip); otherwise hold for review
          if (shouldAutoApply) {
            productsToUpdate.push({
              id: existing.id,
              vendor_offers: nextOffers,
              supplier_selection_mode: selectionMode,
              ...(activeOffer ? {
                active_supplier_vendor_id: activeOffer.vendor_id,
                vendor_id: activeOffer.vendor_id,
                vendor_product_id: activeOffer.vendor_pid,
                vendor_pid: activeOffer.vendor_pid,
                ...(activeOffer.vendor_url ? { vendor_product_url: activeOffer.vendor_url } : {}),
              } : {}),
              unit_price: targetUnitPrice,
              base_cost: targetBaseCost,
              ...buildLooseRateFields({
                ...existing,
                unit_price: targetUnitPrice,
                base_cost: targetBaseCost,
              }),
              price_storage_basis: "ex_gst",
              taxable_base: retailGstBreakup.taxable_base,
              cgst_9: retailGstBreakup.cgst_9,
              sgst_9: retailGstBreakup.sgst_9,
              total_gst: retailGstBreakup.total_gst,
              is_gst_reconciled: retailGstBreakup.is_reconciled,
              last_price_drift_percent: drift.drift_percent,
              has_significant_price_drift: drift.has_significant_drift,
              price_drift_alert: drift.alert_message || null,
              ...(allowStockSync ? {
                is_active: targetInStock,
                stock_status: targetInStock ? "in_stock" : "out_of_stock",
                vendor_status: targetInStock ? "active" : "out_of_stock",
                vendor_missing_streak: 0,
              } : {}),
              ...(vendorProductUrl && !activeOffer?.vendor_url ? { vendor_product_url: vendorProductUrl } : {}),
              price_updated_at: serverTimestamp(),
              last_synced_at: serverTimestamp(),
              last_sync_status: "updated",
              price_update_source: isLivePayload ? "Vendor Live" : "Vendor Sync",
              previous_unit_price: currentPrice,
              updated_at: serverTimestamp(),
            });
          } else {
            productsToUpdate.push({
              id: existing.id,
              vendor_offers: nextOffers,
              last_price_drift_percent: drift.drift_percent,
              has_significant_price_drift: true,
              price_drift_alert: drift.alert_message || null,
              pending_unit_price: targetUnitPrice,
              pending_base_cost: targetBaseCost,
              last_synced_at: serverTimestamp(),
              last_sync_status: "pending_review",
              updated_at: serverTimestamp(),
            });
          }
        }
      } else {
        // New Unlisted Vendor Item
        if (!cctvClassification.is_cctv_eligible) {
          rejectedClutter++;
          continue;
        }

        // Deduplicate within the same sync feed by Vendor PID
        if (pid && seenStagePids.has(pid)) {
          continue;
        }
        if (pid) seenStagePids.add(pid);

        // Stage or refresh existing pending staged item by Vendor + PID
        const detectedBrand = cctvClassification.metadata.brand || guessBrand(rawTitle) || null;
        const modelCode = extractModelCode(rawTitle) || null;
        const suggestedMatch = findSuggestedProductMatchByModel(rawTitle, activeCatalogItems);
        const stagedVendorUrl = normalizeVendorUrl(vendorProd.productUrl || vendorProd.product_url || vendorProd.url);
        const existingStagedDocId = pid ? pendingStagedByPid.get(`${syncVendorKey}:${pid}`) : undefined;
        if (existingStagedDocId) {
          const refreshPayload: Record<string, any> = {
            raw_title: rawTitle,
            vendor_id: syncVendorId || null,
            vendor_name: syncVendorName,
            ...(modelCode ? { model_code: modelCode } : {}),
            ...(suggestedMatch ? {
              suggested_product_id: suggestedMatch.product.id,
              suggested_product_name: suggestedMatch.product.display_name || suggestedMatch.product.technical_name,
              suggested_product_sku: suggestedMatch.product.internal_sku || suggestedMatch.product.sku || "",
              suggested_match_reason: suggestedMatch.reason,
            } : {}),
            ...(detectedBrand ? { brand: detectedBrand } : {}),
            ...(stagedVendorUrl ? { vendor_product_url: stagedVendorUrl } : {}),
            in_stock: vendorProd.in_stock !== false,
            ai_reasoning: isLivePayload ? `Verified Live from ${syncVendorName}` : "Automated CCTV Recommendation from Scheduled Sync",
            updated_at: serverTimestamp(),
          };
          if (livePrice > 0) {
            const stagedPricing = resolveVendorSyncPricing({
              rawPrice: livePrice,
              gstRate: 18,
              marginPercent: 20,
              sourceGstMode: effectiveSourceGstMode,
              sourcePriceRole: effectiveSourcePriceRole,
            });
            refreshPayload.unit_price = stagedPricing.unit_price;
            refreshPayload.base_cost = stagedPricing.base_cost;
          }
          stagedToRefresh.push({
            id: existingStagedDocId,
            data: refreshPayload,
          });
          continue;
        }

        if (livePrice <= 0) continue;

        const stagedPricing = resolveVendorSyncPricing({
          rawPrice: livePrice,
          gstRate: 18,
          marginPercent: 20,
          sourceGstMode: effectiveSourceGstMode,
          sourcePriceRole: effectiveSourcePriceRole,
        });

        newRecommendations++;
        recommendedItems.push({
          pid,
          title: rawTitle,
          category: cctvClassification.category,
          price: livePrice,
          dealer_base_cost: stagedPricing.base_cost,
          dealer_gst_paid: Math.round(stagedPricing.base_cost * 1.18),
          retail_pre_gst: stagedPricing.unit_price,
          retail_gst_paid: stagedPricing.customer_gst_paid,
          in_stock: vendorProd.in_stock !== false,
        });

        const detectedPackSize = extractPackSize(rawTitle);
        productsToStage.push({
          _docId: pid ? (syncVendorId ? `pid_${syncVendorId}_${pid}` : `pid_${pid}`) : undefined,
          status: "pending",
          raw_title: rawTitle,
          vendor_product_id: pid,
          ...(detectedPackSize ? { pack_size: detectedPackSize } : {}),
          vendor_id: syncVendorId || null,
          vendor_name: syncVendorName,
          model_code: modelCode,
          ...(suggestedMatch ? {
            suggested_product_id: suggestedMatch.product.id,
            suggested_product_name: suggestedMatch.product.display_name || suggestedMatch.product.technical_name,
            suggested_product_sku: suggestedMatch.product.internal_sku || suggestedMatch.product.sku || "",
            suggested_match_reason: suggestedMatch.reason,
          } : {}),
          ...(stagedVendorUrl ? { vendor_product_url: stagedVendorUrl } : {}),
          category: cctvClassification.category,
          brand: detectedBrand,
          technology: cctvClassification.metadata.technology || null,
          form_factor: cctvClassification.metadata.form_factor || null,
          resolution_mp: cctvClassification.metadata.resolution_mp || null,
          channels: cctvClassification.metadata.channels || null,
          unit_price: stagedPricing.unit_price,
          base_cost: stagedPricing.base_cost,
          margin_percentage: 20,
          in_stock: vendorProd.in_stock !== false,
          is_cctv_eligible: true,
          ai_confidence_score: 95,
          ai_reasoning: isLivePayload ? `Verified Live from ${syncVendorName}` : "Automated CCTV Recommendation from Scheduled Sync",
          created_at: serverTimestamp(),
        });
      }
    }

    // Missing-from-Vendor Check (Strict Explicit Live Full Crawl + Vendor Scope + Coverage Guard)
    // NEVER deactivate products based on partial crawls, failed fetches, or another vendor's feed.
    const vendorScopedActiveItems = activeCatalogItems.filter((prod) =>
      isProductLinkedToSyncVendor(prod, syncVendorKey)
    );
    const vendorLinkedActiveCount = vendorScopedActiveItems.filter(
      (prod) =>
        prod.is_active === true &&
        prod.is_deleted !== true &&
        Boolean(normalizeVendorPid(prod.vendor_product_id || prod.vendor_pid))
    ).length;

    const missingCheckGate = shouldRunMissingVendorDeactivation({
      feedSource,
      explicitFullCrawl: syncOverrides?.is_full_crawl === true && !syncOverrides?.single_url,
      autoDeactivateEnabled: settings.auto_deactivate_missing_zero_stock ?? true,
      crawlHadFailures: syncOverrides?.crawl_had_failures === true,
      vendorProductsCount: vendorProducts.length,
      vendorLinkedActiveCount,
    });
    const isFullVendorCrawl = missingCheckGate.allowed;

    if (isFullVendorCrawl) {
      const invSnapshot = await adminDb.collection("inventory").get();
      const invByKey = new Map<string, any>();
      invSnapshot.docs.forEach((doc) => {
        const d = doc.data() || {};
        invByKey.set(doc.id, d);
        if (d.productId) invByKey.set(String(d.productId), d);
        if (d.internal_sku) invByKey.set(String(d.internal_sku), d);
      });

      for (const prod of vendorScopedActiveItems) {
        if (seenProductIds.has(prod.id)) continue;
        if (resolveVendorSyncMode(prod) !== "full" || prod.manually_deactivated === true) continue;
        const prodPid = normalizeVendorPid(prod.vendor_product_id || prod.vendor_pid);
        const inv =
          invByKey.get(prod.id) ||
          (prod.internal_sku ? invByKey.get(String(prod.internal_sku)) : undefined) ||
          {};

        const decision = evaluateMissingVendorProduct({
          hasVendorPid: Boolean(prodPid),
          isActive: prod.is_active === true,
          isDeleted: prod.is_deleted === true,
          includeInAutoSync: prod.include_in_auto_sync,
          stockQuantity: prod.stock_quantity,
          warehouseAvailableQty: inv.availableQty,
          warehouseReservedQty: inv.reservedQty,
          currentMissingStreak: prod.vendor_missing_streak,
        });

        if (decision.action === "keep_in_stock") {
          keptActiveInStock++;
          inStockDelistedItems.push({
            id: prod.id,
            pid: prodPid,
            title: prod.display_name || prod.technical_name || prod.id,
            stock: decision.stockInHand,
          });
          if (prod.vendor_status !== "delisted_in_stock") {
            productsToUpdate.push({
              id: prod.id,
              vendor_status: "delisted_in_stock",
              vendor_missing_streak: 0,
              updated_at: serverTimestamp(),
            });
          }
        } else if (decision.action === "increment_streak") {
          productsToUpdate.push({
            id: prod.id,
            vendor_missing_streak: decision.nextStreak,
            updated_at: serverTimestamp(),
          });
        } else if (decision.action === "deactivate_zero_stock") {
          const reviewOnlyMode = settings.missing_review_only !== false;
          if (reviewOnlyMode) {
            // Safe Alert-Only Mode: keep product active so quotes never break, flag for admin review
            if (prod.vendor_status !== "missing_review_pending" || Number(prod.vendor_missing_streak || 0) !== decision.nextStreak) {
              productsToUpdate.push({
                id: prod.id,
                vendor_status: "missing_review_pending",
                vendor_missing_streak: decision.nextStreak,
                price_update_source: "Vendor Missing Review",
                updated_at: serverTimestamp(),
              });
            }
          } else {
            deactivatedZeroStock++;
            deactivatedItems.push({
              id: prod.id,
              pid: prodPid,
              title: prod.display_name || prod.technical_name || prod.id,
              stock: 0,
            });
            productsToUpdate.push({
              id: prod.id,
              is_active: false,
              vendor_status: "delisted_deactivated",
              vendor_missing_streak: decision.nextStreak,
              price_update_source: "Vendor Missing (0 Stock)",
              updated_at: serverTimestamp(),
            });
          }
        }
      }
    }

    // Apply Verified Updates (chunked safely for Firestore 500-write batch limit)
    if (productsToUpdate.length > 0) {
      for (let i = 0; i < productsToUpdate.length; i += 400) {
        const batch = adminDb.batch();
        for (const item of productsToUpdate.slice(i, i + 400)) {
          const { id, ...data } = item;
          batch.update(adminDb.collection("products").doc(id), data);
        }
        await batch.commit();
      }
      try {
        // @ts-ignore
        revalidateTag("catalog");
        // @ts-ignore
        revalidateTag("products");
      } catch {}
    }

    // Refresh Existing Pending Staged Items In-Place (Zero Duplicate Cards)
    if (stagedToRefresh.length > 0) {
      for (let i = 0; i < stagedToRefresh.length; i += 400) {
        const refreshBatch = adminDb.batch();
        const chunk = stagedToRefresh.slice(i, i + 400);
        for (const item of chunk) {
          refreshBatch.update(adminDb.collection("staged_products").doc(item.id), item.data);
        }
        await refreshBatch.commit();
      }
    }

    // Stage New Recommendations (capped at 100 per run to prevent flood, deterministic PID doc IDs)
    if (productsToStage.length > 0) {
      const stageBatch = adminDb.batch();
      const cap = Math.min(productsToStage.length, 100);
      for (let i = 0; i < cap; i++) {
        const { _docId, ...payload } = productsToStage[i];
        const ref = _docId
          ? adminDb.collection("staged_products").doc(_docId)
          : adminDb.collection("staged_products").doc();
        stageBatch.set(ref, payload, { merge: true });
      }
      await stageBatch.commit();
    }

    const completedAt = new Date().toISOString();
    const durationMs = Date.now() - startTimeMs;

    // 6. Record Sync Run History in Firestore (Delta-only + TTL expireAt)
    const retentionDays = [30, 60, 90].includes(Number(settings.history_retention_days))
      ? Number(settings.history_retention_days)
      : 60;
    const expireAt = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000);

    const runStatus: "success" | "warning" | "error" =
      isStaleSnapshot || highDriftAlerts > 0 ? "warning" : "success";

    const runRecord: VendorSyncRunRecord = {
      started_at: startedAt,
      completed_at: completedAt,
      expireAt,
      duration_ms: durationMs,
      status: runStatus,
      trigger_type: isManualTrigger
        ? "admin_manual"
        : settings.frequency === "daily"
        ? "cron_daily"
        : "cron_weekly",
      feed_source: feedSource,
      is_stale_snapshot: isStaleSnapshot,
      price_source_mode: settings.price_source_mode || "retail_public",
      source_gst_mode: effectiveSourceGstMode,
      source_price_role: effectiveSourcePriceRole,
      summary: {
        total_evaluated: vendorProducts.length,
        cctv_eligible: vendorProducts.length - rejectedClutter,
        exact_matches: exactMatches,
        safe_updates: safeUpdates,
        high_drift_alerts: highDriftAlerts,
        stock_changes: stockChanges,
        new_recommendations: newRecommendations,
        dismissed_skipped: dismissedSkipped,
        locked_skipped: lockedSkipped,
        deactivated_zero_stock: deactivatedZeroStock,
        kept_active_in_stock: keptActiveInStock,
        rejected_clutter: rejectedClutter,
      },
      updated_items: updatedItems.slice(0, 50),
      unchanged_items: [], // Delta-only: omit unchanged item bloat; count is in summary.exact_matches
      recommended_items: recommendedItems.slice(0, 50),
      deactivated_items: deactivatedItems.slice(0, 50),
      in_stock_delisted_items: inStockDelistedItems.slice(0, 50),
    };

    await adminDb.collection("vendor_sync_runs").add(runRecord);

    // Update Settings with Last Run Telemetry (keeping auto-sync disabled)
    await adminDb.collection("settings").doc("vendor_sync").set(
      {
        ...settings,
        enabled: false,
        frequency: "manual",
        last_run_at: completedAt,
        last_run_status: runStatus,
        last_run_summary: {
          total_scraped: vendorProducts.length,
          updated: updatedItems.length,
          unchanged: exactMatches,
          recommended: newRecommendations,
          rejected_clutter: rejectedClutter,
        },
      },
      { merge: true }
    );

    return NextResponse.json({
      success: true,
      feed_source: feedSource,
      is_stale_snapshot: isStaleSnapshot,
      duration_ms: durationMs,
      summary: runRecord.summary,
      high_drift_alerts: highDriftAlerts,
      message: isStaleSnapshot
        ? `Re-evaluated cached snapshot (${vendorProducts.length} items, ${updatedItems.length} updated). Note: Serverless GET cannot bypass vendor Cloudflare protection directly; run Live Browser Sync for real-time megajaipur.com prices.`
        : `Completed live browser sync: ${updatedItems.length} updated, ${exactMatches} unchanged, ${newRecommendations} recommended, ${rejectedClutter} clutter rejected.`,
    });
  } catch (err: any) {
    console.error("[Auto Vendor Sync Error]:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
