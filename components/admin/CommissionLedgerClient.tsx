"use client";

import { useState } from "react";
import { HandCoins, CheckCircle2, AlertCircle, Loader2, Search, Download } from "lucide-react";
import type { CommissionRecord } from "@/types";
import { PageHeader } from "./PageHeader";
import { markCommissionPaid } from "@/app/actions/commissions";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { getTodayIST, formatDateTimeIST } from "@/lib/date-utils";

interface CommissionLedgerClientProps {
  initialRecords: CommissionRecord[];
  nameMap: Record<string, { name: string; role: string }>; 
  stats: {
    totalPending: number;
    totalPaid: number;
  };
}

export function CommissionLedgerClient({ initialRecords, nameMap, stats }: CommissionLedgerClientProps) {
  const [filter, setFilter] = useState("");
  const [isProcessing, setIsProcessing] = useState<string | null>(null);

  const filteredRecords = initialRecords.filter(r => {
    const userId = r.user_id || r.promoter_id;
    const nameData = (userId ? nameMap[userId] : undefined) || { name: "Unknown", role: r.user_type || "Promoter" };
    return (
      (userId && userId.toLowerCase().includes(filter.toLowerCase())) || 
      nameData.name.toLowerCase().includes(filter.toLowerCase())
    );
  });

  const handleMarkPaid = async (id: string) => {
    if (!window.confirm("Mark this commission as paid? This cannot be undone.")) return;
    setIsProcessing(id);
    try {
      await markCommissionPaid(id);
      toast.success("Commission marked as paid");
      // Since this is a server action, the page will revalidate
    } catch (error) {
      console.error("Failed to settle commission:", error);
      toast.error("Failed to settle commission. Please try again.");
    } finally {
      setIsProcessing(null);
    }
  };

  const handleExportCSV = () => {
    const pendingRecords = initialRecords.filter(r => r.status === "pending");
    if (pendingRecords.length === 0) {
      toast.info("No pending records to export");
      return;
    }

    const headers = ["Record ID", "Date", "Name", "Role", "User ID", "Lead ID", "Sale Value", "Commission Amount"];
    const csvRows = [headers.join(",")];

    pendingRecords.forEach(r => {
      const userId = r.user_id || r.promoter_id;
      const nameData = (userId ? nameMap[userId] : undefined) || { name: "Unknown", role: r.user_type || "Promoter" };
      const date = formatDateTimeIST(r.created_at, { mode: "date" });
      
      const row = [
        `REF-${r.id!.slice(-8).toUpperCase()}`,
        date,
        `"${nameData.name}"`,
        nameData.role,
        userId,
        r.lead_id,
        r.ex_tax_amount,
        r.commission_amount
      ];
      csvRows.push(row.join(","));
    });

    const csvString = csvRows.join("\n");
    const blob = new Blob([csvString], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `pending_payouts_${getTodayIST()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const pendingCount = initialRecords.filter(r => r.status === 'pending').length;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={HandCoins}
        title="Commission Ledger"
        description="Track and settle commissions for Promoters and Sales Staff."
        badge={`${pendingCount} Pending`}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-xs">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Unpaid Liability</p>
          <p className="text-2xl sm:text-3xl font-bold tabular-nums text-amber-600 dark:text-amber-400 tracking-tight">₹{stats.totalPending.toLocaleString('en-IN')}</p>
          <div className="flex items-center gap-2 mt-3">
             <span className="text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-2.5 py-0.5 rounded-md border border-amber-200 dark:border-amber-800">
                {pendingCount} Records Pending
             </span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-xs">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">All-Time Settled</p>
          <p className="text-2xl sm:text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 tracking-tight">₹{stats.totalPaid.toLocaleString('en-IN')}</p>
          <div className="flex items-center gap-1.5 mt-3 text-xs font-medium text-muted-foreground">
             <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              Verified settlements
           </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Filter by name or ID..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="w-full h-9 bg-background border border-border text-foreground rounded-lg pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder-muted-foreground"
            />
          </div>
          <button 
            onClick={handleExportCSV}
            className="flex items-center justify-center gap-2 bg-card hover:bg-muted text-foreground px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors border border-border whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Pending CSV
          </button>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="space-y-2.5 md:hidden">
          {filteredRecords.length === 0 ? (
            <div className="bg-card border border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
              No commission records match your search.
            </div>
          ) : (
            filteredRecords.map((record) => {
              const userId = record.user_id || record.promoter_id;
              const nameData = (userId ? nameMap[userId] : undefined) || { name: "Unassigned", role: record.user_type || "Promoter" };
              return (
                <div key={record.id} className="bg-card border border-border rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-foreground truncate">{nameData.name}</div>
                      <div className="text-[11px] font-mono text-muted-foreground">REF-{record.id!.slice(-8).toUpperCase()} • {nameData.role}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-base tabular-nums text-emerald-600 dark:text-emerald-400">₹{record.commission_amount.toLocaleString('en-IN')}</div>
                      <div className="text-[10px] text-muted-foreground tabular-nums">Ex-Tax Sale: ₹{record.ex_tax_amount.toLocaleString('en-IN')}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-border">
                    {record.status === 'paid' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded text-[11px] font-semibold border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle2 className="w-3 h-3" /> Paid
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded text-[11px] font-semibold border border-amber-200 dark:border-amber-800">
                        Pending
                      </span>
                    )}
                    {record.status === 'pending' && (
                      <button
                        onClick={() => handleMarkPaid(record.id!)}
                        disabled={isProcessing === record.id}
                        className="px-3.5 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 disabled:opacity-50"
                      >
                        {isProcessing === record.id ? "Settling..." : "Settle"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden md:block bg-card border border-border rounded-xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-foreground">
              <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[11px] font-semibold tracking-wider">
                 <tr>
                   <th className="px-4 py-3">Record</th>
                   <th className="px-4 py-3">Payee</th>
                   <th className="px-4 py-3 text-right">Sale Value</th>
                   <th className="px-4 py-3 text-right">Commission</th>
                   <th className="px-4 py-3 text-center">Status</th>
                   <th className="px-4 py-3 text-right">Action</th>
                 </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-14 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <HandCoins className="w-8 h-8 text-muted-foreground/60" />
                        <p className="text-sm text-muted-foreground">No records found matching your search.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((record) => {
                    const userId = record.user_id || record.promoter_id;
                    const nameData = (userId ? nameMap[userId] : undefined) || { name: "Unassigned", role: record.user_type || "Promoter" };
                    return (
                    <tr key={record.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-0.5">
                           <span className="text-xs font-semibold font-mono text-foreground">REF-{record.id!.slice(-8).toUpperCase()}</span>
                           <span className="text-[11px] text-muted-foreground font-mono">Lead: {record.lead_id.slice(-8).toUpperCase()}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-foreground text-sm truncate max-w-[200px]">
                              {nameData.name}
                            </span>
                            <Badge variant="outline" className="text-[10px] py-0 h-4 uppercase">{nameData.role}</Badge>
                          </div>
                          <span className="text-[11px] text-muted-foreground truncate max-w-[200px]">{userId}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <div className="flex flex-col items-end">
                          <span className="font-semibold text-foreground text-sm">₹{record.ex_tax_amount.toLocaleString('en-IN')}</span>
                           <span className="text-[10px] text-muted-foreground">Ex-Tax</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <div className="flex flex-col items-end">
                          <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">₹{record.commission_amount.toLocaleString('en-IN')}</span>
                          {record.status === 'paid' && (record.paid_at as any) && (
                            <span className="text-[10px] text-muted-foreground mt-0.5">
                              {new Date(((record.paid_at as any).seconds ? (record.paid_at as any).seconds * 1000 : record.paid_at) as any).toLocaleDateString('en-IN')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {record.status === 'paid' ? (
                          <div className="inline-flex items-center justify-center gap-1 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md">
                             <CheckCircle2 className="w-3 h-3" />
                             <span className="text-[11px] font-semibold">Paid</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-center gap-1 text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-md">
                             <span className="text-[11px] font-semibold">Pending</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                         {record.status === 'pending' ? (
                           <button
                             onClick={() => handleMarkPaid(record.id!)}
                             disabled={isProcessing === record.id}
                             className="inline-flex items-center justify-center gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ml-auto disabled:opacity-50"
                           >
                             {isProcessing === record.id ? (
                               <Loader2 className="w-3.5 h-3.5 animate-spin" />
                             ) : (
                               <HandCoins className="w-3.5 h-3.5" />
                             )}
                            Settle
                           </button>
                        ) : (
                            <span className="text-muted-foreground text-xs font-medium inline-flex justify-end items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              Settled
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
        </div>
      </div>
    </div>
  );
}
