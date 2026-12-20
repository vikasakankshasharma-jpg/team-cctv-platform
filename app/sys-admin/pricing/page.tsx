"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ShieldAlert, History, Save } from "lucide-react";

interface ProductDraft {
  base_cost: number;
  stock_status: string;
}

export default function AdminPricingPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [drafts, setDrafts] = useState<Record<string, ProductDraft>>({});
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  // Audits
  const [audits, setAudits] = useState<any[]>([]);
  const [showAudits, setShowAudits] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [prodRes, confRes, auditRes] = await Promise.all([
        fetch("/api/admin/pricing/products"),
        fetch("/api/admin/pricing/config"),
        fetch("/api/admin/audit"),
      ]);

      const prodJson = await prodRes.json();
      const confJson = await confRes.json();
      const auditJson = await auditRes.json();

      const validProducts = (prodJson.data || []).filter((p: any) => p && typeof p.id === "string" && p.id.trim().length > 0);
      setProducts(validProducts);
      const nextDrafts: Record<string, ProductDraft> = {};
      validProducts.forEach((p: any) => {
        nextDrafts[p.id] = {
          base_cost: Number(p.base_cost) || 0,
          stock_status: p.stock_status || "in_stock",
        };
      });
      setDrafts(nextDrafts);
      setConfig(confJson.data || {});
      setAudits(auditJson.data || []);
    } catch {
      setError("Failed to load sys-admin pricing data.");
    } finally {
      setLoading(false);
    }
  };

  const handleProductUpdate = async (productId: string) => {
    const draft = drafts[productId];
    if (!draft) return;
    if (!Number.isFinite(draft.base_cost) || draft.base_cost <= 0) {
      toast.error("Base cost must be positive.");
      return;
    }

    setSavingId(productId);
    try {
      const res = await fetch(`/api/admin/pricing/products/${encodeURIComponent(productId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Update failed");
      toast.success(`Updated ${productId}`);
      await fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to update product");
    } finally {
      setSavingId(null);
    }
  };

  const handleConfigUpdate = async () => {
    setSavingConfig(true);
    try {
      const res = await fetch(`/api/admin/pricing/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Config update failed");
      toast.success("Global rules saved for future quotations.");
      await fetchData();
    } catch (err: any) {
      toast.error(err.message || "Failed to save global rules");
    } finally {
      setSavingConfig(false);
    }
  };

  if (loading) {
    return (
      <div className="admin-theme min-h-screen bg-background text-foreground p-6 flex items-center justify-center">
        <span className="text-sm font-medium text-muted-foreground">Loading System Pricing Console…</span>
      </div>
    );
  }

  return (
    <div className="admin-theme min-h-screen bg-background text-foreground">
      <div className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-5">
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-4 rounded-xl flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">Critical Immutability Notice</h3>
            <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              Pricing changes here apply <strong>only to future quotations</strong>. Existing quotes and tax invoices remain immutable.
            </p>
          </div>
        </div>

        {error && (
          <div className="text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3.5 rounded-xl text-sm">
            {error}
          </div>
        )}

        <div className="flex flex-wrap justify-between items-center gap-3 pb-3 border-b border-border">
          <div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">System Admin Pricing Console</h1>
            <p className="text-xs text-muted-foreground mt-0.5">{products.length} active SKUs managed</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAudits(!showAudits)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground bg-card border border-border hover:bg-secondary px-3 py-2 rounded-lg transition-colors"
          >
            <History className="w-3.5 h-3.5 text-primary" />
            {showAudits ? "Hide Audit Logs" : `View Audit Logs (${audits.length})`}
          </button>
        </div>

        {showAudits && (
          <div className="bg-card p-4 rounded-xl shadow-xs border border-border">
            <h3 className="font-semibold text-sm text-foreground mb-3">Recent Pricing Mutations</h3>
            <div className="max-h-60 overflow-y-auto text-xs divide-y divide-border">
              {audits.length === 0 ? (
                <p className="py-4 text-muted-foreground">No pricing mutations recorded.</p>
              ) : (
                audits.map((a: any, idx: number) => (
                  <div key={a.id || `${a.entity_id}-${idx}`} className="py-2 text-muted-foreground flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] bg-secondary px-1.5 py-0.5 rounded border border-border text-foreground">
                      {a.created_at ? new Date(a.created_at).toLocaleString("en-IN") : "Recent"}
                    </span>
                    <span className="font-semibold text-foreground">{a.actor}</span>
                    <span>performed</span>
                    <span className="font-semibold text-primary">{a.action}</span>
                    <span>on</span>
                    <span className="font-mono text-foreground">{a.entity_id}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Mobile Cards (< md) */}
        <div className="space-y-2.5 md:hidden">
          {products.map((p) => {
            const draft = drafts[p.id] || { base_cost: p.base_cost || 0, stock_status: p.stock_status || "in_stock" };
            return (
              <div key={p.id} className="bg-card border border-border rounded-xl p-3.5 space-y-3">
                <div className="font-mono text-xs font-bold text-foreground break-all">{p.id}</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">Base Cost (₹)</label>
                    <input
                      type="number"
                      value={draft.base_cost}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [p.id]: { ...draft, base_cost: Number(e.target.value) } }))}
                      className="w-full h-9 border border-border rounded-lg px-2.5 text-sm bg-background text-foreground tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">Status</label>
                    <select
                      value={draft.stock_status}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [p.id]: { ...draft, stock_status: e.target.value } }))}
                      className="w-full h-9 border border-border rounded-lg px-2 text-xs bg-background text-foreground"
                    >
                      <option value="in_stock">In Stock</option>
                      <option value="ON_DEMAND">On Demand</option>
                      <option value="OUT_OF_STOCK">Out of Stock</option>
                      <option value="discontinued">Discontinued</option>
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingId === p.id}
                  onClick={() => handleProductUpdate(p.id)}
                  className="w-full h-9 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50"
                >
                  {savingId === p.id ? "Updating…" : "Update SKU"}
                </button>
              </div>
            );
          })}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden md:block bg-card rounded-xl shadow-xs overflow-hidden border border-border">
          <div className="overflow-x-auto w-full">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Product ID</th>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Base Cost (₹)</th>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 text-right text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {products.map((p) => {
                  const draft = drafts[p.id] || { base_cost: p.base_cost || 0, stock_status: p.stock_status || "in_stock" };
                  return (
                    <tr key={p.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-xs font-semibold text-foreground">{p.id}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <input
                          type="number"
                          value={draft.base_cost}
                          onChange={(e) => setDrafts((prev) => ({ ...prev, [p.id]: { ...draft, base_cost: Number(e.target.value) } }))}
                          className="h-8 border border-border rounded-lg px-2.5 w-28 text-right bg-background text-foreground tabular-nums text-sm"
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <select
                          value={draft.stock_status}
                          onChange={(e) => setDrafts((prev) => ({ ...prev, [p.id]: { ...draft, stock_status: e.target.value } }))}
                          className="h-8 border border-border rounded-lg px-2.5 text-xs bg-background text-foreground"
                        >
                          <option value="in_stock">In Stock</option>
                          <option value="ON_DEMAND">On Demand</option>
                          <option value="OUT_OF_STOCK">Out of Stock</option>
                          <option value="discontinued">Discontinued</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <button
                          type="button"
                          disabled={savingId === p.id}
                          onClick={() => handleProductUpdate(p.id)}
                          className="text-primary hover:bg-primary/15 font-semibold bg-primary/10 border border-primary/20 px-3 py-1.5 rounded-lg text-xs transition-colors disabled:opacity-50"
                        >
                          {savingId === p.id ? "Saving…" : "Update"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-card p-5 rounded-xl shadow-xs border border-border">
          <h3 className="text-base font-bold text-foreground mb-4 pb-2.5 border-b border-border">Global Config &amp; Surcharges</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Ladder / Scaffolding Fee (₹)</label>
              <input
                type="number"
                value={config?.site_preparation?.ladderArrangementFee || 0}
                onChange={(e) => setConfig({ ...config, site_preparation: { ...config?.site_preparation, ladderArrangementFee: Number(e.target.value) } })}
                className="w-full h-10 border border-border rounded-lg px-3 text-sm bg-background text-foreground tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Marble Labor Surcharge (₹)</label>
              <input
                type="number"
                value={config?.site_preparation?.marbleLaborSurcharge || 0}
                onChange={(e) => setConfig({ ...config, site_preparation: { ...config?.site_preparation, marbleLaborSurcharge: Number(e.target.value) } })}
                className="w-full h-10 border border-border rounded-lg px-3 text-sm bg-background text-foreground tabular-nums"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={savingConfig}
            onClick={handleConfigUpdate}
            className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-semibold py-2 px-5 rounded-lg text-xs hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            {savingConfig ? "Saving..." : "Save Global Rules"}
          </button>
        </div>
      </div>
    </div>
  );
}
