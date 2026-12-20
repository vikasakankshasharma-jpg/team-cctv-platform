"use client";

import { useState, useMemo, useEffect } from "react";
import { 
  Check, 
  RotateCcw, 
  AlertCircle, 
  Save, 
  TrendingUp, 
  Zap, 
  ShieldCheck, 
  Monitor,
  HardDrive,
  Cable,
  Wrench,
  Camera
} from "lucide-react";
import type { Product, AppSettings, PricingResult, ConfiguratorSelection } from "@/types";
import { calculatePricing } from "@/lib/pricing-engine";
import { updateProductPrices } from "@/app/actions/pricing";
import { toast } from "sonner";
import Link from "next/link";

interface PricingBoardProps {
  initialProducts: Product[];
  settings: AppSettings;
  addons: any[];
}

const REFERENCE_CONFIGS: { label: string, selection: ConfiguratorSelection }[] = [
  { 
    label: "4 Cam HD (Opt-1)", 
    selection: { technology: "HD", camera_count: 4, recording_days: 7, selected_camera_option: 1, plan_type: "recommended", selected_addons: [], picture_quality: "good" } 
  },
  { 
    label: "4 Cam IP (Opt-4)", 
    selection: { technology: "IP", camera_count: 4, recording_days: 15, selected_camera_option: 4, plan_type: "recommended", selected_addons: [], picture_quality: "good" } 
  },
  { 
    label: "8 Cam HD (Opt-1)", 
    selection: { technology: "HD", camera_count: 8, recording_days: 7, selected_camera_option: 1, plan_type: "recommended", selected_addons: [], picture_quality: "good" } 
  },
  { 
    label: "8 Cam IP (Opt-4)", 
    selection: { technology: "IP", camera_count: 8, recording_days: 15, selected_camera_option: 4, plan_type: "recommended", selected_addons: [], picture_quality: "good" } 
  },
  { 
    label: "16 Cam HD (Opt-2)", 
    selection: { technology: "HD", camera_count: 16, recording_days: 7, selected_camera_option: 2, plan_type: "recommended", selected_addons: [], picture_quality: "very_clear" } 
  },
  { 
    label: "16 Cam IP (Opt-5)", 
    selection: { technology: "IP", camera_count: 16, recording_days: 30, selected_camera_option: 5, plan_type: "recommended", selected_addons: [], picture_quality: "very_clear" } 
  }
];

export default function PricingBoard({ initialProducts, settings, addons }: PricingBoardProps) {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [changedIds, setChangedIds] = useState<Set<string>>(new Set());
  const [isPublishing, setIsPublishing] = useState(false);

  // â”€â”€â”€ Inline Editing Logic â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  const handleInlineChange = (id: string, field: "unit_price" | "base_cost" | "margin_percentage", value: number) => {
    setProducts(prev => prev.map(p => {
      if (p.id !== id) return p;
      const updated = { ...p, [field]: value };
      
      if (field === "unit_price") {
        const cost = updated.base_cost || 0;
        if (value > 0 && cost > 0) {
          updated.margin_percentage = Number((((value - cost) / value) * 100).toFixed(2));
        }
      } else if (field === "base_cost" || field === "margin_percentage") {
        const cost = updated.base_cost || 0;
        const margin = updated.margin_percentage || 0;
        if (margin > 0 && margin < 100) {
          updated.unit_price = Math.round(cost / (1 - margin / 100));
        }
      }
      return updated;
    }));
    setChangedIds(prev => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  const handleReset = () => {
    setProducts(initialProducts);
    setChangedIds(new Set());
  };

  const handlePublish = async () => {
    if (changedIds.size === 0) return;
    
    setIsPublishing(true);
    const changes = products
      .filter(p => changedIds.has(p.id!))
      .map(p => ({ 
        id: p.id!, 
        unit_price: p.unit_price, 
        base_cost: p.base_cost, 
        margin_percentage: p.margin_percentage 
      }));

    try {
      await updateProductPrices(changes);
      toast.success(`Successfully published ${changes.length} price updates.`);
      setChangedIds(new Set());
    } catch (err) {
      toast.error("Failed to publish price updates.");
    } finally {
      setIsPublishing(false);
    }
  };

  // â”€â”€â”€ Live Quote Preview Logic â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€


  const previews = useMemo(() => {
    return REFERENCE_CONFIGS.map(config => {
      const result = calculatePricing({
        selection: config.selection,
        products,
        addons,
        settings,
        cablingDone: false,
        evaluatedAddonRules: {}
      });
      return { 
        label: config.label, 
        total: result.total_payable,
        profit_percent: result.gross_profit_percent || 0,
        warnings: result.margin_warnings || [],
        error: result.error,
        error_message: result.error_message
      };
    });
  }, [products, settings, addons]);

  // ——————————————————————————————————————————————————————————————————————————

  const categories = [
    { name: "IP Recorders", filter: (p: Product) => p.category === "recorder" && p.technologies?.includes("IP"), icon: Monitor },
    { name: "HD Recorders", filter: (p: Product) => p.category === "recorder" && p.technologies?.includes("HD"), icon: HardDrive },
    { name: "IP Cameras", filter: (p: Product) => p.category === "cctv_camera" && p.technologies?.includes("IP"), icon: Camera },
    { name: "HD Cameras", filter: (p: Product) => p.category === "cctv_camera" && p.technologies?.includes("HD"), icon: Camera },
    { name: "Storage (HDD)", filter: (p: Product) => p.category === "storage", icon: HardDrive },
    { name: "Accessories & Cable", filter: (p: Product) => (p.category === "accessories" || p.category === "cable" || p.category === "power_device" || p.category === "connector"), icon: Cable },
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
      
      {/* ————————————————— LEFT: Product Catalog Editor (8 Cols) —————————————————— */}
      <div className="xl:col-span-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-card p-4 sm:p-5 rounded-xl border border-border shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground tracking-tight">Active Price Board</h2>
              <p className="text-xs text-muted-foreground">Modified {changedIds.size} SKUs in this session</p>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-2">
            <Link 
              href="/admin/pricing/logs"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-secondary transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> History
            </Link>
            {changedIds.size > 0 && (
              <button 
                onClick={handleReset}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-secondary transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            )}
            <button 
              onClick={handlePublish}
              disabled={changedIds.size === 0 || isPublishing}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                changedIds.size > 0 
                  ? "bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs" 
                  : "bg-secondary text-muted-foreground border border-border cursor-not-allowed"
              }`}
            >
              {isPublishing ? "Publishing..." : <><Save className="w-3.5 h-3.5" /> Publish Prices</>}
            </button>
          </div>
        </div>

        {categories.map((cat, idx) => (
          <div key={idx} className="bg-card rounded-xl border border-border shadow-xs overflow-hidden">
            <div className="bg-secondary/40 px-4 py-3 border-b border-border flex items-center gap-2.5">
              <cat.icon className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-foreground text-sm tracking-tight">{cat.name}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-muted-foreground text-xs font-semibold uppercase tracking-wider border-b border-border">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Display Name</th>
                    <th className="px-6 py-3 font-semibold">SKU</th>
                    <th className="px-6 py-3 font-semibold text-right">Dealer Cost (Ex-GST)</th>
                    <th className="px-6 py-3 font-semibold text-right">Margin %</th>
                    <th className="px-6 py-3 font-semibold text-right">Retail Selling (Ex-GST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {products.filter(cat.filter).map((product) => {
                    const gstMultiplier = 1 + (product.gst_rate ?? 18) / 100;
                    const dealerGstPaid = Math.round((Number(product.base_cost) || 0) * gstMultiplier);
                    const retailGstPaid = Math.round((Number(product.unit_price) || 0) * gstMultiplier);
                    return (
                    <tr key={product.id} className={`group transition-all ${changedIds.has(product.id!) ? "bg-primary/5" : "hover:bg-secondary/50"}`}>
                      <td className="px-6 py-3">
                        <div className="font-medium text-foreground">{product.display_name}</div>
                      </td>
                      <td className="px-6 py-3">
                        <span 
                          onClick={() => {
                            navigator.clipboard.writeText(product.technical_name);
                            toast.success("SKU Copied");
                          }}
                          title="Click to copy SKU"
                          className="font-mono text-[11px] text-muted-foreground bg-secondary px-2 py-1 rounded-md cursor-pointer hover:bg-secondary/80 transition-colors"
                        >
                          {product.technical_name}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-right">
                        <div className="flex flex-col items-end">
                          <input 
                            type="number"
                            value={product.base_cost || ""}
                            onChange={(e) => handleInlineChange(product.id!, "base_cost", parseFloat(e.target.value) || 0)}
                            className={`w-24 bg-transparent text-right font-medium text-sm focus:outline-none focus:ring-0 transition-all ${
                              changedIds.has(product.id!) ? "text-primary" : "text-muted-foreground"
                            }`}
                          />
                          <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                            GST Paid: ₹{dealerGstPaid.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-3 text-right">
                        <div className="flex justify-end items-center gap-1">
                          <input 
                            type="number"
                            value={product.margin_percentage || ""}
                            onChange={(e) => handleInlineChange(product.id!, "margin_percentage", parseFloat(e.target.value) || 0)}
                            className={`w-16 bg-transparent text-right font-medium text-sm focus:outline-none focus:ring-0 transition-all ${
                              (product.margin_percentage || 0) < (settings.minimum_margin_threshold || 15) ? "text-destructive" : (changedIds.has(product.id!) ? "text-primary" : "text-muted-foreground")
                            }`}
                          />
                          <span className="text-muted-foreground text-xs">%</span>
                        </div>
                      </td>
                      <td className="px-6 py-3 text-right">
                        <div className="flex flex-col items-end">
                          <div className="flex justify-end items-center gap-3">
                            {changedIds.has(product.id!) && <AlertCircle className="w-4 h-4 text-primary animate-pulse" />}
                            <div className="relative group/input">
                              <input 
                                type="number"
                                value={product.unit_price}
                                onChange={(e) => handleInlineChange(product.id!, "unit_price", parseFloat(e.target.value) || 0)}
                                className={`w-28 bg-transparent text-right font-semibold text-base focus:outline-none focus:ring-0 transition-all ${
                                  changedIds.has(product.id!) ? "text-primary" : "text-foreground"
                                }`}
                              />
                              <div className="absolute -bottom-1 right-0 w-0 h-0.5 bg-primary group-focus-within/input:w-full transition-all duration-300" />
                            </div>
                          </div>
                          <span className="text-[10px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                            GST Paid: ₹{retailGstPaid.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      {/* â”€â”€â”€ RIGHT: Live Quote Preview (4 Cols) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="xl:col-span-4 space-y-6">
        <div className="sticky top-24">
          <div className="bg-card rounded-xl border border-border p-5 shadow-xs relative overflow-hidden">
            <div className="relative space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground tracking-tight">Live Impact Preview</h3>
                  <p className="text-xs text-muted-foreground">Active Hardware Configurations</p>
                </div>
              </div>

              <div className="space-y-3">
                {previews.map((prev, idx) => (
                  <div 
                    key={idx} 
                    onClick={() => {
                      const summary = `${prev.label} - Total: ₹${prev.total.toLocaleString('en-IN')} (Margin: ${prev.profit_percent}%)`;
                      navigator.clipboard.writeText(summary);
                      toast.success("Quotation Summary Copied");
                    }}
                    title="Click to copy summary"
                    className="cursor-pointer flex flex-col rounded-xl bg-background border border-border hover:bg-secondary/50 transition-all group/item overflow-hidden active:scale-[0.98]"
                  >
                    <div className="flex items-center justify-between p-4">
                      <div>
                        <div className="text-xs font-semibold text-foreground group-hover/item:text-primary transition-colors">{prev.label}</div>
                        <div className="text-[10px] font-medium text-muted-foreground mt-0.5">Total Value</div>
                      </div>
                      <div className="text-right">
                        {prev.error ? (
                          <div className="text-[11px] font-bold text-destructive uppercase tracking-wider bg-destructive/10 px-2 py-1 rounded">Invalid Quote</div>
                        ) : (
                          <>
                            <div className="text-base font-semibold text-foreground">₹{prev.total.toLocaleString('en-IN')}</div>
                            <div className={`text-[10px] font-semibold mt-0.5 ${prev.profit_percent < (settings.minimum_margin_threshold || 15) ? "text-destructive" : "text-success"}`}>
                              Margin: {prev.profit_percent}%
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                    {prev.warnings.length > 0 && (
                      <div className="px-4 pb-3">
                        <div className="text-[10px] text-destructive font-medium bg-destructive/10 px-2 py-1.5 rounded-md border border-destructive/20">
                          {prev.warnings[0]} {prev.warnings.length > 1 && `(+${prev.warnings.length - 1} more)`}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-xl bg-primary/5 border border-primary/10 space-y-2">
                <div className="flex items-center gap-2 text-primary">
                  <ShieldCheck className="w-4 h-4" />
                  <span className="text-xs font-semibold">Stability Guard</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Calculations above are performed in real-time using your current session edits. These values will be live for all customers once you click <span className="text-foreground font-semibold">Publish</span>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}


