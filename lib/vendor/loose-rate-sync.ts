import { extractPackSize } from "./pack-pricing";

export interface LooseUnitInfo {
  kind: "cable" | "pack" | "none";
  divisor: number;
  unitLabel: string;
}

export interface SyncedLooseRates {
  kind: "cable" | "pack" | "none";
  divisor: number;
  loose_margin_percentage?: number;
  cost_per_meter?: number;
  per_meter_price?: number;
  per_piece_cost?: number;
  per_piece_price?: number;
}

/**
 * Detects whether a product is a multi-meter cable roll (90m, 180m, 305m, etc.)
 * or a Pack-of-N item (Pack of 100 RJ45/BNC/DC Pin), and returns its divisor.
 */
export function resolveLooseUnitInfo(item: Record<string, any>): LooseUnitInfo {
  if (!item) return { kind: "none", divisor: 1, unitLabel: "" };

  const cat = String(item.category || "").toLowerCase();
  const explicitMeters = Number(
    item.cable_length_m || item.length_meters || item.roll_length_meters || item.bundle_meters || 0
  );
  const text = `${item.display_name || ""} ${item.technical_name || ""} ${item.name || ""}`;
  const meterMatch = text.match(/(\d+)\s*(?:m|mtr|mtrs|meter|meters|roll|rolls)\b/i);
  const parsedMeters = meterMatch ? parseInt(meterMatch[1], 10) : 0;
  const rollMeters = explicitMeters > 1 ? explicitMeters : parsedMeters;

  if ((cat === "cable" || explicitMeters > 1) && rollMeters > 1) {
    return { kind: "cable", divisor: rollMeters, unitLabel: "/m" };
  }

  const packSize = extractPackSize(item as any) || 0;
  if (packSize > 1) {
    return { kind: "pack", divisor: packSize, unitLabel: "/pc" };
  }

  return { kind: "none", divisor: 1, unitLabel: "" };
}

/**
 * Computes synced loose per-meter (/m) or per-piece (/pc) cost & selling rates
 * using the separate `loose_margin_percentage` (falling back to `margin_percentage`).
 * Respects `manual_loose_rate_override: true` when an explicit selling rate is pinned.
 */
export function computeSyncedLooseRates(item: Record<string, any>): SyncedLooseRates {
  const info = resolveLooseUnitInfo(item);
  if (info.kind === "none" || info.divisor <= 1) {
    return { kind: "none", divisor: 1 };
  }

  const baseCost = Number(item.base_cost ?? 0);
  const bundleMargin = Number(item.margin_percentage ?? 20);
  const hasSeparateLooseMargin =
    item.loose_margin_percentage !== undefined &&
    item.loose_margin_percentage !== null &&
    item.loose_margin_percentage !== "" &&
    Number.isFinite(Number(item.loose_margin_percentage));
  const effectiveLooseMargin = hasSeparateLooseMargin
    ? Number(item.loose_margin_percentage)
    : bundleMargin;

  const isManualOverride = Boolean(item.manual_loose_rate_override);

  if (info.kind === "cable") {
    const derivedCostPerMeter =
      baseCost > 0
        ? Math.round((baseCost / info.divisor) * 100) / 100
        : Number(item.cost_per_meter || 0);

    const existingManualSell = Number(item.per_meter_price || 0);
    const derivedSellPerMeter =
      isManualOverride && existingManualSell > 0
        ? existingManualSell
        : derivedCostPerMeter > 0
        ? Math.round(derivedCostPerMeter * (1 + effectiveLooseMargin / 100))
        : Number(item.unit_price || 0) > 0
        ? Math.round(Number(item.unit_price) / info.divisor)
        : 0;

    return {
      kind: "cable",
      divisor: info.divisor,
      ...(hasSeparateLooseMargin ? { loose_margin_percentage: effectiveLooseMargin } : {}),
      ...(derivedCostPerMeter > 0 ? { cost_per_meter: derivedCostPerMeter } : {}),
      ...(derivedSellPerMeter > 0 ? { per_meter_price: derivedSellPerMeter } : {}),
    };
  }

  // Pack-of-N item
  const derivedCostPerPiece =
    baseCost > 0
      ? Math.round((baseCost / info.divisor) * 100) / 100
      : Number(item.per_piece_cost || 0);

  const existingManualPieceSell = Number(item.per_piece_price || 0);
  const derivedSellPerPiece =
    isManualOverride && existingManualPieceSell > 0
      ? existingManualPieceSell
      : derivedCostPerPiece > 0
      ? Math.round(derivedCostPerPiece * (1 + effectiveLooseMargin / 100))
      : Number(item.unit_price || 0) > 0
      ? Math.round(Number(item.unit_price) / info.divisor)
      : 0;

  return {
    kind: "pack",
    divisor: info.divisor,
    ...(hasSeparateLooseMargin ? { loose_margin_percentage: effectiveLooseMargin } : {}),
    ...(derivedCostPerPiece > 0 ? { per_piece_cost: derivedCostPerPiece } : {}),
    ...(derivedSellPerPiece > 0 ? { per_piece_price: derivedSellPerPiece } : {}),
  };
}

/**
 * Returns only the derived loose-rate fields to merge into a Firestore product create/update payload.
 */
export function buildLooseRateFields(mergedProduct: Record<string, any>): Record<string, any> {
  const synced = computeSyncedLooseRates(mergedProduct);
  if (synced.kind === "none") return {};
  const out: Record<string, any> = {};
  if (synced.loose_margin_percentage !== undefined) {
    out.loose_margin_percentage = synced.loose_margin_percentage;
  }
  if (synced.cost_per_meter !== undefined) out.cost_per_meter = synced.cost_per_meter;
  if (synced.per_meter_price !== undefined) out.per_meter_price = synced.per_meter_price;
  if (synced.per_piece_cost !== undefined) out.per_piece_cost = synced.per_piece_cost;
  if (synced.per_piece_price !== undefined) out.per_piece_price = synced.per_piece_price;
  return out;
}
