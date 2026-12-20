"use client";

import {
  FolderTree, Inbox, Play, CheckCircle2, XCircle, RefreshCw, Trash2,
  CheckSquare, Square, Plus, Settings, ChevronLeft, ChevronRight,
  ShieldAlert, AlertTriangle, Check, RotateCcw, ExternalLink, X, Copy,
  Upload, Search,
} from "lucide-react";
import type { Vendor, VendorSyncSettings, VendorSyncRunRecord } from "@/types";
import { buildVendorLiveCheckUrl, resolveVendorSyncPricing } from "@/lib/vendor/vendor-url";
import { computeSyncedLooseRates, resolveLooseUnitInfo } from "@/lib/vendor/loose-rate-sync";

export interface VendorSyncRulesPanelProps {
  t: any;
  syncSettings: any;
  setSyncSettings: any;
  isSavingSettings: any;
  hasUnsavedScheduleChanges: any;
  handleSaveSyncSettings: any;
}

export function VendorSyncRulesPanel(props: VendorSyncRulesPanelProps) {
  const { t, syncSettings, setSyncSettings, isSavingSettings, hasUnsavedScheduleChanges, handleSaveSyncSettings } = props;
  return (
    <>
            <div className="p-6 rounded-2xl border bg-card shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b">
                <div>
                  <h3 className="text-lg font-bold flex items-center gap-2.5 flex-wrap">
                    <span>Sync Rules &amp; Source Price Interpretation</span>
                    {hasUnsavedScheduleChanges && (
                      <span className="text-[11px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 px-2.5 py-0.5 rounded-full">
                        Unsaved changes — click Save Preferences
                      </span>
                    )}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Configure how incoming vendor prices (Live Browser Sync &amp; HTML Upload) map to Dealer Cost, GST, and drift thresholds.
                  </p>
                </div>
                <button
                  onClick={handleSaveSyncSettings}
                  disabled={isSavingSettings}
                  className={`flex items-center gap-2 px-5 py-2 rounded-xl text-white text-sm font-semibold shadow-sm transition-all disabled:opacity-50 ${
                    hasUnsavedScheduleChanges
                      ? "bg-amber-600 hover:bg-amber-700 ring-2 ring-amber-400/50"
                      : "bg-indigo-600 hover:bg-indigo-700"
                  }`}
                >
                  <Check className="w-4 h-4" />
                  {isSavingSettings ? "Saving..." : hasUnsavedScheduleChanges ? "Save Preferences *" : "Save Preferences"}
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Drift Threshold & Stock Guardrails (4 cols) */}
                <div className="lg:col-span-4 p-4 rounded-xl border bg-muted/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-bold">Drift &amp; Auto-Approval</label>
                    <div className="flex items-center gap-1 text-sm font-bold text-indigo-500">
                      ±
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={syncSettings?.drift_threshold_percent ?? 5}
                        onChange={e => {
                          const v = parseInt(e.target.value, 10);
                          setSyncSettings((s: any) => s ? { ...s, drift_threshold_percent: Number.isFinite(v) ? Math.max(1, Math.min(100, v)) : 5 } : s);
                        }}
                        className="w-16 bg-background border rounded px-2 py-0.5 text-sm font-bold text-center"
                      />
                      %
                    </div>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncSettings?.auto_apply_safe_updates ?? true}
                      onChange={e => setSyncSettings((s: any) => s ? { ...s, auto_apply_safe_updates: e.target.checked } : s)}
                      className="rounded border-border text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                    />
                    <span className="text-xs font-medium">Auto-apply safe price updates (≤ {syncSettings?.drift_threshold_percent ?? 5}%)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncSettings?.missing_review_only ?? true}
                      onChange={e => setSyncSettings((s: any) => s ? { ...s, missing_review_only: e.target.checked } : s)}
                      className="rounded border-border text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                    />
                    <span className="text-xs font-medium">Review-Only Mode: Flag missing SKUs instead of auto-deactivating (Recommended)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncSettings?.auto_deactivate_missing_zero_stock ?? true}
                      onChange={e => setSyncSettings((s: any) => s ? { ...s, auto_deactivate_missing_zero_stock: e.target.checked } : s)}
                      className="rounded border-border text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                    />
                    <span className="text-xs font-medium">Check vendor-missing SKUs (stock = 0)</span>
                  </label>
                  <p className="text-[11px] text-muted-foreground">
                    SKUs with stock in hand (&gt; 0) stay active. With Review-Only ON, missing 0-stock SKUs stay Active with a ⚠️ Missing Review badge instead of silently deactivating.
                  </p>
                </div>

                {/* Source Price Interpretation (8 cols) */}
                <div className="lg:col-span-8 p-4 rounded-xl border bg-muted/20 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold">Source Price Interpretation</h4>
                    <p className="text-xs text-muted-foreground">
                      Configure whether incoming vendor feed prices are Public Retail vs Dealer B2B, Pre-GST vs 18% GST-Paid, and Customer Price vs Our Cost.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Source Audience */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Pricing Source Mode</label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-background border">
                      <button
                        type="button"
                        onClick={() => setSyncSettings((s: any) => s ? { ...s, price_source_mode: "retail_public" } : s)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          (syncSettings?.price_source_mode || "retail_public") === "retail_public"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Retail (Public)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSyncSettings((s: any) => s ? { ...s, price_source_mode: "dealer_b2b" } : s)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          syncSettings?.price_source_mode === "dealer_b2b"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Dealer (B2B)
                      </button>
                    </div>
                  </div>

                  {/* Source Tax Basis */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Source GST Basis</label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-background border">
                      <button
                        type="button"
                        onClick={() => setSyncSettings((s: any) => s ? { ...s, source_gst_mode: "pre_gst" } : s)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          (syncSettings?.source_gst_mode || "gst_paid") === "pre_gst"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Pre-GST (Ex-GST)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSyncSettings((s: any) => s ? { ...s, source_gst_mode: "gst_paid" } : s)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          syncSettings?.source_gst_mode === "gst_paid"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        GST-Paid (18% Inc.)
                      </button>
                    </div>
                  </div>

                  {/* Source Price Role */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Source Price Meaning</label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-background border">
                      <button
                        type="button"
                        onClick={() => setSyncSettings((s: any) => s ? { ...s, source_price_role: "customer_selling" } : s)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          (syncSettings?.source_price_role || "customer_selling") === "customer_selling"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Customer Price
                      </button>
                      <button
                        type="button"
                        onClick={() => setSyncSettings((s: any) => s ? { ...s, source_price_role: "purchase_cost" } : s)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          syncSettings?.source_price_role === "purchase_cost"
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Our Cost
                      </button>
                    </div>
                  </div>
                </div>

                {(() => {
                  const preview = resolveVendorSyncPricing({
                    rawPrice: 2415,
                    gstRate: 18,
                    marginPercent: 15,
                    sourceGstMode: syncSettings?.source_gst_mode || "gst_paid",
                    sourcePriceRole: syncSettings?.source_price_role || "customer_selling",
                  });
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-background/80 border text-xs">
                      <span className="text-muted-foreground font-medium">
                        Live Math Preview (if vendor shows <strong>₹2,415</strong> @ 15% margin, 18% GST):
                      </span>
                      <div className="flex items-center gap-3 flex-wrap font-mono font-semibold">
                        <span className="text-muted-foreground">
                          Dealer Ex-GST: ₹{preview.base_cost.toLocaleString("en-IN")} (GST-Paid: ₹{Math.round(preview.base_cost * 1.18).toLocaleString("en-IN")})
                        </span>
                        <span className="text-foreground">Retail Ex-GST: ₹{preview.unit_price.toLocaleString("en-IN")}</span>
                        <span className="text-emerald-600 dark:text-emerald-400">Retail GST-Paid: ₹{preview.customer_gst_paid.toLocaleString("en-IN")}</span>
                      </div>
                    </div>
                  );
                })()}
                </div>
              </div>
            </div>
    </>
  );
}
