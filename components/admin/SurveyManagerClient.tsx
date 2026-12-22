"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Calendar, MapPin, Phone, User, Clock, CheckCircle2, Navigation2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatAddressSafe, formatPincodeSafe } from "@/lib/utils";

export function SurveyManagerClient({ initialSurveys, availableInstallers }: { initialSurveys: any[], availableInstallers: any[] }) {
  const [surveys, setSurveys] = useState(initialSurveys);
  const [selectedSurvey, setSelectedSurvey] = useState<any>(undefined);
  const [assigneeId, setAssigneeId] = useState("");
  const [isThirdParty, setIsThirdParty] = useState(false);
  const [tpName, setTpName] = useState("");
  const [tpPhone, setTpPhone] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);

  const handleUpdate = async (surveyId: string, newStatus: string, assignId?: string) => {
    setIsUpdating(true);
    try {
      const res = await fetch(`/api/admin/surveys/${surveyId}`, {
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
        toast.success("Survey updated!");
        setSurveys(surveys.map(s => s.id === surveyId ? { ...s, status: newStatus, assigned_installer_id: assignId || s.assigned_installer_id } : s));
        setSelectedSurvey(undefined);
      } else {
        toast.error(data.error);
      }
    } catch (e) {
      toast.error("An error occurred");
    } finally {
      setIsUpdating(false);
    }
  };

  const getSlotLabel = (slot: string) => {
    switch(slot) {
      case 'morning_10_1': return 'Morning (10 AM - 1 PM)';
      case 'afternoon_2_5': return 'Afternoon (2 PM - 5 PM)';
      case 'evening_5_7': return 'Evening (5 PM - 7 PM)';
      default: return slot;
    }
  };

  const columns = [
    { id: "pending", title: "Pending Assignment" },
    { id: "assigned", title: "Assigned to Engineer" },
    { id: "completed", title: "Completed" },
  ];

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
        {columns.map(col => {
          const colSurveys = surveys.filter(s => s.status === col.id);
          return (
          <div key={col.id} className="bg-secondary/35 dark:bg-secondary/20 rounded-xl p-3.5 border border-border min-h-[260px] md:min-h-[460px]">
            <div className="flex items-center justify-between mb-3 px-1">
              <h3 className="font-semibold text-foreground text-xs uppercase tracking-wider">{col.title}</h3>
              <span className="bg-card border border-border text-foreground text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md">
                {colSurveys.length}
              </span>
            </div>

            {colSurveys.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-card/50 p-6 text-center text-xs text-muted-foreground">
                No {col.title.toLowerCase()} right now.
              </div>
            ) : (
            <div className="space-y-2.5">
              {colSurveys.map(survey => (
                <div 
                  key={survey.id} 
                  onClick={() => setSelectedSurvey(survey)}
                  className="bg-card border border-border p-3.5 rounded-xl shadow-xs hover:border-primary/60 transition-all cursor-pointer"
                >
                  <div className="inline-flex items-center gap-1.5 mb-2 text-primary font-semibold text-xs bg-primary/10 border border-primary/15 px-2 py-0.5 rounded-md">
                    <Calendar className="w-3.5 h-3.5" />
                    {survey.date}
                  </div>
                  
                  <h4 className="font-bold text-foreground text-base leading-snug">{survey.customer_name}</h4>
                  <p className="text-xs text-muted-foreground truncate flex items-center gap-1 mt-1">
                    <MapPin className="w-3 h-3 shrink-0" /> {[formatAddressSafe(survey.address), formatPincodeSafe(survey.pincode)].filter(Boolean).join(", ")}
                  </p>
                  
                  <div className="mt-2.5 pt-2.5 border-t border-border flex items-center justify-between">
                    <span className="text-[11px] font-medium text-muted-foreground">{getSlotLabel(survey.time_slot)}</span>
                  </div>
                </div>
              ))}
            </div>
            )}
          </div>
          );
        })}
      </div>

      <Dialog open={!!selectedSurvey} onOpenChange={(open) => !open && setSelectedSurvey(undefined)}>
        <DialogContent className="sm:max-w-md">
          {selectedSurvey && (
            <>
              <DialogHeader>
                <DialogTitle className="text-xl font-black flex items-center gap-2">
                  <Navigation2 className="w-5 h-5 text-blue-500" />
                  Site Survey Details
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-5 py-3">
                <div className="bg-secondary/40 p-3.5 rounded-xl border border-border space-y-2.5">
                  <div className="flex items-center gap-2.5 text-sm">
                    <User className="w-4 h-4 text-muted-foreground shrink-0" />
                    <span className="font-semibold text-foreground">{selectedSurvey.customer_name}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-sm">
                    <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                    <a href={`tel:${selectedSurvey.customer_phone}`} className="font-semibold text-primary tabular-nums">
                      {selectedSurvey.customer_phone}
                    </a>
                  </div>
                  <div className="flex items-start gap-2.5 text-sm">
                    <MapPin className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                    <span className="font-medium text-foreground leading-snug">{formatAddressSafe(selectedSurvey.address)}{formatPincodeSafe(selectedSurvey.pincode) ? (<><br/>{formatPincodeSafe(selectedSurvey.pincode)}</>) : null}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-sm pt-2 border-t border-border">
                    <Calendar className="w-4 h-4 text-primary shrink-0" />
                    <span className="font-semibold text-foreground">{selectedSurvey.date} • {getSlotLabel(selectedSurvey.time_slot)}</span>
                  </div>
                </div>

                {/* Dispatch Controls */}
                <div className="space-y-3">
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Assign Engineer</h4>
                  
                  {selectedSurvey.status === "pending" && (
                    <div className="space-y-3">
                      
                      <div className="flex gap-1.5 p-1 bg-muted rounded-lg border border-border">
                        <button 
                          type="button"
                          onClick={() => setIsThirdParty(false)}
                          className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${!isThirdParty ? 'bg-card shadow-xs text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                          Network (Owned / Alliance / Freelancer)
                        </button>
                        <button 
                          type="button"
                          onClick={() => setIsThirdParty(true)}
                          className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${isThirdParty ? 'bg-card shadow-xs text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                          Ad-hoc External
                        </button>
                      </div>

                      {!isThirdParty ? (
                        <div className="space-y-2">
                          <select 
                            value={assigneeId}
                            onChange={e => setAssigneeId(e.target.value)}
                            className="w-full h-10 text-sm px-3 border border-border rounded-lg outline-none focus:ring-2 focus:ring-primary/20 font-medium bg-background text-foreground"
                          >
                            <option value="">Select Network Team Member...</option>
                            {availableInstallers.map(inst => (
                              <option key={inst.id} value={inst.id}>
                                {inst.name} {inst.team_label ? `[${inst.team_label}]` : ""} ({inst.phone})
                              </option>
                            ))}
                          </select>
                          <button 
                            type="button"
                            disabled={!assigneeId || isUpdating}
                            onClick={() => handleUpdate(selectedSurvey.id, "assigned", assigneeId)}
                            className="w-full bg-primary text-primary-foreground font-semibold py-2.5 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 text-sm"
                          >
                            Dispatch Selected Team
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <input 
                            type="text" 
                            placeholder="Freelancer Name" 
                            value={tpName}
                            onChange={e => setTpName(e.target.value)}
                            className="w-full h-10 text-sm px-3 border border-border rounded-lg outline-none focus:ring-2 focus:ring-primary/20 font-medium bg-background text-foreground"
                          />
                          <input 
                            type="text" 
                            placeholder="Freelancer Phone (10 digits)" 
                            value={tpPhone}
                            onChange={e => setTpPhone(e.target.value)}
                            className="w-full h-10 text-sm px-3 border border-border rounded-lg outline-none focus:ring-2 focus:ring-primary/20 font-medium bg-background text-foreground"
                          />
                          <button 
                            disabled={!tpName || !tpPhone || isUpdating}
                            onClick={() => handleUpdate(selectedSurvey.id, "assigned", undefined)}
                            className="w-full bg-amber-600 text-white font-semibold py-2.5 rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50 text-sm"
                          >
                            Assign to Freelancer
                          </button>
                        </div>
                      )}

                    </div>
                  )}

                  {selectedSurvey.status === "assigned" && (
                    <div className="flex gap-2">
                      <button 
                        disabled={isUpdating}
                        onClick={() => handleUpdate(selectedSurvey.id, "completed", selectedSurvey.assigned_installer_id)}
                        className="flex-1 bg-emerald-600 text-white font-semibold py-2.5 rounded-lg hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2 text-sm"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Mark Survey Completed
                      </button>
                      <button 
                        disabled={isUpdating}
                        onClick={() => handleUpdate(selectedSurvey.id, "pending", undefined)}
                        className="px-4 bg-secondary text-foreground font-semibold py-2.5 rounded-lg hover:bg-secondary/80 transition-colors text-sm border border-border"
                      >
                        Cancel Dispatch
                      </button>
                    </div>
                  )}

                  {selectedSurvey.status === "completed" && (
                    <div className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 font-semibold justify-center text-sm">
                      <CheckCircle2 className="w-4 h-4" /> Survey Completed Successfully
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
