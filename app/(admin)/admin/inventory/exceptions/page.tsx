"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function ExceptionsDashboard() {
  const [exceptions, setExceptions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchExceptions();
  }, []);

  const fetchExceptions = async () => {
    try {
      const res = await fetch("/api/inventory/exceptions", {
         headers: { "X-Mock-Role": "SUPER_ADMIN" }
      });
      const data = await res.json();
      if (data.success) {
        setExceptions(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="p-4 md:p-8">Loading Exceptions...</div>;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={AlertTriangle}
        title="Inventory Exceptions Queue"
        description="High-priority audits for negative stock balances and reconciliation drift."
        badge={`${exceptions.length} Pending`}
        action={
          <div className="flex items-center gap-2">
            <Link href="/admin/inventory" className="px-3 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition-colors">
              Warehouse Stock
            </Link>
            <Link href="/admin/inventory/purchase" className="px-3 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition-colors">
              Purchase Orders
            </Link>
            <Link href="/admin/inventory/ledger" className="px-3 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition-colors">
              Stock Ledger
            </Link>
          </div>
        }
      />

      <Card className="border-border shadow-2xs">
        <CardHeader className="pb-3 border-b border-border">
          <CardTitle className="text-sm font-bold">Pending Audits</CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          {exceptions.length === 0 ? (
            <div className="flex items-center gap-2.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400 py-3">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>No pending inventory exceptions. Stock balances are reconciled.</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-[11px] text-muted-foreground uppercase bg-secondary/60 border-b border-border">
                  <tr>
                    <th className="px-4 py-3">Exception ID</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Job Ref</th>
                    <th className="px-4 py-3 text-destructive">Negative Amount</th>
                    <th className="px-4 py-3">Message</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {exceptions.map(exc => (
                    <tr key={exc.id} className="hover:bg-secondary/30 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs">{exc.id}</td>
                      <td className="px-4 py-3 font-semibold">{exc.skuId}</td>
                      <td className="px-4 py-3">{exc.jobId}</td>
                      <td className="px-4 py-3 text-destructive font-bold tabular-nums">{exc.negativeAmount}</td>
                      <td className="px-4 py-3">{exc.message}</td>
                      <td className="px-4 py-3 text-center">
                        <Badge variant="outline" className="bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800">
                          {exc.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Button size="sm" variant="outline">Resolve (Adjust)</Button>
                      </td>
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
