"use client";

import { useEffect, useState, useMemo } from "react";
import { Search, Download, ReceiptText, Loader2, AlertCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Timestamp } from "@/components/shared/Timestamp";
import { SmartTimeFilter } from "@/components/shared/SmartTimeFilter";
import {
  PaginationFooter,
  TableViewToolbar,
  useTablePreferences,
} from "@/components/shared/TableViewControls";
import { matchesTimeRange, type TimeRangeValue } from "@/lib/time-range-filter";

interface InvoiceRow {
  id: string;
  quoteId?: string;
  customerName: string;
  customerMobile?: string;
  is_business?: boolean;
  companyName?: string | null;
  gstin?: string | null;
  subTotal: number;
  taxAmount: number;
  grandTotal: number;
  amountPaid: number;
  amountDue: number;
  status: string;
  issueDate: string;
}

export function InvoicesTab() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [timeRange, setTimeRange] = useState<TimeRangeValue>({ preset: "all" });
  const [page, setPage] = useState(1);
  const { prefs, updatePrefs } = useTablePreferences("admin-finance-invoices", {
    pageSize: 20,
    viewMode: "table",
    density: "comfortable",
    hiddenColumns: [],
  });

  useEffect(() => {
    fetch("/api/finance/invoices")
      .then((r) => r.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data)) setInvoices(json.data);
        else setError(json.message || "Failed to load invoices");
      })
      .catch(() => setError("Network error while loading invoices"))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== "all" && String(inv.status).toUpperCase() !== statusFilter) return false;
      if (timeRange.preset !== "all" && !matchesTimeRange(inv.issueDate, timeRange)) return false;
      if (!q) return true;
      return `${inv.id} ${inv.customerName} ${inv.customerMobile || ""} ${inv.companyName || ""} ${inv.gstin || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [invoices, search, statusFilter, timeRange]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / prefs.pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedInvoices = useMemo(() => {
    const start = (safePage - 1) * prefs.pageSize;
    return filtered.slice(start, start + prefs.pageSize);
  }, [filtered, safePage, prefs.pageSize]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, i) => ({
        gross: acc.gross + Number(i.grandTotal || 0),
        tax: acc.tax + Number(i.taxAmount || 0),
        due: acc.due + Number(i.amountDue || 0),
      }),
      { gross: 0, tax: 0, due: 0 }
    );
  }, [filtered]);

  if (loading) {
    return (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-10 flex items-center justify-center gap-2 text-sm text-[var(--muted)]">
        <Loader2 className="w-4 h-4 animate-spin text-[#0057D9]" />
        Loading GST tax invoices...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 p-4 flex items-center gap-2 text-sm text-red-700 dark:text-red-300">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Total Invoiced (GST-Incl)</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text)] mt-1">
            ₹{Math.round(totals.gross).toLocaleString("en-IN")}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">18% GST Portion</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0057D9] dark:text-blue-400 mt-1">
            ₹{Math.round(totals.tax).toLocaleString("en-IN")}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Balance Receivable</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            ₹{Math.round(totals.due).toLocaleString("en-IN")}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search invoice ID, customer, mobile, GSTIN..."
              className="pl-9 bg-background border-[var(--border2)] h-9 text-xs"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-8 px-2.5 rounded-lg border border-[var(--border2)] bg-background text-xs font-medium text-[var(--text)]"
            >
              <option value="all">All Statuses ({invoices.length})</option>
              <option value="PAID">Paid</option>
              <option value="PARTIAL">Partial</option>
              <option value="UNPAID">Unpaid</option>
            </select>
            <TableViewToolbar
              prefs={prefs}
              onUpdatePrefs={(patch) => {
                updatePrefs(patch);
                if (patch.pageSize) setPage(1);
              }}
              showViewToggle={false}
            />
          </div>
        </div>
        <SmartTimeFilter
          value={timeRange}
          onChange={(next) => {
            setTimeRange(next);
            setPage(1);
          }}
          mode="finance"
          shownCount={filtered.length}
          totalCount={invoices.length}
        />
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr className="bg-[var(--surface2)]/70 border-b border-[var(--border)] text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <th className="py-2.5 px-4">Invoice</th>
                <th className="py-2.5 px-3">Customer / B2B</th>
                <th className="py-2.5 px-3 text-right">Taxable Base</th>
                <th className="py-2.5 px-3 text-right">18% GST</th>
                <th className="py-2.5 px-3 text-right">Gross Total</th>
                <th className="py-2.5 px-3 text-right">Due</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[var(--muted)]">
                    <ReceiptText className="w-5 h-5 mx-auto mb-1 opacity-50" />
                    No invoices found.
                  </td>
                </tr>
              ) : (
                pagedInvoices.map((inv) => {
                  const st = String(inv.status || "").toUpperCase();
                  const badgeCls =
                    st === "PAID"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300"
                      : st === "PARTIAL"
                      ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300"
                      : "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300";
                  return (
                    <tr key={inv.id} className="hover:bg-[var(--surface2)]/40">
                      <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[var(--text)] whitespace-nowrap">
                        <div>{inv.id}</div>
                        <div className="text-[10px] font-normal text-[var(--muted)]">
                          <Timestamp value={inv.issueDate} mode="date" />
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[var(--text)]">{inv.companyName || inv.customerName}</div>
                        <div className="text-[11px] font-mono text-[var(--muted)]">
                          {[inv.customerMobile, inv.gstin ? `GSTIN ${inv.gstin}` : ""].filter(Boolean).join(" · ") || "Retail"}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">₹{Math.round(Number(inv.subTotal || 0)).toLocaleString("en-IN")}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--muted)]">₹{Math.round(Number(inv.taxAmount || 0)).toLocaleString("en-IN")}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">₹{Math.round(Number(inv.grandTotal || 0)).toLocaleString("en-IN")}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {inv.amountDue > 0 ? `₹${Math.round(Number(inv.amountDue)).toLocaleString("en-IN")}` : "₹0"}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant="outline" className={`text-[10.5px] ${badgeCls}`}>{st || "PAID"}</Badge>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {inv.quoteId && (
                          <a
                            href={`/api/invoice/${encodeURIComponent(inv.quoteId)}/download`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0057D9] dark:text-blue-400 hover:underline"
                          >
                            <Download className="w-3.5 h-3.5" /> PDF
                          </a>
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

      <PaginationFooter
        page={safePage}
        pageSize={prefs.pageSize}
        totalItems={filtered.length}
        onPageChange={setPage}
      />
    </div>
  );
}
