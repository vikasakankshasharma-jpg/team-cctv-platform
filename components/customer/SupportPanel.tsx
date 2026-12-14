"use client";

import { useState } from "react";
import { ShieldCheck, ShieldAlert, Wrench, FileText, CheckCircle2, ChevronRight, Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { extractErrorMessage } from "@/lib/utils";
import { useTranslation } from "@/hooks/useTranslation";
import { getWhatsAppUniversalUrl, SUPPORT_WHATSAPP_NUMBER } from "@/lib/whatsapp";

export function SupportPanel({ customerInfo, warranties, activeTickets }: { customerInfo: any, warranties: any[], activeTickets: any[] }) {
  const { t, locale } = useTranslation();
  const dateLocale = locale === "en" ? "en-IN" : `${locale}-IN`;
  const [isRaising, setIsRaising] = useState(false);
  const [selectedWarranty, setSelectedWarranty] = useState<any>(warranties[0] || null);
  const [issueCategory, setIssueCategory] = useState("camera_offline");
  const [issueDesc, setIssueDesc] = useState("");

  const handleSubmit = async () => {
    if (!issueDesc || issueDesc.length < 10) {
      toast.error(t("sup_err_desc", "Please provide a detailed description (at least 10 characters)"));
      return;
    }

    setIsRaising(true);
    try {
      const res = await fetch("/api/customer/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          warranty_id: selectedWarranty?.id,
          quote_id: selectedWarranty?.quote_id || "direct_support",
          lead_id: selectedWarranty?.lead_id || customerInfo.id,
          customer_name: customerInfo.name,
          customer_phone: customerInfo.phone,
          issue_category: issueCategory,
          issue_description: issueDesc,
        })
      });

      const data = await res.json();
      if (data.success) {
        toast.success(t("sup_ticket_created", "Ticket Created! ID: {id}", { id: data.ticketNumber }));
        setIssueDesc("");
        // In a real app, you'd trigger a router refresh or local state update here
      } else {
        toast.error(extractErrorMessage(data, t("sup_err_create", "Failed to create support ticket")));
      }
    } catch (e) {
      toast.error(extractErrorMessage(e, t("sup_err_gen", "An error occurred")));
    } finally {
      setIsRaising(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center text-blue-600 shrink-0">
          <Wrench className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-2xl font-black text-gray-900">{t("sup_title", "Support & AMC")}</h2>
          <p className="text-sm font-medium text-gray-500">{t("sup_sub", "Manage your warranties and request repairs")}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Left Side: Warranties */}
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-gray-900">{t("sup_my_sys", "My Active Systems")}</h3>
          {warranties.length === 0 ? (
            <div className="bg-gray-50 border-2 border-dashed border-gray-200 rounded-2xl p-8 text-center">
              <ShieldAlert className="w-8 h-8 text-gray-400 mx-auto mb-2" />
              <p className="text-sm font-bold text-gray-500">{t("sup_no_war", "No active warranties found.")}</p>
            </div>
          ) : (
            warranties.map(w => {
              const isExpired = new Date(w.expires_at) < new Date();
              const amcUsed = w.amc_visits_used || 0;
              const amcTotal = w.total_amc_visits_allowed || 2;
              const amcLeft = amcTotal - amcUsed;

              return (
                <div 
                  key={w.id} 
                  onClick={() => setSelectedWarranty(w)}
                  className={`border-2 rounded-2xl p-5 cursor-pointer transition-all ${selectedWarranty?.id === w.id ? 'border-blue-500 bg-blue-50/50' : 'border-gray-100 hover:border-gray-200 bg-white'}`}
                >
                  <div className="flex justify-between items-start gap-2 mb-4">
                    <div>
                      <h4 className="font-bold text-gray-900 flex items-center gap-2">
                        {isExpired ? <ShieldAlert className="w-4 h-4 text-red-500 shrink-0"/> : <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0"/>}
                        <span>{t("sup_cover_q", "System Cover (Quote #{id})", { id: w.quote_id.slice(-6) })}</span>
                      </h4>
                      <p className="text-xs text-gray-500 mt-1">{t("sup_expires", "Expires:")} {new Date(w.expires_at).toLocaleDateString(dateLocale)}</p>
                    </div>
                    {isExpired ? (
                       <span className="bg-red-100 text-red-700 text-[10px] font-bold px-2 py-1 rounded uppercase tracking-wider shrink-0">{t("sup_expired", "Expired")}</span>
                    ) : (
                       <span className="bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-1 rounded uppercase tracking-wider shrink-0">{t("sup_active", "Active")}</span>
                    )}
                  </div>

                  {/* AMC Progress Bar */}
                  <div className="space-y-2 pt-4 border-t border-gray-200/60">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-gray-600">{t("sup_free_visits", "Free AMC Visits")}</span>
                      <span className={amcLeft > 0 ? "text-emerald-600" : "text-amber-600"}>{amcLeft} {t("sup_remaining", "Remaining")}</span>
                    </div>
                    <div className="flex gap-1 h-2">
                      {Array.from({ length: amcTotal }).map((_, i) => (
                        <div key={i} className={`flex-1 rounded-full ${i < amcUsed ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                      ))}
                    </div>
                    <p className="text-[10px] text-gray-500 font-medium">
                      {amcLeft === 0 ? t("sup_hw_labor_ch", "Hardware covered. Visit labor is chargeable.") : t("sup_hw_labor_ok", "Hardware and labor are fully covered.")}
                    </p>
                  </div>
                </div>
              );
            })
          )}

          {/* Active Tickets Mini-View */}
          {activeTickets.length > 0 && (
             <div className="pt-6">
                <h3 className="text-sm font-bold text-gray-900 mb-3">{t("sup_recent", "Recent Requests")}</h3>
                <div className="space-y-2">
                  {activeTickets.map(tkt => (
                     <div key={tkt.id} className="bg-white border border-gray-100 p-3 rounded-xl flex justify-between items-center gap-2">
                        <div className="min-w-0">
                           <div className="text-xs font-bold text-gray-900">{tkt.ticket_number}</div>
                           <div className="text-[10px] text-gray-500 truncate max-w-[200px]">{tkt.issue_description}</div>
                        </div>
                        <span className="text-[10px] font-bold uppercase bg-blue-100 text-blue-700 px-2 py-1 rounded shrink-0">
                           {tkt.status}
                        </span>
                     </div>
                  ))}
                </div>
             </div>
          )}
        </div>

        {/* Right Side: Raise Ticket Form */}
        <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm h-fit sticky top-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">{t("sup_req_svc", "Request Service")}</h3>
          
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-700">{t("sup_issue_cat", "Issue Category")}</label>
              <select 
                value={issueCategory} 
                onChange={e => setIssueCategory(e.target.value)}
                className="w-full text-sm p-3 border-2 border-gray-100 rounded-xl outline-none focus:border-blue-500 bg-gray-50 font-medium"
              >
                <option value="camera_offline">{t("sup_cat_off", "Camera Offline / No Signal")}</option>
                <option value="dvr_beeping">{t("sup_cat_beep", "DVR/NVR Beeping continuously")}</option>
                <option value="app_not_working">{t("sup_cat_app", "Mobile App not working")}</option>
                <option value="wiring_issue">{t("sup_cat_wire", "Wiring damaged / cut")}</option>
                <option value="other">{t("sup_cat_other", "Other issue")}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-700">{t("sup_desc_lbl", "Description of Issue")}</label>
              <textarea 
                value={issueDesc}
                onChange={e => setIssueDesc(e.target.value)}
                placeholder={t("sup_desc_ph", "Please describe exactly what's wrong...")}
                className="w-full text-sm p-3 border-2 border-gray-100 rounded-xl outline-none focus:border-blue-500 bg-gray-50 font-medium h-32 resize-none"
              />
            </div>

            {selectedWarranty && (
               <div className="p-4 rounded-xl bg-blue-50 border border-blue-100 text-xs space-y-2">
                 <strong className="text-blue-900 block">{t("sup_bill_est", "Billing Estimate:")}</strong>
                 {new Date(selectedWarranty.expires_at) < new Date() 
                   ? <span className="text-amber-700 block">{t("sup_est_out_500", "आपका सिस्टम वारंटी से बाहर है। पेड सर्विस साइट विज़िट कॉल चार्ज ₹500 लागू होगा (₹15,000+ नए सेटअप/अपग्रेड पर फ्री, या छोटे काम के लिए पहले WhatsApp पर फोटो/वीडियो भेजकर फ्री सलाह लें)।")}</span>
                   : (selectedWarranty.total_amc_visits_allowed - selectedWarranty.amc_visits_used) > 0
                     ? <span className="text-emerald-700 block">{t("sup_est_free", "You have a free AMC visit remaining. No visit charges will apply.")}</span>
                     : <span className="text-amber-700 block">{t("sup_est_paid_500", "आपका हार्डवेयर कवर है, लेकिन फ्री विज़िट खत्म हो चुकी हैं। पेड सर्विस साइट विज़िट कॉल चार्ज ₹500 लागू होगा (₹15,000+ नए सेटअप पर फ्री)।")}</span>
                 }
                 <a
                   href={getWhatsAppUniversalUrl(SUPPORT_WHATSAPP_NUMBER, `नमस्ते TEAM CCTV, मुझे मेरे CCTV सिस्टम के लिए सर्विस/सपोर्ट सलाह चाहिए।\nसमस्या: ${issueCategory}\nविवरण: ${issueDesc || "साइट फोटो/वीडियो भेज रहा हूँ"}`)}
                   target="_blank"
                   rel="noopener noreferrer"
                   className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 underline"
                 >
                   <MessageCircle className="w-3.5 h-3.5" />
                   {t("sup_wa_media", "पहले WhatsApp पर साइट फोटो/वीडियो भेजकर फ्री सलाह लें")}
                 </a>
               </div>
            )}
            {!selectedWarranty && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-2">
                <strong className="text-amber-900 block">{t("sup_paid_call_title", "पेड सर्विस साइट विज़िट नीति:")}</strong>
                <span className="text-amber-800 block">
                  {t("sup_paid_call_desc", "पेड सर्विस साइट विज़िट कॉल चार्ज ₹500 लागू होता है (₹15,000+ सेटअप/अपग्रेड पर फ्री)। छोटे रिपेयर या जांच के लिए आप WhatsApp पर फोटो/वीडियो भेजकर फोन पर फ्री गाइडेंस भी ले सकते हैं।")}
                </span>
                <a
                  href={getWhatsAppUniversalUrl(SUPPORT_WHATSAPP_NUMBER, `नमस्ते TEAM CCTV, मुझे CCTV सर्विस/रिपेयर के लिए फोटो-वीडियो शेयर करना है।`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 underline"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  {t("sup_wa_media", "WhatsApp पर साइट फोटो/वीडियो भेजें")}
                </a>
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={isRaising}
              className="w-full mt-4 bg-zinc-900 text-white font-bold py-3.5 rounded-xl shadow-md hover:bg-zinc-800 transition-all disabled:opacity-50 flex items-center justify-center gap-2 group whitespace-normal text-center leading-snug"
            >
              {isRaising ? <Loader2 className="w-5 h-5 animate-spin" /> : (
                <>
                  {t("sup_submit", "Submit Request")}
                  <ChevronRight className="w-4 h-4 shrink-0 group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
