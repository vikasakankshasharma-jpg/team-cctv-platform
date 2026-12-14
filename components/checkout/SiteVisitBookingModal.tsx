"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Calendar, 
  Clock, 
  MapPin, 
  User, 
  Phone, 
  ShieldCheck, 
  CheckCircle2, 
  X, 
  ArrowRight,
  MessageCircle,
  FileCheck2,
  Sparkles,
  Camera
} from "lucide-react";
import { toast } from "sonner";
import dynamic from "next/dynamic";
import { extractErrorMessage } from "@/lib/utils";
import { useTranslation } from "@/hooks/useTranslation";
import { getTodayIST, getTomorrowIST, isPastDateIST, isPastSlotIST } from "@/lib/date-utils";
import { trackEvent } from "@/components/shared/TrackingProvider";
import { getWhatsAppUniversalUrl, SUPPORT_WHATSAPP_NUMBER } from "@/lib/whatsapp";

const HybridMap = dynamic(() => import("@/components/maps/HybridMap"), { ssr: false });

interface SiteVisitBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  leadId: string;
  quoteId?: string;
  quoteAmount?: number;
  customerName?: string;
  customerMobile?: string;
  initialAddress?: string;
  onBookingSuccess?: () => void;
}

export function SiteVisitBookingModal({
  isOpen,
  onClose,
  leadId,
  quoteId,
  quoteAmount,
  customerName = "",
  customerMobile = "",
  initialAddress = "",
  onBookingSuccess,
}: SiteVisitBookingModalProps) {
  const { t, locale } = useTranslation();

  const timeSlots = [
    { id: "slot-morning", value: "10:00 AM - 01:00 PM", label: t("svb_slot_morn", "Morning (10:00 AM - 01:00 PM)"), icon: "🌅" },
    { id: "slot-afternoon", value: "01:00 PM - 05:00 PM", label: t("svb_slot_aft", "Afternoon (01:00 PM - 05:00 PM)"), icon: "🌇" },
    { id: "slot-evening", value: "05:00 PM - 08:00 PM", label: t("svb_slot_eve", "Evening (05:00 PM - 08:00 PM)"), icon: "🌆" },
  ];

  const getTomorrowDate = () => getTomorrowIST();

  const getDayAfterDate = () => {
    try {
      const d = new Date();
      d.setDate(d.getDate() + 2);
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
    } catch {
      const d = new Date();
      d.setDate(d.getDate() + 2);
      return d.toISOString().split("T")[0];
    }
  };

  const [selectedDate, setSelectedDate] = useState(getTomorrowDate());
  const [selectedSlot, setSelectedSlot] = useState("10:00 AM - 01:00 PM");
  const [name, setName] = useState(customerName);
  const [phone, setPhone] = useState(customerMobile);
  const [pincode, setPincode] = useState("");
  const [area, setArea] = useState("");
  const [areaList, setAreaList] = useState<string[]>([]);
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const [bookingId, setBookingId] = useState<string | null>(null);

  // Map States
  const [showMap, setShowMap] = useState(false);
  const [mapCenter, setMapCenter] = useState({ lat: 26.9124, lng: 75.7873 }); // Default Jaipur
  const [markerPos, setMarkerPos] = useState({ lat: 26.9124, lng: 75.7873 });
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [visitPolicy, setVisitPolicy] = useState<any>(null);

  const handleGeocode = async (lat: number, lng: number) => {
    setMarkerPos({ lat, lng });
    setIsGeocoding(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=${encodeURIComponent(locale || "en")}`);
      const data = await res.json();
      if (data && data.display_name) {
        // Strip out the pincode from nominatim if we already have it, or just use their full string
        setAddress(data.display_name);
      }
    } catch (error) {
      console.error("Geocoding failed", error);
      toast.error(t("svb_err_map", "Failed to get address from map"));
    } finally {
      setIsGeocoding(false);
    }
  };

  const handlePincodeChange = async (val: string) => {
    const code = val.replace(/[^0-9]/g, "").slice(0, 6);
    setPincode(code);
    if (code.length === 6) {
      try {
        setIsGeocoding(true);
        const [pinRes, polRes] = await Promise.all([
          fetch(`/api/pincode/${code}`),
          fetch("/api/public/site-visit-policy", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pincode: code, quoteAmount: quoteAmount ?? null }),
          }),
        ]);
        const data = await pinRes.json();
        const polData = await polRes.json().catch(() => null);
        if (polData?.success && polData.policy) {
          setVisitPolicy(polData.policy);
        }
        if (data && data.areas) {
           setAreaList(data.areas);
           if (data.areas.length > 0) setArea(data.areas[0]);
        }
        if (data.lat && data.lng) {
           setMapCenter({ lat: data.lat, lng: data.lng });
           setMarkerPos({ lat: data.lat, lng: data.lng });
           setShowMap(true); // Automatically show map to precisely drop pin
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsGeocoding(false);
      }
    } else {
      setAreaList([]);
      setArea("");
      setVisitPolicy(null);
    }
  };

  const openMap = () => {
    setShowMap(!showMap);
    if (!showMap && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          setMapCenter({ lat: latitude, lng: longitude });
          setMarkerPos({ lat: latitude, lng: longitude });
          handleGeocode(latitude, longitude);
        },
        (error) => console.log("Geolocation error", error)
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error(t("svb_err_name", "Please enter your name"));
      return;
    }
    if (!phone.trim() || phone.length < 10) {
      toast.error(t("svb_err_mob", "Please enter a valid 10-digit mobile number"));
      return;
    }
    if (!pincode.trim() || pincode.length < 6) {
      toast.error(t("svb_err_pin", "Please enter a valid 6-digit Pincode"));
      return;
    }
    if (!area) {
      toast.error(t("svb_err_area", "Please select your Area/Locality"));
      return;
    }
    if (!address.trim()) {
      toast.error(t("svb_err_addr", "Please enter your house/street address"));
      return;
    }
    if (!selectedDate || isPastDateIST(selectedDate)) {
      toast.error(t("svb_err_past_date", "Site visit date cannot be in the past. Please select today or a future date."));
      return;
    }
    if (isPastSlotIST(selectedDate, selectedSlot)) {
      toast.error("The selected time slot for today has already passed. Please choose an upcoming time slot or tomorrow.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: leadId,
          quote_id: quoteId,
          customer_name: name.trim(),
          customer_mobile: phone.trim(),
          address: {
            full_address: address.trim(),
            pincode: pincode.trim(),
            area: area
          },
          preferred_date: selectedDate,
          time_slot: selectedSlot,
          special_notes: notes.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setBookingId(data.data?.id || `VISIT-${new Date().getFullYear()}`);
        setBookingConfirmed(true);
        if (leadId === "HOMEPAGE_DIRECT") {
          trackEvent("generate_lead", {
            property_type: "survey",
            pincode: pincode.trim(),
            source: "homepage_survey_modal",
          });
        }
        trackEvent("book_visit", {
          lead_id: leadId,
          pincode: pincode.trim(),
        });
        toast.success(t("svb_ok", "Free Site Survey booked successfully!"));
        if (onBookingSuccess) onBookingSuccess();
      } else {
        toast.error(extractErrorMessage(data, t("svb_err_fail", "Failed to book site survey. Please try again.")));
      }
    } catch (err: any) {
      console.error("Booking error:", err);
      toast.error(extractErrorMessage(err, t("svb_err_gen", "An error occurred while booking your survey.")));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const whatsappMessage = `Hi TEAM CCTV, I have booked a Free Physical Site Survey for my premises.\n\nLead ID: ${leadId}\nDate: ${selectedDate}\nTime Slot: ${selectedSlot}\nAddress: ${address}, ${area} - ${pincode}`;
  const whatsappUrl = getWhatsAppUniversalUrl(SUPPORT_WHATSAPP_NUMBER, whatsappMessage);

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col"
        >
          {/* Header */}
          <div className="px-6 py-5 bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-400/30 flex items-center justify-center">
                <Camera className="w-5 h-5 text-purple-300" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold">{t("svb_title", "Book Site Survey")}</h3>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                    visitPolicy?.requires_backend_review
                      ? "bg-amber-500/20 text-amber-200 border-amber-400/30"
                      : visitPolicy && !visitPolicy.eligible_free_survey
                        ? "bg-amber-500/20 text-amber-200 border-amber-400/30"
                        : "bg-emerald-500/20 text-emerald-300 border-emerald-400/30"
                  }`}>
                    {visitPolicy?.requires_backend_review
                      ? t("svb_review_badge", "Backend Availability Check")
                      : visitPolicy && !visitPolicy.eligible_free_survey
                        ? `₹${visitPolicy.visit_charge ?? 500} Paid Visit / Free WhatsApp`
                        : t("svb_free_badge_15k", "Free (₹15,000+ Setup)")}
                  </span>
                </div>
                <p className="text-xs text-purple-200/80 mt-0.5">
                  {t("svb_subtitle", "Our certified engineer visits your location to inspect camera angles & wiring paths")}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-full text-purple-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {bookingConfirmed ? (
            /* Confirmation Screen */
            <div className="p-6 sm:p-8 space-y-6 text-center text-slate-800 overflow-y-auto">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-md">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div>
                <h4 className="text-xl font-extrabold text-slate-900">{t("svb_conf_title", "Site Survey Appointment Confirmed!")}</h4>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  {t("svb_conf_desc", "Our installation engineer has been assigned and will arrive at your premises as scheduled.")}
                </p>
              </div>

              {/* Appointment Card */}
              <div className="bg-slate-50 rounded-2xl p-4 sm:p-5 border border-slate-200 text-left space-y-3">
                <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">{t("svb_booking_id", "Booking ID")}</span>
                  <span className="font-mono font-bold text-slate-900">{bookingId}</span>
                </div>
                <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">{t("svb_sched_date", "Scheduled Date")}</span>
                  <span className="font-bold text-purple-700">{selectedDate}</span>
                </div>
                <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">{t("svb_time_slot", "Time Slot")}</span>
                  <span className="font-bold text-slate-900">{timeSlots.find((s) => s.value === selectedSlot)?.label || selectedSlot}</span>
                </div>
                <div className="flex justify-between items-start text-xs">
                  <span className="text-slate-500 font-medium shrink-0">{t("svb_site_addr", "Site Address")}</span>
                  <span className="text-right text-slate-900 font-medium pl-4">{address}, {area} - {pincode}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3 pt-2">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 transition-all whitespace-normal text-center leading-snug"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  {t("svb_wa_tech", "Connect with Technician on WhatsApp")}
                </a>

                <button
                  onClick={onClose}
                  className="w-full py-3 px-4 rounded-2xl border border-slate-300 text-slate-700 font-semibold text-xs sm:text-sm hover:bg-slate-100 transition-colors whitespace-normal text-center leading-snug"
                >
                  {t("svb_done_back", "Done / Return to Quotation")}
                </button>
              </div>
            </div>
          ) : (
            /* Booking Form */
            <form onSubmit={handleSubmit} className="flex-1 min-h-0 p-5 sm:p-6 overflow-y-auto space-y-4 text-slate-800">
              
              {/* Trust Value Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 bg-purple-50/80 rounded-2xl border border-purple-100 text-center">
                <div className="text-[11px] font-bold text-purple-900">
                  {t("svb_b1_t", "✨ Zero Charges")}
                  <p className="text-[10px] text-purple-600 font-normal">{t("svb_b1_s", "100% Free Visit")}</p>
                </div>
                <div className="text-[11px] font-bold text-purple-900 sm:border-x border-y sm:border-y-0 py-1.5 sm:py-0 border-purple-200">
                  {t("svb_b2_t", "📐 Angle Testing")}
                  <p className="text-[10px] text-purple-600 font-normal">{t("svb_b2_s", "Check blindspots")}</p>
                </div>
                <div className="text-[11px] font-bold text-purple-900">
                  {t("svb_b3_t", "🔒 No Advance")}
                  <p className="text-[10px] text-purple-600 font-normal">{t("svb_b3_s", "Pay after approval")}</p>
                </div>
              </div>

              {/* Date Selection */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-2">
                  {t("svb_sel_date", "Select Preferred Date")} <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(getTomorrowDate())}
                    className={`p-2.5 rounded-xl border text-xs font-semibold transition-all text-center ${
                      selectedDate === getTomorrowDate()
                        ? "border-purple-600 bg-purple-50 text-purple-900 shadow-sm"
                        : "border-slate-200 hover:border-slate-300 text-slate-600 bg-white"
                    }`}
                  >
                    <span className="block text-[10px] text-slate-400 font-normal">{t("svb_tmrw", "Tomorrow")}</span>
                    {new Date(getTomorrowDate()).toLocaleDateString(locale === "en" ? "en-IN" : `${locale}-IN`, { month: "short", day: "numeric" })}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedDate(getDayAfterDate())}
                    className={`p-2.5 rounded-xl border text-xs font-semibold transition-all text-center ${
                      selectedDate === getDayAfterDate()
                        ? "border-purple-600 bg-purple-50 text-purple-900 shadow-sm"
                        : "border-slate-200 hover:border-slate-300 text-slate-600 bg-white"
                    }`}
                  >
                    <span className="block text-[10px] text-slate-400 font-normal">{t("svb_day_after", "Day After")}</span>
                    {new Date(getDayAfterDate()).toLocaleDateString(locale === "en" ? "en-IN" : `${locale}-IN`, { month: "short", day: "numeric" })}
                  </button>

                  <div className="relative">
                    <input
                      type="date"
                      min={getTodayIST()}
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="w-full h-full px-2 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 text-center"
                    />
                  </div>
                </div>
              </div>

              {/* Time Slot Selection */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-2">
                  {t("svb_sel_slot", "Select Preferred Time Slot")} <span className="text-rose-500">*</span>
                </label>
                <div className="space-y-2">
                  {timeSlots.map((slot) => {
                    const isSelected = selectedSlot === slot.value;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setSelectedSlot(slot.value)}
                        className={`w-full p-2.5 rounded-xl border flex items-center justify-between transition-all text-left text-xs ${
                          isSelected
                            ? "border-purple-600 bg-purple-50/60 text-purple-950 font-bold shadow-sm"
                            : "border-slate-200 hover:border-slate-300 text-slate-600 bg-white"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-base">{slot.icon}</span>
                          <span>{slot.label}</span>
                        </div>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Contact & Location Details */}
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 mb-1 block">
                      {t("svb_contact_name", "Contact Name")} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t("svb_name_ph", "Your Name")}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 mb-1 block">
                      {t("pcm_mob", "Mobile Number")} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, "").slice(0, 10))}
                      placeholder="9876543210"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 mb-1 block">
                      {t("addr_pin_lbl", "Pincode")} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={pincode}
                      onChange={(e) => handlePincodeChange(e.target.value)}
                      placeholder="e.g. 302012"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 mb-1 block">
                      {t("svb_area_lbl", "Area / Locality")} <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      disabled={areaList.length === 0}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white disabled:bg-slate-50 disabled:text-slate-400"
                    >
                      <option value="">{t("svb_sel_area", "Select Area")}</option>
                      {areaList.map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      {t("svb_addr_lbl", "Site Visit / Installation Address")} <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={openMap}
                      className="text-[10px] font-bold text-purple-600 hover:text-purple-800 flex items-center gap-1 bg-purple-50 px-2 py-1 rounded-md transition-colors"
                    >
                      <MapPin className="w-3 h-3 shrink-0" />
                      {showMap ? t("svb_hide_map", "Hide Map") : t("svb_drop_pin", "Drop Pin on Map")}
                    </button>
                  </div>
                  
                  {showMap && (
                    <div className="w-full h-[200px] mb-2 rounded-xl overflow-hidden border border-purple-200 relative">
                      <HybridMap 
                        center={mapCenter}
                        zoom={16}
                        markers={[
                          { 
                            id: "customer_location", 
                            lat: markerPos.lat, 
                            lng: markerPos.lng, 
                            draggable: true,
                            onDragEnd: handleGeocode 
                          }
                        ]}
                        onClick={handleGeocode}
                      />
                      {isGeocoding && (
                        <div className="absolute top-2 right-2 bg-white/90 backdrop-blur-sm px-3 py-1.5 rounded-lg text-[10px] font-bold text-purple-700 shadow-sm flex items-center gap-2 z-[1000]">
                          <div className="w-3 h-3 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
                          {t("svb_fetching", "Fetching Address...")}
                        </div>
                      )}
                      <div className="absolute bottom-2 left-2 right-2 pointer-events-none z-[1000]">
                        <div className="bg-white/90 backdrop-blur-sm px-3 py-2 rounded-lg text-[10px] font-bold text-slate-700 shadow-sm text-center">
                          {t("svb_drag_tip", "Tap on the map or drag the pin to set your location")}
                        </div>
                      </div>
                    </div>
                  )}

                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder={t("svb_addr_ph", "House/Shop No, Street, Landmark")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 mb-1 block">
                    {t("svb_notes_lbl", "Special Site Notes (Optional)")}
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t("svb_notes_ph", "e.g. 2-floor house, tall ladder needed, wiring in conduit")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white"
                  />
                </div>

                {visitPolicy ? (
                  <div className={`p-3 rounded-2xl border text-xs space-y-2 ${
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
                        href={getWhatsAppUniversalUrl(SUPPORT_WHATSAPP_NUMBER, `नमस्ते TEAM CCTV, मेरे एरिया (${pincode}) के लिए मुझे साइट फोटो/वीडियो भेजकर CCTV सलाह चाहिए।`)}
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
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row items-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="w-full sm:w-1/3 py-3 px-4 rounded-2xl border border-slate-300 text-slate-700 font-semibold text-xs hover:bg-slate-100 transition-colors whitespace-normal text-center leading-snug"
                >
                  {t("cancel", "Cancel")}
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-2/3 py-3 px-6 rounded-2xl bg-gradient-to-r from-purple-700 via-indigo-700 to-slate-900 hover:from-purple-600 hover:to-slate-800 text-white font-bold text-xs sm:text-sm shadow-lg shadow-purple-900/30 flex items-center justify-center gap-2 transition-all transform active:scale-[0.98] disabled:opacity-50 whitespace-normal text-center leading-snug"
                >
                  {isSubmitting ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>{t("svb_confirm_btn", "Confirm Free Site Survey")}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
