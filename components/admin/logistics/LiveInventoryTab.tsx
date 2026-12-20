"use client";

import { useState, useEffect } from "react";
import { Search, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { Vendor } from "@/types";

export function LiveInventoryTab() {
  const [inventory, setInventory] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    fetchInventory();
  }, []);

  const fetchInventory = async () => {
    try {
      const res = await fetch("/api/admin/products");
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.products)
            ? data.products
            : [];
        setInventory(list);
      }
    } catch {
      toast.error("Failed to load inventory");
    } finally {
      setIsLoading(false);
    }
  };

  const safeInventory = Array.isArray(inventory) ? inventory : [];
  const filtered = safeInventory.filter(
    (p) =>
      p.display_name?.toLowerCase().includes(search.toLowerCase()) ||
      p.sku?.toLowerCase().includes(search.toLowerCase()) ||
      p.technical_name?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-0">
      <div className="p-4 border-b border-border flex flex-wrap justify-between items-center gap-3 bg-secondary/40 rounded-t-xl">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input 
            type="text" 
            placeholder="Search SKU or Product..." 
            className="w-full h-9 pl-9 pr-3 text-sm border border-border rounded-lg bg-background text-foreground outline-none focus:ring-2 focus:ring-primary/20"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          {filtered.length} SKUs in Hub Inventory
        </span>
      </div>

      {isLoading ? (
        <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <>
          {/* Mobile Cards (< md) */}
          <div className="p-3 space-y-2.5 md:hidden">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">No products found.</div>
            ) : (
              filtered.map((p) => {
                const stock = Number(p.stock_quantity || 0);
                const isLow = stock < 5;
                return (
                  <div key={p.id} className="rounded-xl border border-border bg-card p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-foreground truncate">{p.display_name}</div>
                        <div className="text-xs text-muted-foreground font-mono">
                          {p.brand || "Generic"} • {p.sku || p.technical_name || String(p.id).substring(0, 8)}
                        </div>
                      </div>
                      <span className={`text-sm font-bold tabular-nums shrink-0 ${isLow ? "text-red-600 dark:text-red-400" : "text-foreground"}`}>
                        {stock} u
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground font-semibold text-[11px] uppercase tracking-wider border-b border-border">
                <tr>
                  <th className="px-4 py-3">Product / SKU</th>
                  <th className="px-4 py-3">Brand</th>
                  <th className="px-4 py-3 text-right">Physical Stock</th>
                  <th className="px-4 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-10 text-center text-muted-foreground text-sm">No products found.</td>
                  </tr>
                ) : (
                  filtered.map(p => {
                    const stock = Number(p.stock_quantity || 0);
                    const isLow = stock < 5;
                    return (
                      <tr key={p.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-foreground">{p.display_name}</div>
                          <div className="text-muted-foreground text-xs font-mono">SKU: {p.sku || p.technical_name || String(p.id).substring(0, 8)}</div>
                        </td>
                        <td className="px-4 py-3 font-medium text-foreground">{p.brand || "-"}</td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span className={`font-bold text-base ${isLow ? 'text-red-600 dark:text-red-400' : 'text-foreground'}`}>{stock}</span>{" "}
                          <span className="text-xs text-muted-foreground">units</span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          {isLow ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                              <AlertTriangle className="w-3.5 h-3.5" /> Critical Low
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Healthy
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
