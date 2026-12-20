"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Database } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function StockLedgerPage() {
  const [ledger, setLedger] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLedger();
  }, []);

  const fetchLedger = async () => {
    try {
      const res = await fetch("/api/inventory/ledger");
      const data = await res.json();
      if (data.success) {
        setLedger(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="p-4 md:p-8">Loading Audit Trail...</div>;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Database}
        title="Stock Ledger"
        description="Immutable audit trail of all material movements and PO receipts."
        badge={`${ledger.length} Entries`}
        action={
          <div className="flex items-center gap-2">
            <Link href="/admin/inventory" className="px-3 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition-colors">
              Warehouse Stock
            </Link>
            <Link href="/admin/inventory/purchase" className="px-3 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition-colors">
              Purchase Orders
            </Link>
            <Link href="/admin/inventory/exceptions" className="px-3 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition-colors">
              Exceptions
            </Link>
          </div>
        }
      />

      <Card className="border-border shadow-2xs">
        <CardHeader className="pb-3 border-b border-border">
          <CardTitle className="text-sm font-bold">Transaction History</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {ledger.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No stock transactions recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-[11px] text-muted-foreground uppercase bg-secondary/60 border-b border-border">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Performed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {ledger.map(txn => (
                    <tr key={txn.id} className="hover:bg-secondary/30 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground font-mono">{format(new Date(txn.timestamp), "MMM d, HH:mm")}</td>
                      <td className="px-4 py-3 font-medium font-mono text-xs text-foreground">{txn.skuId}</td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className={
                          txn.type === "IN" ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800" :
                          txn.type === "OUT" ? "bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800" :
                          txn.type === "RESERVE" ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800" :
                          "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                        }>{txn.type}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">{txn.quantity}</td>
                      <td className="px-4 py-3">
                        <span className="text-primary font-mono text-xs">{txn.referenceId}</span>
                        <span className="block text-xs text-muted-foreground">{txn.notes}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{txn.performedBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
