"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { extractErrorMessage } from "@/lib/utils";
import { Calendar as CalendarIcon, Clock, MapPin, User, Phone, CheckCircle2, Loader2, MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";

import { SmartAddressInput } from "@/components/shared/SmartAddressInput";
import { useTranslation } from "@/hooks/useTranslation";
import { getTodayIST, isPastDateIST, formatDateIST } from "@/lib/date-utils";
import { trackEvent } from "@/components/shared/TrackingProvider";
import { getWhatsAppUniversalUrl, SUPPORT_WHATSAPP_NUMBER } from "@/lib/whatsapp";

export function BookSurveyClient() {
  const { t, locale } = useTranslation();
  const dateLocale = locale === "en" ? "en-IN" : `${locale}-IN`;
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [visitPolicy, setVisitPolicy] = useState<any>(null);
  
  const [formData, setFormData] = useState({
    customer_name: "",
    customer_phone: "",
    address: "",
    pincode: "",
    quadrant: "",
    lat: undefined as number | undefined,
    lng: undefined as number | undefined,
    date: "",
    time_slot: "morning_10_1"
  });

  // Simple date generator for the next 7 available days (excluding Sundays)
  const getAvailableDates = () => {
    const dates = [];
    let d = new Date();
    d.setDate(d.getDate() + 1); // Start tomorrow
    
    while(dates.length < 5) {
      if (d.getDay() !== 0) { // 0 is Sunday
        dates.push(new Date(d));
      }
      d.setDate(d.getDate() + 1);
    }
    return dates;
  };

  const availableDates = getAvailableDates();

  useEffect(() => {
    const pin = String(formData.pincode || "").replace(/[^0-9]/g, "");
    if (pin.length !== 6) {
      setVisitPolicy(null);
      return;
    }
    let cancelled = false;
    fetch("/api/public/site-visit-policy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pincode: pin }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d?.success && d.policy) setVisitPolicy(d.policy);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [formData.pincode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.date || isPastDateIST(formData.date)) {
      toast.error(t("bs_err_date", "Please select a valid upcoming date for the visit."));
      return;
    }
    
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/public/book-survey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      
      if (data.success) {
        trackEvent("generate_lead", {
          property_type: "survey",
          pincode: formData.pincode,
          source: "book_survey",
        });
        trackEvent("book_visit", {
          pincode: formData.pincode,
          source: "book_survey",
        });
        setIsSuccess(true);
      } else {
        toast.error(extractErrorMessage(data, t("bs_err_fail", "Failed to book survey.")));
      }
    } catch (e) {
      toast.error(extractErrorMessage(e, t("bs_err_gen", "An error occurred. Please try again.")));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-8 animate-in fade-in zoom-in duration-500">
        <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-500 mb-6">
          <CheckCircle2 className="w-10 h-10" />
        </div>
        <h3 className="text-2xl font-black text-gray-900 mb-2">
          {visitPolicy?.requires_backend_review
            ? t("bs_ok_review_title", "Request Received — Availability Check Pending!")
            : t("bs_ok_title", "Visit Scheduled!")}
        </h3>
        <p className="text-gray-500 font-medium mb-8">
          {visitPolicy?.requires_backend_review
            ? t("bs_ok_review_desc", "Thank you, {name}. Your area is outside our direct free coverage zone — our backend team will check free site visit availability and update you via Phone/WhatsApp.", { name: formData.customer_name })
            : t("bs_ok_desc", "Thank you, {name}. Your site survey is confirmed. We just sent you a WhatsApp confirmation with the details.", { name: formData.customer_name })}
        </p>
        <button 
          onClick={() => router.push("/")}
          className="bg-zinc-900 text-white font-bold px-8 py-3 rounded-xl hover:bg-zinc-800 transition-colors"
        >
          {t("bs_ret_home", "Return to Home")}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h3 className="text-2xl font-black text-gray-900">{t("bs_title", "Schedule Visit")}</h3>
        <p className="text-sm font-medium text-gray-500 mt-1">{t("bs_sub", "Pick a time that works best for you.")}</p>
      </div>

      <div className="space-y-4">
        {/* Date Selection */}
        <div>
          <label className="text-xs font-bold text-gray-700 uppercase tracking-widest mb-2 flex items-center gap-1">
            <CalendarIcon className="w-3 h-3" /> {t("bs_sel_date", "Select Date")}
          </label>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {availableDates.map((date, idx) => {
              const dateStr = formatDateIST(date);
              const isSelected = formData.date === dateStr;
              return (
                <div 
                  key={idx}
                  onClick={() => setFormData({...formData, date: dateStr})}
                  className={`border-2 rounded-xl p-2 text-center cursor-pointer transition-all ${isSelected ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-blue-200'}`}
                >
                  <div className={`text-xs font-bold uppercase ${isSelected ? 'text-blue-600' : 'text-gray-400'}`}>
                    {date.toLocaleDateString(dateLocale, { weekday: 'short' })}
                  </div>
                  <div className={`text-lg font-black ${isSelected ? 'text-blue-900' : 'text-gray-900'}`}>
                    {date.getDate()}
                  </div>
                </div>
              );
            })}

            {/* Custom Date Picker */}
            <div className={`border-2 rounded-xl p-2 text-center relative flex flex-col justify-center items-center transition-all overflow-hidden ${
                (!availableDates.map(d=>formatDateIST(d)).includes(formData.date) && formData.date !== "") 
                ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-blue-200'
            }`}>
                <input 
                  type="date"
                  min={getTodayIST()}
                  value={(!availableDates.map(d=>formatDateIST(d)).includes(formData.date)) ? formData.date : ""}
                  onChange={(e) => setFormData({...formData, date: e.target.value})}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                  title={t("bs_sel_cust_date", "Select Custom Date")}
                />
                {(!availableDates.map(d=>formatDateIST(d)).includes(formData.date) && formData.date !== "") ? (
                    <>
                       <div className="text-[10px] font-bold uppercase text-blue-600">{t("bs_custom", "Custom")}</div>
                       <div className="text-sm font-black text-blue-900 leading-tight mt-0.5">
                         {new Date(formData.date).getDate()} {new Date(formData.date).toLocaleDateString(dateLocale, {month: 'short'})}
                       </div>
                    </>
                ) : (
                    <>
                       <div className="text-[10px] font-bold uppercase text-gray-400">{t("bs_custom", "Custom")}</div>
                       <CalendarIcon className="w-5 h-5 text-gray-400 mt-0.5" />
                    </>
                )}
            </div>
          </div>
        </div>

        {/* Time Selection */}
        <div>
          <label className="text-xs font-bold text-gray-700 uppercase tracking-widest mb-2 flex items-center gap-1">
            <Clock className="w-3 h-3" /> {t("bs_time_slot", "Time Slot")}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'morning_10_1', label: t("bs_s1", "10 AM - 1 PM") },
              { id: 'afternoon_2_5', label: t("bs_s2", "2 PM - 5 PM") },
              { id: 'evening_5_7', label: t("bs_s3", "5 PM - 7 PM") },
            ].map(slot => (
              <div 
                key={slot.id}
                onClick={() => setFormData({...formData, time_slot: slot.id})}
                className={`border-2 rounded-xl p-3 text-center cursor-pointer transition-all ${formData.time_slot === slot.id ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-gray-200 text-gray-600 hover:border-blue-200'}`}
              >
                <span className="text-xs font-bold">{slot.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-bold text-gray-700 flex items-center gap-1 mb-1">
            <User className="w-3 h-3" /> {t("prof_full_name", "Full Name")}
          </label>
          <input 
            required
            type="text" 
            value={formData.customer_name}
            onChange={e => setFormData({...formData, customer_name: e.target.value})}
            className="w-full text-sm p-3 border-2 border-gray-200 rounded-xl outline-none focus:border-blue-500 font-medium"
            placeholder={t("prof_name_ph", "e.g. Rahul Sharma")}
          />
        </div>
        <div>
          <label className="text-xs font-bold text-gray-700 flex items-center gap-1 mb-1">
            <Phone className="w-3 h-3" /> {t("pcm_mob", "Mobile Number")}
          </label>
          <input 
            required
            type="tel" 
            value={formData.customer_phone}
            onChange={e => setFormData({...formData, customer_phone: e.target.value})}
            className="w-full text-sm p-3 border-2 border-gray-200 rounded-xl outline-none focus:border-blue-500 font-medium"
            placeholder="9999999999"
          />
        </div>
      </div>

      <SmartAddressInput
        mode="survey"
        pincode={formData.pincode}
        onPincodeChange={(pin) => setFormData(prev => ({ ...prev, pincode: pin }))}
        selectedQuadrant={formData.quadrant}
        initialCoords={formData.lat && formData.lng ? { lat: formData.lat, lng: formData.lng } : undefined}
        onCoordinatesChange={(c) => setFormData(prev => ({ ...prev, lat: c.lat, lng: c.lng }))}
        onQuadrantChange={(quadrant, meta) => setFormData(prev => ({ 
          ...prev, 
          quadrant,
          lat: meta?.lat || prev.lat,
          lng: meta?.lng || prev.lng
        }))}
        streetAddress={formData.address}
        onStreetAddressChange={(addr) => setFormData(prev => ({ ...prev, address: addr }))}
        required
      />

      {visitPolicy ? (
        <div className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
          visitPolicy.requires_backend_review
            ? "bg-blue-50 border-blue-200 text-blue-900"
            : visitPolicy.eligible_free_survey
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-amber-50 border-amber-200 text-amber-900"
        }`}>
          <p className="font-semibold leading-relaxed">
            {locale === "en" ? visitPolicy.reason_en : visitPolicy.reason_hi}
          </p>
          {visitPolicy.telephonic_whatsapp_recommended && (
            <a
              href={getWhatsAppUniversalUrl(SUPPORT_WHATSAPP_NUMBER, `नमस्ते TEAM CCTV, मेरे एरिया (${formData.pincode}) के लिए मुझे साइट फोटो/वीडियो भेजकर CCTV सलाह चाहिए।`)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-[11px] hover:bg-emerald-700 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp पर साइट फोटो/वीडियो भेजें (फ्री सलाह)
            </a>
          )}
        </div>
      ) : (
        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 font-medium">
          💡 फ्री साइट सर्वे कवरेज एरिया में ₹15,000+ सेटअप पर उपलब्ध है। ₹15,000 से कम सेटअप पर फोन/WhatsApp से फ्री फोटो-वीडियो सलाह या ₹500 पेड साइट विज़िट विकल्प मिलता है।
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full bg-blue-600 text-white font-bold py-4 rounded-xl hover:bg-blue-700 transition-all shadow-md hover:shadow-lg disabled:opacity-50 flex items-center justify-center gap-2 whitespace-normal text-center leading-snug"
      >
        {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : t("bs_confirm", "Confirm Site Survey")}
      </button>
    </form>
  );
}
