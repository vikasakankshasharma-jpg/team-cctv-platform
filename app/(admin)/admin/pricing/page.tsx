"use client";

import { useEffect, useState } from "react";
import PriceSimulator from "@/components/admin/pricing/PriceSimulator";
import WaterfallVisualizer from "@/components/admin/pricing/WaterfallVisualizer";
import { PricingStudioTabs } from "@/components/admin/pricing/PricingStudioTabs";
import { emitAdminSync } from "@/lib/admin/sync-bus";
import { IndianRupee, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function PricingControlCenter() {
  const [rules, setRules] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [previewData, setPreviewData] = useState<any[] | null>(null);

  const fetchRules = async () => {
    const res = await fetch("/api/catalog/pricing-rules");
    const data = await res.json();
    setRules(data);
    setLoading(false);
  };

  useEffect(() => {
    fetchRules();
  }, []);

  const handlePreview = async () => {
    setSaving(true);
    setMessage("Generating preview...");
    
    try {
      const res = await fetch("/api/catalog/pricing-rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rules,
          preview: true
        })
      });
      const data = await res.json();
      if (data.success && data.isPreview) {
        setPreviewData(data.previewData);
        setMessage("");
      } else {
        setMessage("Failed to generate preview.");
      }
    } catch (err) {
      setMessage("Error generating preview.");
    }
    setSaving(false);
  };

  const saveRules = async () => {
    setSaving(true);
    setMessage("Saving rules and applying batch update...");
    
    try {
      const res = await fetch("/api/catalog/pricing-rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rules,
          applyBatchUpdate: true,
          auditLog: {
            targetType: "RULE",
            targetId: "GLOBAL_UPDATE",
            field: "various",
            oldValue: null,
            newValue: 0,
            reason: "Admin UI Batch Save"
          }
        })
      });
      const data = await res.json();
      if (data.success) {
        setPreviewData(null);
        setMessage(`Success! Updated ${data.updatedCount} products.`);
        toast.success(`Pricing rules synced across ${data.updatedCount} products.`);
        emitAdminSync(["pricing", "catalog"]);
      } else {
        setMessage("Failed to save rules.");
      }
    } catch (err) {
      setMessage("Error saving.");
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <PricingStudioTabs />
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-10 flex items-center justify-center gap-2 text-sm text-[var(--muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-[#0057D9]" />
          Loading pricing rules...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PricingStudioTabs />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[var(--text)] flex items-center gap-2.5 tracking-tight">
            <span className="w-9 h-9 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/50 border border-[#0057D9]/20 flex items-center justify-center shrink-0">
              <IndianRupee className="w-4 h-4 text-[#0057D9] dark:text-blue-400" />
            </span>
            Pricing &amp; Rules Studio
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted)] mt-0.5">
            GST-inclusive waterfall markups, live impact simulator, and single source of truth across packages.
          </p>
        </div>
        <button
          onClick={handlePreview}
          disabled={saving}
          className="h-10 bg-[#0057D9] hover:bg-[#0044AD] text-white px-4 rounded-lg disabled:opacity-50 font-semibold text-xs cursor-pointer shrink-0 transition-colors"
        >
          {saving ? "Generating..." : "Preview Impact & Sync"}
        </button>
      </div>
      
      {/* PREVIEW MODAL */}
      {previewData && (
        <div className="fixed inset-0 z-50 bg-black bg-opacity-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
            <div className="p-6 border-b">
              <h2 className="text-xl font-bold">Review Catalog Changes</h2>
              <p className="text-sm text-gray-500">{previewData.length} products will be affected by these rule changes.</p>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1">
              {previewData.length === 0 ? (
                <p className="text-gray-500 text-center py-4 md:py-8">No products will be affected by this change. Their effective markups remain the same.</p>
              ) : (
                <div className="overflow-x-auto w-full">
<table className="w-full text-sm text-left">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="p-3">SKU</th>
                      <th className="p-3">Markup Change</th>
                      <th className="p-3">Price Change (₹)</th>
                      <th className="p-3">New Rule Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {previewData.map(p => (
                      <tr key={p.id}>
                        <td className="p-3 font-medium">{p.sku}</td>
                        <td className="p-3">
                          <span className="text-gray-500 line-through">{p.old_markup}%</span>
                          <span className="mx-2 text-gray-400">→</span>
                          <span className="text-blue-600 font-bold">{p.new_markup}%</span>
                        </td>
                        <td className="p-3">
                          <span className="text-gray-500 line-through">₹{p.old_price?.toLocaleString()}</span>
                          <span className="mx-2 text-gray-400">→</span>
                          <span className="text-green-600 font-bold">₹{p.new_price?.toLocaleString()}</span>
                        </td>
                        <td className="p-3 text-xs font-mono bg-gray-50 rounded px-2">{p.rule_ref}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
</div>
              )}
            </div>
            
            <div className="p-6 border-t bg-gray-50 flex justify-end gap-4 rounded-b-lg">
              <button 
                onClick={() => setPreviewData(null)}
                className="px-4 py-2 border rounded-md hover:bg-gray-100"
              >
                Cancel
              </button>
              <button 
                onClick={saveRules}
                disabled={saving || previewData.length === 0}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 font-bold"
              >
                {saving ? "Syncing..." : `Confirm Recalculate ${previewData.length} Products`}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {message && (
        <div className="mb-4 p-4 bg-green-50 text-green-700 rounded-md font-medium border border-green-200">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Editor */}
        <div className="space-y-4">
          {/* Global Rule */}
          <div className="bg-[var(--surface)] p-5 rounded-xl border border-[var(--border)]">
            <h2 className="font-semibold text-sm mb-3 text-[var(--text)] border-b border-[var(--border)] pb-2">1. Global Default Markup</h2>
            <div className="flex items-center gap-2.5">
              <input
                type="number"
                value={rules.GLOBAL_DEFAULT}
                onChange={e => setRules({ ...rules, GLOBAL_DEFAULT: Number(e.target.value) })}
                className="w-24 border border-[var(--border2)] bg-[var(--bg)] text-[var(--text)] font-mono p-2 rounded-lg text-right focus:ring-2 focus:ring-[#0057D9]/20 focus:border-[#0057D9] outline-none"
              />
              <span className="text-[var(--muted)] font-mono font-medium">%</span>
            </div>
            <p className="text-xs text-[var(--muted)] mt-2">Fallback markup applied if no category or brand rule matches.</p>
          </div>

          {/* Category Rules */}
          <div className="bg-[var(--surface)] p-5 rounded-xl border border-[var(--border)]">
            <h2 className="font-semibold text-sm mb-3 text-[var(--text)] border-b border-[var(--border)] pb-2">2. Category Markups</h2>
            <div className="space-y-2.5">
              {Object.keys(rules.CATEGORY || {}).map(cat => (
                <div key={cat} className="flex justify-between items-center">
                  <span className="font-medium text-xs capitalize text-[var(--text)]">{cat.replace("_", " ")}</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={rules.CATEGORY[cat]}
                      onChange={e => setRules({
                        ...rules,
                        CATEGORY: { ...rules.CATEGORY, [cat]: Number(e.target.value) }
                      })}
                      className="w-24 border border-[var(--border2)] bg-[var(--bg)] text-[var(--text)] font-mono p-2 rounded-lg text-right focus:ring-2 focus:ring-[#0057D9]/20 focus:border-[#0057D9] outline-none"
                    />
                    <span className="text-[var(--muted)] font-mono font-medium">%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Brand Rules */}
          <div className="bg-[var(--surface)] p-5 rounded-xl border border-[var(--border)]">
            <h2 className="font-semibold text-sm mb-3 text-[var(--text)] border-b border-[var(--border)] pb-2">3. Brand Markups</h2>
            <div className="space-y-2.5">
              {Object.keys(rules.BRAND || {}).map(brand => (
                <div key={brand} className="flex justify-between items-center">
                  <span className="font-medium text-xs text-[var(--text)]">{brand}</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={rules.BRAND[brand]}
                      onChange={e => setRules({
                        ...rules,
                        BRAND: { ...rules.BRAND, [brand]: Number(e.target.value) }
                      })}
                      className="w-24 border border-[var(--border2)] bg-[var(--bg)] text-[var(--text)] font-mono p-2 rounded-lg text-right focus:ring-2 focus:ring-[#0057D9]/20 focus:border-[#0057D9] outline-none"
                    />
                    <span className="text-[var(--muted)] font-mono font-medium">%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Simulator & Visualizer */}
        <div className="space-y-6">
          <PriceSimulator currentRules={rules} />
          <WaterfallVisualizer currentRules={rules} />
        </div>
      </div>
    </div>
  );
}
