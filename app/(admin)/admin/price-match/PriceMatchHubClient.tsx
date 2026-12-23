"use client";

import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { Search, ExternalLink, Clock, CheckCircle2, XCircle, AlertCircle, FileText } from "lucide-react";
import type { PriceMatchRequest } from "@/types";
import { normalizeStorageUrl } from "@/lib/storage-url";

type RequestWithLead = PriceMatchRequest & { created_at?: string; reviewed_at?: string };

export default function PriceMatchHubClient() {
  const [requests, setRequests] = useState<RequestWithLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [activeTab, setActiveTab] = useState<"pending" | "under_review" | "resolved">("pending");
  const [search, setSearch] = useState("");
  const [selectedReq, setSelectedReq] = useState<RequestWithLead | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Form State
  const [reviewNotes, setReviewNotes] = useState("");
  const [discountType, setDiscountType] = useState<"flat" | "percent">("flat");
  const [discountValue, setDiscountValue] = useState("");

  const fetchRequests = async () => {
    try {
      const res = await fetch(`/api/admin/price-match?_t=${Date.now()}`);
      if (!res.ok) throw new Error("Failed to fetch requests");
      const data = await res.json();
      const list: RequestWithLead[] = data.requests || [];
      setRequests(list);
      setSelectedReq((prev) => {
        if (prev && list.some((r) => r.id === prev.id)) return prev;
        if (typeof window !== "undefined" && window.innerWidth >= 768) {
          const firstMatch = list.find((r) => r.status === "pending") || list[0] || null;
          if (firstMatch) {
            setReviewNotes(firstMatch.review_notes || "");
            setDiscountValue(
              firstMatch.approved_discount_flat?.toString() ||
                firstMatch.approved_discount_percent?.toString() ||
                ""
            );
          }
          return firstMatch;
        }
        return null;
      });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const filteredReqs = useMemo(() => {
    return requests.filter(r => {
      // Tab filter
      if (activeTab === "pending" && r.status !== "pending") return false;
      if (activeTab === "under_review" && r.status !== "under_review") return false;
      if (activeTab === "resolved" && (r.status === "pending" || r.status === "under_review")) return false;
      
      // Search filter
      if (search) {
        const term = search.toLowerCase();
        return r.competitor_name?.toLowerCase().includes(term) || 
               r.uploaded_by_name?.toLowerCase().includes(term);
      }
      return true;
    });
  }, [requests, activeTab, search]);

  const handleAction = async (status: "approved" | "rejected" | "counter_offered" | "under_review") => {
    if (!selectedReq) return;
    setActionLoading(true);

    const payload: any = { status, review_notes: reviewNotes, lead_id: selectedReq.lead_id };
    
    if (status === "approved" || status === "counter_offered") {
      const val = Number(discountValue);
      if (discountType === "flat") payload.approved_discount_flat = val;
      if (discountType === "percent") payload.approved_discount_percent = val;
      if (status === "counter_offered") payload.counter_offer_amount = val;
    }

    try {
      const res = await fetch(`/api/admin/price-match/${selectedReq.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error("Failed to update status");
      
      // Refresh
      toast.success(`Price match marked as ${status.replace("_", " ")}`);
      await fetchRequests();
      setSelectedReq(null);
    } catch (err: any) {
      toast.error(err.message || "Action failed");
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending": return <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-md"><Clock className="w-3 h-3"/> Pending</span>;
      case "under_review": return <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-md"><AlertCircle className="w-3 h-3"/> Reviewing</span>;
      case "approved": return <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-md"><CheckCircle2 className="w-3 h-3"/> Approved</span>;
      case "rejected": return <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-md"><XCircle className="w-3 h-3"/> Rejected</span>;
      case "counter_offered": return <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 bg-primary/10 text-primary border border-primary/20 rounded-md"><FileText className="w-3 h-3"/> Countered</span>;
      default: return null;
    }
  };

  if (loading) return <div className="text-center py-10 md:py-20 animate-pulse text-muted-foreground font-bold text-lg">Loading Requests...</div>;
  if (error) return <div className="text-center py-10 md:py-20 text-destructive font-bold">{error}</div>;

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden shadow-xs flex flex-col md:flex-row min-h-[580px] relative">
      
      {/* LEFT PANE - List */}
      <div className={`flex-1 flex flex-col ${selectedReq ? "hidden md:flex md:max-w-sm lg:max-w-md border-r border-border" : ""}`}>
        {/* Header & Tabs */}
        <div className="p-3.5 border-b border-border bg-muted/20 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input 
              value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search competitor or salesperson..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          
          <div className="flex bg-muted/50 rounded-lg p-1 border border-border gap-1">
            <button onClick={() => setActiveTab("pending")} className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${activeTab === "pending" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}>Pending</button>
            <button onClick={() => setActiveTab("under_review")} className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${activeTab === "under_review" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}>Reviewing</button>
            <button onClick={() => setActiveTab("resolved")} className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${activeTab === "resolved" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}>Resolved</button>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-muted/10">
          {filteredReqs.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">No requests in this queue.</div>
          ) : (
            filteredReqs.map(req => (
              <div 
                key={req.id} 
                onClick={() => { setSelectedReq(req); setReviewNotes(req.review_notes || ""); setDiscountValue(req.approved_discount_flat?.toString() || req.approved_discount_percent?.toString() || ""); }}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all hover:border-primary/50 ${selectedReq?.id === req.id ? "bg-primary/5 border-primary shadow-xs" : "bg-card border-border hover:bg-muted/30"}`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-medium text-muted-foreground">{req.created_at ? new Date(req.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Recent"}</span>
                  {getStatusBadge(req.status)}
                </div>
                <h4 className="font-bold text-foreground text-base leading-snug mb-1">{req.competitor_name || "Competitor Quotation"}</h4>
                <p className="text-xs text-muted-foreground">Requested by: <span className="font-semibold text-foreground">{req.uploaded_by_name}</span></p>
                {req.competitor_total && (
                  <div className="mt-2.5 inline-flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-md text-xs font-semibold tabular-nums">
                    <span>Competitor Total:</span>
                    <span className="font-bold">₹{req.competitor_total.toLocaleString("en-IN")}</span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* RIGHT PANE - Details */}
      {selectedReq ? (
        <div className="flex-1 flex flex-col bg-background">
          {/* Mobile Back Button */}
          <div className="md:hidden p-3.5 border-b border-border">
            <button onClick={() => setSelectedReq(null)} className="text-xs font-semibold text-primary flex items-center gap-1.5">
               ← Back to List
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 lg:p-7 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center flex-wrap gap-2.5 mb-1">
                  <h2 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">{selectedReq.competitor_name || "Competitor Quote"}</h2>
                  {getStatusBadge(selectedReq.status)}
                </div>
                <p className="text-sm text-muted-foreground">Salesperson: <span className="font-semibold text-foreground">{selectedReq.uploaded_by_name}</span></p>
              </div>
              
              {selectedReq.competitor_quote_url && (
                <a 
                  href={normalizeStorageUrl(selectedReq.competitor_quote_url)} 
                  target="_blank" 
                  rel="noreferrer"
                  className="bg-primary/10 text-primary border border-primary/20 hover:bg-primary/15 px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  View Quote PDF <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="bg-card border border-border p-4 rounded-xl">
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Competitor Price (Incl. GST)</p>
                <p className="text-2xl font-bold tabular-nums text-foreground">
                  {selectedReq.competitor_total ? `₹${selectedReq.competitor_total.toLocaleString("en-IN")}` : "Not Specified"}
                </p>
                {selectedReq.competitor_total ? (
                  <p className="text-[11px] text-muted-foreground tabular-nums mt-1">
                    Taxable Base: ₹{Math.round(selectedReq.competitor_total / 1.18).toLocaleString("en-IN")} + 18% GST: ₹{(selectedReq.competitor_total - Math.round(selectedReq.competitor_total / 1.18)).toLocaleString("en-IN")}
                  </p>
                ) : null}
              </div>
              <div className="bg-card border border-border p-4 rounded-xl">
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Lead Reference</p>
                <p className="text-lg font-bold text-primary font-mono">{selectedReq.lead_id.slice(-8).toUpperCase()}</p>
                <p className="text-[11px] text-muted-foreground mt-1">Full ID: {selectedReq.lead_id}</p>
              </div>
            </div>

            {selectedReq.notes && (
              <div className="p-4 bg-muted/30 rounded-xl border border-border">
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">Salesperson Notes</p>
                <p className="text-sm text-foreground leading-relaxed">{selectedReq.notes}</p>
              </div>
            )}

            {/* Action Area */}
            {selectedReq.status === "pending" || selectedReq.status === "under_review" ? (
              <div className="bg-card border border-border rounded-xl p-5 shadow-xs">
                <h3 className="text-base font-bold mb-4 text-foreground">Review &amp; Decide</h3>
                
                <div className="space-y-4 mb-5">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">Review Notes (Sent to Salesperson)</label>
                    <textarea 
                      value={reviewNotes} 
                      onChange={e => setReviewNotes(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-background text-sm text-foreground focus:ring-2 focus:ring-primary/20 outline-none"
                      placeholder="e.g., Matched competitor price while retaining 100% pure copper cable & WD Purple HDD."
                      rows={3}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">Discount Type</label>
                      <select 
                        value={discountType} 
                        onChange={e => setDiscountType(e.target.value as "flat" | "percent")}
                        className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:ring-2 focus:ring-primary/20 outline-none"
                      >
                        <option value="flat">Flat Amount (₹)</option>
                        <option value="percent">Percentage (%)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">Value</label>
                      <input 
                        type="number"
                        value={discountValue} 
                        onChange={e => setDiscountValue(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm text-foreground tabular-nums focus:ring-2 focus:ring-primary/20 outline-none"
                        placeholder="e.g., 2500 or 10"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button 
                    disabled={actionLoading}
                    onClick={() => handleAction("approved")}
                    className="flex-1 bg-emerald-600 text-white text-sm font-semibold py-2.5 px-4 rounded-lg hover:bg-emerald-700 transition-colors flex justify-center items-center gap-2 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4"/> Approve Request
                  </button>
                  <button 
                    disabled={actionLoading}
                    onClick={() => handleAction("counter_offered")}
                    className="flex-1 bg-primary text-primary-foreground text-sm font-semibold py-2.5 px-4 rounded-lg hover:bg-primary/90 transition-colors flex justify-center items-center gap-2 disabled:opacity-50"
                  >
                    <FileText className="w-4 h-4"/> Send Counter-Offer
                  </button>
                  <button 
                    disabled={actionLoading}
                    onClick={() => handleAction("rejected")}
                    className="px-4 py-2.5 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 text-sm font-semibold rounded-lg hover:bg-red-100 dark:hover:bg-red-950/70 transition-colors flex justify-center items-center gap-2 disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4"/> Reject
                  </button>
                </div>

                {selectedReq.status === "pending" && (
                  <button 
                    onClick={() => handleAction("under_review")}
                    className="w-full mt-2.5 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Mark as &ldquo;Under Review&rdquo; for later
                  </button>
                )}
              </div>
            ) : (
              <div className="bg-card border border-border rounded-xl p-6 text-center">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center mx-auto mb-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                </div>
                <h3 className="text-lg font-bold text-foreground">Request {selectedReq.status.replace("_", " ")}</h3>
                <p className="text-sm text-muted-foreground mt-1">No further actions required.</p>
                {selectedReq.review_notes && (
                  <div className="mt-4 p-3.5 bg-muted/30 rounded-lg border border-border text-left">
                    <p className="text-[11px] font-semibold text-muted-foreground uppercase mb-1">Review Notes</p>
                    <p className="text-sm text-foreground">{selectedReq.review_notes}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="hidden md:flex flex-1 flex-col items-center justify-center text-muted-foreground p-6">
          <FileText className="w-12 h-12 mb-3 opacity-25" />
          <p className="text-sm font-medium">Select a request from the list to review it.</p>
        </div>
      )}

    </div>
  );
}
