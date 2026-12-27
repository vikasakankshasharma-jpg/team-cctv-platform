"use client";

import { useState, useEffect, useMemo } from "react";
import { IndianRupee, Clock, CheckCircle2, AlertTriangle, Building2, Landmark, Link, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { QuickSearchBar } from "@/components/shared/QuickSearchBar";
import {
  PaginationFooter,
  TableViewToolbar,
  useTablePreferences,
} from "@/components/shared/TableViewControls";

export function FinanceDashboardClient() {
  const [payouts, setPayouts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [agingBucket, setAgingBucket] = useState<"all" | "0_7" | "8_15" | "16_30" | "30_plus">("all");
  const [page, setPage] = useState(1);
  const { prefs, updatePrefs } = useTablePreferences("admin-finance-payouts", {
    pageSize: 20,
    viewMode: "table",
    density: "comfortable",
    hiddenColumns: [],
  });
  
  const [selectedPayout, setSelectedPayout] = useState<any | null>(null);
  const [utrNumber, setUtrNumber] = useState("");
  const [isSettling, setIsSettling] = useState(false);

  const fetchPayouts = async () => {
    try {
      const res = await fetch("/api/admin/finance/payouts");
      const json = await res.json();
      if (json.success) setPayouts(json.data);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load payouts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayouts();
  }, []);

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!utrNumber || !selectedPayout) return;

    setIsSettling(true);
    try {
      const res = await fetch("/api/admin/finance/payouts/settle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedPayout.id,
          type: selectedPayout.type,
          source_collection: selectedPayout.source_collection,
          amount: selectedPayout.amount,
          recipient_id: selectedPayout.recipient_id,
          utr_number: utrNumber
        })
      });

      const json = await res.json();
      if (json.success) {
        toast.success("Payout settled successfully!");
        setUtrNumber("");
        setSelectedPayout(null);
        fetchPayouts();
      } else {
        throw new Error(json.error);
      }
    } catch (error: any) {
      toast.error(error.message || "Settlement failed");
    } finally {
      setIsSettling(false);
    }
  };

  const filteredPayouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payouts.filter((p) => {
      const days = Number(p.overdue_days || 0);
      if (agingBucket === "0_7" && !(days >= 0 && days <= 7)) return false;
      if (agingBucket === "8_15" && !(days >= 8 && days <= 15)) return false;
      if (agingBucket === "16_30" && !(days >= 16 && days <= 30)) return false;
      if (agingBucket === "30_plus" && !(days > 30)) return false;
      if (!q) return true;
      return `${p.recipient_name || ""} ${p.lead_id || ""} ${p.type || ""} ${p.bank_details ? "bank added" : "no bank"}`
        .toLowerCase()
        .includes(q);
    });
  }, [payouts, searchQuery, agingBucket]);

  const totalPages = Math.max(1, Math.ceil(filteredPayouts.length / prefs.pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedPayouts = useMemo(() => {
    const start = (safePage - 1) * prefs.pageSize;
    return filteredPayouts.slice(start, start + prefs.pageSize);
  }, [filteredPayouts, safePage, prefs.pageSize]);

  const totalPendingAmount = filteredPayouts.reduce((acc, curr) => acc + (curr.amount || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-emerald-600" /> Overdue Commissions &amp; Installer Payouts
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">Verify bank UTR numbers to settle verified payouts.</p>
        </div>

        <div className="bg-card border border-border px-3.5 py-2 rounded-xl flex items-center gap-2.5">
          <div className="p-1.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg text-red-600 dark:text-red-400">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Total Pending Outflow</p>
            <p className="text-base font-bold font-mono tabular-nums text-foreground">₹{totalPendingAmount.toLocaleString('en-IN')}</p>
          </div>
        </div>
      </div>

      {/* Search + Aging Buckets (never hides overdue money!) + Rows per page */}
      <div className="rounded-xl border border-border bg-card p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <QuickSearchBar
            value={searchQuery}
            onChange={(v) => {
              setSearchQuery(v);
              setPage(1);
            }}
            placeholder="Search recipient, lead ID, installer/promoter..."
            matchCount={filteredPayouts.length}
            enableSlashShortcut
            className="flex-1 max-w-md"
          />
          <TableViewToolbar
            prefs={prefs}
            onUpdatePrefs={(patch) => {
              updatePrefs(patch);
              if (patch.pageSize) setPage(1);
            }}
            showViewToggle={false}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "All Unpaid" },
                { id: "0_7", label: "0–7d" },
                { id: "8_15", label: "8–15d" },
                { id: "16_30", label: "16–30d" },
                { id: "30_plus", label: "30+d Overdue" },
              ] as const
            ).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setAgingBucket(b.id);
                  setPage(1);
                }}
                className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors ${
                  agingBucket === b.id
                    ? "bg-[#0057D9] border-[#0057D9] text-white"
                    : b.id === "30_plus"
                      ? "bg-red-50 border-red-200 text-red-700 dark:bg-red-950/30 dark:border-red-900 dark:text-red-300"
                      : "bg-background border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-mono text-muted-foreground">
            Showing <strong className="text-foreground">{filteredPayouts.length}</strong> of{" "}
            <strong className="text-foreground">{payouts.length}</strong>
          </span>
        </div>
      </div>

      {/* Mobile Cards (< md) */}
      <div className="space-y-2.5 md:hidden">
        {loading ? (
          <div className="bg-card border border-border rounded-xl p-8 text-center">
            <Loader2 className="w-5 h-5 animate-spin mx-auto text-muted-foreground" />
          </div>
        ) : filteredPayouts.length === 0 ? (
          <div className="bg-card border border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
            No pending payouts match your filter.
          </div>
        ) : (
          pagedPayouts.map((p) => (
            <div key={p.id} className="bg-card border border-border rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-foreground truncate">{p.recipient_name}</p>
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                      p.type === 'installer'
                        ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                        : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                    }`}>
                      {p.type}
                    </span>
                    <span className="text-[11px] text-muted-foreground font-mono">Lead: {p.lead_id?.substring(0, 8)}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-base tabular-nums text-foreground">₹{p.amount?.toLocaleString('en-IN') || 0}</div>
                  {p.overdue_days > 0 && (
                    <span className="text-[10px] font-semibold text-red-600 dark:text-red-400">{p.overdue_days}d overdue</span>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-border">
                <span className={`flex items-center gap-1 text-xs ${p.bank_details ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-muted-foreground'}`}>
                  <Landmark className="w-3.5 h-3.5" /> {p.bank_details ? 'Bank Added' : 'No Bank Details'}
                </span>
                <button
                  onClick={() => setSelectedPayout(p)}
                  className="px-3.5 py-2 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors"
                >
                  Settle Now
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block bg-card border border-border rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-muted/50 border-b border-border">
                <th className="px-4 py-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Recipient</th>
                <th className="px-4 py-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Type / Lead</th>
                <th className="px-4 py-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider text-right">Amount</th>
                <th className="px-4 py-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Maturity</th>
                <th className="px-4 py-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={5} className="p-10 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" /></td></tr>
              ) : filteredPayouts.length === 0 ? (
                <tr><td colSpan={5} className="p-10 text-center text-muted-foreground text-sm">No pending payouts match your filter.</td></tr>
              ) : (
                pagedPayouts.map(p => (
                  <tr key={p.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-lg flex items-center justify-center font-semibold text-sm border shrink-0 ${
                          p.type === 'installer'
                            ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                        }`}>
                          {p.type === 'installer' ? <Building2 className="w-4 h-4" /> : <Link className="w-4 h-4" />}
                        </div>
                        <div>
                          <p className="font-semibold text-foreground text-sm">{p.recipient_name}</p>
                          <div className="flex items-center gap-1 mt-0.5 text-xs">
                            {p.bank_details ? (
                              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium"><Landmark className="w-3 h-3" /> Bank Added</span>
                            ) : (
                              <span className="flex items-center gap-1 text-muted-foreground"><Landmark className="w-3 h-3" /> No Bank Details</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider mb-1 border ${
                        p.type === 'installer'
                          ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                          : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      }`}>
                        {p.type}
                      </span>
                      <p className="text-xs text-muted-foreground font-mono">Lead: {p.lead_id?.substring(0,8)}</p>
                    </td>
                    <td className="px-4 py-3.5 font-bold text-foreground tabular-nums text-right">
                      ₹{p.amount?.toLocaleString('en-IN') || 0}
                    </td>
                    <td className="px-4 py-3.5">
                      {p.overdue_days > 0 ? (
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${
                          p.overdue_days > 7
                            ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                        }`}>
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {p.overdue_days} Days Pending
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-muted-foreground">Today</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button 
                        onClick={() => setSelectedPayout(p)}
                        className="px-3.5 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors shadow-xs"
                      >
                        Settle Now
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PaginationFooter
        page={safePage}
        pageSize={prefs.pageSize}
        totalItems={filteredPayouts.length}
        onPageChange={setPage}
      />

      {/* SETTLEMENT MODAL */}
      {selectedPayout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-border flex justify-between items-center bg-muted/40">
              <h2 className="font-bold text-base text-foreground">Settle Payout</h2>
              <button onClick={() => setSelectedPayout(null)} className="text-muted-foreground hover:text-foreground text-xl leading-none px-1">&times;</button>
            </div>

            <div className="p-5 space-y-4">
              {/* Bank Details Card */}
              <div className="bg-secondary/40 border border-border rounded-xl p-3.5">
                <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2.5 flex items-center gap-1.5"><Landmark className="w-3.5 h-3.5" /> Recipient Bank Details</h3>
                
                {selectedPayout.bank_details ? (
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between"><span className="text-muted-foreground">Beneficiary:</span> <span className="font-semibold text-foreground">{selectedPayout.bank_details.account_name || selectedPayout.recipient_name}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Account No:</span> <span className="font-mono font-semibold text-foreground">{selectedPayout.bank_details.account_number}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">IFSC Code:</span> <span className="font-mono font-semibold text-foreground">{selectedPayout.bank_details.ifsc_code}</span></div>
                    {selectedPayout.bank_details.bank_name && <div className="flex justify-between"><span className="text-muted-foreground">Bank Name:</span> <span className="font-semibold text-foreground">{selectedPayout.bank_details.bank_name}</span></div>}
                  </div>
                ) : (
                  <div className="text-center py-3 space-y-1.5">
                    <AlertTriangle className="w-6 h-6 text-amber-500 mx-auto opacity-75" />
                    <p className="text-xs font-semibold text-foreground">No Bank Details Provided</p>
                    <p className="text-[11px] text-muted-foreground">Ask the {selectedPayout.type} for their UPI or bank account details.</p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between p-3.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-xl border border-emerald-200 dark:border-emerald-800">
                <span className="font-semibold text-sm">Total to Pay:</span>
                <span className="text-xl font-bold tabular-nums">₹{selectedPayout.amount?.toLocaleString('en-IN')}</span>
              </div>

              <form onSubmit={handleSettle} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Bank UTR / Transaction ID *</label>
                  <input 
                    type="text" 
                    required 
                    value={utrNumber}
                    onChange={e => setUtrNumber(e.target.value)}
                    placeholder="e.g. UTR123456789" 
                    className="w-full h-10 px-3 rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-primary/20 outline-none text-sm font-mono"
                  />
                </div>

                <div className="flex gap-2.5 pt-1">
                  <button type="button" onClick={() => setSelectedPayout(null)} className="flex-1 py-2.5 rounded-lg text-xs font-semibold text-foreground bg-secondary hover:bg-secondary/80 border border-border transition-colors">
                    Cancel
                  </button>
                  <button type="submit" disabled={isSettling} className="flex-1 py-2.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 transition-colors flex justify-center items-center gap-1.5">
                    {isSettling ? <Loader2 className="w-4 h-4 animate-spin" /> : <><CheckCircle2 className="w-4 h-4" /> Mark as Paid</>}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
