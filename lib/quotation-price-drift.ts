import type { QuotationProfitBreakup, ItemProfitDetail } from "./quotation-profit";

export interface QuoteItemPriceDrift {
  product_id: string;
  name: string;
  category: string;
  is_service: boolean;
  qty: number;
  old_unit_cost: number;
  new_unit_cost: number;
  cost_diff_per_unit: number;
  cost_diff_total: number;
  old_unit_sell: number;
  new_unit_sell: number;
  sell_diff_per_unit: number;
  sell_diff_total: number;
  has_cost_change: boolean;
  has_sell_change: boolean;
  has_change: boolean;
  source_note: string;
}

export interface QuotePriceDriftReport {
  has_any_drift: boolean;
  changed_items_count: number;
  is_within_lock_in: boolean;
  lock_in_days_total: number;
  lock_in_days_remaining: number;
  lock_in_expires_at: string | null;
  old_total_cost: number;
  new_total_cost: number;
  total_cost_delta: number;
  old_total_sell: number;
  new_total_sell: number;
  total_sell_delta: number;
  old_gross_profit: number;
  recalculated_gross_profit: number;
  old_net_profit: number;
  recalculated_net_profit: number;
  recalculated_net_margin_percent: number;
  evaluated_at: string;
  items: QuoteItemPriceDrift[];
}

function normalizeExGstToGstPaid(item: Record<string, any>, defaultGstRate = 18): Record<string, any> {
  if (!item || item.price_storage_basis !== "ex_gst") return item;
  const rawGst = Number(item.gst_rate ?? defaultGstRate);
  const gstRate = Number.isFinite(rawGst) && rawGst > 0 ? rawGst : defaultGstRate;
  const factor = 1 + gstRate / 100;
  const scale = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v * factor) : v;

  return {
    ...item,
    unit_price: scale(item.unit_price),
    base_cost: scale(item.base_cost),
    cost_price: scale(item.cost_price),
    per_meter_price: scale(item.per_meter_price),
    price_storage_basis: "gst_paid",
  };
}

function toMs(val: unknown): number | null {
  if (!val) return null;
  if (typeof (val as any)?.toDate === "function") {
    return (val as any).toDate().getTime();
  }
  const t = new Date(String(val)).getTime();
  return Number.isFinite(t) ? t : null;
}

export function computeQuotePriceDrift(params: {
  quoteData: Record<string, any>;
  profitBreakup: QuotationProfitBreakup;
  currentProducts: Record<string, any>[];
  currentAddons: Record<string, any>[];
  currentSettings?: Record<string, any> | null;
  now?: Date;
}): QuotePriceDriftReport {
  const {
    quoteData,
    profitBreakup,
    currentProducts = [],
    currentAddons = [],
    currentSettings = {},
    now = new Date(),
  } = params;

  const settings = currentSettings || {};
  const gstRate = Number(settings.gst_rate ?? 18);

  const productMap = new Map<string, Record<string, any>>();
  for (const p of currentProducts) {
    if (p?.id) productMap.set(String(p.id), normalizeExGstToGstPaid(p, gstRate));
  }
  const addonMap = new Map<string, Record<string, any>>();
  for (const a of currentAddons) {
    if (a?.id) addonMap.set(String(a.id), normalizeExGstToGstPaid(a, gstRate));
  }

  const driftItems: QuoteItemPriceDrift[] = [];
  let totalCostDelta = 0;
  let totalSellDelta = 0;

  for (const it of profitBreakup.items as ItemProfitDetail[]) {
    const pid = String(it.product_id || "");
    const qty = Number(it.qty || 1);
    const oldUnitCost = Number(it.unit_cost || 0);
    const oldUnitSell = Number(it.unit_price || 0);

    let newUnitCost = oldUnitCost;
    let newUnitSell = oldUnitSell;
    let sourceNote = "Locked Snapshot";

    const matchedProd = productMap.get(pid) || addonMap.get(pid);

    if (matchedProd) {
      const catSell = Number(matchedProd.unit_price ?? matchedProd.price ?? oldUnitSell);
      const catCost = Number(matchedProd.base_cost ?? matchedProd.cost_price ?? oldUnitCost);

      // Handle per-meter cable line items vs bundle products
      const perMeterSell = Number(matchedProd.per_meter_price || 0);
      if (
        (matchedProd.category === "cable" || it.category === "cable") &&
        perMeterSell > 0 &&
        catSell > 0 &&
        oldUnitSell < catSell * 0.5
      ) {
        newUnitSell = perMeterSell;
        const bundleMeters = Number(matchedProd.roll_length_meters || matchedProd.bundle_meters || 90);
        const derivedCostPerMeter =
          Number(matchedProd.cost_per_meter || 0) ||
          (bundleMeters > 0 && catCost > 0 ? Math.round((catCost / bundleMeters) * 100) / 100 : oldUnitCost);
        newUnitCost = derivedCostPerMeter;
        sourceNote = "Live Cable Rate (per m)";
      } else {
        if (Number.isFinite(catSell) && catSell > 0) newUnitSell = catSell;
        if (Number.isFinite(catCost) && catCost >= 0 && (matchedProd.base_cost !== undefined || matchedProd.cost_price !== undefined)) {
          newUnitCost = catCost;
        }
        sourceNote = "Live Product Catalog";
      }
    } else if (pid === "travel_fee") {
      const liveVisit = Number(settings.visit_charge ?? oldUnitSell);
      const payoutPct = Number(settings.travel_fee_payout_percent ?? 85);
      newUnitSell = liveVisit;
      newUnitCost = Math.round(liveVisit * (payoutPct / 100));
      sourceNote = "Live Settings (Site Visit)";
    } else if (pid === "labor_visit_charge") {
      const liveVisit = Number(settings.labor_no_cabling_visit_charge ?? settings.visit_charge ?? oldUnitSell);
      const liveVisitCost = Number(settings.cost_labor_visit_charge ?? oldUnitCost);
      newUnitSell = liveVisit;
      newUnitCost = liveVisitCost;
      sourceNote = "Live Settings (Mobilization)";
    } else if (pid.includes("labor") || it.category === "service") {
      const lower = `${pid} ${it.name || ""}`.toLowerCase();
      if (lower.includes("wireless") || lower.includes("wifi")) {
        if (settings.labor_wireless_per_cam !== undefined) newUnitSell = Number(settings.labor_wireless_per_cam);
        if (settings.cost_labor_wireless_per_cam !== undefined) newUnitCost = Number(settings.cost_labor_wireless_per_cam);
        sourceNote = "Live Settings (Wireless Labor)";
      } else if (lower.includes("ip")) {
        if (settings.labor_ip_per_cam !== undefined) newUnitSell = Number(settings.labor_ip_per_cam);
        if (settings.cost_labor_ip_per_cam !== undefined) newUnitCost = Number(settings.cost_labor_ip_per_cam);
        sourceNote = "Live Settings (IP Labor)";
      } else if (lower.includes("hd") || lower.includes("analog")) {
        if (settings.labor_hd_per_cam !== undefined) newUnitSell = Number(settings.labor_hd_per_cam);
        if (settings.cost_labor_hd_per_cam !== undefined) newUnitCost = Number(settings.cost_labor_hd_per_cam);
        sourceNote = "Live Settings (HD Labor)";
      } else if (lower.includes("conduit") && settings.conduit_cost_per_meter !== undefined) {
        newUnitSell = Number(settings.conduit_cost_per_meter);
        if (settings.cost_conduit_per_meter !== undefined) newUnitCost = Number(settings.cost_conduit_per_meter);
        sourceNote = "Live Settings (Conduit)";
      }
    }

    const costDiffPerUnit = Math.round((newUnitCost - oldUnitCost) * 100) / 100;
    const costDiffTotal = Math.round(costDiffPerUnit * qty * 100) / 100;
    const sellDiffPerUnit = Math.round((newUnitSell - oldUnitSell) * 100) / 100;
    const sellDiffTotal = Math.round(sellDiffPerUnit * qty * 100) / 100;

    const hasCostChange = Math.abs(costDiffTotal) >= 1;
    const hasSellChange = Math.abs(sellDiffTotal) >= 1;
    const hasChange = hasCostChange || hasSellChange;

    if (hasCostChange) totalCostDelta += costDiffTotal;
    if (hasSellChange) totalSellDelta += sellDiffTotal;

    driftItems.push({
      product_id: pid,
      name: it.name,
      category: it.category,
      is_service: it.is_service,
      qty,
      old_unit_cost: Math.round(oldUnitCost * 100) / 100,
      new_unit_cost: Math.round(newUnitCost * 100) / 100,
      cost_diff_per_unit: costDiffPerUnit,
      cost_diff_total: costDiffTotal,
      old_unit_sell: Math.round(oldUnitSell * 100) / 100,
      new_unit_sell: Math.round(newUnitSell * 100) / 100,
      sell_diff_per_unit: sellDiffPerUnit,
      sell_diff_total: sellDiffTotal,
      has_cost_change: hasCostChange,
      has_sell_change: hasSellChange,
      has_change: hasChange,
      source_note: sourceNote,
    });
  }

  const changedItemsCount = driftItems.filter((d) => d.has_change).length;
  totalCostDelta = Math.round(totalCostDelta * 100) / 100;
  totalSellDelta = Math.round(totalSellDelta * 100) / 100;

  // 7-day lock-in window check
  const lockInDaysTotal = Number(settings.quote_validity_days ?? 7) || 7;
  const createdMs = toMs(quoteData?.created_at || quoteData?.createdAt || quoteData?.generatedAt);
  const explicitExpiresMs = toMs(quoteData?.expires_at);
  const lockEndMs = explicitExpiresMs ?? (createdMs !== null ? createdMs + lockInDaysTotal * 86400000 : null);
  const nowMs = now.getTime();
  const statusUpper = String(quoteData?.status || quoteData?.leadStatus || "").toUpperCase();
  const isClosed = ["CANCELLED", "LOST", "EXPIRED", "ARCHIVED"].includes(statusUpper);
  const isWithinLockIn = !isClosed && lockEndMs !== null && nowMs <= lockEndMs;
  const lockInDaysRemaining =
    lockEndMs !== null && nowMs <= lockEndMs
      ? Math.max(0, Math.ceil((lockEndMs - nowMs) / 86400000))
      : 0;

  const oldTotalCost = Number(profitBreakup.overall.cost || 0);
  const newTotalCost = Math.max(0, Math.round((oldTotalCost + totalCostDelta) * 100) / 100);
  const oldTotalSell = Number(profitBreakup.overall.revenue || 0);
  const newTotalSell = Math.max(0, Math.round((oldTotalSell + totalSellDelta) * 100) / 100);

  const oldGrossProfit = Number(profitBreakup.overall.profit || 0);
  const recalculatedGrossProfit = Math.round((oldGrossProfit - totalCostDelta) * 100) / 100;
  const oldNetProfit = Number(profitBreakup.overheads?.net_profit ?? oldGrossProfit);
  const recalculatedNetProfit = Math.round((oldNetProfit - totalCostDelta) * 100) / 100;
  const recalculatedNetMarginPercent =
    oldTotalSell > 0 ? Math.round((recalculatedNetProfit / oldTotalSell) * 1000) / 10 : 0;

  return {
    has_any_drift: changedItemsCount > 0,
    changed_items_count: changedItemsCount,
    is_within_lock_in: isWithinLockIn,
    lock_in_days_total: lockInDaysTotal,
    lock_in_days_remaining: lockInDaysRemaining,
    lock_in_expires_at: lockEndMs !== null ? new Date(lockEndMs).toISOString() : null,
    old_total_cost: oldTotalCost,
    new_total_cost: newTotalCost,
    total_cost_delta: totalCostDelta,
    old_total_sell: oldTotalSell,
    new_total_sell: newTotalSell,
    total_sell_delta: totalSellDelta,
    old_gross_profit: oldGrossProfit,
    recalculated_gross_profit: recalculatedGrossProfit,
    old_net_profit: oldNetProfit,
    recalculated_net_profit: recalculatedNetProfit,
    recalculated_net_margin_percent: recalculatedNetMarginPercent,
    evaluated_at: now.toISOString(),
    items: driftItems,
  };
}

export interface LockInAffectedQuote {
  quote_id: string;
  customer_name: string;
  days_remaining: number;
  qty: number;
  old_unit_cost: number;
  new_unit_cost: number;
  cost_delta: number;
  profit_impact: number;
  sell_delta: number;
}

export interface LockInExposureReport {
  affected_quotes_count: number;
  affected_units_count: number;
  total_profit_loss_impact: number;
  total_cost_delta: number;
  total_sell_delta: number;
  lock_in_days_total: number;
  affected_quotes: LockInAffectedQuote[];
}

export function calculateLockInExposure(params: {
  quotes: Record<string, any>[];
  targetType: "product" | "service";
  productId?: string;
  newUnitCost?: number;
  newUnitSell?: number;
  priceStorageBasis?: string;
  gstRate?: number;
  serviceUpdates?: Record<string, number>;
  currentSettings?: Record<string, any> | null;
  now?: Date;
}): LockInExposureReport {
  const {
    quotes = [],
    targetType,
    productId,
    newUnitCost,
    newUnitSell,
    priceStorageBasis,
    gstRate = 18,
    serviceUpdates = {},
    currentSettings = {},
    now = new Date(),
  } = params;

  const settings = { ...(currentSettings || {}), ...serviceUpdates };
  const lockInDaysTotal = Number(settings.quote_validity_days ?? 7) || 7;
  const nowMs = now.getTime();
  const scaleFactor = priceStorageBasis === "ex_gst" ? 1 + (Number(gstRate || 18) / 100) : 1;
  const normalizedNewCost =
    typeof newUnitCost === "number" && Number.isFinite(newUnitCost)
      ? Math.round(newUnitCost * scaleFactor)
      : undefined;
  const normalizedNewSell =
    typeof newUnitSell === "number" && Number.isFinite(newUnitSell)
      ? Math.round(newUnitSell * scaleFactor)
      : undefined;

  const affectedQuotes: LockInAffectedQuote[] = [];
  let affectedUnitsCount = 0;
  let totalCostDelta = 0;
  let totalSellDelta = 0;

  for (const q of quotes) {
    const statusUpper = String(q?.status || q?.leadStatus || "").toUpperCase();
    // Skip closed, paid/booked, or expired quotes — focus on pending 7-day locked quotes
    if (["PAID", "BOOKED", "WON", "COMPLETED", "CANCELLED", "LOST", "EXPIRED", "ARCHIVED"].includes(statusUpper)) {
      continue;
    }
    if (q?.isPaid || q?.payment_id || q?.advance_paid) continue;

    const createdMs = toMs(q?.created_at || q?.createdAt || q?.generatedAt);
    const explicitExpiresMs = toMs(q?.expires_at);
    const lockEndMs = explicitExpiresMs ?? (createdMs !== null ? createdMs + lockInDaysTotal * 86400000 : null);
    if (lockEndMs === null || nowMs > lockEndMs) continue;

    const daysRemaining = Math.max(1, Math.ceil((lockEndMs - nowMs) / 86400000));
    const items: any[] = q?.items || q?.configuration_snapshot || q?.pricingSnapshot?.items || [];
    if (!Array.isArray(items) || items.length === 0) continue;

    let quoteCostDelta = 0;
    let quoteSellDelta = 0;
    let quoteQty = 0;
    let sampleOldCost = 0;
    let sampleNewCost = 0;

    for (const it of items) {
      const pid = String(it?.product_id || it?.id || "");
      const qty = Number(it?.qty || 1);
      const oldCost = Number(it?.base_cost_at_quote ?? it?.base_cost ?? it?.unit_cost ?? 0);
      const oldSell = Number(it?.unit_price ?? 0);

      if (targetType === "product" && productId && pid === productId) {
        const effNewCost = normalizedNewCost !== undefined ? normalizedNewCost : oldCost;
        const effNewSell = normalizedNewSell !== undefined ? normalizedNewSell : oldSell;
        const cDelta = (effNewCost - oldCost) * qty;
        const sDelta = (effNewSell - oldSell) * qty;
        if (Math.abs(cDelta) >= 1 || Math.abs(sDelta) >= 1) {
          quoteCostDelta += cDelta;
          quoteSellDelta += sDelta;
          quoteQty += qty;
          sampleOldCost = oldCost;
          sampleNewCost = effNewCost;
        }
      } else if (targetType === "service") {
        const lower = `${pid} ${it?.display_name || it?.name || ""}`.toLowerCase();
        let effNewCost = oldCost;
        let effNewSell = oldSell;
        let matchedService = false;

        if (pid === "travel_fee" && (serviceUpdates.visit_charge !== undefined || serviceUpdates.travel_fee_payout_percent !== undefined)) {
          effNewSell = Number(settings.visit_charge ?? oldSell);
          effNewCost = Math.round(effNewSell * (Number(settings.travel_fee_payout_percent ?? 85) / 100));
          matchedService = true;
        } else if (pid === "labor_visit_charge" && (serviceUpdates.labor_no_cabling_visit_charge !== undefined || serviceUpdates.cost_labor_visit_charge !== undefined)) {
          effNewSell = Number(settings.labor_no_cabling_visit_charge ?? oldSell);
          effNewCost = Number(settings.cost_labor_visit_charge ?? oldCost);
          matchedService = true;
        } else if ((pid.includes("labor") || it?.category === "service") && (lower.includes("wireless") || lower.includes("wifi"))) {
          if (serviceUpdates.labor_wireless_per_camera !== undefined || serviceUpdates.cost_labor_wireless_per_camera !== undefined) {
            effNewSell = Number(settings.labor_wireless_per_camera ?? oldSell);
            effNewCost = Number(settings.cost_labor_wireless_per_camera ?? oldCost);
            matchedService = true;
          }
        } else if ((pid.includes("labor") || it?.category === "service") && lower.includes("ip")) {
          if (serviceUpdates.labor_ip_per_camera !== undefined || serviceUpdates.cost_labor_ip_per_camera !== undefined) {
            effNewSell = Number(settings.labor_ip_per_camera ?? oldSell);
            effNewCost = Number(settings.cost_labor_ip_per_camera ?? oldCost);
            matchedService = true;
          }
        } else if ((pid.includes("labor") || it?.category === "service") && (lower.includes("hd") || lower.includes("analog"))) {
          if (serviceUpdates.labor_hd_per_camera !== undefined || serviceUpdates.cost_labor_hd_per_camera !== undefined) {
            effNewSell = Number(settings.labor_hd_per_camera ?? oldSell);
            effNewCost = Number(settings.cost_labor_hd_per_camera ?? oldCost);
            matchedService = true;
          }
        }

        if (matchedService) {
          const cDelta = (effNewCost - oldCost) * qty;
          const sDelta = (effNewSell - oldSell) * qty;
          if (Math.abs(cDelta) >= 1 || Math.abs(sDelta) >= 1) {
            quoteCostDelta += cDelta;
            quoteSellDelta += sDelta;
            quoteQty += qty;
            sampleOldCost = oldCost;
            sampleNewCost = effNewCost;
          }
        }
      }
    }

    if (quoteQty > 0) {
      const roundedCostDelta = Math.round(quoteCostDelta);
      const roundedSellDelta = Math.round(quoteSellDelta);
      affectedUnitsCount += quoteQty;
      totalCostDelta += roundedCostDelta;
      totalSellDelta += roundedSellDelta;
      affectedQuotes.push({
        quote_id: String(q?.id || q?.quoteId || ""),
        customer_name: String(q?.customer_name || "Customer"),
        days_remaining: daysRemaining,
        qty: quoteQty,
        old_unit_cost: Math.round(sampleOldCost),
        new_unit_cost: Math.round(sampleNewCost),
        cost_delta: roundedCostDelta,
        profit_impact: -roundedCostDelta,
        sell_delta: roundedSellDelta,
      });
    }
  }

  return {
    affected_quotes_count: affectedQuotes.length,
    affected_units_count: affectedUnitsCount,
    total_profit_loss_impact: -Math.round(totalCostDelta),
    total_cost_delta: Math.round(totalCostDelta),
    total_sell_delta: Math.round(totalSellDelta),
    lock_in_days_total: lockInDaysTotal,
    affected_quotes: affectedQuotes.slice(0, 10),
  };
}
