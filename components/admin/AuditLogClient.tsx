"use client";

import { useState } from "react";
import { Search, ArrowRight, User, Package, TrendingDown, TrendingUp, ClipboardList } from "lucide-react";
import { PageHeader } from "./PageHeader";

interface AuditLogClientProps {
  initialLogs: any[];
}

export function AuditLogClient({ initialLogs }: AuditLogClientProps) {
  const [filter, setFilter] = useState("");

  const filteredLogs = initialLogs.filter(log => 
    log.product_display_name.toLowerCase().includes(filter.toLowerCase()) ||
    log.changed_by.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ClipboardList}
        title="Price Change Log"
        description="Audit trail of every product price modification made by administrators."
        badge={`${initialLogs.length} changes`}
      />

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search by product or admin email…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="w-full h-9 bg-background border border-border text-foreground rounded-lg pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </div>

      {/* Mobile Cards (< md) */}
      <div className="space-y-2.5 md:hidden">
        {filteredLogs.length === 0 ? (
          <div className="bg-card border border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
            No price changes recorded yet.
          </div>
        ) : (
          filteredLogs.map((log) => {
            const diff = (Number(log.new_price) || 0) - (Number(log.old_price) || 0);
            const isIncrease = diff > 0;
            return (
              <div key={log.id} className="bg-card border border-border rounded-xl p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-foreground truncate">{log.product_display_name}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      {log.changed_by} • {new Date(log.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })}
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums shrink-0 ${
                    isIncrease
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                  }`}>
                    {isIncrease ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {isIncrease ? "+" : ""}₹{diff.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs pt-2 border-t border-border tabular-nums">
                  <span className="text-muted-foreground">₹{Number(log.old_price || 0).toLocaleString('en-IN')}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="font-bold text-foreground text-sm">₹{Number(log.new_price || 0).toLocaleString('en-IN')}</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block bg-card border border-border rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold uppercase text-[11px] tracking-wider">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Changed By</th>
                <th className="px-4 py-3 text-right">Old Price</th>
                <th className="px-4 py-3 text-right">New Price</th>
                <th className="px-4 py-3 text-right">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center">
                    <p className="text-sm text-muted-foreground">No price changes recorded yet.</p>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const diff = (Number(log.new_price) || 0) - (Number(log.old_price) || 0);
                  const isIncrease = diff > 0;
                  
                  return (
                    <tr key={log.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground border border-border shrink-0">
                            <Package className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground">{log.product_display_name}</div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              {new Date(log.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })} IST
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                          <User className="w-3.5 h-3.5 text-primary shrink-0" />
                          {log.changed_by}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span className="text-muted-foreground font-medium">₹{Number(log.old_price || 0).toLocaleString('en-IN')}</span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <div className="inline-flex items-center gap-2 justify-end">
                          <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                          <span className="text-foreground font-bold">₹{Number(log.new_price || 0).toLocaleString('en-IN')}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold ${
                          isIncrease
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                        }`}>
                          {isIncrease ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {isIncrease ? "+" : ""}₹{diff.toLocaleString('en-IN')}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
