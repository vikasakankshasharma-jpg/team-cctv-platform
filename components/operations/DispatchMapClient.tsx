"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  MapPin,
  Truck,
  Wrench,
  Clock,
  RefreshCw,
  ClipboardList,
  Lock,
  Navigation,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "@/hooks/useTranslation";
import { buildGoogleNavUrl } from "@/lib/geo/types";
import { loadDistrictBoundaries, type CityBoundaryShape } from "@/lib/geo/boundary-client";
import type { UnifiedMapMarker, UnifiedMapPolyline } from "@/components/maps/UnifiedMap";

const UnifiedMap = dynamic(() => import("@/components/maps/UnifiedMap"), { ssr: false });

interface DispatchMarker {
  id: string;
  type: "service" | "survey" | "delivery";
  status: string;
  title: string;
  pincode?: string;
  hub_name?: string;
  agent_id: string;
  time_slot: string;
  route_order?: number;
  payment_locked?: boolean;
  balance_due?: number;
  mobile_number?: string;
  coordinates: { lat: number; lng: number };
}

interface LiveAgentDot {
  id: string;
  name: string;
  role: string;
  status: string;
  lat: number;
  lng: number;
  updated_at: string | null;
}

const DEFAULT_CENTER = { lat: 26.9124, lng: 75.7873 };

function markerColor(m: DispatchMarker): string {
  if (m.status === "completed" || m.status === "DELIVERED") return "#0F7B4D";
  if (m.payment_locked) return "#B91C1C";
  if (m.type === "delivery") return "#0F7B4D";
  if (m.type === "survey") return "#B45309";
  return "#0057D9";
}

function markerBadge(m: DispatchMarker): string {
  if (m.type === "delivery") return "D";
  if (m.type === "survey") return "S";
  return m.route_order && m.route_order < 999 ? String(m.route_order) : "I";
}

/**
 * Operations God-View Dispatch & Routing Console (v2 — Quiet Hardware Precision).
 * - Replaces `@react-google-maps/api` with `<UnifiedMap />` (₹0 ToS-safe open tiles).
 * - Displays Installations, Surveys, Zero-Cash Deliveries, live agent dots, and dotted red City Limit.
 */
export function DispatchMapClient() {
  const { t } = useTranslation();
  const [markers, setMarkers] = useState<DispatchMarker[]>([]);
  const [agents, setAgents] = useState<LiveAgentDot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<"all" | "service" | "survey" | "delivery">("all");
  const [cityBoundary, setCityBoundary] = useState<CityBoundaryShape | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const markerRes = await fetch(`/api/operations/dispatch-map`);
      const markerData = await markerRes.json();
      if (markerData.success) {
        setMarkers(markerData.markers || []);
        setAgents(markerData.agents || []);
      }
    } catch {
      toast.error(t("ops_map_fetch_err", "Failed to fetch map data"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchData();
    loadDistrictBoundaries({ city: "Jaipur", state: "Rajasthan", pincodes: [] })
      .then((res) => setCityBoundary(res.cityBoundary))
      .catch(() => {});
    const interval = setInterval(fetchData, 60000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const counts = useMemo(() => {
    const installs = markers.filter((m) => m.type === "service").length;
    const surveys = markers.filter((m) => m.type === "survey").length;
    const deliveries = markers.filter((m) => m.type === "delivery").length;
    const locked = markers.filter((m) => m.payment_locked).length;
    return { total: markers.length, installs, surveys, deliveries, locked };
  }, [markers]);

  const filteredMarkers = useMemo(() => {
    if (filterType === "all") return markers;
    return markers.filter((m) => m.type === filterType);
  }, [markers, filterType]);

  const selectedMarker = useMemo(
    () => filteredMarkers.find((m) => `${m.type}-${m.id}` === selectedId) || null,
    [filteredMarkers, selectedId]
  );

  const mapMarkers: UnifiedMapMarker[] = useMemo(() => {
    const jobPins: UnifiedMapMarker[] = filteredMarkers.map((m) => ({
      id: `${m.type}-${m.id}`,
      lat: m.coordinates.lat,
      lng: m.coordinates.lng,
      color: markerColor(m),
      badgeText: markerBadge(m),
      label: `${m.title}${m.pincode ? ` (${m.pincode})` : ""}`,
      title: m.title,
      subtitle: `${m.type.toUpperCase()} · ${m.time_slot}${m.payment_locked ? " · Payment Lock" : ""}`,
      onClick: () => setSelectedId(`${m.type}-${m.id}`),
    }));

    const agentPins: UnifiedMapMarker[] = agents.map((a) => ({
      id: `agent-${a.id}`,
      lat: a.lat,
      lng: a.lng,
      color: "#0F172A",
      badgeText: "T",
      label: `${a.name} (Live)`,
      title: a.name,
      subtitle: `${a.role} · ${a.status}`,
    }));

    return [...jobPins, ...agentPins];
  }, [filteredMarkers, agents]);

  // Draw route line connecting stops per assigned agent (ordered by route_order)
  const routePolylines: UnifiedMapPolyline[] = useMemo(() => {
    const byAgent = new Map<string, DispatchMarker[]>();
    filteredMarkers.forEach((m) => {
      if (!m.agent_id || m.agent_id === "Unassigned") return;
      const arr = byAgent.get(m.agent_id) || [];
      arr.push(m);
      byAgent.set(m.agent_id, arr);
    });
    const lines: UnifiedMapPolyline[] = [];
    byAgent.forEach((stops, agentId) => {
      if (stops.length < 2) return;
      const sorted = stops.slice().sort((a, b) => (a.route_order || 999) - (b.route_order || 999));
      lines.push({
        id: `route-${agentId}`,
        path: sorted.map((s) => s.coordinates),
        color: "#0057D9",
        weight: 2.5,
        opacity: 0.65,
        dashArray: "5, 6",
      });
    });
    return lines;
  }, [filteredMarkers]);

  const mapCenter = selectedMarker ? selectedMarker.coordinates : DEFAULT_CENTER;

  return (
    <div className="space-y-3">
      {/* Header + Single-Line KPI Bar (wraps cleanly into sub-bar below 1440px) */}
      <div className="bg-white dark:bg-[#121721] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="p-2 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-[#0057D9] shrink-0">
              <MapPin className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight truncate">
                {t("ops_live_dispatch_map", "Live Dispatch Console")}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t("ops_map_subtitle", "Unified installs, surveys, zero-cash deliveries & live field agents.")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              {counts.total} Today
            </span>
            <span className="whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-[#0057D9] border border-blue-100">
              {counts.installs} Installs
            </span>
            <span className="whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-[#B45309] border border-amber-100">
              {counts.surveys} Surveys
            </span>
            <span className="whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#0F7B4D] border border-emerald-100">
              {counts.deliveries} Deliveries
            </span>
            {counts.locked > 0 && (
              <span className="whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-50 text-[#B91C1C] border border-red-100 inline-flex items-center gap-1">
                <Lock className="w-3 h-3" /> {counts.locked} Payment Lock
              </span>
            )}
            <button
              type="button"
              onClick={fetchData}
              className="whitespace-nowrap shrink-0 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Refresh dispatch queue"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Sub-bar filter tabs (prevents crowding below 1440px) */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {([
            { id: "all", label: t("ops_filter_all", "All Active"), icon: ClipboardList },
            { id: "service", label: t("ops_filter_services", "Installs"), icon: Wrench },
            { id: "survey", label: t("ops_filter_surveys", "Surveys"), icon: UserCheck },
            { id: "delivery", label: t("ops_filter_deliveries", "Deliveries"), icon: Truck },
          ] as const).map((tab) => {
            const Icon = tab.icon;
            const active = filterType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`whitespace-nowrap shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? "bg-[#0057D9] text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {tab.label}
              </button>
            );
          })}
          {agents.length > 0 && (
            <span className="ml-auto whitespace-nowrap shrink-0 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              ● {agents.length} Live Agent{agents.length > 1 ? "s" : ""}
            </span>
          )}
        </div>
      </div>

      {/* Split-Pane Queue + Unified Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left Queue */}
        <div className="lg:col-span-4 bg-white dark:bg-[#121721] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[620px]">
          <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span>Today&apos;s Queue ({filteredMarkers.length})</span>
            <span className="font-mono text-[10px] text-slate-400">IST</span>
          </div>
          <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {filteredMarkers.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {loading ? "Loading today's dispatch jobs…" : "No stops scheduled for this filter today."}
              </div>
            ) : (
              filteredMarkers.map((m) => {
                const key = `${m.type}-${m.id}`;
                const isSelected = key === selectedId;
                return (
                  <div
                    key={key}
                    onClick={() => setSelectedId(key)}
                    className={`p-3 cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-blue-50/70 dark:bg-blue-500/10"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ background: markerColor(m) }}
                          />
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {m.title}
                          </p>
                          <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {m.type}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {m.hub_name || "—"} {m.pincode ? `· ${m.pincode}` : ""}
                        </p>
                        <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500 flex-wrap">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {m.time_slot}
                          </span>
                          <span className="font-mono">
                            {m.agent_id === "Unassigned" ? "Unassigned" : m.agent_id.slice(0, 8)}
                          </span>
                          {m.payment_locked && (
                            <span className="text-[#B91C1C] font-semibold inline-flex items-center gap-0.5">
                              <Lock className="w-2.5 h-2.5" /> ₹{Number(m.balance_due || 0).toLocaleString("en-IN")}
                            </span>
                          )}
                        </div>
                      </div>
                      <a
                        href={buildGoogleNavUrl(m.coordinates.lat, m.coordinates.lng)}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 text-[#0057D9] shrink-0"
                        title="Open Google Maps turn-by-turn navigation"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Map Canvas */}
        <div className="lg:col-span-8 h-[520px] lg:h-[620px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-xs relative">
          <UnifiedMap
            center={mapCenter}
            zoom={selectedMarker ? 14 : 11}
            height="100%"
            showBasemapToggle
            markers={mapMarkers}
            polylines={routePolylines}
            polygons={
              cityBoundary && cityBoundary.rings.length > 0
                ? [
                    {
                      id: `dispatch-city-${cityBoundary.key}`,
                      rings: cityBoundary.rings,
                      color: "#B91C1C",
                      fillColor: "#B91C1C",
                      fillOpacity: 0.02,
                      weight: 2.5,
                      dashArray: "4, 6",
                      tooltip: `${cityBoundary.name} Municipal Limit`,
                    },
                  ]
                : []
            }
          />
        </div>
      </div>
    </div>
  );
}
