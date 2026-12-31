"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  TrendingUp, 
  TrendingDown, 
  Layers, 
  ShieldCheck, 
  AlertTriangle,
  AlertCircle,
  AlertOctagon,
  CheckCircle2, 
  Wrench, 
  Package, 
  Cpu, 
  ChevronDown, 
  ChevronUp, 
  Info, 
  Percent, 
  DollarSign,
  ArrowRight,
  ShieldAlert,
  HardDrive,
  Camera,
  Activity
} from "lucide-react";
import { 
  QuotationProfitBreakup, 
  calculateQuotationProfitBreakup 
} from "@/lib/quotation-profit";
import type { QuotePriceDriftReport, QuoteItemPriceDrift } from "@/lib/quotation-price-drift";
import { useTranslation } from "@/hooks/useTranslation";

interface QuotationProfitBreakupCardProps {
  quote: any;
  settings?: any;
  priceDrift?: QuotePriceDriftReport | null;
  className?: string;
  defaultExpanded?: boolean;
}

export function QuotationProfitBreakupCard({
  quote,
  settings,
  priceDrift,
  className = "",
  defaultExpanded = true
}: QuotationProfitBreakupCardProps) {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<"categories" | "items" | "supply_only" | "referral_sim">("categories");
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [showChangedOnly, setShowChangedOnly] = useState(false);
  const [driftDetailsOpen, setDriftDetailsOpen] = useState(false);
  const [simMode, setSimMode] = useState<"active" | "b2c_500" | "b2b_5pct" | "sales_3pct" | "custom">("active");
  const [customSimInr, setCustomSimInr] = useState<string>("750");
  const [simHasPan, setSimHasPan] = useState<boolean>(true);

  if (!quote) return null;

  // Use pre-computed margin_breakup or compute on the fly with resolved settings & context
  const pricingData = quote.pricingSnapshot || quote;
  const resolvedSettings = settings || quote.profit_settings;
  const resolvedContext = quote.profit_context;
  const breakup: QuotationProfitBreakup = 
    quote.margin_breakup || 
    pricingData.margin_breakup || 
    calculateQuotationProfitBreakup(pricingData, resolvedSettings, resolvedContext);

  const { products, services, overall, overheads, health, categories, items, supply_only_estimate } = breakup;
  const resolvedDrift: QuotePriceDriftReport | null =
    priceDrift ?? quote?.price_drift ?? pricingData?.price_drift ?? null;
  const driftByItemIndex = resolvedDrift?.items || [];

  // Formatting helpers
  const formatInr = (val: number) => `₹${Math.round(val || 0).toLocaleString("en-IN")}`;
  const formatPct = (val: number) => `${Number(val || 0).toFixed(1)}%`;

  const getCategoryLabel = (catKey: string, fallback: string) => {
    switch (catKey) {
      case "camera": return t("adm_qpb_cat_camera", "Cameras");
      case "recorder": return t("adm_qpb_cat_recorder", "Recorders (DVR / NVR)");
      case "storage": return t("adm_qpb_cat_storage", "Surveillance Storage (HDD / SD)");
      case "power": return t("adm_qpb_cat_power", "Power Supplies & PoE");
      case "cable": return t("adm_qpb_cat_cable", "Cables & Wiring");
      case "accessory": return t("adm_qpb_cat_accessory", "Accessories & Racks");
      case "service": return t("adm_qpb_cat_service", "Installation & Labor");
      case "amc": return t("adm_qpb_cat_amc", "Paid & Promo AMC Contracts");
      case "commission": return t("adm_qpb_cat_comm", "Referral & Partner Commission");
      case "other": return t("adm_qpb_cat_other", "Miscellaneous Materials");
      default: return fallback;
    }
  };

  const getHealthBadgeText = () => {
    if (health.status === "critical") return t("adm_qpb_hl_crit_b", "Critical Margin Risk");
    if (health.status === "subsidized") return t("adm_qpb_hl_sub_b", "Low Material Margin (Labor Subsidized)");
    if (health.status === "low_margin") return t("adm_qpb_hl_low_b", "Low Margin Alert");
    return health.badge_text === "No Quote Data"
      ? t("adm_qpb_hl_nodata", "No Quote Data")
      : t("adm_qpb_hl_healthy", "Healthy & Profitable Deal");
  };

  const getHealthDescription = () => {
    switch (health.status) {
      case "critical":
        return t("adm_qpb_hl_crit_d", "Deal is operating at or near negative margin. Any on-site rework or warranty replacement will generate a net loss.");
      case "subsidized":
        return t("adm_qpb_hl_sub_d", "Hardware is priced near distributor cost; profitability depends heavily on installation labor.");
      case "low_margin":
        return t("adm_qpb_hl_low_d", "Total blended margin ({overall}%) is below company target.", { overall: String(overall.margin_percent) });
      default:
        return t("adm_qpb_hl_healthy_d", "Healthy margins across equipment and labor. You retain approx. {amt} ({pct}%) in-hand net profit after all expenses.", {
          amt: formatInr(overheads?.net_profit ?? overall.profit),
          pct: formatPct(overheads?.net_margin_percent ?? overall.margin_percent)
        });
    }
  };

  const getHealthWarning = () => {
    switch (health.status) {
      case "critical":
        return t("adm_qpb_hl_crit_w", "Extreme risk: Overall margin is only {overall}% (Product: {prod}%)", {
          overall: String(overall.margin_percent),
          prod: String(products.margin_percent)
        });
      case "subsidized":
        return t("adm_qpb_hl_sub_w", "Product margin is compressed to {prod}%. If the client cancels installation, hardware profit will be razor-thin.", {
          prod: String(products.margin_percent)
        });
      case "low_margin":
        return t("adm_qpb_hl_low_w", "Target margin not met — this deal provides {overall}% overall margin.", {
          overall: String(overall.margin_percent)
        });
      default:
        return "";
    }
  };

  // Badge styling based on health status
  const getBadgeStyle = (status: string) => {
    switch (status) {
      case "healthy":
        return "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500/30";
      case "subsidized":
        return "bg-amber-600 hover:bg-amber-700 text-white border-amber-500/30";
      case "low_margin":
        return "bg-orange-600 hover:bg-orange-700 text-white border-orange-500/30";
      case "critical":
        return "bg-rose-600 hover:bg-rose-700 text-white border-rose-500/30 animate-pulse";
      default:
        return "bg-zinc-700 text-white";
    }
  };

  const getMarginTextColor = (pct: number) => {
    if (pct >= 20) return "text-emerald-600 dark:text-emerald-400";
    if (pct >= 12) return "text-blue-600 dark:text-blue-400";
    if (pct >= 8) return "text-amber-600 dark:text-amber-400";
    return "text-rose-600 dark:text-rose-400";
  };

  // Proportions for visual bar & read-only Referral/Payout What-If Simulator
  const totalRev = overall.revenue || 1;
  const productShare = Math.min(100, Math.max(0, (products.revenue / totalRev) * 100));
  const serviceShare = Math.min(100, Math.max(0, (services.revenue / totalRev) * 100));
  const activeCommCost = Math.max(0, Number(services.referral_commission_cost || 0));
  const directCostExComm = Math.max(0, overall.cost - activeCommCost);
  const overheadTotal = Math.max(0, Number(overheads?.total_overheads || 0));
  const actualNetPocket = overheads?.net_profit ?? overall.profit;
  const actualNetMarginPct = overheads?.net_margin_percent ?? overall.margin_percent;

  const wfCostPct = Math.min(100, Math.max(0, (directCostExComm / totalRev) * 100));
  const wfOvhPct = Math.min(100, Math.max(0, (overheadTotal / totalRev) * 100));
  const wfCommPct = Math.min(100, Math.max(0, (activeCommCost / totalRev) * 100));
  const wfNetPct = Math.max(0, 100 - wfCostPct - wfOvhPct - wfCommPct);

  const hasCommissionRow = categories.some((c) => c.category === "commission");
  const totalItemUnits = categories.reduce((sum, c) => sum + Number(c.item_count || 0), 0);

  // What-If Referral Simulation (strictly read-only — never mutates billing, GST, or Firestore)
  const simCommAmount =
    simMode === "active"
      ? activeCommCost
      : simMode === "b2c_500"
        ? 500
        : simMode === "b2b_5pct"
          ? Math.round((overall.revenue || 0) * 0.05)
          : simMode === "sales_3pct"
            ? Math.round((overall.revenue || 0) * 0.03)
            : Math.max(0, Math.round(Number(customSimInr) || 0));
  const simCommDelta = simCommAmount - activeCommCost;
  const simNetPocket = actualNetPocket - simCommDelta;
  const simNetMarginPct = totalRev > 0 ? (simNetPocket / totalRev) * 100 : 0;
  const simTdsRate = simHasPan ? 0.05 : 0.2;
  const simTdsAmount = Math.round(simCommAmount * simTdsRate);
  const simNetPayoutToPartner = Math.max(0, simCommAmount - simTdsAmount);
  const simModeLabel =
    simMode === "active"
      ? activeCommCost > 0
        ? services.referral_commission_label || "Linked Referral / Partner"
        : "Direct Lead (₹0)"
      : simMode === "b2c_500"
        ? "B2C Refer-and-Earn (₹500)"
        : simMode === "b2b_5pct"
          ? "B2B Promoter Slab (5%)"
          : simMode === "sales_3pct"
            ? "Salesperson Payout (3%)"
            : `Custom Payout (₹${simCommAmount.toLocaleString("en-IN")})`;

  const getMarginBarColor = (pct: number) => {
    if (pct >= 20) return "bg-emerald-500";
    if (pct >= 12) return "bg-[#0057D9]";
    if (pct >= 8) return "bg-amber-500";
    return "bg-rose-500";
  };

  return (
    <Card className={`border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden bg-white dark:bg-zinc-900 ${className}`}>
      
      {/* Header */}
      <CardHeader className="pb-3 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-gradient-to-r from-zinc-50 via-white to-zinc-50 dark:from-zinc-950 dark:via-zinc-900 dark:to-zinc-950">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 shrink-0 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/20">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-base font-bold text-zinc-900 dark:text-zinc-100 leading-snug">
                  {t("adm_qpb_title", "Quotation Profitability & Margin Breakup")}
                </CardTitle>
                <Badge className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full whitespace-normal leading-snug ${getBadgeStyle(health.status)}`}>
                  {getHealthBadgeText()}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                {t("adm_qpb_sub_pre", "Separate commercial margins:")}{" "}
                <strong>{t("adm_qpb_sub_prod", "Product Material")}</strong>{" "}
                {t("adm_qpb_sub_vs", "vs.")}{" "}
                <strong>{t("adm_qpb_sub_serv", "Turnkey Services")}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setIsExpanded(!isExpanded)}
              className="text-xs font-semibold min-h-[2rem] h-auto py-1 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 whitespace-normal leading-snug"
            >
              {isExpanded ? (
                <>
                  <span>{t("adm_qpb_collapse", "Collapse")}</span>
                  <ChevronUp className="w-3.5 h-3.5 ml-1 shrink-0" />
                </>
              ) : (
                <>
                  <span>{t("adm_qpb_expand", "Expand Details")}</span>
                  <ChevronDown className="w-3.5 h-3.5 ml-1 shrink-0" />
                </>
              )}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5 space-y-5">
        
        {/* Top 3 Metric Cards: Without Services vs Services Only vs Blended Total */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          
          {/* 1. WITHOUT SERVICES (Product Margin) */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-blue-50/70 via-white to-blue-50/30 dark:from-blue-950/20 dark:via-zinc-900 dark:to-blue-950/10 border border-blue-200/80 dark:border-blue-900/40 relative overflow-hidden group">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-400 flex items-center gap-1.5 leading-snug">
                <Package className="w-3.5 h-3.5 shrink-0" />
                <span>{t("adm_qpb_prod_only", "Products Only (Without Services)")}</span>
              </span>
              <Badge variant="outline" className="text-[10px] font-bold border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 shrink-0">
                {`${products.item_count} Units`}
              </Badge>
            </div>

            <div className="mt-2.5 flex items-baseline justify-between">
              <div className="text-2xl font-black text-zinc-900 dark:text-zinc-50">
                {formatInr(products.profit)}
              </div>
              <div className={`text-xl font-black ${getMarginTextColor(products.margin_percent)}`}>
                {formatPct(products.margin_percent)}
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-blue-100 dark:border-blue-900/30 grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[10px] text-muted-foreground uppercase block font-semibold">{t("adm_qpb_eq_rev", "Equipment Revenue")}</span>
                <span className="font-bold text-zinc-800 dark:text-zinc-200">{formatInr(products.revenue)}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-muted-foreground uppercase block font-semibold">{t("adm_qpb_pur_cost", "Purchase Cost")}</span>
                <span className="font-bold text-zinc-800 dark:text-zinc-200">{formatInr(products.cost)}</span>
              </div>
            </div>

            <p className="text-[10px] text-blue-600/80 dark:text-blue-400/80 font-medium mt-2 leading-snug">
              {t("adm_qpb_prod_caption", "Cameras, Recorders, Storage, Power, Racks & Cables")}
            </p>
          </div>

          {/* 2. SERVICES, PAID AMC & REFERRAL COMMISSIONS */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-50/70 via-white to-amber-50/30 dark:from-amber-950/20 dark:via-zinc-900 dark:to-amber-950/10 border border-amber-200/80 dark:border-amber-900/40 relative overflow-hidden group">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5 leading-snug">
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span>{t("adm_qpb_serv_only", "Services, AMC & Commissions")}</span>
              </span>
              <Badge variant="outline" className="text-[10px] font-bold border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 shrink-0">
                {t("adm_qpb_turnkey", "Turnkey")}
              </Badge>
            </div>

            <div className="mt-2.5 flex items-baseline justify-between">
              <div className="text-2xl font-black text-zinc-900 dark:text-zinc-50">
                {formatInr(services.profit)}
              </div>
              <div className={`text-xl font-black ${getMarginTextColor(services.margin_percent)}`}>
                {formatPct(services.margin_percent)}
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-amber-100 dark:border-amber-900/30 grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[10px] text-muted-foreground uppercase block font-semibold">{t("adm_qpb_billed_labor", "Service Revenue")}</span>
                <span className="font-bold text-zinc-800 dark:text-zinc-200">{formatInr(services.revenue)}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-muted-foreground uppercase block font-semibold">{t("adm_qpb_tech_cost", "Service & Ref. Cost")}</span>
                <span className="font-bold text-zinc-800 dark:text-zinc-200">{formatInr(services.cost)}</span>
              </div>
            </div>

            {((services.amc_revenue ?? 0) > 0 || (services.small_order_surcharge_revenue ?? 0) > 0 || (services.referral_commission_cost ?? 0) > 0) && (
              <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                {(services.amc_revenue ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                    Paid AMC: +{formatInr(services.amc_revenue || 0)} (Net {formatInr(services.amc_profit || 0)})
                  </span>
                )}
                {(services.small_order_surcharge_revenue ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                    Small-Order: +{formatInr(services.small_order_surcharge_revenue || 0)} (Net {formatInr((services.small_order_surcharge_revenue || 0) - (services.small_order_surcharge_cost || 0))})
                  </span>
                )}
                {(services.referral_commission_cost ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
                    Ref. Comm: -{formatInr(services.referral_commission_cost || 0)} ({services.referral_commission_source === "actual" ? "Actual" : "Est."})
                  </span>
                )}
              </div>
            )}

            <p className="text-[10px] text-amber-600/80 dark:text-amber-400/80 font-medium mt-2 leading-snug">
              {t("adm_qpb_serv_caption", "Installation labor, Paid/Promo AMC, surcharges & referral commissions")}
            </p>
          </div>

          {/* 3. WITH SERVICES & TRUE NET POCKET PROFIT */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/70 via-white to-emerald-50/30 dark:from-emerald-950/20 dark:via-zinc-900 dark:to-emerald-950/10 border-2 border-emerald-300 dark:border-emerald-800/60 relative overflow-hidden shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 leading-snug">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                <span>{t("adm_qpb_comb_deal", "Combined Deal (With Services)")}</span>
              </span>
              <Badge className="bg-emerald-600 text-white text-[10px] font-black uppercase shrink-0">
                {t("adm_qpb_final_badge", "Final")}
              </Badge>
            </div>

            <div className="mt-2.5 flex items-baseline justify-between">
              <div className="text-2xl font-black text-emerald-950 dark:text-emerald-100">
                {formatInr(overall.profit)}
              </div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {formatPct(overall.margin_percent)}
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-emerald-100 dark:border-emerald-900/30 grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[10px] text-muted-foreground uppercase block font-semibold">Gross Deal (Incl. GST)</span>
                <span className="font-bold text-zinc-900 dark:text-white">{formatInr(overall.revenue)}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-muted-foreground uppercase block font-semibold">{t("adm_qpb_tot_cost", "Direct & Ref. Cost")}</span>
                <span className="font-bold text-zinc-900 dark:text-white">{formatInr(overall.cost)}</span>
              </div>
            </div>

            {overheads && overheads.total_overheads > 0 && (
              <div className="mt-2 px-2 py-1.5 rounded-lg bg-emerald-600/10 dark:bg-emerald-950/50 border border-emerald-500/20 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                  {t("adm_qpb_inhand_net_label", "Net In-Hand Profit (after -{amt} overheads):", { amt: formatInr(overheads.total_overheads) })}
                </span>
                <span className={`font-black ${overheads.net_profit >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}`}>
                  {formatInr(overheads.net_profit)} ({formatPct(overheads.net_margin_percent)})
                </span>
              </div>
            )}

            <p className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80 font-semibold mt-2 leading-snug">
              {t("adm_qpb_cust_pay", "Total Customer Payable: {amt} (incl. GST)", { amt: formatInr(overall.total_payable) })}
            </p>
          </div>

        </div>

        {/* Diagnostic Status Banner (Green for Healthy Deal, Dynamic Warning for Risks) */}
        {health.status === "healthy" ? (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-xs flex items-start gap-2.5 text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">{t("adm_qpb_hl_healthy_t", "Safe & Profitable Deal (Healthy Margins)")}</p>
              <p className="text-emerald-800 dark:text-emerald-300 text-[11px] leading-relaxed">
                {getHealthDescription()}
              </p>
            </div>
          </div>
        ) : (
          <div className={`p-3 rounded-xl text-xs flex items-start gap-2.5 ${
            health.status === "critical"
              ? "bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200"
              : health.status === "low_margin"
              ? "bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800/60 text-orange-900 dark:text-orange-200"
              : "bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200"
          }`}>
            {health.status === "critical" ? (
              <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            ) : health.status === "low_margin" ? (
              <AlertCircle className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <p className="font-bold">{getHealthDescription()}</p>
              {getHealthWarning() ? (
                <>
                  <p className="text-[11px] opacity-90">• {getHealthWarning()}</p>
                  {health.warnings.slice(1).map((warn, i) => (
                    <p key={i} className="text-[11px] opacity-90">• {warn}</p>
                  ))}
                </>
              ) : (
                health.warnings.map((warn, i) => (
                  <p key={i} className="text-[11px] opacity-90">• {warn}</p>
                ))
              )}
            </div>
          </div>
        )}

        {/* Expanded Intelligence Section */}
        {isExpanded && (
          <div className="space-y-4 pt-2">
            
            {/* Proportional Profit Waterfall Bar (100% of GST-Paid Customer Payment) */}
            <div className="p-3 bg-slate-50/90 dark:bg-zinc-800/50 rounded-xl space-y-2 border border-zinc-200/70 dark:border-zinc-800">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
                  <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                    <span className="w-2.5 h-2.5 rounded-sm bg-slate-500 inline-block shrink-0" />
                    Direct Cost <strong className="font-mono">{formatInr(directCostExComm)}</strong> ({formatPct(wfCostPct)})
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block shrink-0" />
                    Overheads <strong className="font-mono">{formatInr(overheadTotal)}</strong> ({formatPct(wfOvhPct)})
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-violet-700 dark:text-violet-300">
                    <span className="w-2.5 h-2.5 rounded-sm bg-violet-500 inline-block shrink-0" />
                    Referral <strong className="font-mono">{formatInr(activeCommCost)}</strong> ({formatPct(wfCommPct)})
                  </span>
                  <span className={`inline-flex items-center gap-1.5 ${actualNetPocket >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}`}>
                    <span className={`w-2.5 h-2.5 rounded-sm inline-block shrink-0 ${actualNetPocket >= 0 ? "bg-emerald-600" : "bg-rose-600"}`} />
                    Net Pocket <strong className="font-mono">{formatInr(actualNetPocket)}</strong> ({formatPct(actualNetMarginPct)})
                  </span>
                </div>
                <span className="text-[10px] text-muted-foreground font-mono">
                  100% of {formatInr(overall.revenue)} GST-Paid Deal
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-zinc-200 dark:bg-zinc-700 flex overflow-hidden">
                <div className="bg-slate-500 h-full transition-all duration-300" style={{ width: `${wfCostPct}%` }} title={`Direct Cost: ${formatInr(directCostExComm)}`} />
                <div className="bg-amber-500 h-full transition-all duration-300" style={{ width: `${wfOvhPct}%` }} title={`Overheads: ${formatInr(overheadTotal)}`} />
                <div className="bg-violet-500 h-full transition-all duration-300" style={{ width: `${wfCommPct}%` }} title={`Referral Commission: ${formatInr(activeCommCost)}`} />
                {actualNetPocket > 0 && (
                  <div className="bg-emerald-600 h-full transition-all duration-300" style={{ width: `${wfNetPct}%` }} title={`Net Pocket Profit: ${formatInr(actualNetPocket)}`} />
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted-foreground">
                <span>
                  {t("adm_qpb_turnkey_comp", "Mix:")} Products {formatPct(productShare)} ({formatInr(products.revenue)}) · Services {formatPct(serviceShare)} ({formatInr(services.revenue)})
                </span>
                <span>GST-Inclusive Reverse Tax Reconciled</span>
              </div>
            </div>

            {/* Clean 2-Column Strip: Overheads & Reserves | Referral & Partner Commission */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Left: Overheads & Reserves */}
              {overheads && (
                <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 flex flex-col justify-between space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold uppercase tracking-wider text-[11px] text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <DollarSign className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      Overheads &amp; Reserves (-{formatInr(overheads.total_overheads)})
                    </span>
                    <span className="text-[10px] text-muted-foreground">Auto-deducted</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <div className="p-2 rounded-lg bg-white dark:bg-zinc-800/80 border border-zinc-200/70 dark:border-zinc-700/60">
                      <span className="text-[10px] text-muted-foreground block font-semibold leading-tight">
                        {t("adm_qpb_ovh_pg_t", "PG Fee")}
                      </span>
                      <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-xs mt-1 block">
                        -{formatInr(overheads.payment_gateway_fee)}
                      </span>
                      <span className="text-[9px] text-muted-foreground block leading-tight mt-0.5">
                        {overheads.payment_gateway_fee === 0
                          ? "₹0 UPI/Cash"
                          : overheads.payment_gateway_is_actual
                            ? "Actual MDR"
                            : "₹0 on UPI/Cash"}
                      </span>
                    </div>

                    <div className="p-2 rounded-lg bg-white dark:bg-zinc-800/80 border border-zinc-200/70 dark:border-zinc-700/60">
                      <span className="text-[10px] text-muted-foreground block font-semibold leading-tight">
                        {t("adm_qpb_ovh_warr_t", "1-Yr Warranty")}
                      </span>
                      <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-xs mt-1 block">
                        -{formatInr(overheads.warranty_reserve)}
                      </span>
                      <span className="text-[9px] text-muted-foreground block leading-tight mt-0.5">
                        Site reserve
                      </span>
                    </div>

                    <div className="p-2 rounded-lg bg-white dark:bg-zinc-800/80 border border-zinc-200/70 dark:border-zinc-700/60">
                      <span className="text-[10px] text-muted-foreground block font-semibold leading-tight">
                        {t("adm_qpb_ovh_cons_t", "Consumables")}
                      </span>
                      <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-xs mt-1 block">
                        -{formatInr(overheads.logistics_consumables)}
                      </span>
                      <span className="text-[9px] text-muted-foreground block leading-tight mt-0.5">
                        Ties, clips, tape
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Right: Referral & Partner Commission + Quick What-If Pills */}
              <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 flex flex-col justify-between space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[11px] text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <Percent className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                    Referral &amp; Partner Commission ({activeCommCost > 0 ? `-${formatInr(activeCommCost)}` : "₹0 Active"})
                  </span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${
                    activeCommCost > 0
                      ? "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800"
                      : "bg-white text-muted-foreground border-border dark:bg-zinc-800"
                  }`}>
                    {activeCommCost > 0
                      ? services.referral_commission_source === "actual"
                        ? "Actual Linked"
                        : "Projected Est."
                      : "Direct Website Lead"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "active", label: activeCommCost > 0 ? `Active (-${formatInr(activeCommCost)})` : "None (₹0)" },
                      { id: "b2c_500", label: "B2C ₹500" },
                      { id: "b2b_5pct", label: "B2B 5%" },
                      { id: "sales_3pct", label: "Sales 3%" },
                      { id: "custom", label: "Custom ₹" },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setSimMode(pill.id)}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                        simMode === pill.id
                          ? "bg-[#0057D9] border-[#0057D9] text-white"
                          : "bg-white dark:bg-zinc-800 border-border text-foreground hover:bg-muted"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                  {simMode === "custom" && (
                    <input
                      type="number"
                      min={0}
                      max={50000}
                      value={customSimInr}
                      onChange={(e) => setCustomSimInr(e.target.value)}
                      aria-label="Custom referral payout in rupees"
                      className="w-20 h-7 px-2 rounded-md border border-border bg-white dark:bg-zinc-900 text-xs font-mono"
                    />
                  )}
                </div>

                <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-800/80 border border-zinc-200/70 dark:border-zinc-700/60 text-[10px] leading-snug text-zinc-700 dark:text-zinc-300 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>{simMode === "active" ? "Actual:" : `If ${simModeLabel}:`}</strong>{" "}
                    Net Profit{" "}
                    <strong className={`font-mono ${simNetPocket >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600"}`}>
                      {formatInr(simNetPocket)} ({formatPct(simNetMarginPct)})
                    </strong>
                    {simCommAmount > 0 && (
                      <>
                        {" · "}Sec 194H TDS ({simHasPan ? "5% PAN" : "20% No-PAN"}): <strong className="font-mono">{formatInr(simTdsAmount)}</strong>
                      </>
                    )}
                  </span>
                  <span className="text-muted-foreground" title="Direct website leads carry zero phantom commission unless a referral code or partner is linked.">
                    Read-only preview
                  </span>
                </div>
              </div>
            </div>

            {/* Slim 1-Line Amber Price-Drift Bar (expands inline on click) */}
            {resolvedDrift?.has_any_drift && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-700/70 border-l-4 border-l-amber-500 bg-amber-50/80 dark:bg-amber-950/30 text-xs overflow-hidden">
                <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-bold text-amber-950 dark:text-amber-200">
                      {resolvedDrift.changed_items_count} item price drifted
                    </span>
                    <span className="text-amber-900/80 dark:text-amber-300 font-mono text-[11px]">
                      · {resolvedDrift.is_within_lock_in ? `${resolvedDrift.lock_in_days_remaining}d Lock-In Active` : `${resolvedDrift.lock_in_days_total}-Day Lock-In Expired`}
                      {" · "}Retail {formatInr(resolvedDrift.old_total_sell)} → {formatInr(resolvedDrift.new_total_sell)} ({resolvedDrift.total_sell_delta > 0 ? "+" : ""}{formatInr(resolvedDrift.total_sell_delta)})
                      {" · "}Cost {resolvedDrift.total_cost_delta === 0 ? `unchanged ${formatInr(resolvedDrift.new_total_cost)}` : `${formatInr(resolvedDrift.old_total_cost)} → ${formatInr(resolvedDrift.new_total_cost)}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDriftDetailsOpen((v) => !v)}
                      className="h-7 px-2 rounded-md text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                    >
                      {driftDetailsOpen ? "Hide" : "Summary"}
                    </button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setActiveTab("items");
                        setShowChangedOnly(true);
                      }}
                      className="h-7 px-2.5 text-[11px] font-bold border-amber-400 bg-white/90 dark:bg-zinc-900 hover:bg-amber-100 text-amber-900 dark:text-amber-200 whitespace-nowrap"
                    >
                      Inspect {resolvedDrift.changed_items_count} Item{resolvedDrift.changed_items_count > 1 ? "s" : ""} →
                    </Button>
                  </div>
                </div>
                {driftDetailsOpen && (
                  <div className="px-3.5 pb-3 pt-1 grid grid-cols-1 sm:grid-cols-3 gap-2 border-t border-amber-200/70 dark:border-amber-800/50">
                    <div className="p-2 rounded-lg bg-white/90 dark:bg-zinc-900/70 border border-amber-200/80 dark:border-amber-800/50">
                      <span className="text-[10px] font-bold uppercase text-muted-foreground block">Direct Cost (Old → Live)</span>
                      <div className="font-mono text-xs mt-0.5">
                        <span className="text-zinc-500 line-through mr-1.5">{formatInr(resolvedDrift.old_total_cost)}</span>
                        <span className="font-bold text-foreground">{formatInr(resolvedDrift.new_total_cost)}</span>
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-white/90 dark:bg-zinc-900/70 border border-amber-200/80 dark:border-amber-800/50">
                      <span className="text-[10px] font-bold uppercase text-muted-foreground block">If Kept at Old Bill (Net Profit)</span>
                      <div className="font-mono text-xs mt-0.5">
                        <span className="text-zinc-500 line-through mr-1.5">{formatInr(resolvedDrift.old_net_profit)}</span>
                        <span className={`font-bold ${resolvedDrift.recalculated_net_profit < 0 ? "text-rose-600" : "text-emerald-700 dark:text-emerald-400"}`}>
                          {formatInr(resolvedDrift.recalculated_net_profit)} ({formatPct(resolvedDrift.recalculated_net_margin_percent)})
                        </span>
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-white/90 dark:bg-zinc-900/70 border border-amber-200/80 dark:border-amber-800/50">
                      <span className="text-[10px] font-bold uppercase text-muted-foreground block">If Re-Quoted at Live Retail</span>
                      <div className="font-mono text-xs mt-0.5">
                        <span className="text-zinc-500 line-through mr-1.5">{formatInr(resolvedDrift.old_total_sell)}</span>
                        <span className="font-bold text-foreground">{formatInr(resolvedDrift.new_total_sell)}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Clean Underline Navigation Tabs */}
            <div className="flex items-center gap-5 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab("categories")}
                className={`inline-flex items-center gap-1.5 pb-2.5 border-b-2 font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  activeTab === "categories"
                    ? "border-[#0057D9] text-[#0057D9] dark:text-blue-400"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                {t("adm_qpb_tab_cat", "Category Margins")} ({categories.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("items")}
                className={`inline-flex items-center gap-1.5 pb-2.5 border-b-2 font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  activeTab === "items"
                    ? "border-[#0057D9] text-[#0057D9] dark:text-blue-400"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Cpu className="w-3.5 h-3.5 shrink-0" />
                {t("adm_qpb_tab_items", "Itemized BOM Audit ({count})", { count: String(items.length) })}
                {resolvedDrift?.has_any_drift && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 text-[9px] font-black">
                    {resolvedDrift.changed_items_count} Drift
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("supply_only")}
                className={`inline-flex items-center gap-1.5 pb-2.5 border-b-2 font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  activeTab === "supply_only"
                    ? "border-[#0057D9] text-[#0057D9] dark:text-blue-400"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Package className="w-3.5 h-3.5 shrink-0" />
                {t("adm_qpb_tab_sup", "Supply-Only Simulator")}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("referral_sim")}
                className={`inline-flex items-center gap-1.5 pb-2.5 border-b-2 font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  activeTab === "referral_sim"
                    ? "border-[#0057D9] text-[#0057D9] dark:text-blue-400"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Percent className="w-3.5 h-3.5 shrink-0" />
                Referral &amp; Payout Sim
              </button>
            </div>

            {/* Tab 1: Category Margins */}
            {activeTab === "categories" && (
              <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50/90 dark:bg-zinc-800/70 border-b text-zinc-500 dark:text-zinc-400 uppercase text-[10px] font-bold">
                    <tr>
                      <th className="py-2.5 px-3 whitespace-nowrap">{t("adm_qpb_th_catgrp", "Category Group")}</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">{t("adm_qpb_th_type", "Type")}</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">{t("adm_qpb_th_items", "Items")}</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">{t("adm_qpb_th_sell", "Selling (GST Incl.)")}</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">{t("adm_qpb_th_cost", "Direct Cost")}</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">{t("adm_qpb_th_profit", "Gross Profit (₹)")}</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">{t("adm_qpb_th_margin", "Margin (%)")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 font-medium">
                    {categories.map((cat, idx) => (
                      <tr key={idx} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40">
                        <td className="py-2.5 px-3 font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                          {cat.category === "storage" ? (
                            <HardDrive className="w-3.5 h-3.5 shrink-0 text-purple-600" />
                          ) : cat.category === "recorder" ? (
                            <Cpu className="w-3.5 h-3.5 shrink-0 text-sky-600" />
                          ) : cat.category === "amc" ? (
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                          ) : cat.category === "commission" ? (
                            <Percent className="w-3.5 h-3.5 shrink-0 text-violet-600" />
                          ) : cat.category === "cable" ? (
                            <Activity className="w-3.5 h-3.5 shrink-0 text-cyan-600" />
                          ) : cat.category === "accessory" ? (
                            <Package className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                          ) : cat.is_service ? (
                            <Wrench className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                          ) : (
                            <Camera className="w-3.5 h-3.5 shrink-0 text-blue-600" />
                          )}
                          {getCategoryLabel(cat.category, cat.label)}
                        </td>
                        <td className="py-2.5 px-3">
                          {cat.category === "commission" ? (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-violet-100 dark:bg-violet-950/50 text-violet-800 dark:text-violet-300 font-semibold whitespace-nowrap">Payout</span>
                          ) : cat.is_service ? (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-semibold whitespace-nowrap">{t("adm_qpb_b_service", "Service")}</span>
                          ) : (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 font-semibold whitespace-nowrap">{t("adm_qpb_b_hardware", "Hardware")}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">{cat.item_count}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold">{formatInr(cat.revenue)}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-zinc-500">{formatInr(cat.cost)}</td>
                        <td className={`py-2.5 px-3 text-right font-mono font-bold ${cat.profit < 0 ? "text-rose-600 dark:text-rose-400" : "text-zinc-900 dark:text-zinc-100"}`}>{formatInr(cat.profit)}</td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <span className={`font-mono font-black ${getMarginTextColor(cat.margin_percent)}`}>
                              {formatPct(cat.margin_percent)}
                            </span>
                            <span className="hidden sm:inline-block w-12 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-700 overflow-hidden">
                              <span
                                className={`block h-full rounded-full ${getMarginBarColor(cat.margin_percent)}`}
                                style={{ width: `${Math.min(100, Math.max(4, Math.abs(cat.margin_percent) * 2))}%` }}
                              />
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!hasCommissionRow && (
                      <tr className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40">
                        <td className="py-2.5 px-3 font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                          <Percent className="w-3.5 h-3.5 shrink-0 text-violet-600" />
                          Referral &amp; Partner Commission
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-violet-100 dark:bg-violet-950/50 text-violet-800 dark:text-violet-300 font-semibold whitespace-nowrap">Payout</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-muted-foreground">—</td>
                        <td className="py-2.5 px-3 text-right font-mono text-muted-foreground">₹0</td>
                        <td className="py-2.5 px-3 text-right font-mono text-muted-foreground">
                          {activeCommCost > 0 ? formatInr(activeCommCost) : "₹0"}
                        </td>
                        <td className={`py-2.5 px-3 text-right font-mono font-bold ${activeCommCost > 0 ? "text-rose-600" : "text-muted-foreground"}`}>
                          {activeCommCost > 0 ? `-${formatInr(activeCommCost)}` : "₹0"}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[11px] font-medium text-muted-foreground whitespace-nowrap">
                          {activeCommCost > 0 ? "Linked" : "Direct Lead"}
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50/90 dark:bg-zinc-800/80 border-t font-bold text-xs">
                      <td className="py-2.5 px-3 text-foreground" colSpan={2}>Total Turnkey Deal (GST Incl.)</td>
                      <td className="py-2.5 px-3 text-right font-mono">{totalItemUnits}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatInr(overall.revenue)}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-zinc-600 dark:text-zinc-300">{formatInr(overall.cost)}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatInr(overall.profit)}</td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap text-emerald-700 dark:text-emerald-400">
                        {formatPct(overall.margin_percent)} Gross → {formatPct(actualNetMarginPct)} Net
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {/* Tab 2: Itemized BOM Profit Audit */}
            {activeTab === "items" && (
              <div className="space-y-2">
                {resolvedDrift?.has_any_drift && (
                  <div className="flex items-center justify-between gap-2 text-xs px-1">
                    <span className="text-muted-foreground">
                      Showing Old vs Current prices for locked quote items ({resolvedDrift.changed_items_count} changed)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowChangedOnly((v) => !v)}
                      className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border cursor-pointer transition-colors ${
                        showChangedOnly
                          ? "bg-amber-600 text-white border-amber-600"
                          : "bg-background text-foreground border-border hover:bg-muted"
                      }`}
                    >
                      {showChangedOnly ? "Showing Changed Only ✓" : "Filter: Changed Prices Only"}
                    </button>
                  </div>
                )}
                <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 max-h-80 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-zinc-50 dark:bg-zinc-800/70 border-b text-zinc-500 dark:text-zinc-400 uppercase text-[10px] font-bold sticky top-0 z-10">
                      <tr>
                        <th className="py-2 px-3">{t("adm_qpb_th_line_item", "Line Item")}</th>
                        <th className="py-2 px-3">{t("adm_qpb_th_cat", "Category")}</th>
                        <th className="py-2 px-3 text-right">{t("adm_qpb_th_qty", "Qty")}</th>
                        <th className="py-2 px-3 text-right">{t("adm_qpb_th_uprice", "Unit Price")}</th>
                        <th className="py-2 px-3 text-right">{t("adm_qpb_th_ucost", "Unit Cost")}</th>
                        <th className="py-2 px-3 text-right">{t("adm_qpb_th_tprofit", "Total Profit")}</th>
                        <th className="py-2 px-3 text-right">{t("adm_qpb_th_margin", "Margin (%)")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 font-medium">
                      {items.map((it, idx) => {
                        const d: QuoteItemPriceDrift | undefined = driftByItemIndex[idx];
                        if (showChangedOnly && !d?.has_change) return null;
                        const liveProfitVal = d?.has_cost_change ? it.profit_value - d.cost_diff_total : it.profit_value;
                        const liveProfitPct = it.selling_total > 0 ? (liveProfitVal / it.selling_total) * 100 : it.profit_percent;
                        return (
                          <tr
                            key={idx}
                            className={`hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40 ${
                              d?.has_change ? "bg-amber-50/40 dark:bg-amber-950/15" : ""
                            }`}
                          >
                            <td className="py-2 px-3">
                              <p className="font-bold text-zinc-900 dark:text-zinc-100">{it.name}</p>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {it.brand && (
                                  <p className="text-[10px] text-zinc-500">
                                    {t("adm_qpb_brand_pfx", "Brand: {brand}", { brand: it.brand })}
                                  </p>
                                )}
                                {d?.has_change && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                                    {d.source_note}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-[11px] text-muted-foreground whitespace-normal leading-snug">
                              {getCategoryLabel(it.category, it.category_label)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">{it.qty}</td>
                            <td className="py-2 px-3 text-right font-mono font-semibold">
                              <div>{formatInr(it.unit_price)}</div>
                              {d?.has_sell_change && (
                                <div className="text-[10px] text-blue-600 dark:text-blue-400 font-bold">
                                  Now: {formatInr(d.new_unit_sell)} ({d.sell_diff_per_unit > 0 ? "+" : ""}
                                  {formatInr(d.sell_diff_per_unit)})
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-zinc-500">
                              <div className={d?.has_cost_change ? "line-through text-[10px]" : ""}>
                                {formatInr(it.unit_cost)}
                              </div>
                              {d?.has_cost_change && (
                                <div
                                  className={`text-[11px] font-extrabold ${
                                    d.cost_diff_per_unit > 0 ? "text-rose-600" : "text-emerald-600"
                                  }`}
                                >
                                  {formatInr(d.new_unit_cost)} ({d.cost_diff_per_unit > 0 ? "+" : ""}
                                  {formatInr(d.cost_diff_per_unit)})
                                </div>
                              )}
                            </td>
                            <td className={`py-2 px-3 text-right font-mono font-bold ${liveProfitVal < 0 ? "text-rose-600 dark:text-rose-400" : "text-zinc-900 dark:text-zinc-100"}`}>
                              {d?.has_cost_change ? (
                                <>
                                  <div className="line-through text-[10px] text-zinc-400 font-normal">
                                    {formatInr(it.profit_value)}
                                  </div>
                                  <div>{formatInr(liveProfitVal)}</div>
                                </>
                              ) : (
                                formatInr(it.profit_value)
                              )}
                            </td>
                            <td className={`py-2 px-3 text-right font-mono font-black ${getMarginTextColor(liveProfitPct)}`}>
                              {formatPct(liveProfitPct)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tab 3: Supply-Only Simulation */}
            {activeTab === "supply_only" && (
              <div className="p-4 rounded-xl bg-gradient-to-br from-indigo-50/50 to-white dark:from-indigo-950/20 dark:to-zinc-900 border border-indigo-200/80 dark:border-indigo-900/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4 shrink-0 text-indigo-600" />
                    <h4 className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                      {t("adm_qpb_sup_h4", "Supply-Only Customer Alternative (Zero-Labor Simulation)")}
                    </h4>
                  </div>
                  <Badge className="bg-indigo-600 text-white text-[10px] shrink-0">{t("adm_qpb_sup_badge", "What-If Model")}</Badge>
                </div>

                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {t("adm_qpb_sup_desc", "If the customer negotiates to use their own electrician or internal maintenance crew for installation, here is your revised commercial reality:")}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
                  <div className="p-3 bg-white dark:bg-zinc-800 rounded-xl border border-indigo-100 dark:border-indigo-900/30">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">{t("adm_qpb_sup_bill", "Supply-Only Bill")}</span>
                    <span className="text-base font-black text-indigo-700 dark:text-indigo-400">
                      {formatInr(supply_only_estimate.total_payable_with_gst)}
                    </span>
                    <p className="text-[10px] text-zinc-500 mt-0.5">{t("adm_qpb_sup_saves", "Saves customer {amt}", { amt: formatInr(supply_only_estimate.savings_for_customer) })}</p>
                  </div>

                  <div className="p-3 bg-white dark:bg-zinc-800 rounded-xl border border-indigo-100 dark:border-indigo-900/30">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">{t("adm_qpb_sup_profit", "Your Equipment Profit")}</span>
                    <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                      {formatInr(supply_only_estimate.profit)}
                    </span>
                    <p className="text-[10px] text-zinc-500 mt-0.5">{t("adm_qpb_sup_mat_gp", "Material Gross Profit")}</p>
                  </div>

                  <div className="p-3 bg-white dark:bg-zinc-800 rounded-xl border border-indigo-100 dark:border-indigo-900/30">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">{t("adm_qpb_sup_mgn_pct", "Equipment Margin (%)")}</span>
                    <span className={`text-base font-black ${getMarginTextColor(supply_only_estimate.margin_percent)}`}>
                      {formatPct(supply_only_estimate.margin_percent)}
                    </span>
                    <p className="text-[10px] text-zinc-500 mt-0.5">{t("adm_qpb_sup_std_mgn", "Standalone Product Margin")}</p>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-indigo-100/60 dark:bg-indigo-950/40 text-[11px] text-indigo-900 dark:text-indigo-300 font-medium leading-relaxed">
                  💡 <strong>{t("adm_qpb_sup_tip_b", "Deal Tip:")}</strong>{" "}
                  {t("adm_qpb_sup_tip", "Offering \"Supply-Only\" protects your business if the client complains about installation rates. You still retain {amt} profit with zero installation liability!", {
                    amt: formatInr(supply_only_estimate.profit)
                  })}
                </div>
              </div>
            )}

            {/* Tab 4: Referral & Payout Simulator (strictly read-only — zero billing/GST mutation) */}
            {activeTab === "referral_sim" && (
              <div className="p-4 rounded-xl bg-violet-50/40 dark:bg-violet-950/15 border border-violet-200/80 dark:border-violet-900/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Percent className="w-4 h-4 shrink-0 text-violet-600" />
                    <h4 className="text-xs font-bold text-violet-950 dark:text-violet-200">
                      Referral, Partner &amp; Salesperson Commission Simulator (TDS Aware)
                    </h4>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={simHasPan}
                      onChange={(e) => setSimHasPan(e.target.checked)}
                      className="rounded border-border"
                    />
                    Valid PAN Provided (Sec 194H: 5% vs 20%)
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "active", label: activeCommCost > 0 ? `Linked Active (-${formatInr(activeCommCost)})` : "Direct Website Lead (₹0)" },
                      { id: "b2c_500", label: "B2C Refer-and-Earn (₹500)" },
                      { id: "b2b_5pct", label: "B2B Promoter Slab (5%)" },
                      { id: "sales_3pct", label: "Salesperson (3%)" },
                      { id: "custom", label: "Custom ₹ Payout" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSimMode(m.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                        simMode === m.id
                          ? "bg-violet-600 border-violet-600 text-white"
                          : "bg-white dark:bg-zinc-900 border-border text-foreground hover:bg-muted"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                  {simMode === "custom" && (
                    <input
                      type="number"
                      min={0}
                      max={50000}
                      value={customSimInr}
                      onChange={(e) => setCustomSimInr(e.target.value)}
                      className="w-24 h-8 px-2.5 rounded-lg border border-border bg-white dark:bg-zinc-900 text-xs font-mono"
                    />
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-3 bg-white dark:bg-zinc-900 rounded-xl border border-violet-100 dark:border-violet-900/30">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">Simulated Commission</span>
                    <span className="text-base font-black font-mono text-violet-700 dark:text-violet-300">{formatInr(simCommAmount)}</span>
                    <span className="text-[10px] text-muted-foreground block mt-0.5">{simModeLabel}</span>
                  </div>
                  <div className="p-3 bg-white dark:bg-zinc-900 rounded-xl border border-violet-100 dark:border-violet-900/30">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">Sec 194H TDS</span>
                    <span className="text-base font-black font-mono text-amber-700 dark:text-amber-300">{formatInr(simTdsAmount)}</span>
                    <span className="text-[10px] text-muted-foreground block mt-0.5">{simHasPan ? "5% (PAN verified)" : "20% (Sec 206AA penal)"}</span>
                  </div>
                  <div className="p-3 bg-white dark:bg-zinc-900 rounded-xl border border-violet-100 dark:border-violet-900/30">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">Net Bank Payout</span>
                    <span className="text-base font-black font-mono text-foreground">{formatInr(simNetPayoutToPartner)}</span>
                    <span className="text-[10px] text-muted-foreground block mt-0.5">To partner / promoter</span>
                  </div>
                  <div className="p-3 bg-white dark:bg-zinc-900 rounded-xl border border-emerald-200 dark:border-emerald-900/50">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">In-Hand Net Profit</span>
                    <span className={`text-base font-black font-mono ${simNetPocket >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600"}`}>
                      {formatInr(simNetPocket)} ({formatPct(simNetMarginPct)})
                    </span>
                    <span className="text-[10px] text-muted-foreground block mt-0.5">
                      After {formatInr(overheadTotal)} overheads
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  <strong>Accounting Rule:</strong> Real/linked commissions deduct inside <em>Services</em> automatically. Direct website leads stay strictly <strong>₹0</strong> (no phantom commission). Contractor payouts use <strong>Sec 194C</strong> (1% individual / 2% firm / 20% no-PAN).
                </p>
              </div>
            )}

          </div>
        )}

      </CardContent>
    </Card>
  );
}
