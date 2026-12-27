"use client";

import { useMemo, useState } from "react";
import { ShieldAlert, ShieldCheck, Wrench, Clock, CheckCircle2, MoreVertical, Phone, HardHat } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Timestamp } from "@/components/shared/Timestamp";
import { QuickSearchBar } from "@/components/shared/QuickSearchBar";
import { SmartTimeFilter } from "@/components/shared/SmartTimeFilter";
import { matchesTimeRange, type TimeRangeValue } from "@/lib/time-range-filter";

export function SupportTicketsClient({ initialTickets, availableInstallers }: { initialTickets: any[], availableInstallers: any[] }) {
  const [tickets, setTickets] = useState(initialTickets);
  const [searchQuery, setSearchQuery] = useState("");
  const [timeRange, setTimeRange] = useState<TimeRangeValue>({ preset: "all" });
  const [selectedTicket, setSelectedTicket] = useState<any>(undefined);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((tk) => {
      if (timeRange.preset !== "all" && !matchesTimeRange(tk.created_at, timeRange)) return false;
      if (!q) return true;
      return `${tk.ticket_number || ""} ${tk.customer_name || ""} ${tk.customer_phone || ""} ${tk.issue_description || ""} ${tk.issue_category || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [tickets, searchQuery, timeRange]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [assigneeId, setAssigneeId] = useState("");
  const [isThirdParty, setIsThirdParty] = useState(false);
  const [tpName, setTpName] = useState("");
  const [tpPhone, setTpPhone] = useState("");

  const handleStatusUpdate = async (ticketId: string, newStatus: string, assignId?: string) => {
    setIsUpdating(true);
    try {
      const res = await fetch(`/api/admin/tickets/${ticketId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          status: newStatus, 
          assigned_installer_id: assignId || undefined,
          is_third_party: isThirdParty,
          third_party_name: tpName,
          third_party_phone: tpPhone
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Ticket Updated successfully!");
        setTickets(tickets.map(t => t.id === ticketId ? { ...t, status: newStatus, assigned_installer_id: assignId || t.assigned_installer_id } : t));
        setSelectedTicket(undefined);
      } else {
        toast.error(data.error);
      }
    } catch (e) {
      toast.error("Failed to update ticket.");
    } finally {
      setIsUpdating(false);
    }
  };

  const PaymentBadge = ({ status }: { status: string }) => {
    switch(status) {
      case 'free_amc':
        return <span className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold px-2 py-0.5 rounded uppercase tracking-wider">Free AMC</span>;
      case 'chargeable_labor':
        return <span className="bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-semibold px-2 py-0.5 rounded uppercase tracking-wider">Free Parts / Paid Visit</span>;
      case 'fully_chargeable':
        return <span className="bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10px] font-semibold px-2 py-0.5 rounded uppercase tracking-wider">Out of Warranty</span>;
      default:
        return undefined;
    }
  };

  const columns = [
    { id: "open", title: "New Requests", icon: <ShieldAlert className="w-4 h-4 text-rose-500" /> },
    { id: "assigned", title: "Assigned / In Progress", icon: <Wrench className="w-4 h-4 text-blue-500" /> },
    { id: "resolved", title: "Resolved", icon: <CheckCircle2 className="w-4 h-4 text-emerald-500" /> },
  ];

  return (
    <>
      <div className="mb-4 rounded-xl border border-border bg-card p-3 space-y-2.5">
        <QuickSearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search ticket #, customer, phone, issue..."
          matchCount={filteredTickets.length}
          enableSlashShortcut
          className="max-w-md"
        />
        <SmartTimeFilter
          value={timeRange}
          onChange={setTimeRange}
          mode="support"
          shownCount={filteredTickets.length}
          totalCount={tickets.length}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
        {columns.map(col => {
          const colTickets = filteredTickets.filter(t => t.status === col.id);
          return (
          <div key={col.id} className="bg-secondary/35 dark:bg-secondary/20 rounded-xl p-3.5 border border-border min-h-[260px] md:min-h-[460px]">
            <div className="flex items-center justify-between mb-3 px-1">
              <h3 className="font-semibold text-foreground flex items-center gap-2 text-xs uppercase tracking-wider">
                {col.icon} {col.title}
              </h3>
              <span className="bg-card border border-border text-foreground text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md">
                {colTickets.length}
              </span>
            </div>

            {colTickets.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-card/50 p-6 text-center text-xs text-muted-foreground">
                No {col.title.toLowerCase()} in queue.
              </div>
            ) : (
            <div className="space-y-2.5">
              {colTickets.map(ticket => (
                <div 
                  key={ticket.id} 
                  onClick={() => setSelectedTicket(ticket)}
                  className="bg-card border border-border p-3.5 rounded-xl shadow-xs hover:border-primary/60 transition-all cursor-pointer group"
                >
                  <div className="flex justify-between items-start mb-1.5">
                    <span className="text-xs font-mono font-semibold text-muted-foreground group-hover:text-primary transition-colors">
                      {ticket.ticket_number}
                    </span>
                    <PaymentBadge status={ticket.payment_status} />
                  </div>
                  
                  <h4 className="font-bold text-foreground text-sm mb-1">{ticket.customer_name}</h4>
                  <p className="text-xs text-muted-foreground line-clamp-2 mb-2.5 leading-relaxed">{ticket.issue_description}</p>
                  
                  <div className="flex items-center justify-between pt-2.5 border-t border-border">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <Clock className="w-3 h-3" />
                      {ticket.created_at ? <Timestamp value={ticket.created_at} mode="compact" /> : "Recent"}
                    </div>
                    {ticket.assigned_installer_id && (
                       <div className="flex items-center gap-1 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded text-[10px] font-semibold">
                         <HardHat className="w-3 h-3" /> Assigned
                       </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            )}
          </div>
          );
        })}
      </div>

      {/* Ticket Management Modal */}
      <Dialog open={!!selectedTicket} onOpenChange={(open) => !open && setSelectedTicket(undefined)}>
        <DialogContent className="sm:max-w-md">
          {selectedTicket && (
            <>
              <DialogHeader>
                <div className="flex justify-between items-start pr-6">
                  <div>
                    <DialogTitle className="text-xl font-black">{selectedTicket.ticket_number}</DialogTitle>
                    <p className="text-xs font-bold text-gray-400 mt-1 uppercase tracking-widest">{selectedTicket.issue_category.replace(/_/g, ' ')}</p>
                  </div>
                  <PaymentBadge status={selectedTicket.payment_status} />
                </div>
              </DialogHeader>

              <div className="space-y-5 py-3">
                <div className="bg-secondary/40 p-3.5 rounded-xl border border-border space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground font-medium">Customer:</span>
                    <span className="font-semibold text-foreground">{selectedTicket.customer_name}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground font-medium">Phone:</span>
                    <a href={`tel:${selectedTicket.customer_phone}`} className="font-semibold text-primary tabular-nums flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {selectedTicket.customer_phone}
                    </a>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground font-medium">Quote ID:</span>
                    <a href={`/admin/leads/${selectedTicket.lead_id}/quote-builder`} target="_blank" className="font-semibold text-primary font-mono">
                      {selectedTicket.quote_id.slice(-6)}
                    </a>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">Issue Description</h4>
                  <p className="text-sm text-foreground bg-secondary/40 p-3 rounded-xl leading-relaxed whitespace-pre-wrap border border-border">
                    {selectedTicket.issue_description}
                  </p>
                </div>

                {/* Dispatch Controls */}
                <div className="space-y-3 pt-3 border-t border-border">
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Dispatch &amp; Resolution</h4>
                  
                  {selectedTicket.status === "open" && (
                    <div className="space-y-3">
                      
                      <div className="flex gap-1.5 p-1 bg-muted rounded-lg border border-border">
                        <button 
                          onClick={() => setIsThirdParty(false)}
                          className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${!isThirdParty ? 'bg-card shadow-xs text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                          Internal Staff
                        </button>
                        <button 
                          onClick={() => setIsThirdParty(true)}
                          className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${isThirdParty ? 'bg-card shadow-xs text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                          3rd Party / Freelancer
                        </button>
                      </div>

                      {!isThirdParty ? (
                        <div className="space-y-2">
                          <select 
                            value={assigneeId}
                            onChange={e => setAssigneeId(e.target.value)}
                            className="w-full h-10 text-sm px-3 border border-border rounded-lg outline-none focus:ring-2 focus:ring-primary/20 bg-background text-foreground font-medium"
                          >
                            <option value="">Select Internal Installer...</option>
                            {availableInstallers.map(inst => (
                              <option key={inst.id} value={inst.id}>{inst.name} ({inst.phone})</option>
                            ))}
                          </select>
                          <button 
                            disabled={!assigneeId || isUpdating}
                            onClick={() => handleStatusUpdate(selectedTicket.id, "assigned", assigneeId)}
                            className="w-full bg-primary text-primary-foreground font-semibold py-2.5 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 text-sm"
                          >
                            Assign Installer &amp; Move to Progress
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <input 
                            type="text" 
                            placeholder="Freelancer Name" 
                            value={tpName}
                            onChange={e => setTpName(e.target.value)}
                            className="w-full h-10 text-sm px-3 border border-border rounded-lg outline-none focus:ring-2 focus:ring-primary/20 bg-background text-foreground font-medium"
                          />
                          <input 
                            type="text" 
                            placeholder="Freelancer Phone (10 digits)" 
                            value={tpPhone}
                            onChange={e => setTpPhone(e.target.value)}
                            className="w-full h-10 text-sm px-3 border border-border rounded-lg outline-none focus:ring-2 focus:ring-primary/20 bg-background text-foreground font-medium"
                          />
                          <button 
                            disabled={!tpName || !tpPhone || isUpdating}
                            onClick={() => handleStatusUpdate(selectedTicket.id, "assigned", undefined)}
                            className="w-full bg-amber-600 text-white font-semibold py-2.5 rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50 text-sm"
                          >
                            Assign to Freelancer
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {selectedTicket.status === "assigned" && (
                    <div className="flex gap-2">
                      <button 
                        disabled={isUpdating}
                        onClick={() => handleStatusUpdate(selectedTicket.id, "resolved", selectedTicket.assigned_installer_id)}
                        className="flex-1 bg-emerald-600 text-white font-semibold py-2.5 rounded-lg hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2 text-sm"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Mark Resolved
                      </button>
                      <button 
                        disabled={isUpdating}
                        onClick={() => handleStatusUpdate(selectedTicket.id, "open", undefined)}
                        className="px-4 bg-secondary text-foreground font-semibold py-2.5 rounded-lg hover:bg-secondary/80 transition-colors text-sm border border-border"
                      >
                        Cancel Dispatch
                      </button>
                    </div>
                  )}

                  {selectedTicket.status === "resolved" && (
                    <div className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 font-semibold justify-center text-sm">
                      <CheckCircle2 className="w-4 h-4" /> Ticket Resolved Successfully
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
