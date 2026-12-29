import { NextRequest, NextResponse } from "next/server";
import { MarginEngine, DEFAULT_MARGIN_POLICY } from "@/lib/margin-engine";
import { getCachedProducts, getCachedAddons } from "@/lib/cached-catalog";
import { getCachedAdminSettings } from "@/lib/cached-settings";
import { resolvePackLoosePricing, extractPackSize } from "@/lib/vendor/pack-pricing";
import { normalizeGstPercent } from "@/lib/gst-utils";
import { requireAdminApi } from "@/lib/auth-server";

const SENSITIVE_CATALOG_FIELDS = [
  "base_cost",
  "margin_percentage",
  "vendor_offers",
  "vendor_product_id",
  "vendor_product_url",
  "vendor_pid",
  "vendor_id",
  "active_supplier_vendor_id",
  "per_meter_cost",
  "per_piece_cost",
  "previous_unit_price",
  "last_price_drift_percent",
  "price_drift_alert",
  "wholesale_price",
];

function sanitizePublicCatalogItem(item: Record<string, any>, includeInternal: boolean) {
  if (includeInternal) return item;
  const copy: Record<string, any> = { ...item };
  for (const field of SENSITIVE_CATALOG_FIELDS) {
    delete copy[field];
  }
  return copy;
}

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const requestedRetail = searchParams.get("retail") === "true";

    let isInternalStaff = false;
    try {
      await requireAdminApi();
      isInternalStaff = true;
    } catch {
      isInternalStaff = false;
    }
    // Unauthenticated/public callers always receive GST-adjusted retail pricing (never raw base_cost)
    const applyRetailMargins = isInternalStaff ? requestedRetail : true;

    const [products, addons, settings] = await Promise.all([
      getCachedProducts(),
      getCachedAddons(),
      getCachedAdminSettings()
    ]);

    const marginPolicy: any = applyRetailMargins ? {
      ...DEFAULT_MARGIN_POLICY,
      ...((settings as any)?.margin_policy || {}),
      margin_hdd: settings?.margin_hdd ?? (settings as any)?.margin_policy?.margin_hdd ?? DEFAULT_MARGIN_POLICY.margin_hdd,
      margin_hdd_budget: settings?.margin_hdd_budget ?? (settings as any)?.margin_policy?.margin_hdd_budget ?? DEFAULT_MARGIN_POLICY.margin_hdd_budget,
      margin_cctv_camera: settings?.margin_cctv_camera ?? (settings as any)?.margin_policy?.margin_cctv_camera ?? DEFAULT_MARGIN_POLICY.margin_cctv_camera,
      margin_cctv_camera_budget: settings?.margin_cctv_camera_budget ?? (settings as any)?.margin_policy?.margin_cctv_camera_budget ?? DEFAULT_MARGIN_POLICY.margin_cctv_camera_budget,
      margin_recorder: settings?.margin_recorder ?? (settings as any)?.margin_policy?.margin_recorder ?? DEFAULT_MARGIN_POLICY.margin_recorder,
      margin_junction_box: settings?.margin_junction_box ?? (settings as any)?.margin_policy?.margin_junction_box ?? DEFAULT_MARGIN_POLICY.margin_junction_box,
      margin_connectors: settings?.margin_connectors ?? (settings as any)?.margin_policy?.margin_connectors ?? DEFAULT_MARGIN_POLICY.margin_connectors,
      margin_hdmi_cable: settings?.margin_hdmi_cable ?? (settings as any)?.margin_policy?.margin_hdmi_cable ?? DEFAULT_MARGIN_POLICY.margin_hdmi_cable,
      margin_rack: settings?.margin_rack ?? (settings as any)?.margin_policy?.margin_rack ?? DEFAULT_MARGIN_POLICY.margin_rack,
      margin_power_supply: settings?.margin_power_supply ?? (settings as any)?.margin_policy?.margin_power_supply ?? DEFAULT_MARGIN_POLICY.margin_power_supply,
    } : null;

    const processItemPrice = (data: any, defaultCat: string) => {
      const gstRate = normalizeGstPercent(data.gst_rate ?? settings?.gst_rate, 18);
      const gstFactor = 1 + gstRate / 100;
      const isExGst = data.price_storage_basis === "ex_gst";
      const toExGst = (val: number) => (isExGst ? val : Math.round(val / gstFactor));

      const packSize = extractPackSize(data);
      const hasPackMeta = Boolean((packSize && packSize > 1) || Number(data.per_piece_cost ?? 0) > 0);
      const packResolved = hasPackMeta
        ? resolvePackLoosePricing(data, Number(data.margin_percentage ?? (settings as any)?.margin_connectors ?? 50))
        : null;

      let baseCost = packResolved ? packResolved.looseBaseCost : (data.base_cost || data.price || data.unit_price || 0);
      if (!applyRetailMargins) return baseCost;

      const cat = (data.category || defaultCat).toLowerCase();
      if (cat === "cable") {
        const rawAuthUnit = packResolved
          ? packResolved.looseUnitPrice
          : Number(data.unit_price ?? data.price ?? 0) || undefined;
        const authExGst = rawAuthUnit ? toExGst(rawAuthUnit) : undefined;
        if (authExGst && authExGst > 0) return authExGst;
        const cableMarginPct = (settings as any).margin_cable ?? 50;
        const exBase = toExGst(baseCost);
        return Math.round(exBase * (1 + cableMarginPct / 100));
      } else if (cat === "labor" || cat === "installation") {
        return toExGst(baseCost);
      } else if (cat.includes("surcharge")) {
        return Math.round(toExGst(baseCost));
      } else {
        const isStorage = cat.includes("storage") || cat.includes("hdd") || cat.includes("hard disk") || (data.storage_type && data.storage_type.toLowerCase().includes("hard disk"));
        const effectiveCat = isStorage ? "storage" : (cat || "cctv_camera");
        const rawAuthUnit = packResolved
          ? packResolved.looseUnitPrice
          : Number(data.unit_price ?? data.price ?? 0) || undefined;
        const authExGst = rawAuthUnit ? toExGst(rawAuthUnit) : undefined;
        if (authExGst && authExGst > 0) return authExGst;
        const exBase = toExGst(baseCost);
        const calc = MarginEngine.calculateUnitPricing(exBase, effectiveCat, "recommended", marginPolicy, data.brand, authExGst);
        return calc.sellingPriceExTax;
      }
    };

    const items: any[] = [];
    
    products.forEach((data: any) => {
      items.push(
        sanitizePublicCatalogItem(
          { id: data.id, ...data, unit_price: processItemPrice(data, "cctv_camera"), type: "product" },
          isInternalStaff
        )
      );
    });

    addons.forEach((data: any) => {
      items.push(
        sanitizePublicCatalogItem(
          {
            id: data.id,
            ...data,
            unit_price: processItemPrice(data, data.category || "accessory"),
            category: data.category || "accessory",
            technologies: data.technologies || (data.technology ? [data.technology] : ["Common"]),
            type: "addon",
          },
          isInternalStaff
        )
      );
    });

    const settingsGstRate = normalizeGstPercent(settings?.gst_rate, 18);
    const settingsGstFactor = 1 + settingsGstRate / 100;
    const toLaborDisplayPrice = (gstPaidVal: number) =>
      applyRetailMargins ? Math.round(gstPaidVal / settingsGstFactor) : gstPaidVal;

    const laborHd = toLaborDisplayPrice(settings?.labor_hd_per_camera || 400);
    const laborIp = toLaborDisplayPrice(settings?.labor_ip_per_camera || 500);
    const laborWirelessPro = toLaborDisplayPrice(settings?.labor_wireless_pro_per_camera || 349);
    const laborWirelessDiy = toLaborDisplayPrice(settings?.labor_wireless_diy || 0);

    items.push({
      id: "PRO_INSTALL_HD",
      display_name: "Professional Installation (HD)",
      category: "installation",
      technologies: ["HD"],
      unit_price: laborHd,
      unit_multiplier: "camera_count",
      type: "service"
    });
    
    items.push({
      id: "PRO_INSTALL_IP",
      display_name: "Professional Installation (IP)",
      category: "installation",
      technologies: ["IP"],
      unit_price: laborIp,
      unit_multiplier: "camera_count",
      type: "service"
    });

    items.push({
      id: "PRO_INSTALL_WIRELESS",
      display_name: "Professional Wireless Camera Fitting & App Setup",
      category: "installation",
      technologies: ["Wireless"],
      unit_price: laborWirelessPro,
      unit_multiplier: "camera_count",
      type: "service"
    });

    items.push({
      id: "PRO_INSTALL_DIY",
      display_name: "Free DIY Delivery & Easy Self-Setup (₹0)",
      category: "installation",
      technologies: ["Wireless"],
      unit_price: laborWirelessDiy,
      unit_multiplier: "none",
      type: "service"
    });



    return NextResponse.json({ success: true, products: items });
  } catch (error) {
    console.error("Error fetching catalog:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch catalog" }, { status: 500 });
  }
}

