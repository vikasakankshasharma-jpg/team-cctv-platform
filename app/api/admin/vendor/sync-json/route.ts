import { NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";
import { revalidateTag } from "next/cache";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import crypto from "crypto";
import { ApiResponse } from "@/lib/api-response";
import { guessCategory, guessBrand, guessTechnologies, guessResolution, guessChannels, guessRackUHeight, guessCableLength, guessVoltage, guessAmperage, guessWattage } from "@/lib/vendor/ai-parser";
import { mergeSpecKnowledge, deriveProductCapabilitiesFromSpecs } from "@/lib/vendor/spec-brain";
import { classifyCCTVProduct, calculateReverseGST, analyzePriceDrift } from "@/lib/vendor/cctv-domain-filter";
import {
  buildCatalogIndexMaps,
  extractModelCode,
  findSuggestedProductMatchByModel,
  matchCatalogProductByVendorScope,
  normalizeVendorPid,
  resolveActiveSupplierOffer,
} from "@/lib/vendor/pid-matcher";
import { normalizeVendorUrl, resolveVendorSyncPricing } from "@/lib/vendor/vendor-url";
import { extractPackSize } from "@/lib/vendor/pack-pricing";
import {
  hasEquivalentVendorOffer,
  resolveVendorSyncMode,
  shouldSyncVendorPrice,
  shouldSyncVendorStock,
} from "@/lib/vendor/sync-policy";


export async function POST(request: NextRequest) {
  try { await requireAdminApi(); } catch { return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } }); }
  try {
    const { products, overrideCategory, vendorId, vendorName, vendorPrefix, syncMode = "all", matchBy = "auto", priceSourceMode = "retail_prelogin", filterProjectModels = true } = await request.json();

    if (!products || !Array.isArray(products) || products.length === 0) {
      return ApiResponse.badRequest("No products provided");
    }

    if (!adminDb) {
      return ApiResponse.error("Database not initialized", "INTERNAL_ERROR", 500);
    }

    console.log(`[Smart Sync] Syncing ${products.length} pre-parsed items to DB...`);

    // Fetch Live Catalog (Strict Vendor-PID-Only Truth)
    const liveProductsSnapshot = await adminDb.collection('products').get();
    const activeLiveProducts: any[] = [];
    liveProductsSnapshot.forEach(doc => {
        const data = doc.data();
        if (data?.is_deleted === true) return;
        activeLiveProducts.push({ id: doc.id, ...data });
    });
    const catalogMaps = buildCatalogIndexMaps(activeLiveProducts);

    // Load Admin Vendor Sync Source Interpretation Settings (default: public retail GST-paid)
    const syncSettingsDoc = await adminDb.collection('settings').doc('vendor_sync').get();
    const syncSettings: any = syncSettingsDoc.exists ? syncSettingsDoc.data() : {};
    const effectiveSourceGstMode: "pre_gst" | "gst_paid" = syncSettings?.source_gst_mode === "pre_gst" ? "pre_gst" : "gst_paid";
    const effectiveSourcePriceRole: "customer_selling" | "purchase_cost" =
      priceSourceMode === "wholesale_postlogin"
        ? "purchase_cost"
        : (syncSettings?.source_price_role === "purchase_cost" ? "purchase_cost" : "customer_selling");
    const effectiveDriftThreshold = Math.max(1, Math.min(100, Number(syncSettings?.drift_threshold_percent ?? 5)));

    const syncVendorKey = String(vendorId || "default_mcw").trim();
    let syncVendorName = String(vendorName || "").trim();
    if (!syncVendorName && vendorId) {
      const vDoc = await adminDb.collection("vendors").doc(String(vendorId)).get();
      if (vDoc.exists) syncVendorName = String(vDoc.data()?.name || "").trim();
    }
    if (!syncVendorName) {
      syncVendorName = syncVendorKey === "default_mcw" ? "Mega Compu World" : syncVendorKey;
    }

    // Fetch Staged Catalog for Deduplication (Vendor-Scoped Normalized PID)
    const stagedProductsSnapshot = await adminDb.collection('staged_products').get();
    const stagedCatalog = new Set<string>();
    const pendingStagedByPid = new Map<string, string>();
    const stagedCatalogBySku = new Set<string>();
    const stagedCatalogByTitle = new Set<string>();
    stagedProductsSnapshot.forEach(doc => {
        const data = doc.data();
        const normalizedStagedPid = normalizeVendorPid(data.vendor_product_id);
        const docVendorKey = String(data.vendor_id || "default_mcw").trim();
        if (normalizedStagedPid) {
          stagedCatalog.add(`${docVendorKey}:${normalizedStagedPid}`);
          if (data.status === "pending" && !pendingStagedByPid.has(`${docVendorKey}:${normalizedStagedPid}`)) {
            pendingStagedByPid.set(`${docVendorKey}:${normalizedStagedPid}`, doc.id);
          }
        }
        const normalizedStagedSku = normalizeVendorPid(data.internal_sku);
        if (normalizedStagedSku) {
            stagedCatalogBySku.add(normalizedStagedSku);
        }
        if (data.raw_title) {
            stagedCatalogByTitle.add(data.raw_title.trim().toLowerCase());
        }
    });
    const seenStagePids = new Set<string>();

    // Fetch Specification Knowledge Base & merge with System Brain defaults
    const specKnowledgeSnapshot = await adminDb.collection('specification_knowledge').get();
    const mergedKnowledge = mergeSpecKnowledge(
        specKnowledgeSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
    );

    const productsToStage: any[] = [];
    const productsToUpdate: any[] = [];
    let filteredProjectCount = 0;

    for (const prod of products) {
        if (!prod.title) continue;

        // PROJECT MODEL & ZERO-PRICE AUTOMATIC SHIELD
        const rawScrapedPrice = Number(prod.baseCost || 0);
        const titleLower = (prod.title || "").toLowerCase();
        const brandLower = (prod.brand || "").toLowerCase();
        const pidLower = (prod.vendorProductId || "").toLowerCase();
        const isProject = titleLower.includes("project") || brandLower.includes("project") || pidLower.includes("project");
        const isZeroPrice = rawScrapedPrice <= 0 && prod.inStock !== false;

        if (filterProjectModels && (isProject || isZeroPrice)) {
            filteredProjectCount++;
            continue;
        }

        const titleHash = crypto.createHash('md5').update(prod.title).digest('hex').substring(0, 8).toUpperCase();
        const internalSku = (vendorPrefix || "VND") + "-" + titleHash;
        const vendorProductId = normalizeVendorPid(prod.vendorProductId || prod.pid || prod.vendor_product_id);
        
        let existingProduct;
        let isAlreadyStaged = false;
        
        const stagedPidKey = vendorProductId ? `${syncVendorKey}:${vendorProductId}` : "";
        if (matchBy === "vendor_id") {
            const scoped = matchCatalogProductByVendorScope(
                { vendorId: vendorId || null, vendorPid: vendorProductId },
                activeLiveProducts
            );
            existingProduct = scoped.matched;
            isAlreadyStaged = stagedPidKey ? (stagedCatalog.has(stagedPidKey) || seenStagePids.has(stagedPidKey)) : false;
        } else if (matchBy === "internal_sku") {
            existingProduct = catalogMaps.byInternalSku?.get(normalizeVendorPid(internalSku));
            isAlreadyStaged = stagedCatalogBySku.has(normalizeVendorPid(internalSku));
        } else if (matchBy === "title") {
            const titleKey = prod.title.trim().toLowerCase();
            existingProduct = catalogMaps.byTitle?.get(titleKey);
            isAlreadyStaged = stagedCatalogByTitle.has(titleKey);
        } else {
            // "auto" mode: Vendor-Scoped PID-Only Truth Rule
            const scoped = matchCatalogProductByVendorScope(
                { vendorId: vendorId || null, vendorPid: vendorProductId, rawTitle: prod.title, internalSku },
                activeLiveProducts
            );
            existingProduct = scoped.matched;
            if (stagedPidKey) {
                isAlreadyStaged = stagedCatalog.has(stagedPidKey) || seenStagePids.has(stagedPidKey);
            } else {
                isAlreadyStaged = stagedCatalogBySku.has(normalizeVendorPid(internalSku));
            }
        }

        // SUPREME GROUND TRUTH INVARIANT:
        // If product is already in our inventory, it is ALWAYS allowed & sovereign (admin-approved).
        // For new unlisted items, the CCTV domain filter shields against non-surveillance consumer clutter.
        const cctvClassification = classifyCCTVProduct(
            prod.title,
            prod.sourceUrl || "",
            overrideCategory,
            existingProduct ? { isListedInInventory: true, inventoryCategory: existingProduct.category, matchedId: existingProduct.id } : undefined
        );

        if (!existingProduct && !cctvClassification.is_cctv_eligible && !overrideCategory) {
            continue;
        }
        
        if (existingProduct) {
            if (syncMode === 'new_only') continue;
            const prodSyncMode = resolveVendorSyncMode(existingProduct);
            if (!shouldSyncVendorPrice(prodSyncMode)) continue;
            const allowStockSync = shouldSyncVendorStock(prodSyncMode, existingProduct.manually_deactivated);

            let needsUpdate = false;
            const updatePayload: any = {};
            const liveVendorPrice = Number(prod.baseCost || 0);
            const normalizedUrl = normalizeVendorUrl(prod.productUrl || prod.product_url || prod.url);
            const margin = Number(existingProduct.margin_percentage || 20);
            const gstRate = existingProduct.gst_rate !== undefined ? Number(existingProduct.gst_rate) : 18;
            const resolved = liveVendorPrice > 0
              ? resolveVendorSyncPricing({
                  rawPrice: liveVendorPrice,
                  gstRate,
                  marginPercent: margin,
                  sourceGstMode: effectiveSourceGstMode,
                  sourcePriceRole: effectiveSourcePriceRole,
                })
              : null;

            const nextOffers: Record<string, any> = { ...(existingProduct.vendor_offers || {}) };
            const legacyPid = normalizeVendorPid(existingProduct.vendor_product_id || existingProduct.vendor_pid);
            const legacyVendorKey = String(existingProduct.vendor_id || "default_mcw").trim();
            const legacyVendorName = existingProduct.vendor_name || (legacyVendorKey === "default_mcw" ? "Mega Compu World" : legacyVendorKey);
            if (legacyPid && !nextOffers[legacyVendorKey] && !hasEquivalentVendorOffer(nextOffers, legacyVendorName, legacyPid)) {
                nextOffers[legacyVendorKey] = {
                    vendor_id: legacyVendorKey,
                    vendor_name: legacyVendorName,
                    vendor_pid: legacyPid,
                    ...(existingProduct.vendor_product_url ? { vendor_url: existingProduct.vendor_product_url } : {}),
                    base_cost: Number(existingProduct.base_cost || 0),
                    unit_price: Number(existingProduct.unit_price || 0),
                    in_stock: existingProduct.is_active !== false,
                    last_synced_at: new Date().toISOString(),
                };
            }
            const offerPid = vendorProductId || legacyPid;
            if (offerPid) {
                nextOffers[syncVendorKey] = {
                    vendor_id: syncVendorKey,
                    vendor_name: syncVendorName,
                    vendor_pid: offerPid,
                    ...(normalizedUrl ? { vendor_url: normalizedUrl } : (nextOffers[syncVendorKey]?.vendor_url ? { vendor_url: nextOffers[syncVendorKey].vendor_url } : {})),
                    base_cost: resolved ? resolved.base_cost : Number(nextOffers[syncVendorKey]?.base_cost ?? existingProduct.base_cost ?? 0),
                    unit_price: resolved ? resolved.unit_price : Number(nextOffers[syncVendorKey]?.unit_price ?? existingProduct.unit_price ?? 0),
                    in_stock: prod.inStock !== false,
                    last_synced_at: new Date().toISOString(),
                    source_mode: priceSourceMode === "wholesale_postlogin" ? "dealer_b2b" : "retail_public",
                };
                updatePayload.vendor_offers = nextOffers;
                needsUpdate = true;
            }

            const selectionMode = existingProduct.supplier_selection_mode === "manual_pinned" ? "manual_pinned" : "auto_lowest_in_stock";
            const activeOffer = resolveActiveSupplierOffer(
                nextOffers,
                selectionMode,
                existingProduct.active_supplier_vendor_id || existingProduct.vendor_id
            );
            const targetUnitPrice = activeOffer ? activeOffer.unit_price : (resolved ? resolved.unit_price : Number(existingProduct.unit_price || 0));
            const targetBaseCost = activeOffer ? activeOffer.base_cost : (resolved ? resolved.base_cost : Number(existingProduct.base_cost || 0));
            const targetInStock = activeOffer ? activeOffer.in_stock : (prod.inStock !== false);

            if (activeOffer) {
                if (existingProduct.active_supplier_vendor_id !== activeOffer.vendor_id) {
                    updatePayload.active_supplier_vendor_id = activeOffer.vendor_id;
                    updatePayload.vendor_id = activeOffer.vendor_id;
                    updatePayload.vendor_product_id = activeOffer.vendor_pid;
                    updatePayload.vendor_pid = activeOffer.vendor_pid;
                    if (activeOffer.vendor_url) updatePayload.vendor_product_url = activeOffer.vendor_url;
                    needsUpdate = true;
                }
            }

            if (resolved || activeOffer) {
                const currentPrice = Number(existingProduct.unit_price || existingProduct.base_cost || 0);
                const drift = analyzePriceDrift(currentPrice, targetUnitPrice, existingProduct.is_active !== targetInStock, effectiveDriftThreshold);

                if (drift.drift_amount !== 0 || existingProduct.price_storage_basis !== "ex_gst") {
                    const shouldAutoApply =
                        Boolean(syncSettings?.auto_apply_safe_updates) &&
                        drift.status === "SAFE_AUTO_UPDATE";

                    if (shouldAutoApply) {
                        updatePayload.unit_price = targetUnitPrice;
                        updatePayload.base_cost = targetBaseCost;
                        updatePayload.price_storage_basis = "ex_gst";
                        updatePayload.price_updated_at = serverTimestamp();
                        updatePayload.price_update_source = "Vendor HTML";
                        updatePayload.previous_unit_price = currentPrice;
                        updatePayload.last_price_drift_percent = drift.drift_percent;
                        updatePayload.has_significant_price_drift = false;

                        // Statutory Reverse GST breakup on GST-Paid retail customer price
                        const targetGstPaid = Math.round(targetUnitPrice * (1 + gstRate / 100));
                        const gstBreakup = calculateReverseGST(targetGstPaid);
                        updatePayload.taxable_base = gstBreakup.taxable_base;
                        updatePayload.cgst_9 = gstBreakup.cgst_9;
                        updatePayload.sgst_9 = gstBreakup.sgst_9;
                        updatePayload.total_gst = gstBreakup.total_gst;
                        updatePayload.is_gst_reconciled = gstBreakup.is_reconciled;
                    } else {
                        // Strict && drift gate: hold high-drift or auto-apply-disabled price updates for Admin review
                        updatePayload.pending_unit_price = targetUnitPrice;
                        updatePayload.pending_base_cost = targetBaseCost;
                        updatePayload.last_price_drift_percent = drift.drift_percent;
                        updatePayload.has_significant_price_drift = drift.has_significant_drift;
                        updatePayload.price_drift_alert = drift.alert_message || "Price change held for manual review";
                    }

                    needsUpdate = true;
                }
            }
            if (allowStockSync && (existingProduct.is_active !== targetInStock || existingProduct.stock_status !== (targetInStock ? "in_stock" : "out_of_stock"))) {
                updatePayload.is_active = targetInStock;
                updatePayload.stock_status = targetInStock ? "in_stock" : "out_of_stock";
                updatePayload.vendor_status = targetInStock ? "active" : "out_of_stock";
                needsUpdate = true;
            }
            if (allowStockSync && (existingProduct.vendor_status === "delisted_deactivated" || Number(existingProduct.vendor_missing_streak || 0) > 0)) {
                updatePayload.vendor_status = targetInStock ? "active" : "out_of_stock";
                updatePayload.vendor_missing_streak = 0;
                needsUpdate = true;
            }
            if (normalizedUrl && !existingProduct.vendor_product_url) {
                updatePayload.vendor_product_url = normalizedUrl;
                needsUpdate = true;
            }
            if (!existingProduct.internal_sku) {
                updatePayload.internal_sku = internalSku;
                needsUpdate = true;
            }
            if ((!existingProduct.vendor_product_id || !existingProduct.vendor_pid) && vendorProductId) {
                updatePayload.vendor_product_id = vendorProductId;
                updatePayload.vendor_pid = vendorProductId;
                needsUpdate = true;
            }
            
            if (needsUpdate) {
                productsToUpdate.push({
                    id: existingProduct.id,
                    ...updatePayload,
                    updated_at: serverTimestamp()
                });
            }
        } else {
            if (syncMode === 'updates_only') continue;
            if (isAlreadyStaged) continue;

            let finalCategory = "unidentified";
            
            // 1. AI Dynamic Learning (Check Live Catalog for similar past items)
            const titleWords = prod.title.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').slice(0, 3).join(' ');
            let learnedCategory = null;
            if (titleWords.length > 5) {
                for (const liveProd of activeLiveProducts) {
                    if (liveProd.category && liveProd.display_name) {
                        const liveTitleWords = liveProd.display_name.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').slice(0, 3).join(' ');
                        if (titleWords === liveTitleWords) {
                            learnedCategory = liveProd.category;
                            break;
                        }
                    }
                }
            }

            if (stagedPidKey) seenStagePids.add(stagedPidKey);
            productsToStage.push({
                prod,
                internalSku,
                vendorProductId,
                learnedCategory
            });
        }
    }

    // Fast synchronous parsing using CCTV Domain Filter and reverse GST calculator.
    const stagedResults = productsToStage.map((item) => {
        const rawPrice = Number(item.prod.baseCost || 0);
        const margin = 20;
        const resolved = resolveVendorSyncPricing({
            rawPrice,
            gstRate: 18,
            marginPercent: margin,
            sourceGstMode: effectiveSourceGstMode,
            sourcePriceRole: effectiveSourcePriceRole,
        });
        const finalUnitPrice = resolved.unit_price;
        const finalBaseCost = resolved.base_cost;

        const gstBreakup = calculateReverseGST(resolved.customer_gst_paid);
        const classification = classifyCCTVProduct(item.prod.title, item.prod.sourceUrl || "", overrideCategory || item.learnedCategory);
        const normalizedStagedUrl = normalizeVendorUrl(item.prod.productUrl || item.prod.product_url || item.prod.url);

        const modelCode = extractModelCode(item.prod.title);
        const detectedPackSize = extractPackSize(item.prod.title);
        const modelSuggestion = findSuggestedProductMatchByModel(item.prod.title, activeLiveProducts);
        const docPrefix = vendorId ? `pid_${vendorId}_${item.vendorProductId}` : `pid_${item.vendorProductId}`;

        return {
            _docId: item.vendorProductId ? docPrefix : undefined,
            status: "pending",
            raw_title: item.prod.title,
            vendor_product_id: item.vendorProductId,
            ...(normalizedStagedUrl ? { vendor_product_url: normalizedStagedUrl } : {}),
            internal_sku: item.internalSku,
            vendor_id: vendorId || null,
            vendor_name: syncVendorName,
            ...(modelCode ? { model_code: modelCode } : {}),
            ...(detectedPackSize ? { pack_size: detectedPackSize } : {}),
            ...(modelSuggestion ? {
                suggested_product_id: modelSuggestion.product.id,
                suggested_product_name: modelSuggestion.product.display_name,
                suggested_product_sku: modelSuggestion.product.internal_sku || null,
                suggested_match_reason: modelSuggestion.reason,
            } : {}),
            in_stock: item.prod.inStock !== false,
            is_cctv_eligible: classification.is_cctv_eligible,
            category: overrideCategory || classification.category || item.learnedCategory || guessCategory(item.prod.title) || "unidentified",
            brand: classification.metadata.brand || guessBrand(item.prod.title) || null,
            technology: classification.metadata.technology || null,
            form_factor: classification.metadata.form_factor || null,
            technologies: (() => {
                const resolvedCat = overrideCategory || classification.category || item.learnedCategory || guessCategory(item.prod.title) || "unidentified";
                return guessTechnologies(item.prod.title, mergedKnowledge, resolvedCat) || [];
            })(),
            features: (() => {
                const resolvedCat = overrideCategory || classification.category || item.learnedCategory || guessCategory(item.prod.title) || "unidentified";
                const techs = guessTechnologies(item.prod.title, mergedKnowledge, resolvedCat) || [];
                return deriveProductCapabilitiesFromSpecs(techs, mergedKnowledge).features;
            })(),
            resolution_mp: classification.metadata.resolution_mp || guessResolution(item.prod.title) || null,
            channels: classification.metadata.channels || guessChannels(item.prod.title) || null,
            storage_capacity: classification.metadata.storage_capacity || null,
            is_surveillance_grade: classification.metadata.is_surveillance_grade || false,
            weatherproof_rating: classification.metadata.weatherproof_rating || null,
            audio_feature: classification.metadata.audio_feature || null,
            rack_u_height: guessRackUHeight(item.prod.title) || null,
            cable_length_m: classification.metadata.cable_specs.length_m || guessCableLength(item.prod.title) || null,
            power_voltage_v: classification.metadata.power_specs.voltage_v || guessVoltage(item.prod.title) || null,
            power_amperage_a: classification.metadata.power_specs.amperage_a || guessAmperage(item.prod.title) || null,
            power_wattage_w: classification.metadata.power_specs.wattage_w || guessWattage(item.prod.title) || null,
            unit_price: finalUnitPrice,
            base_cost: finalBaseCost,
            margin_percentage: margin,
            taxable_base: gstBreakup.taxable_base,
            cgst_9: gstBreakup.cgst_9,
            sgst_9: gstBreakup.sgst_9,
            total_gst: gstBreakup.total_gst,
            is_gst_reconciled: gstBreakup.is_reconciled,
            ai_confidence_score: classification.confidence_score,
            ai_reasoning: classification.is_cctv_eligible ? "Verified CCTV Installation Hardware" : null,
            image_url: item.prod.imgUrl || "",
            created_at: serverTimestamp()
        };
    });

    // Process Updates in Batches
    if (productsToUpdate.length > 0) {
        const updateBatches = [];
        let updateBatch = adminDb.batch();
        let count = 0;
        productsToUpdate.forEach((prod) => {
            const { id, ...payload } = prod;
            updateBatch.update(adminDb!.collection('products').doc(id), payload);
            count++;
            if (count === 500) {
                updateBatches.push(updateBatch.commit());
                updateBatch = adminDb!.batch();
                count = 0;
            }
        });
        if (count > 0) updateBatches.push(updateBatch.commit());
        await Promise.all(updateBatches);
    }

    // Staging clear should happen client side before chunking, removed here to prevent wiping out chunks

    // Process Staging in Batches
    if (productsToStage.length > 0) {
        // Upload new staging
        const writeBatches = [];
        let writeBatch = adminDb.batch();
        let writeCount = 0;
        productsToStage.forEach(() => {}); // Removed, processing stagedResults instead

        stagedResults.forEach((product) => {
            const { _docId, ...payload } = product as any;
            const ref = _docId
                ? adminDb!.collection('staged_products').doc(_docId)
                : adminDb!.collection('staged_products').doc();
            writeBatch.set(ref, payload, { merge: true });
            writeCount++;
            if (writeCount === 500) {
                writeBatches.push(writeBatch.commit());
                writeBatch = adminDb!.batch();
                writeCount = 0;
            }
        });
        if (writeCount > 0) writeBatches.push(writeBatch.commit());
        await Promise.all(writeBatches);
    }

    if (productsToUpdate.length > 0 || productsToStage.length > 0) {
        try {
            revalidateTag("catalog", "max");
            revalidateTag("products", "max");
        } catch {}
    }

    return ApiResponse.success({
      message: "Sync completed",
      totalParsed: products.length,
      stagedCount: productsToStage.length,
      updatedCount: productsToUpdate.length,
      filteredProjectCount
    });

  } catch (error: any) {
    console.error("Upload error:", error);
    return ApiResponse.error("Upload failed", "INTERNAL_ERROR", 500, error.message);
  }
}
