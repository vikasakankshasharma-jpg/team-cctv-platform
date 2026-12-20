"use client";

import { useState, useMemo } from "react";
import { Calculator, AlertTriangle, IndianRupee, Tag, ShieldCheck } from "lucide-react";
import type { Product, AppSettings, ConfiguratorSelection, PricingResult, Addon } from "@/types";
import { calculatePricing } from "@/lib/pricing-engine";

interface ScenarioSimulatorProps {
  products: Product[];
  settings: AppSettings;
  addons: Addon[];
}

export function ScenarioSimulator({ products, settings, addons }: ScenarioSimulatorProps) {
  const [selection, setSelection] = useState<ConfiguratorSelection>({
    technology: "IP",
    camera_count: 4,
    selected_camera_option: 4,
    recording_days: 15,
    plan_type: "recommended",
    picture_quality: "good",
    selected_addons: [],
  });

  const result = useMemo(() => {
    return calculatePricing({
      selection,
      products,
      addons,
      settings,
      cablingDone: false,
      evaluatedAddonRules: {}
    });
  }, [selection, products, settings, addons]);

  return (
    <div className="bg-card rounded-xl border border-border p-4 md:p-6 shadow-xs relative overflow-hidden">
      <div className="flex items-center gap-3 mb-5 pb-3.5 border-b border-border">
        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/15 shrink-0">
          <Calculator className="w-4 h-4 text-primary" />
        </div>
        <div>
          <h3 className="text-base font-bold text-foreground tracking-tight">Scenario Simulator</h3>
          <p className="text-xs text-muted-foreground">Test 18% GST-paid pricing engine logic</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted-foreground">Technology</label>
          <select 
            value={selection.technology}
            onChange={(e) => setSelection({ ...selection, technology: e.target.value as "HD" | "IP" })}
            className="w-full h-10 bg-background border border-border rounded-lg px-3 text-foreground font-semibold text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="IP">IP Network System</option>
            <option value="HD">HD Analog System</option>
          </select>
        </div>
        
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted-foreground">Cameras</label>
          <input 
            type="number"
            min="1"
            max="32"
            value={selection.camera_count}
            onChange={(e) => setSelection({ ...selection, camera_count: Number(e.target.value) })}
            className="w-full h-10 bg-background border border-border rounded-lg px-3 text-foreground font-semibold text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted-foreground">Camera Hardware Spec</label>
          <select 
            value={selection.selected_camera_option}
            onChange={(e) => setSelection({ ...selection, selected_camera_option: Number(e.target.value) })}
            className="w-full h-10 bg-background border border-border rounded-lg px-3 text-foreground font-semibold text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            {selection.technology === "IP" ? (
              <>
                <option value={1}>Spec 1 (2MP Entry PoE)</option>
                <option value={2}>Spec 2 (2MP IR Night)</option>
                <option value={3}>Spec 3 (2MP Color Night)</option>
                <option value={4}>Spec 4 (2MP Dual-Light + Mic)</option>
                <option value={5}>Spec 5 (4MP–5MP Ultra HD)</option>
              </>
            ) : (
              <>
                <option value={1}>Spec 1 (2MP HD IR)</option>
                <option value={2}>Spec 2 (2MP/5MP Color + Mic)</option>
              </>
            )}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted-foreground">Recording Days</label>
          <select 
            value={selection.recording_days}
            onChange={(e) => setSelection({ ...selection, recording_days: Number(e.target.value) })}
            className="w-full h-10 bg-background border border-border rounded-lg px-3 text-foreground font-semibold text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value={7}>7 Days (Economy 500GB)</option>
            <option value={15}>15 Days (1TB Surveillance)</option>
            <option value={30}>30 Days (2TB Surveillance)</option>
          </select>
        </div>
      </div>

      <div className="space-y-3.5">
        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider border-b border-border pb-2">Simulated Quotation</h4>
        
        <div className="flex justify-between items-center bg-secondary/40 p-3.5 rounded-xl border border-border">
          <span className="text-sm font-semibold text-muted-foreground">Total Payable (Incl. GST)</span>
          <span className="text-xl font-bold tabular-nums text-foreground">₹{result.total_payable.toLocaleString('en-IN')}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-secondary/40 p-3.5 rounded-xl border border-border">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Purchase Cost</div>
            <div className="text-lg font-bold tabular-nums text-foreground">₹{result.total_purchase_cost?.toLocaleString('en-IN') || 0}</div>
          </div>
          <div className={`p-3.5 rounded-xl border ${
            result.gross_profit_percent !== undefined && result.gross_profit_percent < (settings.minimum_margin_threshold || 15)
              ? "bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
              : "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
          }`}>
            <div className="text-[11px] font-semibold uppercase tracking-wider mb-1">Gross Margin</div>
            <div className="text-lg font-bold tabular-nums">{result.gross_profit_percent}%</div>
          </div>
        </div>

        {result.margin_warnings && result.margin_warnings.length > 0 && (
          <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3.5 rounded-xl space-y-1.5">
            <div className="flex items-center gap-2 text-red-700 dark:text-red-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold uppercase tracking-wider">Margin Warnings</span>
            </div>
            <ul className="list-disc pl-5 text-xs text-red-700 dark:text-red-300 space-y-1">
              {result.margin_warnings.map((warn, i) => <li key={i}>{warn}</li>)}
            </ul>
          </div>
        )}

        <div className="pt-3 mt-3 border-t border-border">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2.5">Line Items</div>
          <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
            {result.items.map((item, i) => (
              <div key={i} className="flex justify-between items-center text-xs border-b border-border/60 pb-1.5 gap-2">
                <span className="text-foreground truncate">{item.qty}x {item.display_name}</span>
                <span className="text-foreground font-semibold tabular-nums shrink-0">₹{item.line_total.toLocaleString('en-IN')}</span>
              </div>
            ))}
            {result.addons.map((addon, i) => (
              <div key={`addon-${i}`} className="flex justify-between items-center text-xs border-b border-border/60 pb-1.5 gap-2">
                <span className="text-muted-foreground truncate">+ {addon.display_name}</span>
                <span className="text-foreground font-semibold tabular-nums shrink-0">₹{addon.price.toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
