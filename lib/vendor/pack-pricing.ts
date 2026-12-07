/**
 * @file lib/vendor/pack-pricing.ts
 * @description Shared utilities for "Pack of N" / Bundle pricing (mirroring cable coil per-meter logic)
 * and unified RJ45 connector counting across all CCTV & network topologies.
 */

export interface PackLoosePricingResult {
  isPack: boolean;
  packSize: number;
  looseBaseCost: number;
  looseUnitPrice: number;
  packBaseCost: number;
  packUnitPrice: number;
  derivedFromPack: boolean;
}

/**
 * Extracts pack/bundle unit count from explicit `pack_size` or product title/SKU/technical_name
 * (e.g. "Pack of 100", "Pack Of 20", "100PK", "100 pcs", "100 nos").
 * Returns `undefined` if not a pack or pack size <= 1.
 */
export function extractPackSize(productOrTitle?: any): number | undefined {
  if (!productOrTitle) return undefined;
  if (typeof productOrTitle === "object") {
    const explicit = Number(productOrTitle.pack_size ?? productOrTitle.units_per_pack ?? 0);
    if (Number.isFinite(explicit) && explicit > 1) return Math.round(explicit);
  }
  const text =
    typeof productOrTitle === "string"
      ? productOrTitle
      : `${productOrTitle.display_name || ""} ${productOrTitle.technical_name || ""} ${productOrTitle.sku || ""} ${productOrTitle.name || ""}`;

  const patterns = [
    /\bpack\s*(?:of\s*)?(\d{2,4})\b/i,
    /\((\d{2,4})\s*(?:pcs|nos|pack|pk|units?)\)/i,
    /\b(\d{2,4})\s*(?:pk|pcs|nos)\b/i,
    /[-_](\d{2,4})pk\b/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > 1 && n <= 5000) return n;
    }
  }
  return undefined;
}

/**
 * Resolves canonical per-piece wholesale `base_cost` and retail `unit_price` for a product.
 * Mirrors Cable Coil (`cable_length_m` + `per_meter_cost`) behavior:
 * 1. If `per_piece_cost > 0`, uses it as loose base cost and applies margin.
 * 2. Else if `pack_size > 1`, divides pack `base_cost` and `unit_price` by `pack_size`.
 * 3. Else returns standard single-unit `base_cost` and `unit_price`.
 */
export function resolvePackLoosePricing(
  product: any,
  fallbackMarginPct = 50
): PackLoosePricingResult {
  const packSize = extractPackSize(product) || 1;
  const isPack = packSize > 1;
  const rawBaseCost = Number(product?.base_cost ?? 0);
  const rawUnitPrice = Number(product?.unit_price ?? product?.price ?? 0);
  const marginPct = Number(product?.margin_percentage ?? fallbackMarginPct);
  const explicitPerPieceCost = Number(product?.per_piece_cost ?? 0);

  if (!isPack && !(explicitPerPieceCost > 0)) {
    const baseCost = rawBaseCost > 0 ? rawBaseCost : rawUnitPrice;
    const unitPrice = rawUnitPrice > 0 ? rawUnitPrice : Math.round(baseCost * (1 + marginPct / 100));
    return {
      isPack: false,
      packSize: 1,
      looseBaseCost: baseCost,
      looseUnitPrice: unitPrice,
      packBaseCost: baseCost,
      packUnitPrice: unitPrice,
      derivedFromPack: false,
    };
  }

  let looseBaseCost = 0;
  let looseUnitPrice = 0;

  if (explicitPerPieceCost > 0) {
    looseBaseCost = explicitPerPieceCost;
    looseUnitPrice = Math.max(1, Math.round(explicitPerPieceCost * (1 + marginPct / 100)));
  } else {
    looseBaseCost = rawBaseCost > 0 ? Number((rawBaseCost / packSize).toFixed(2)) : 0;
    const derivedRetail =
      rawUnitPrice > 0
        ? rawUnitPrice / packSize
        : looseBaseCost * (1 + marginPct / 100);
    looseUnitPrice = Math.max(1, Math.ceil(derivedRetail));
  }

  return {
    isPack,
    packSize,
    looseBaseCost,
    looseUnitPrice,
    packBaseCost: rawBaseCost,
    packUnitPrice: rawUnitPrice > 0 ? rawUnitPrice : Math.round(rawBaseCost * (1 + marginPct / 100)),
    derivedFromPack: isPack && !(explicitPerPieceCost > 0),
  };
}

/**
 * Optimizes Pack vs Loose pieces for a requested quantity (just like `solveCableKnapsack`):
 * - For `qty < packSize`: uses loose per-piece price.
 * - For `qty >= packSize`: compares `(fullPacks * packPrice) + (remainder * loosePrice)` vs `(qty * loosePrice)`
 *   and returns the cheaper valid breakdown.
 */
export function solvePackOrLooseKnapsack(
  product: any,
  qtyNeeded: number,
  fallbackMarginPct = 50
): {
  packCount: number;
  looseQty: number;
  totalRetail: number;
  totalCost: number;
  pricing: PackLoosePricingResult;
} {
  const pricing = resolvePackLoosePricing(product, fallbackMarginPct);
  const qty = Math.max(0, Math.round(qtyNeeded));
  const looseTotalRetail = pricing.looseUnitPrice * qty;
  const looseTotalCost = pricing.looseBaseCost * qty;

  if (!pricing.isPack || qty < pricing.packSize || pricing.packUnitPrice <= 0) {
    return {
      packCount: 0,
      looseQty: qty,
      totalRetail: looseTotalRetail,
      totalCost: looseTotalCost,
      pricing,
    };
  }

  const packCount = Math.floor(qty / pricing.packSize);
  const remainder = qty % pricing.packSize;
  const comboRetail = packCount * pricing.packUnitPrice + remainder * pricing.looseUnitPrice;
  const comboCost = packCount * pricing.packBaseCost + remainder * pricing.looseBaseCost;

  if (comboRetail <= looseTotalRetail) {
    return {
      packCount,
      looseQty: remainder,
      totalRetail: comboRetail,
      totalCost: comboCost,
      pricing,
    };
  }

  return {
    packCount: 0,
    looseQty: qty,
    totalRetail: looseTotalRetail,
    totalCost: looseTotalCost,
    pricing,
  };
}

export interface Rj45CountParams {
  ipCameraCount?: number;
  poeSwitchCount?: number;
  hasNvr?: boolean;
  hasCoreSwitch?: boolean;
  hasOnlineDvr?: boolean;
  broadbandStatus?: string;
  wantsRemoteViewing?: boolean;
  networkAddonItems?: Array<{ display_name?: string; name?: string; category?: string; qty?: number }>;
  includeNvrConnectivity?: boolean;
}

/**
 * Calculates required RJ45 connectors using the unified field standard:
 * - 2 pcs per IP camera (camera end + PoE switch end)
 * - 2 pcs per PoE switch (PoE switch uplink)
 * - +2 pcs for NVR connectivity (NVR <-> router / core uplink)
 * - +2 pcs per network device/link (4G Router, Wi-Fi Repeater/Extender, Core Switch, P2P Bridge [2/unit or 4/pair])
 * - +2 pcs for online HD DVR <-> Router LAN link when remote viewing / 4G router / repeater is selected
 */
export function calculateRequiredRj45Count(params: Rj45CountParams): number {
  const ipCams = Math.max(0, Number(params.ipCameraCount) || 0);
  const poeSwitches = Math.max(0, Number(params.poeSwitchCount) || 0);
  let total = ipCams * 2 + (ipCams > 0 ? Math.max(1, poeSwitches) * 2 : poeSwitches * 2);

  const broadband = String(params.broadbandStatus || "").toLowerCase();
  const isOffline = broadband === "no" || params.wantsRemoteViewing === false;

  // NVR connectivity (+2 pcs)
  if ((params.hasNvr || ipCams > 0) && params.includeNvrConnectivity !== false) {
    total += 2;
  }

  // Core Gigabit Switch (+2 pcs)
  if (params.hasCoreSwitch) {
    total += 2;
  }

  // Online HD DVR <-> Router LAN link (+2 pcs)
  if (params.hasOnlineDvr && !isOffline) {
    total += 2;
  }

  // Network devices from wizard broadband_status
  let coveredRouter = false;
  let coveredExtender = false;
  if (broadband === "sim_router") {
    total += 2;
    coveredRouter = true;
  } else if (broadband === "wifi_extender") {
    total += 2;
    coveredExtender = true;
  }

  // Network addons (4G router, repeater, P2P bridge, AP, network switch)
  for (const item of params.networkAddonItems || []) {
    const text = `${item.display_name || ""} ${item.name || ""}`.toLowerCase();
    const cat = String(item.category || "").toLowerCase();
    const qty = Math.max(1, Number(item.qty) || 1);

    const isRouter = text.includes("4g router") || text.includes("sim router") || (cat === "network" && text.includes("router"));
    const isExtender = text.includes("extender") || text.includes("repeater") || text.includes("access point");
    const isP2P = text.includes("p2p") || text.includes("cpe") || text.includes("bridge");
    const isNetSwitch = cat === "network" && (text.includes("switch") || text.includes("hub")) && !text.includes("poe");

    if (isP2P) {
      // Pair of P2P units (or "pair" in title) needs 4 pcs (2 ends on each side), single unit needs 2 pcs
      const multiplier = text.includes("pair") || text.includes("set of 2") ? 4 : 2;
      total += qty * multiplier;
    } else if (isRouter) {
      if (coveredRouter) {
        coveredRouter = false; // Already counted from broadbandStatus === "sim_router"
        if (qty > 1) total += (qty - 1) * 2;
      } else {
        total += qty * 2;
      }
    } else if (isExtender) {
      if (coveredExtender) {
        coveredExtender = false;
        if (qty > 1) total += (qty - 1) * 2;
      } else {
        total += qty * 2;
      }
    } else if (isNetSwitch) {
      total += qty * 2;
    }
  }

  return total;
}
