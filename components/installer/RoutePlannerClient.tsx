"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { 
  Calendar as CalendarIcon, 
  MapPin, 
  Navigation, 
  Phone, 
  MessageSquare, 
  ChevronUp, 
  ChevronDown, 
  Clock, 
  CheckCircle2, 
  Plus, 
  Trash2, 
  ExternalLink,
  Layers,
  ListOrdered,
  ArrowRight,
  Sparkles,
  Locate,
  Car,
  CheckCircle,
  AlertCircle,
  X
} from "lucide-react";
import HybridMap from "@/components/maps/HybridMap";
import { toast } from "sonner";
import { useTranslation } from "@/hooks/useTranslation";
import { getTodayIST } from "@/lib/date-utils";

import { 
  optimizeRouteWithTimeWindows, 
  buildGoogleMapsMultiStopUrl, 
  LatLng 
} from "@/lib/routing/optimizer";

interface RouteStop {
  id: string;
  customer_name?: string;
  mobile_number?: string;
  property_type?: string;
  status?: string;
  scheduled_date?: string;
  time_slot?: "morning" | "afternoon" | "evening" | string;
  route_order?: number;
  address?: {
    street?: string;
    area?: string;
    city?: string;
    pincode?: string;
    coordinates?: { lat: number; lng: number };
    map_url?: string;
  };
  billing_details?: {
    customer_name?: string;
    phone?: string;
    address_line1?: string;
    city?: string;
    pincode?: string;
    coordinates?: { lat: number; lng: number };
  };
  coordinates?: { lat: number; lng: number } | null;
  map_url?: string | null;
}

const TIME_SLOT_LABELS: Record<string, { labelKey: string; defaultLabel: string; time: string; color: string; icon: string }> = {
  morning: { labelKey: "del_slot_morning", defaultLabel: "Morning Slot", time: "09:30 AM – 01:00 PM", color: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20", icon: "🌅" },
  afternoon: { labelKey: "del_slot_afternoon", defaultLabel: "Afternoon Slot", time: "01:30 PM – 05:00 PM", color: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20", icon: "☀️" },
  evening: { labelKey: "del_slot_evening", defaultLabel: "Evening Slot", time: "05:30 PM – 08:00 PM", color: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20", icon: "🌆" },
};

const mapContainerStyle = {
  width: "100%",
  height: "100%",
  borderRadius: "1rem",
};

// Haversine distance calculation in kilometers
function getHaversineDistanceKm(
  p1: { lat: number; lng: number },
  p2: { lat: number; lng: number }
): number {
  const R = 6371;
  const dLat = ((p2.lat - p1.lat) * Math.PI) / 180;
  const dLng = ((p2.lng - p1.lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((p1.lat * Math.PI) / 180) *
      Math.cos((p2.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function RoutePlannerClient() {
  const { t } = useTranslation();
  const todayStr = useMemo(() => getTodayIST(), []);

  const getStopStatusLabel = useCallback((status?: string) => {
    if (status === "completed" || status === "WON") return t("inst_status_completed", "Completed");
    if (status === "site_visit") return t("inst_status_on_site", "On Site / Visit");
    if (status === "en_route") return t("inst_status_en_route", "En Route");
    if (status === "new") return t("inst_st_new", "New");
    if (status === "contacted") return t("inst_st_contacted", "Contacted");
    if (status === "unreachable") return t("inst_st_unreachable", "Unreachable");
    if (status === "busy") return t("inst_st_busy", "Busy");
    if (status === "technical_error") return t("inst_st_tech_err", "Technical Error");
    if (status === "negotiation") return t("inst_st_negotiation", "Negotiation");
    if (status === "requote") return t("inst_st_requote", "Re-Quote");
    if (status === "won") return t("inst_st_won", "Won");
    if (status === "lost") return t("inst_st_lost", "Lost");
    return status ? status.replace(/_/g, " ") : t("inst_status_scheduled", "Scheduled");
  }, [t]);

  const getPropertyLabel = (propType?: string) => {
    if (!propType) return t("prop_residential", "Residential");
    const lower = propType.toLowerCase();
    if (lower === "home" || lower === "residential" || lower === "villa") return t("est_prop_home_short", "Home");
    if (lower === "shop" || lower === "retail") return t("est_prop_shop_short", "Shop");
    if (lower === "office" || lower === "factory" || lower === "commercial") return t("est_prop_office_short", "Office");
    return propType.replace(/_/g, " ");
  };
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [scheduledStops, setScheduledStops] = useState<RouteStop[]>([]);
  const [pendingPool, setPendingPool] = useState<RouteStop[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"timeline" | "map">("timeline");
  const [selectedMarker, setSelectedMarker] = useState<RouteStop | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [technicianLocation, setTechnicianLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingUser, setLocatingUser] = useState(false);

  // Fetch route and pending jobs
  const fetchRoute = useCallback(async (date: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/installer/route?date=${date}`);
      const data = await res.json();
      
      if (data.success) {
        setScheduledStops(data.scheduledStops || []);
        setPendingPool(data.pendingPool || []);
      } else {
        toast.error(data.error || t("inst_route_load_err", "Unable to load route planner"));
      }

    } catch {
      toast.error(t("inst_route_conn_err", "Connection error loading route"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchRoute(selectedDate);
  }, [selectedDate, fetchRoute]);

  // Request Technician's Live GPS
  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      toast.error(t("del_geo_unsupported", "Geolocation not supported by browser"));
      return;
    }
    setLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setTechnicianLocation(coords);
        setLocatingUser(false);
        toast.success(t("inst_gps_synced_toast", "Live GPS Location captured as your route starting point!"));
      },
      (err) => {
        setLocatingUser(false);
        toast.error(t("del_gps_err", "GPS error: {msg}", { msg: err.message }));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Move a stop up or down in sequence
  const handleMoveStop = async (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= scheduledStops.length) return;

    const newStops = [...scheduledStops];
    const [moved] = newStops.splice(index, 1);
    newStops.splice(targetIndex, 0, moved);

    const updated = newStops.map((stop, idx) => ({
      ...stop,
      route_order: idx + 1,
    }));

    setScheduledStops(updated);

    try {
      setIsSaving(true);
      const res = await fetch("/api/installer/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reorder",
          reorderedStops: updated.map((s) => ({
            id: s.id,
            route_order: s.route_order,
            time_slot: s.time_slot,
          })),
        }),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(t("del_reorder_err", "Failed to save reordering"));
        fetchRoute(selectedDate);
      }
    } catch {
      toast.error(t("del_net_err", "Network error"));
      fetchRoute(selectedDate);
    } finally {
      setIsSaving(false);
    }
  };

  // Change a stop's time slot
  const handleSlotChange = async (stopId: string, newSlot: string) => {
    const updated = scheduledStops.map((s) => (s.id === stopId ? { ...s, time_slot: newSlot } : s));
    setScheduledStops(updated);

    try {
      await fetch("/api/installer/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "schedule",
          leadId: stopId,
          scheduledDate: selectedDate,
          timeSlot: newSlot,
          routeOrder: updated.find((s) => s.id === stopId)?.route_order || 1,
        }),
      });
      toast.success(t("del_slot_updated", "Time slot updated"));
    } catch {
      toast.error(t("del_slot_upd_err", "Failed to update slot"));
    }
  };

  // Update lead status (e.g. site_visit, en_route, completed)
  const handleUpdateStatus = async (stopId: string, newStatus: string) => {
    setScheduledStops((prev) =>
      prev.map((s) => (s.id === stopId ? { ...s, status: newStatus } : s))
    );

    try {
      const res = await fetch("/api/installer/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_status",
          leadId: stopId,
          status: newStatus,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(t("inst_job_upd_toast", "Job updated to {status}", { status: getStopStatusLabel(newStatus) }));
      } else {
        toast.error(data.error || t("inst_upd_status_err", "Failed to update status"));
        fetchRoute(selectedDate);
      }
    } catch {
      toast.error(t("del_net_err", "Network error"));
      fetchRoute(selectedDate);
    }
  };

  // Time-Window-Aware Hybrid Route Auto-Optimizer
  const handleAutoOptimize = async () => {
    if (scheduledStops.length < 2) {
      toast.info(t("del_opt_min2", "Need at least 2 stops to auto-optimize"));
      return;
    }

    setIsOptimizing(true);
    try {
      const { optimizedStops, totalDistanceKm, estimatedDriveMinutes } = optimizeRouteWithTimeWindows(
        scheduledStops,
        technicianLocation
      );

      setScheduledStops(optimizedStops);

      const res = await fetch("/api/installer/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reorder",
          reorderedStops: optimizedStops.map((s) => ({
            id: s.id,
            route_order: s.route_order,
            time_slot: s.time_slot,
          })),
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(
          t("del_route_opt_ok", "⚡ Route optimized! ~{km} km ({mins} mins drive) scheduled by time windows.", {
            km: String(totalDistanceKm),
            mins: String(estimatedDriveMinutes),
          })
        );
      } else {
        toast.error(t("del_opt_save_err", "Failed to save optimized sequence"));
        fetchRoute(selectedDate);
      }
    } catch {
      toast.error(t("inst_err_calc_route", "Error calculating optimized route"));
    } finally {
      setIsOptimizing(false);
    }
  };

  // Move a stop from pending pool into today's route
  const handleAddToRoute = async (lead: RouteStop, slot: string = "morning") => {
    const newOrder = scheduledStops.length + 1;
    const newStop: RouteStop = {
      ...lead,
      scheduled_date: selectedDate,
      time_slot: slot,
      route_order: newOrder,
    };

    setPendingPool(pendingPool.filter((p) => p.id !== lead.id));
    setScheduledStops([...scheduledStops, newStop]);

    try {
      const res = await fetch("/api/installer/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "schedule",
          leadId: lead.id,
          scheduledDate: selectedDate,
          timeSlot: slot,
          routeOrder: newOrder,
        }),
      });
      const data = await res.json();
      if (data.success) {
        const slotMeta = TIME_SLOT_LABELS[slot];
        const slotLabel = slotMeta ? t(slotMeta.labelKey, slotMeta.defaultLabel) : slot;
        toast.success(t("del_added_slot", "Delivery added to {slot}", { slot: slotLabel }));
      } else {
        toast.error(t("del_add_stop_err", "Failed to add stop"));
        fetchRoute(selectedDate);
      }
    } catch {
      toast.error(t("del_net_err", "Network error"));
      fetchRoute(selectedDate);
    }
  };

  // Unschedule a stop back to pool
  const handleUnschedule = async (stopId: string) => {
    const stopToRemove = scheduledStops.find((s) => s.id === stopId);
    if (!stopToRemove) return;

    setScheduledStops(scheduledStops.filter((s) => s.id !== stopId));
    setPendingPool([stopToRemove, ...pendingPool]);

    try {
      const res = await fetch("/api/installer/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "unschedule",
          leadId: stopId,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.info(t("del_moved_pending", "Moved back to pending pool"));
      }
    } catch {
      toast.error(t("del_net_err", "Network error"));
      fetchRoute(selectedDate);
    }
  };

  // Multi-Stop Google Maps Directions Link (originating at technician's GPS if available)
  // Multi-Stop Google Maps Directions Link (originating at technician's GPS if available)
  const fullGoogleMapsRouteUrl = useMemo(() => {
    return buildGoogleMapsMultiStopUrl(scheduledStops, technicianLocation);
  }, [scheduledStops, technicianLocation]);

  // Center coordinates for map view


  const defaultCenter = useMemo(() => {
    if (technicianLocation) return technicianLocation;
    const firstWithCoords = scheduledStops.find((s) => s.coordinates?.lat && s.coordinates?.lng);
    if (firstWithCoords?.coordinates) {
      return firstWithCoords.coordinates;
    }
    return { lat: 26.9124, lng: 75.7873 }; // Jaipur fallback center
  }, [scheduledStops, technicianLocation]);

  // Estimated Total Travel Distance
  const estimatedDistanceKm = useMemo(() => {
    let dist = 0;
    const coordsStops = scheduledStops.filter((s) => s.coordinates?.lat && s.coordinates?.lng);
    if (coordsStops.length === 0) return "0.0";

    if (technicianLocation && coordsStops.length > 0) {
      dist += getHaversineDistanceKm(technicianLocation, coordsStops[0].coordinates!);
    }
    for (let i = 0; i < coordsStops.length - 1; i++) {
      dist += getHaversineDistanceKm(coordsStops[i].coordinates!, coordsStops[i + 1].coordinates!);
    }
    return dist.toFixed(1);
  }, [scheduledStops, technicianLocation]);

  // Completed Count
  const completedCount = useMemo(() => {
    return scheduledStops.filter((s) => s.status === "completed" || s.status === "WON").length;
  }, [scheduledStops]);

  return (
    <div className="space-y-5">
      {/* ── HEADER & DATE SELECTOR ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-zinc-900 p-4 sm:p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
              <Navigation className="w-5 h-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-zinc-900 dark:text-zinc-100 tracking-tight">
              {t("inst_route_title", "Daily Route Plan")}
            </h1>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {t("inst_route_desc", "Organize customer site visits into time slots and navigate with Google Maps.")}
          </p>
        </div>

        {/* Date Selector Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSelectedDate(todayStr)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-normal h-auto ${
              selectedDate === todayStr
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200"
            }`}
          >
            {t("del_today", "Today")}
          </button>
          <button
            onClick={() => {
              const tmr = new Date(Date.now() + 86400000).toISOString().split("T")[0];
              setSelectedDate(tmr);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-normal h-auto ${
              selectedDate !== todayStr && selectedDate === new Date(Date.now() + 86400000).toISOString().split("T")[0]
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200"
            }`}
          >
            {t("del_tomorrow", "Tomorrow")}
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* ── SUMMARY STATS STRIP ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3 sm:p-4 rounded-xl">
          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider leading-snug">{t("inst_kpi_sched_stops", "Scheduled Stops")}</p>
          <p className="text-xl font-black text-zinc-900 dark:text-zinc-100 mt-0.5">{scheduledStops.length}</p>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3 sm:p-4 rounded-xl">
          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider leading-snug">{t("inst_kpi_visits", "Completed Visits")}</p>
          <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
            {completedCount} <span className="text-xs font-semibold text-zinc-400">/ {scheduledStops.length}</span>
          </p>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3 sm:p-4 rounded-xl">
          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider leading-snug">{t("inst_kpi_dist", "Est. Travel Dist.")}</p>
          <p className="text-xl font-black text-blue-600 dark:text-blue-400 mt-0.5">
            ~{estimatedDistanceKm} <span className="text-xs font-normal">km</span>
          </p>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3 sm:p-4 rounded-xl">
          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider leading-snug">{t("inst_kpi_pending_leads", "Pending Leads")}</p>
          <p className="text-xl font-black text-amber-600 dark:text-amber-400 mt-0.5">{pendingPool.length}</p>
        </div>
      </div>

      {/* ── ACTION BAR (Navigation CTA + Auto-Optimize + Live Location + View Switcher) ── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Full Route Navigation Button */}
          {fullGoogleMapsRouteUrl ? (
            <a
              href={fullGoogleMapsRouteUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-sm transition-all whitespace-normal h-auto text-center"
            >
              <Navigation className="w-4 h-4 shrink-0" />
              <span>{t("inst_start_route_btn", "Start Daily Route ({count} Stops)", { count: String(scheduledStops.length) })}</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" />
            </a>
          ) : (
            <div className="text-xs text-zinc-400 italic flex items-center gap-1.5 p-2">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{t("inst_add_stops_hint", "Add stops with pin locations to unlock Multi-Stop Maps")}</span>
            </div>
          )}

          {/* Auto-Optimize Sequence Button */}
          {scheduledStops.length >= 2 && (
            <button
              onClick={handleAutoOptimize}
              disabled={isOptimizing}
              className="inline-flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all disabled:opacity-50 whitespace-normal h-auto text-center"
              title={t("inst_tt_auto_opt", "Automatically reorder stops for shortest driving loop")}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{isOptimizing ? t("del_optimizing", "Optimizing...") : t("inst_opt_seq_btn", "⚡ Auto-Optimize Sequence")}</span>
            </button>
          )}

          {/* Technician GPS Button */}
          <button
            onClick={handleLocateMe}
            disabled={locatingUser}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl font-bold text-xs border transition-all whitespace-normal h-auto text-center ${
              technicianLocation
                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-200"
            }`}
            title={t("inst_tt_pin_gps", "Pin your current live GPS position as Route Start")}
          >
            <Locate className={`w-3.5 h-3.5 shrink-0 ${locatingUser ? "animate-spin" : ""}`} />
            <span>{technicianLocation ? t("del_loc_synced", "📍 Location Synced") : t("del_locate_me", "Locate Me")}</span>
          </button>
        </div>

        {/* View Toggle */}
        <div className="flex flex-wrap items-center bg-zinc-200 dark:bg-zinc-800/80 p-1 rounded-xl self-end sm:self-auto">
          <button
            onClick={() => setActiveTab("timeline")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-normal h-auto ${
              activeTab === "timeline"
                ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs"
                : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900"
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5 shrink-0" />
            <span>{t("del_tab_timeline", "Timeline")}</span>
          </button>
          <button
            onClick={() => setActiveTab("map")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-normal h-auto ${
              activeTab === "map"
                ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs"
                : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900"
            }`}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>{t("del_tab_map", "Map View")}</span>
          </button>
        </div>
      </div>

      {/* ── MAIN CONTENT: TIMELINE OR MAP ── */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center text-zinc-400 space-y-3">
          <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold">{t("inst_loading_itinerary", "Loading daily itinerary...")}</p>
        </div>
      ) : activeTab === "map" ? (
        /* MAP VIEW */
        <div className="h-[520px] w-full rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 shadow-sm relative">
          <HybridMap
  center={defaultCenter}
  zoom={12}
  markers={[
    ...(technicianLocation ? [{
      id: "tech-loc",
      lat: technicianLocation.lat,
      lng: technicianLocation.lng,
      iconUrl: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="#0284C7" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle></svg>')
    }] : []),
    ...scheduledStops.filter(s => s.coordinates?.lat && s.coordinates?.lng).map((stop, idx) => ({
      id: stop.id,
      lat: stop.coordinates!.lat,
      lng: stop.coordinates!.lng,
      onClick: () => setSelectedMarker(stop),
      iconUrl: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="${stop.status === 'completed' || stop.status === 'WON' ? '#10b981' : '#f59e0b'}" stroke="white" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><text x="12" y="14" font-family="Arial" font-size="10" font-weight="bold" text-anchor="middle" fill="white">${idx + 1}</text></svg>`)
    }))
  ]}
  polylines={[{
    id: "route-line",
    path: [
      ...(technicianLocation ? [technicianLocation] : []),
      ...scheduledStops.filter(s => s.coordinates?.lat && s.coordinates?.lng).map(s => s.coordinates!)
    ],
    color: "#3b82f6",
    weight: 4,
    opacity: 0.8
  }]}
/>
{selectedMarker && (
  <div className="absolute top-4 left-4 bg-white/95 backdrop-blur shadow-xl rounded-xl p-4 border border-zinc-200 z-10 min-w-[240px] max-w-[90%]">
    <button onClick={() => setSelectedMarker(null)} className="absolute top-3 right-3 text-zinc-400 hover:text-zinc-700">
      <X className="w-4 h-4" />
    </button>
    <div className="font-bold text-sm mb-1 pr-6">{selectedMarker.customer_name || t("del_cust_fallback", "Customer")}</div>
    <div className="text-xs text-zinc-600 mb-2 leading-snug">{selectedMarker.address?.street || t("inst_addr_short", "Address")}</div>
    <div className="text-[10px] text-zinc-500 font-mono">
      {t("inst_stop_hash_status", "Stop #{num} • {status}", {
        num: String(scheduledStops.findIndex(s => s.id === selectedMarker.id) + 1),
        status: getStopStatusLabel(selectedMarker.status),
      })}
    </div>
  </div>
)}
        </div>
      ) : (
        /* TIMELINE VIEW */
        <div className="space-y-4">
          {scheduledStops.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 p-8 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 text-center space-y-2">
              <p className="text-sm font-bold text-zinc-700 dark:text-zinc-300">{t("inst_no_stops_title", "No stops scheduled for {day}", { day: selectedDate })}</p>
              <p className="text-xs text-zinc-400">
                {t("inst_no_stops_desc", "Add leads from your Pending Queue below into Morning, Afternoon, or Evening slots.")}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {scheduledStops.map((stop, index) => {
                const slotInfo = TIME_SLOT_LABELS[stop.time_slot || "morning"] || TIME_SLOT_LABELS.morning;
                const slotLabel = t(slotInfo.labelKey, slotInfo.defaultLabel);
                const custName = stop.customer_name || stop.billing_details?.customer_name || t("ps_valued_customer", "Valued Customer");
                const phone = stop.mobile_number || stop.billing_details?.phone || "";
                const addressStr =
                  stop.address?.street ||
                  stop.billing_details?.address_line1 ||
                  `${stop.address?.area || ""}, ${stop.address?.city || "Jaipur"}`;
                const pincode = stop.address?.pincode || stop.billing_details?.pincode;
                const isCompleted = stop.status === "completed" || stop.status === "WON";
                const isSiteVisit = stop.status === "site_visit";
                const isEnRoute = stop.status === "en_route";

                return (
                  <div
                    key={stop.id}
                    className={`bg-white dark:bg-zinc-900 border rounded-2xl p-4 sm:p-5 shadow-xs transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                      isCompleted
                        ? "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/20 dark:bg-emerald-950/10"
                        : "border-zinc-200 dark:border-zinc-800 hover:border-blue-500/50"
                    }`}
                  >
                    {/* Left: Stop Index & Core Details */}
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      {/* Sequence Badge */}
                      <div className={`w-10 h-10 rounded-2xl font-black text-sm flex items-center justify-center shrink-0 shadow-sm ${
                        isCompleted
                          ? "bg-emerald-600 text-white shadow-emerald-500/20"
                          : "bg-blue-600 text-white shadow-blue-500/20"
                      }`}>
                        {isCompleted ? <CheckCircle className="w-5 h-5" /> : `#${index + 1}`}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[9px] font-black px-2.5 py-0.5 rounded-full border uppercase tracking-wider ${slotInfo.color}`}
                          >
                            {slotInfo.icon} {slotLabel} ({slotInfo.time})
                          </span>
                          <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 uppercase">
                            {getPropertyLabel(stop.property_type)}
                          </span>

                          {/* Real-time Status Badge */}
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${
                            isCompleted ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300" :
                            isSiteVisit ? "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 animate-pulse" :
                            isEnRoute ? "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300" :
                            "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                          }`}>
                            {getStopStatusLabel(stop.status)}
                          </span>
                        </div>

                        <h3 className="font-extrabold text-sm sm:text-base text-zinc-900 dark:text-zinc-100 leading-snug break-words">
                          {custName}
                        </h3>

                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-snug flex items-start gap-1">
                          <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                          <span>
                            {addressStr} {pincode ? `(${pincode})` : ""}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Middle: On-Site Status Progression Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 self-start md:self-center">
                      {!isCompleted && !isSiteVisit && !isEnRoute && (
                        <button
                          onClick={() => handleUpdateStatus(stop.id, "en_route")}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 text-amber-700 dark:text-amber-400 text-xs font-bold transition-colors inline-flex items-center gap-1 border border-amber-200 dark:border-amber-800/40 whitespace-normal h-auto"
                          title={t("inst_tt_start_nav", "Mark as On The Way & notify customer")}
                        >
                          <Car className="w-3.5 h-3.5 shrink-0" />
                          <span>{t("inst_btn_en_route", "En Route")}</span>
                        </button>
                      )}

                      {isEnRoute && (
                        <button
                          onClick={() => handleUpdateStatus(stop.id, "site_visit")}
                          className="px-2.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 text-blue-700 dark:text-blue-400 text-xs font-bold transition-colors inline-flex items-center gap-1 border border-blue-200 dark:border-blue-800/40 whitespace-normal h-auto"
                          title={t("inst_tt_arrived", "Mark as Arrived at Site")}
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>{t("inst_btn_arrived", "Arrived")}</span>
                        </button>
                      )}

                      {isSiteVisit && (
                        <button
                          onClick={() => handleUpdateStatus(stop.id, "completed")}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-1 shadow-xs whitespace-normal h-auto"
                          title={t("inst_tt_complete_visit", "Mark Site Visit / Installation Complete")}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{t("inst_btn_complete_visit", "Complete Visit")}</span>
                        </button>
                      )}

                      {isCompleted && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 px-2 py-1">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{t("inst_btn_visit_done", "Visit Done")}</span>
                        </span>
                      )}
                    </div>

                    {/* Right: Slot Modifier & Quick Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-zinc-100 dark:border-zinc-800">
                      {/* Change Slot */}
                      <select
                        value={stop.time_slot || "morning"}
                        onChange={(e) => handleSlotChange(stop.id, e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 focus:outline-hidden"
                      >
                        <option value="morning">🌅 {t("del_slot_morning", "Morning Slot")} (09:30-01:00)</option>
                        <option value="afternoon">☀️ {t("del_slot_afternoon", "Afternoon Slot")} (01:30-05:00)</option>
                        <option value="evening">🌆 {t("del_slot_evening", "Evening Slot")} (05:30-08:00)</option>
                      </select>

                      {/* Direct Single Navigation */}
                      {stop.map_url || stop.coordinates ? (
                        <a
                          href={
                            stop.map_url ||
                            `https://maps.google.com/?q=${stop.coordinates?.lat},${stop.coordinates?.lng}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 rounded-xl bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 text-blue-600 dark:text-blue-400 transition-colors"
                          title={t("inst_tt_nav_stop", "Navigate to Stop")}
                        >
                          <Navigation className="w-4 h-4" />
                        </a>
                      ) : null}

                      {/* Call */}
                      {phone && (
                        <a
                          href={`tel:${phone}`}
                          className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 text-emerald-600 dark:text-emerald-400 transition-colors"
                          title={t("del_call_cust_title", "Call Customer")}
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                      )}

                      {/* WhatsApp */}
                      {phone && (
                        <a
                          href={`https://wa.me/91${phone.replace(/\D/g, "")}?text=${encodeURIComponent(
                            t("inst_wa_msg", "Hello {name}, I am your assigned TEAM CCTV technician. I am scheduled to arrive during your {slot} ({time}) today.", {
                              name: custName,
                              slot: slotLabel,
                              time: slotInfo.time,
                            })
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 transition-colors"
                          title={t("del_wa_cust_title", "WhatsApp Customer")}
                        >
                          <MessageSquare className="w-4 h-4" />
                        </a>
                      )}

                      {/* Reorder Buttons */}
                      <div className="flex items-center gap-1 border-l border-zinc-200 dark:border-zinc-700 pl-2 ml-1">
                        <button
                          onClick={() => handleMoveStop(index, "up")}
                          disabled={index === 0 || isSaving}
                          className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 transition-colors"
                          title={t("inst_tt_move_earlier", "Move Earlier in Route")}
                        >
                          <ChevronUp className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleMoveStop(index, "down")}
                          disabled={index === scheduledStops.length - 1 || isSaving}
                          className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 transition-colors"
                          title={t("inst_tt_move_later", "Move Later in Route")}
                        >
                          <ChevronDown className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Unschedule */}
                      <button
                        onClick={() => handleUnschedule(stop.id)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-zinc-400 hover:text-rose-600 transition-colors"
                        title={t("inst_tt_remove_stop", "Remove from Today's Route")}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── UNSCHEDULED / PENDING LEADS POOL ── */}
      <div className="bg-zinc-50 dark:bg-zinc-900/60 p-4 sm:p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-100">
              {t("inst_pending_queue_title", "Pending Queue ({count} Unscheduled Leads)", { count: String(pendingPool.length) })}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t("inst_pending_queue_desc", "Click Morning, Afternoon, or Evening to schedule a visit onto your {day} route.", { day: selectedDate })}
            </p>
          </div>
        </div>

        {pendingPool.length === 0 ? (
          <p className="text-xs text-zinc-400 italic">{t("inst_no_unsched", "No unscheduled leads in your queue.")}</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingPool.map((lead) => {
              const custName = lead.customer_name || lead.billing_details?.customer_name || t("inst_lead_fallback", "Lead");
              const addressStr =
                lead.address?.street ||
                lead.billing_details?.address_line1 ||
                `${lead.address?.area || ""}, ${lead.address?.city || "Jaipur"}`;

              return (
                <div
                  key={lead.id}
                  className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3.5 rounded-xl space-y-2 shadow-2xs hover:border-zinc-300 dark:hover:border-zinc-700 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 uppercase">
                        {getPropertyLabel(lead.property_type)}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400">#{lead.id.slice(0, 6)}</span>
                    </div>
                    <h4 className="font-bold text-xs text-zinc-900 dark:text-zinc-100 leading-snug break-words">{custName}</h4>
                    <p className="text-[11px] text-zinc-500 leading-snug">{addressStr}</p>
                  </div>

                  {/* Add to Date Quick Buttons */}
                  <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[10px] font-bold text-zinc-400">{t("inst_add_to_lbl", "Add to:")}</span>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        onClick={() => handleAddToRoute(lead, "morning")}
                        className="px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold transition-colors whitespace-normal h-auto"
                      >
                        {t("del_morn_short", "🌅 Morn")}
                      </button>
                      <button
                        onClick={() => handleAddToRoute(lead, "afternoon")}
                        className="px-2 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[10px] font-bold transition-colors whitespace-normal h-auto"
                      >
                        {t("del_aft_short", "☀️ Aft")}
                      </button>
                      <button
                        onClick={() => handleAddToRoute(lead, "evening")}
                        className="px-2 py-1 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-400 text-[10px] font-bold transition-colors whitespace-normal h-auto"
                      >
                        {t("del_eve_short", "🌆 Eve")}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}


