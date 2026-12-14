"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { SiteSurveyRevisionModal } from "@/components/operations/SiteSurveyRevisionModal";
import { SiteVisitControlPanel } from "@/components/shared/SiteVisitControlPanel";
import { useTranslation } from "@/hooks/useTranslation";

export default function Lead360Page({ params }: { params: Promise<{ id: string }> }) {
  const { t } = useTranslation();
  const resolvedParams = use(params);
  const leadId = resolvedParams.id;
  const router = useRouter();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  
  // Action state
  const [isActionModalOpen, setActionModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<string>("");
  const [actionType, setActionType] = useState("MARK_CONTACTED");
  const [actionNote, setActionNote] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  // Site Survey & Quotation Revision state
  const [selectedQuoteForRevision, setSelectedQuoteForRevision] = useState<any | null>(null);

  useEffect(() => {
    fetchLead360();
  }, [leadId]);

  const fetchLead360 = async () => {
    try {
      const res = await fetch(`/api/crm/leads/${leadId}`);
      if (!res.ok) throw new Error(t("crm_err_load_360", "Failed to load Lead 360 data"));
      const json = await res.json();
      setData(json.data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;
    setActionLoading(true);
    
    try {
      const res = await fetch(`/api/crm/tasks/${selectedTask}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: actionType, note: actionNote })
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.message || t("crm_err_action", "Action failed"));
      }
      // Reload lead data
      await fetchLead360();
      setActionModalOpen(false);
      setActionNote("");
    } catch (err: any) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <div className="p-5 md:p-12 text-center animate-pulse">{t("crm_loading_360", "Loading Lead 360...")}</div>;
  if (error) return <div className="p-4 md:p-8 text-red-600 bg-red-50 rounded-lg">{error}</div>;
  if (!data) return <div className="p-4 md:p-8">{t("crm_lead_not_found", "Lead not found")}</div>;

  const { lead, tasks, quotes, invoices, jobs } = data;

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-wrap items-center gap-4">
        <Link href="/sales" className="text-gray-500 hover:text-gray-900">&larr; {t("crm_back_queue", "Back to Queue")}</Link>
        <h2 className="text-2xl font-bold">{t("crm_lead_details", "Lead Details")}</h2>
        <span className="bg-gray-200 text-gray-800 text-xs px-2 py-1 rounded-md font-mono">{leadId}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Col: Customer Context & Jobs */}
        <div className="space-y-6 lg:col-span-1">
          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 border-b pb-2">{t("crm_wiz_snapshot", "Wizard Snapshot")}</h3>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-gray-500 font-medium">{t("crm_timeline", "Timeline")}</dt>
                <dd className="font-semibold text-gray-900">{lead?.timeline || 'N/A'}</dd>
              </div>
              <div>
                <dt className="text-gray-500 font-medium">{t("crm_mounting", "Mounting")}</dt>
                <dd>{lead?.wizard_data?.mounting_height || 'N/A'}</dd>
              </div>
              <div>
                <dt className="text-gray-500 font-medium">{t("crm_contacted_mob", "Contacted Mobile")}</dt>
                <dd>{lead?.mobile || t("crm_hidden_sec", "Hidden (Secure)")}</dd>
              </div>
            </dl>
          </div>

          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 border-b pb-2">{t("crm_active_tasks", "Active Tasks")}</h3>
            {tasks?.length === 0 ? <p className="text-sm text-gray-500">{t("crm_no_tasks", "No active tasks.")}</p> : (
              <ul className="space-y-3">
                {tasks?.map((tk: any) => (
                  <li key={tk.id} className="p-3 bg-gray-50 rounded-md border text-sm">
                    <div className="flex justify-between items-start mb-2">
                      <span className="font-semibold text-blue-700">{tk.status}</span>
                      <span className="text-xs bg-gray-200 px-1 rounded">{tk.priority}</span>
                    </div>
                    <p className="text-gray-600 mb-3 text-xs">{t("crm_due_lbl", "Due:")} {new Date(tk.due_at).toLocaleString()}</p>
                    <button 
                      onClick={() => { setSelectedTask(tk.id); setActionModalOpen(true); }}
                      className="w-full bg-blue-600 text-white py-1.5 rounded-md text-xs font-semibold hover:bg-blue-700"
                    >
                      {t("crm_log_action_btn", "Log Manual Action")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <SiteVisitControlPanel
            leadId={leadId}
            lead={lead}
            quoteTotalPayable={Number(quotes?.[0]?.total_payable || lead?.total_payable || 0)}
            isAdmin={false}
            onUpdated={fetchLead360}
            onReviseFromSurvey={() => quotes?.[0] && setSelectedQuoteForRevision(quotes[0])}
          />
        </div>

        {/* Right Col: Financials & Jobs */}
        <div className="space-y-6 lg:col-span-2">
          
          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 border-b pb-2">{t("crm_quotes_inv", "Quotations & Invoices")}</h3>
            <div className="space-y-4">
              {quotes?.map((q: any) => (
                <div key={q.id} className="p-4 border rounded-lg hover:shadow-sm">
                  <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-medium text-gray-900">{t("crm_quote_lbl", "Quote")} {q.id}</h4>
                        <span className="bg-blue-100 text-blue-800 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase">
                          v{q.version || 1}
                        </span>
                        {q.is_revision && (
                          <span className="bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.5 rounded font-medium">
                            {t("crm_rev_lbl", "Revision {num}", { num: "" }).trim()}
                          </span>
                        )}
                      </div>
                      {q.revision_notes && (
                        <p className="text-xs text-gray-500 italic mt-0.5">{q.revision_notes}</p>
                      )}
                    </div>
                    <span className="font-bold text-green-700 text-base">₹{q.total_payable?.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="text-sm text-gray-600 space-y-1 mb-3">
                    <p>{t("crm_status_lbl", "Status:")} <span className="font-semibold uppercase text-xs">{q.status || 'draft'}</span></p>
                    <p>{t("crm_items_lbl", "Line Items:")} {q.items?.length || q.configuration_snapshot?.length || 0}</p>
                  </div>
                  <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                    <Link 
                      href={`/quote/${leadId}/review/${q.id}`} 
                      className="text-xs text-blue-600 hover:underline font-semibold"
                    >
                      {t("crm_view_quote", "View Quotation")} &rarr;
                    </Link>
                    <button
                      type="button"
                      onClick={() => setSelectedQuoteForRevision(q)}
                      className="px-3 py-1.5 bg-indigo-600 text-white rounded-md text-xs font-semibold hover:bg-indigo-700 transition-all shadow-sm"
                    >
                      {t("crm_survey_rev_btn", "Site Survey & Revise Quote")}
                    </button>
                  </div>
                </div>
              ))}
              {quotes?.length === 0 && <p className="text-sm text-gray-500">{t("crm_no_quotes", "No quotes generated yet.")}</p>}
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 border-b pb-2">{t("crm_ops_jobs", "Operations / Jobs")}</h3>
            <div className="space-y-4">
              {jobs?.map((j: any) => (
                <div key={j.id} className="flex flex-wrap justify-between items-center gap-2 p-4 border rounded-lg bg-gray-50">
                  <div>
                    <p className="font-medium">{t("crm_job_lbl", "Job")} {j.id}</p>
                    <p className="text-xs text-gray-500 mt-1">{t("crm_installer_lbl", "Installer:")} {j.installer_id || t("crm_unassigned", "Unassigned")}</p>
                  </div>
                  <span className="bg-purple-100 text-purple-800 text-xs px-2 py-1 rounded font-semibold uppercase">
                    {j.status}
                  </span>
                </div>
              ))}
              {jobs?.length === 0 && <p className="text-sm text-gray-500">{t("crm_no_jobs", "No jobs dispatched yet.")}</p>}
            </div>
          </div>

        </div>
      </div>

      {/* Action Modal */}
      {isActionModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-md w-full p-6">
            <h3 className="text-xl font-bold mb-4">{t("crm_modal_title", "Log Sales Action")}</h3>
            <form onSubmit={handleActionSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">{t("crm_act_type", "Action Type")}</label>
                <select 
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value)}
                  className="w-full border rounded-md p-2"
                >
                  <option value="MARK_CONTACTED">{t("crm_act_contacted", "Mark Contacted (Successful)")}</option>
                  <option value="RESCHEDULE">{t("crm_act_reschedule", "Reschedule (Call Later)")}</option>
                  <option value="CLOSE">{t("crm_act_lost", "Close (Lost / Unresponsive)")}</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-1">{t("crm_notes_lbl", "Interaction Notes")}</label>
                <textarea 
                  required
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  className="w-full border rounded-md p-2 h-24"
                  placeholder={t("crm_notes_ph", "e.g. Spoke to customer, they want...")}
                ></textarea>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button 
                  type="button" 
                  onClick={() => setActionModalOpen(false)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-md font-medium"
                >
                  {t("del_cancel", "Cancel")}
                </button>
                <button 
                  type="submit" 
                  disabled={actionLoading}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md font-medium hover:bg-blue-700 disabled:opacity-50"
                >
                  {actionLoading ? t("crm_saving", "Saving...") : t("crm_save_action", "Save Action")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedQuoteForRevision && (
        <SiteSurveyRevisionModal
          isOpen={!!selectedQuoteForRevision}
          onClose={() => setSelectedQuoteForRevision(null)}
          leadId={leadId}
          parentQuoteId={selectedQuoteForRevision.id}
          currentVersion={selectedQuoteForRevision.version || 1}
          initialFlags={{
            ...(selectedQuoteForRevision.site_surcharge_flags || lead?.site_surcharge_flags || {}),
            ...(lead?.site_survey_report?.ladder_required ? { requiresLadderFee: true } : {}),
            ...(lead?.site_survey_report?.surface_type === "marble" ? { requiresMarbleSurcharge: true } : {}),
            ...(lead?.site_survey_report?.surface_type === "metal" ? { requiresMetalSurcharge: true } : {}),
            ...(lead?.site_survey_report?.surface_type === "furnished" ? { requiresFurnishedSurcharge: true } : {}),
            ...(lead?.site_survey_report?.surface_type === "heavy_drilling" ? { requiresHeavyDrillingSurcharge: true } : {}),
          }}
          selection={{
            ...(selectedQuoteForRevision.selection || {}),
            ...(lead?.site_survey_report?.actual_cable_meters
              ? { total_cable_length_meters: lead.site_survey_report.actual_cable_meters }
              : {}),
            ...(lead?.site_survey_report?.recommended_camera_count
              ? { camera_count: lead.site_survey_report.recommended_camera_count }
              : {}),
          }}
          onSuccess={() => {
            fetchLead360();
            setSelectedQuoteForRevision(null);
          }}
        />
      )}
    </div>
  );
}
