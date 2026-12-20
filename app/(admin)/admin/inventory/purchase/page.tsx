"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ShoppingCart } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function PurchaseOrdersPage() {
  const [pos, setPos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPOs();
  }, []);

  const fetchPOs = async () => {
    try {
      const res = await fetch("/api/inventory/purchase");
      const data = await res.json();
      if (data.success) {
        setPos(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const receiveMockPO = async (poId: string, items: any[]) => {
    // For demo purposes, we automatically receive all pending items
    const receivedItems = items.map(i => ({
       skuId: i.skuId,
       qty: i.orderedQty - (i.receivedQty || 0)
    })).filter(i => i.qty > 0);
    
    if (receivedItems.length === 0) return;
    
    try {
      await fetch(`/api/inventory/purchase/${poId}/receive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receivedItems })
      });
      fetchPOs();
    } catch (e) {
      console.error(e);
    }
  };

  const createMockPO = async () => {
     try {
       await fetch("/api/inventory/purchase", {
         method: "POST",
         headers: { "Content-Type": "application/json" },
         body: JSON.stringify({
           supplierName: "CP Plus Official Distributor",
           items: [
             { skuId: "cam_cp_2mp_bullet", displayName: "CP Plus 2MP Bullet Camera", orderedQty: 50, receivedQty: 0, unitCost: 800 },
             { skuId: "dvr_cp_8ch", displayName: "CP Plus 8CH DVR", orderedQty: 10, receivedQty: 0, unitCost: 3500 },
             { skuId: "cable_bundle", displayName: "3+1 CCTV Cable (90m)", orderedQty: 20, receivedQty: 0, unitCost: 900 }
           ]
         })
       });
       fetchPOs();
     } catch (e) {
       console.error(e);
     }
  };

  if (loading) return <div className="p-4 md:p-8">Loading Procurement...</div>;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={ShoppingCart}
        title="Procurement & Purchase Orders"
        description="Track supplier purchase orders and confirm inbound stock receipts."
        badge={`${pos.length} POs`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/admin/inventory" className="px-3 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition-colors">
              Warehouse Stock
            </Link>
            <Link href="/admin/inventory/ledger" className="px-3 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition-colors">
              Stock Ledger
            </Link>
            <Button onClick={createMockPO} variant="outline" size="sm" className="text-xs font-semibold">
              + Generate Sample PO
            </Button>
          </div>
        }
      />

      <div className="space-y-4">
        {pos.length === 0 && <p className="text-sm text-muted-foreground">No Purchase Orders found.</p>}
        {pos.map(po => (
          <Card key={po.id} className="border-border shadow-2xs">
            <CardHeader className="pb-2 flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold">{po.id} — {po.supplierName}</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">Created: {format(new Date(po.createdAt), "PPP")}</p>
              </div>
              <Badge variant="outline" className={
                po.status === "RECEIVED" ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800" :
                po.status === "PARTIAL_RECEIVED" ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800" :
                "bg-secondary text-muted-foreground border-border"
              }>{po.status}</Badge>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto w-full">
                <table className="w-full text-sm text-left mb-3">
                  <thead className="text-[11px] text-muted-foreground uppercase bg-secondary/60 border-b border-border">
                    <tr>
                      <th className="px-4 py-2.5">Item</th>
                      <th className="px-4 py-2.5 text-right">Ordered</th>
                      <th className="px-4 py-2.5 text-right">Received</th>
                      <th className="px-4 py-2.5 text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {po.items.map((item: any, i: number) => (
                      <tr key={i}>
                        <td className="px-4 py-2.5 font-medium text-foreground">{item.displayName} <span className="text-xs font-mono text-muted-foreground block">{item.skuId}</span></td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{item.orderedQty}</td>
                        <td className="px-4 py-2.5 text-right text-emerald-600 dark:text-emerald-400 tabular-nums font-medium">{item.receivedQty || 0}</td>
                        <td className="px-4 py-2.5 text-right text-amber-600 dark:text-amber-400 tabular-nums font-medium">{item.orderedQty - (item.receivedQty || 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {po.status !== "RECEIVED" && (
                <div className="flex justify-end pt-1">
                  <Button onClick={() => receiveMockPO(po.id, po.items)} variant="outline" size="sm" className="border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40">
                    Receive All Pending Items
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
