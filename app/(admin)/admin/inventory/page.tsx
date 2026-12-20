"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Database, AlertTriangle, PackageCheck, IndianRupee, Search } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function InventoryDashboard() {
  const [inventory, setInventory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    fetchInventory();
  }, []);

  const fetchInventory = async () => {
    try {
      const res = await fetch("/api/inventory");
      const data = await res.json();
      if (data.success) {
        setInventory(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="p-4 md:p-8">Loading Warehouse...</div>;

  const lowStockItems = inventory.filter(i => Number(i.availableQty || 0) <= Number(i.minStockLevel ?? 5));
  const outOfStockItems = inventory.filter(i => Number(i.availableQty || 0) === 0);
  
  const totalValue = inventory.reduce(
    (acc, item) => acc + Number(item.availableQty || 0) * Number(item.costPrice || 0),
    0
  );

  const filtered = inventory.filter(i => 
    (i.displayName || "").toLowerCase().includes(searchTerm.toLowerCase()) || 
    (i.brand || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (i.category || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Database}
        title="Warehouse & Stock Master"
        description="Real-time SKU stock levels, GST-paid inventory valuation, and shortages."
        badge={`${inventory.length} SKUs`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/admin/inventory/purchase">
              <Button variant="outline" size="sm" className="text-xs font-semibold">Purchase Orders</Button>
            </Link>
            <Link href="/admin/inventory/ledger">
              <Button variant="outline" size="sm" className="text-xs font-semibold">Stock Ledger</Button>
            </Link>
            <Link href="/admin/inventory/exceptions">
              <Button variant="outline" size="sm" className="text-xs font-semibold">Exceptions</Button>
            </Link>
          </div>
        }
      />

      {/* 4 Clean KPI Cards (Theme-Aware Quiet Hardware Precision) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Out of Stock</span>
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
          </div>
          <div className="text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">{outOfStockItems.length}</div>
          <p className="text-xs text-muted-foreground mt-0.5">Cannot be dispatched</p>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Low Stock</span>
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">{Math.max(0, lowStockItems.length - outOfStockItems.length)}</div>
          <p className="text-xs text-muted-foreground mt-0.5">Needs replenishment</p>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total SKUs</span>
            <PackageCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-bold text-foreground tabular-nums">{inventory.length}</div>
          <p className="text-xs text-muted-foreground mt-0.5">Active items tracked</p>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Stock Valuation</span>
            <span className="text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded">GST Paid</span>
          </div>
          <div className="text-2xl font-bold text-foreground tabular-nums flex items-center gap-0.5">
            <IndianRupee className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{totalValue.toLocaleString("en-IN")}</span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">GST-paid wholesale cost</p>
        </div>
      </div>

      <Card className="border-border shadow-2xs overflow-hidden">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 px-4 border-b border-border">
          <CardTitle className="text-sm font-bold">SKU Stock Tracker</CardTitle>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              placeholder="Search items, brand, or category..."
              className="pl-9 h-9 text-xs"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-border">
            {filtered.map((item, idx) => {
              const qty = Number(item.availableQty || 0);
              const minLevel = Number(item.minStockLevel ?? 5);
              const cost = Number(item.costPrice || 0);
              const reserved = Number(item.reservedQty || 0);
              return (
                <div key={item.id || idx} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground leading-snug">{item.displayName || "—"}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{item.brand || "—"} · {item.category || "—"}</p>
                    </div>
                    {qty === 0 ? (
                      <Badge variant="destructive" className="shrink-0 text-[10px]">Out of Stock</Badge>
                    ) : qty <= minLevel ? (
                      <Badge variant="outline" className="shrink-0 text-[10px] border-amber-400 text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50">Low Stock</Badge>
                    ) : (
                      <Badge variant="outline" className="shrink-0 text-[10px] border-emerald-400 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50">Healthy</Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-border/60 tabular-nums">
                    <span className="text-muted-foreground">Avail: <strong className="text-foreground">{qty}</strong> · Reserved: <strong className="text-amber-600">{reserved}</strong></span>
                    <span className="font-mono font-semibold text-foreground">₹{cost.toLocaleString("en-IN")}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-[11px] text-muted-foreground uppercase bg-secondary/50 border-b border-border">
                <tr>
                  <th className="px-4 py-3 font-semibold">Item Name</th>
                  <th className="px-4 py-3 font-semibold">Brand</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 text-right font-semibold">Available</th>
                  <th className="px-4 py-3 text-right font-semibold">Unit Cost (GST Paid)</th>
                  <th className="px-4 py-3 text-right font-semibold">Reserved</th>
                  <th className="px-4 py-3 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((item, idx) => {
                  const qty = Number(item.availableQty || 0);
                  const minLevel = Number(item.minStockLevel ?? 5);
                  const cost = Number(item.costPrice || 0);
                  const reserved = Number(item.reservedQty || 0);
                  return (
                    <tr key={item.id || idx} className="hover:bg-secondary/30 transition-colors">
                      <td className="px-4 py-3 font-medium text-foreground text-xs">{item.displayName || "—"}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{item.brand || "—"}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{item.category || "—"}</td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-xs">{qty}</td>
                      <td className="px-4 py-3 text-right text-foreground font-mono font-semibold tabular-nums text-xs">
                        ₹{cost.toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3 text-right text-amber-600 dark:text-amber-400 tabular-nums text-xs font-medium">{reserved}</td>
                      <td className="px-4 py-3 text-right">
                        {qty === 0 ? (
                          <Badge variant="destructive" className="text-[10px]">Out of Stock</Badge>
                        ) : qty <= minLevel ? (
                          <Badge variant="outline" className="text-[10px] border-amber-400 text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50">Low Stock</Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] border-emerald-400 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50">Healthy</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
