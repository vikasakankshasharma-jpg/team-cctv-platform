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

export interface VendorRunDetailsModalProps {
  t: any;
  setActiveTab: any;
  stagedProducts: any;
  setStagingSearchQuery: any;
  syncSettings: any;
  selectedRun: any;
  isRunDetailsOpen: any;
  setIsRunDetailsOpen: any;
  runDetailsQuery: any;
  setRunDetailsQuery: any;
  runDetailsFilter: any;
  setRunDetailsFilter: any;
  handleDismissRunRecommendation: any;
}

export function VendorRunDetailsModal(props: VendorRunDetailsModalProps) {
  const { t, setActiveTab, stagedProducts, setStagingSearchQuery, syncSettings, selectedRun, isRunDetailsOpen, setIsRunDetailsOpen, runDetailsQuery, setRunDetailsQuery, runDetailsFilter, setRunDetailsFilter, handleDismissRunRecommendation } = props;
  return (
    <>
              {isRunDetailsOpen && selectedRun && (() => {
                const q = runDetailsQuery.trim().toLowerCase();
                const allUpdated = selectedRun.updated_items || [];
                const filteredUpdated = allUpdated.filter((item: any) => {
                  const oldGst = item.old_gst_paid ?? Math.round((item.old_price || 0) * 1.18);
                  const newGst = item.new_gst_paid ?? Math.round((item.new_price || 0) * 1.18);
                  const signedPct =
                    typeof item.signed_drift_percent === "number"
                      ? item.signed_drift_percent
                      : newGst < oldGst
                      ? -Math.abs(item.drift_percent || 0)
                      : newGst > oldGst
                      ? Math.abs(item.drift_percent || 0)
                      : 0;
                  const isPending =
                    item.auto_applied === false ||
                    item.drift_status === "HIGH_DRIFT_ADMIN_APPROVAL";

                  if (runDetailsFilter === "drops" && signedPct >= 0) return false;
                  if (runDetailsFilter === "hikes" && signedPct <= 0) return false;
                  if (runDetailsFilter === "pending" && !isPending) return false;
                  if (!q) return true;
                  return [item.item.item.id]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
                    .includes(q);
                });

                const allRecommended = selectedRun.recommended_items || [];
                const filteredRecommended = allRecommended.filter((rec: any) => {
                  if (!q) return true;
                  return [rec.rec.rec.category]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
                    .includes(q);
                });

                return (
                <div
                  className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-sm p-3 sm:p-4"
                  onClick={() => setIsRunDetailsOpen(false)}
                >
                  <div className="min-h-full flex items-center justify-center py-4 sm:py-6">
                    <div
                      className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-2xl border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b bg-muted/20">
                        <div className="min-w-0">
                          <h4 className="font-bold text-base">
                            Run Details — {new Date(selectedRun.started_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                          </h4>
                          <p className="text-xs text-muted-foreground font-mono mt-0.5 leading-relaxed">
                            Completed in {selectedRun.completed_at ? `${Math.round((new Date(selectedRun.completed_at).getTime() - new Date(selectedRun.started_at).getTime()) / 1000)}s` : "—"} · Evaluated {selectedRun.summary?.total_evaluated ?? 0} · Updated {allUpdated.length} · Exact {selectedRun.summary?.exact_matches ?? 0} · Locked {selectedRun.summary?.locked_skipped ?? 0} · Deactivated (0 Stock) {selectedRun.summary?.deactivated_zero_stock ?? 0} · Kept (In Stock) {selectedRun.summary?.kept_active_in_stock ?? 0}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsRunDetailsOpen(false)}
                          className="p-2 rounded-lg border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer"
                          title="Close Run Details"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* In-Modal Search & Drift Filter Bar */}
                      <div className="px-5 sm:px-6 py-3 border-b bg-background/80 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="relative flex-1 min-w-[200px]">
                          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={runDetailsQuery}
                            onChange={(e) => setRunDetailsQuery(e.target.value)}
                            placeholder="Search product name, PID, or category..."
                            className="w-full h-8 pl-8 pr-7 rounded-lg border border-border bg-background text-xs outline-none focus:ring-2 focus:ring-primary/20"
                          />
                          {runDetailsQuery && (
                            <button
                              type="button"
                              onClick={() => setRunDetailsQuery("")}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                              aria-label="Clear search"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                          {([
                            { id: "all", label: "All" },
                            { id: "drops", label: "Price Drops ↓" },
                            { id: "hikes", label: "Price Hikes ↑" },
                            { id: "pending", label: "Pending Review" },
                          ] as const).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setRunDetailsFilter(f.id)}
                              className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors cursor-pointer ${
                                runDetailsFilter === f.id
                                  ? "bg-primary text-primary-foreground border-primary"
                                  : "bg-background hover:bg-muted text-muted-foreground border-border"
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
                        {/* Updated Products List */}
                        <div className="p-3 rounded-xl border bg-background space-y-2.5 flex flex-col">
                          <p className="text-xs font-bold text-indigo-500 uppercase tracking-wider">
                            Updated Products ({filteredUpdated.length}{filteredUpdated.length !== allUpdated.length ? ` / ${allUpdated.length}` : ""})
                          </p>
                          {filteredUpdated.length === 0 ? (
                            <p className="text-xs text-muted-foreground italic py-4">
                              {allUpdated.length === 0
                                ? "No price drifts detected during this run."
                                : "No updated products match your current filter."}
                            </p>
                          ) : (
                            <div className="max-h-96 overflow-y-auto space-y-2.5 pr-1">
                              {filteredUpdated.map((item: any, idx: number) => {
                                const liveUrl = buildVendorLiveCheckUrl({ vendor_product_id: item.pid });
                                const oldGstPaid = item.old_gst_paid ?? Math.round((item.old_price || 0) * 1.18);
                                const newGstPaid = item.new_gst_paid ?? Math.round((item.new_price || 0) * 1.18);
                                const dealerGstPaid =
                                  item.new_base_cost_gst_paid ??
                                  (item.new_base_cost !== undefined ? Math.round(item.new_base_cost * 1.18) : undefined);
                                const oldDealerGstPaid = item.old_base_cost_gst_paid;

                                // True signed percentage change from price direction (never show '+' on price drops)
                                const absPct = Math.abs(item.drift_percent || 0);
                                const signedPct =
                                  typeof item.signed_drift_percent === "number"
                                    ? item.signed_drift_percent
                                    : newGstPaid < oldGstPaid
                                    ? -absPct
                                    : newGstPaid > oldGstPaid
                                    ? absPct
                                    : 0;

                                // Gross Profit Margin on new GST-Paid prices
                                const grossProfit =
                                  dealerGstPaid !== undefined && newGstPaid > 0
                                    ? newGstPaid - dealerGstPaid
                                    : undefined;
                                const marginPct =
                                  grossProfit !== undefined && newGstPaid > 0
                                    ? Math.round((grossProfit / newGstPaid) * 1000) / 10
                                    : undefined;
                                const isPendingReview =
                                  item.auto_applied === false ||
                                  (item.auto_applied === undefined && item.drift_status === "HIGH_DRIFT_ADMIN_APPROVAL");

                                return (
                                  <div key={idx} className="p-2.5 rounded-lg bg-muted/30 border text-xs flex justify-between items-start gap-2.5">
                                    <div className="flex-1 min-w-0 space-y-1">
                                      <p className="font-semibold line-clamp-2 leading-snug" title={item.title || item.pid || item.id}>
                                        {item.title || item.pid || item.id}
                                      </p>
                                      <div className="flex items-center gap-x-2.5 gap-y-1 flex-wrap text-[10.5px] text-muted-foreground font-mono">
                                        {item.pid && <span>PID: {item.pid}</span>}
                                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                          Retail GST-Paid: ₹{oldGstPaid.toLocaleString("en-IN")} → ₹{newGstPaid.toLocaleString("en-IN")}
                                        </span>
                                        <span>
                                          Ex-GST: ₹{Number(item.old_price || 0).toLocaleString("en-IN")} → ₹{Number(item.new_price || 0).toLocaleString("en-IN")}
                                        </span>
                                        {dealerGstPaid !== undefined && (
                                          <span className="text-foreground/85">
                                            Dealer GST-Paid:{" "}
                                            {oldDealerGstPaid && oldDealerGstPaid !== dealerGstPaid
                                              ? `₹${oldDealerGstPaid.toLocaleString("en-IN")} → ₹${dealerGstPaid.toLocaleString("en-IN")}`
                                              : `₹${dealerGstPaid.toLocaleString("en-IN")}`}
                                          </span>
                                        )}
                                        {grossProfit !== undefined && marginPct !== undefined && (
                                          <span
                                            className={`px-1.5 py-0.5 rounded font-bold ${
                                              marginPct >= 15
                                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                                : marginPct >= 8
                                                ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                                                : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                            }`}
                                          >
                                            Margin: ₹{grossProfit.toLocaleString("en-IN")} ({marginPct.toFixed(1)}%)
                                          </span>
                                        )}
                                        <span
                                          className={`px-1.5 py-0.5 rounded font-sans text-[10px] font-semibold ${
                                            isPendingReview
                                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                              : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                          }`}
                                        >
                                          {isPendingReview ? "Pending Review" : "Auto-Applied"}
                                        </span>
                                        {liveUrl && (
                                          <a
                                            href={liveUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => {
                                              const fresh = buildVendorLiveCheckUrl({ vendor_product_id: item.pid }, Date.now());
                                              if (fresh) e.currentTarget.href = fresh;
                                            }}
                                            className="inline-flex items-center gap-0.5 font-sans font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                                          >
                                            <span>Live PID</span>
                                            <ExternalLink className="w-2.5 h-2.5" />
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                    <span
                                      className={`font-mono text-xs font-bold shrink-0 px-2 py-0.5 rounded-md ${
                                        signedPct < 0
                                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                          : signedPct > 0
                                          ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                          : "bg-sky-500/10 text-sky-600 dark:text-sky-400"
                                      }`}
                                    >
                                      {signedPct < 0
                                        ? `${signedPct.toFixed(1)}% ↓`
                                        : signedPct > 0
                                        ? `+${signedPct.toFixed(1)}% ↑`
                                        : "Stock"}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Recommended Products */}
                        <div className="p-3 rounded-xl border bg-background space-y-2.5 flex flex-col">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <p className="text-xs font-bold text-emerald-600 uppercase tracking-wider">
                              Recommended Genuine CCTV Products ({filteredRecommended.length}{filteredRecommended.length !== allRecommended.length ? ` / ${allRecommended.length}` : ""})
                            </p>
                            {allRecommended.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIsRunDetailsOpen(false);
                                  setStagingSearchQuery(runDetailsQuery);
                                  setActiveTab("staging");
                                }}
                                className="text-[11px] font-semibold text-indigo-500 hover:text-indigo-600 hover:underline cursor-pointer"
                              >
                                Open Staging ({stagedProducts.length}) →
                              </button>
                            )}
                          </div>
                          {filteredRecommended.length === 0 ? (
                            <p className="text-xs text-muted-foreground italic py-4">
                              {allRecommended.length === 0
                                ? "All vendor CCTV products are already active in inventory."
                                : "No recommended products match your search."}
                            </p>
                          ) : (
                            <div className="max-h-96 overflow-y-auto space-y-2.5 pr-1">
                              {filteredRecommended.map((rec: any, idx: number) => {
                                const recPid = (rec.pid || "").toUpperCase();
                                const isBlacklisted = Boolean(
                                  recPid &&
                                    syncSettings?.dismissed_vendor_pids?.some(
                                      (p: any) => p.toUpperCase() === recPid
                                    )
                                );
                                const liveUrl = buildVendorLiveCheckUrl({ vendor_product_id: rec.pid });
                                const fallbackResolved = resolveVendorSyncPricing({
                                  rawPrice: Number(rec.price || 0),
                                  gstRate: 18,
                                  marginPercent: 20,
                                  sourceGstMode: selectedRun.source_gst_mode || syncSettings?.source_gst_mode || "pre_gst",
                                  sourcePriceRole: selectedRun.source_price_role || syncSettings?.source_price_role || "customer_selling",
                                });
                                const retailPreGst = rec.retail_pre_gst ?? fallbackResolved.unit_price;
                                const retailGstPaid = rec.retail_gst_paid ?? fallbackResolved.customer_gst_paid;
                                const dealerBase = rec.dealer_base_cost ?? fallbackResolved.base_cost;
                                const dealerGstPaid = rec.dealer_gst_paid ?? Math.round(dealerBase * 1.18);
                                const recMargin = retailGstPaid > 0 ? Math.round(((retailGstPaid - dealerGstPaid) / retailGstPaid) * 1000) / 10 : 0;

                                return (
                                  <div key={idx} className="p-2.5 rounded-lg bg-muted/30 border text-xs flex justify-between items-start gap-2.5">
                                    <div className="flex-1 min-w-0 space-y-1">
                                      <p className="font-semibold line-clamp-2 leading-snug" title={rec.title}>
                                        {rec.title}
                                      </p>
                                      <div className="flex items-center gap-x-2.5 gap-y-1 flex-wrap text-[10.5px] text-muted-foreground font-mono">
                                        <span>PID: {rec.pid || "—"} · <span className="uppercase">{rec.category}</span></span>
                                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                          Retail GST-Paid: ₹{retailGstPaid.toLocaleString("en-IN")} (Ex: ₹{retailPreGst.toLocaleString("en-IN")})
                                        </span>
                                        <span className="text-foreground/85">
                                          Dealer GST-Paid: ₹{dealerGstPaid.toLocaleString("en-IN")} (Ex: ₹{dealerBase.toLocaleString("en-IN")})
                                        </span>
                                        {retailGstPaid > 0 && (
                                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold">
                                            Est. Margin: {recMargin.toFixed(1)}%
                                          </span>
                                        )}
                                        {liveUrl && (
                                          <a
                                            href={liveUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => {
                                              const fresh = buildVendorLiveCheckUrl({ vendor_product_id: rec.pid }, Date.now());
                                              if (fresh) e.currentTarget.href = fresh;
                                            }}
                                            className="inline-flex items-center gap-0.5 font-sans font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                                          >
                                            <span>Live PID</span>
                                            <ExternalLink className="w-2.5 h-2.5" />
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setIsRunDetailsOpen(false);
                                          setStagingSearchQuery(rec.pid || rec.title);
                                          setActiveTab("staging");
                                        }}
                                        className="px-2.5 py-1 rounded border border-indigo-500/30 text-indigo-500 hover:bg-indigo-500/10 text-[10.5px] font-semibold cursor-pointer"
                                        title="Inspect & approve this item in Staging Area"
                                      >
                                        Review
                                      </button>
                                      {isBlacklisted ? (
                                        <span className="px-2 py-1 rounded bg-muted text-muted-foreground text-[10px] font-mono">
                                          Blocked
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handleDismissRunRecommendation(rec)}
                                          className="px-2.5 py-1 rounded border border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 text-[10.5px] font-semibold cursor-pointer"
                                          title="Blacklist permanently so this item is never recommended again"
                                        >
                                          Dismiss
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Bottom Footer Bar */}
                      <div className="px-5 sm:px-6 py-3.5 border-t bg-muted/20 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-muted-foreground">
                          Showing {filteredUpdated.length} updated &amp; {filteredRecommended.length} recommended items (top 50 preview · full queue in Staging).
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setIsRunDetailsOpen(false);
                              setStagingSearchQuery("");
                              setActiveTab("staging");
                            }}
                            className="px-3.5 py-1.5 rounded-lg border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Open Full Staging ({stagedProducts.length}) →
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsRunDetailsOpen(false)}
                            className="px-4 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                );
              })()}
    </>
  );
}
