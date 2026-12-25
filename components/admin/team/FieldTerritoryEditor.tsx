"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import {
  MapPin,
  Clock,
  CircleDot,
  ChevronDown,
  ChevronUp,
  Search,
  Loader2,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { TerritoryPincodeSelector } from "@/components/admin/TerritoryPincodeSelector";
import {
  DEFAULT_FREE_RADIUS_KM,
  DEFAULT_MAX_RADIUS_KM,
  DEFAULT_TRAVEL_RATE_PER_KM,
  DEFAULT_WORKING_HOURS,
  buildCirclePolygonRing,
} from "@/lib/geo/field-dispatch";
import type { FieldTerritoryConfig, FieldWorkingHours } from "@/types";

const UnifiedMap = dynamic(() => import("@/components/maps/UnifiedMap"), { ssr: false });

const WEEK_DAYS = [
  { id: 0, label: "Sun" },
  { id: 1, label: "Mon" },
  { id: 2, label: "Tue" },
  { id: 3, label: "Wed" },
  { id: 4, label: "Thu" },
  { id: 5, label: "Fri" },
  { id: 6, label: "Sat" },
];

export interface FieldTerritoryEditorProps {
  territory: FieldTerritoryConfig;
  onTerritoryChange: (next: FieldTerritoryConfig) => void;
  workingHours: FieldWorkingHours;
  onWorkingHoursChange: (next: FieldWorkingHours) => void;
  dailyCapacity: number | null;
  onDailyCapacityChange: (next: number | null) => void;
  acceptanceSlaMinutes?: number | null;
  onAcceptanceSlaMinutesChange?: (next: number | null) => void;
  availabilityStatus: "available" | "busy" | "on_leave";
  onAvailabilityStatusChange: (next: "available" | "busy" | "on_leave") => void;
  selectedPincodes: string[];
  onSelectedPincodesChange: (pincodes: string[]) => void;
  mode?: "installer" | "salesperson";
  pinColor?: string;
  teamSize?: number;
}

export function FieldTerritoryEditor({
  territory,
  onTerritoryChange,
  workingHours,
  onWorkingHoursChange,
  dailyCapacity,
  onDailyCapacityChange,
  acceptanceSlaMinutes = null,
  onAcceptanceSlaMinutesChange,
  availabilityStatus,
  onAvailabilityStatusChange,
  selectedPincodes,
  onSelectedPincodesChange,
  mode = "installer",
  pinColor = "#0057D9",
  teamSize = 1,
}: FieldTerritoryEditorProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [showPincodeSection, setShowPincodeSection] = useState(selectedPincodes.length > 0);

  const hasBasePin = Boolean(
    territory.base_coordinates &&
      typeof territory.base_coordinates.lat === "number" &&
      typeof territory.base_coordinates.lng === "number"
  );

  const centerLat = hasBasePin ? territory.base_coordinates!.lat : 26.9124;
  const centerLng = hasBasePin ? territory.base_coordinates!.lng : 75.7873;
  const mapCenter = useMemo(() => ({ lat: centerLat, lng: centerLng }), [centerLat, centerLng]);

  const freeKm = Math.max(0, Number(territory.free_radius_km ?? DEFAULT_FREE_RADIUS_KM));
  const maxKm = Math.max(freeKm, Number(territory.max_radius_km ?? territory.operating_radius_km ?? DEFAULT_MAX_RADIUS_KM));
  const travelRate = Math.max(0, Number(territory.travel_rate_per_km ?? DEFAULT_TRAVEL_RATE_PER_KM));
  // Align visual green ring with field-dispatch.ts (roadKm = airKm * 1.35 <= freeKm)
  const freeAirKm = Number((freeKm / 1.35).toFixed(1));

  const wh: Required<FieldWorkingHours> = {
    start_time: workingHours.start_time || DEFAULT_WORKING_HOURS.start_time,
    end_time: workingHours.end_time || DEFAULT_WORKING_HOURS.end_time,
    weekly_off_days: workingHours.weekly_off_days || [],
    slot_buffer_minutes: workingHours.slot_buffer_minutes ?? DEFAULT_WORKING_HOURS.slot_buffer_minutes,
    accepts_after_hours: Boolean(workingHours.accepts_after_hours),
    overtime_consent_required: workingHours.overtime_consent_required !== false,
  };

  const shiftHoursLabel = useMemo(() => {
    const [sh, sm] = String(wh.start_time || "09:30").split(":").map(Number);
    const [eh, em] = String(wh.end_time || "18:30").split(":").map(Number);
    const totalMins = Math.max(0, (eh * 60 + em) - (sh * 60 + sm));
    const hrs = (totalMins / 60).toFixed(totalMins % 60 === 0 ? 0 : 1);
    return `${hrs}h shift · ${Math.max(1, teamSize)} crew`;
  }, [wh.start_time, wh.end_time, teamSize]);

  const polygons = useMemo(() => {
    if (!hasBasePin) return [];
    const list = [];
    if (maxKm > 0) {
      list.push({
        id: "outer-ring",
        rings: [buildCirclePolygonRing(mapCenter, maxKm)],
        color: "#0057D9",
        fillColor: "#0057D9",
        fillOpacity: 0.06,
        weight: 2,
        dashArray: "6 5",
        tooltip: `Outer Max Ring: ${maxKm} km map radius (Paid travel beyond ${freeKm} km road / ~${freeAirKm} km air)`,
      });
    }
    if (freeAirKm > 0) {
      list.push({
        id: "inner-ring",
        rings: [buildCirclePolygonRing(mapCenter, freeAirKm)],
        color: "#0F7B4D",
        fillColor: "#0F7B4D",
        fillOpacity: 0.14,
        weight: 2,
        tooltip: `Core Free Ring: ${freeKm} km road (~${freeAirKm} km map radius · ₹0 extra travel)`,
      });
    }
    return list;
  }, [hasBasePin, mapCenter, freeKm, freeAirKm, maxKm]);

  const fitBoundsPoints = useMemo(() => {
    if (!hasBasePin) return undefined;
    const radiusKm = maxKm > 0 ? maxKm : freeKm;
    if (radiusKm <= 0) return undefined;
    return buildCirclePolygonRing(mapCenter, radiusKm, 16).map(([lat, lng]) => ({ lat, lng }));
  }, [hasBasePin, mapCenter, maxKm, freeKm]);

  const initialZoom = useMemo(() => {
    const radiusKm = maxKm > 0 ? maxKm : freeKm;
    if (!hasBasePin || radiusKm <= 0) return 11;
    if (radiusKm >= 60) return 7;
    if (radiusKm >= 25) return 8;
    if (radiusKm >= 12) return 9;
    if (radiusKm >= 5) return 10;
    return 11;
  }, [hasBasePin, maxKm, freeKm]);

  const setBaseCoords = (lat: number, lng: number, addressText?: string, pincode?: string) => {
    const cleanLat = Number(lat.toFixed(6));
    const cleanLng = Number(lng.toFixed(6));
    const isManualMove = addressText === undefined;
    onTerritoryChange({
      ...territory,
      base_coordinates: { lat: cleanLat, lng: cleanLng },
      base_address_text: isManualMove
        ? `Custom pin (${cleanLat.toFixed(4)}°N, ${cleanLng.toFixed(4)}°E)`
        : addressText,
      base_pincode: isManualMove ? undefined : pincode ?? territory.base_pincode,
      free_radius_km: freeKm,
      max_radius_km: maxKm,
      operating_radius_km: maxKm,
      travel_rate_per_km: travelRate,
      allowed_pincodes: selectedPincodes,
      coverage_type: selectedPincodes.length > 0 ? "hybrid" : "radius",
    });
  };

  const handleGeocodeSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/geo/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) return;
      const data = await res.json();
      const first = Array.isArray(data?.hits)
        ? data.hits[0]
        : Array.isArray(data?.results)
        ? data.results[0]
        : Array.isArray(data)
        ? data[0]
        : null;
      const lat = Number(first?.lat);
      const lng = Number(first?.lng ?? first?.lon);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        setBaseCoords(lat, lng, first?.display_name || first?.label || q);
      }
    } catch {
      // Non-fatal; user can click or drag map directly
    } finally {
      setSearching(false);
    }
  };

  const toggleOffDay = (dayId: number) => {
    const exists = wh.weekly_off_days.includes(dayId);
    const nextOff = exists
      ? wh.weekly_off_days.filter((d) => d !== dayId)
      : [...wh.weekly_off_days, dayId].sort((a, b) => a - b);
    onWorkingHoursChange({ ...wh, weekly_off_days: nextOff });
  };

  return (
    <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-3.5">
      {/* ── Section A: Base Pin & 2-Ring Radius Coverage ── */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#0057D9] shrink-0" />
            <span className="text-xs font-bold text-foreground">
              {mode === "installer"
                ? "Base Pin Location & 2-Ring Service Radius"
                : "Base Pin & Coverage Area (Optional)"}
            </span>
          </div>
          {hasBasePin ? (
            <Badge variant="outline" className="font-mono text-[10px] border-emerald-500/40 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10">
              {mapCenter.lat.toFixed(4)}°N, {mapCenter.lng.toFixed(4)}°E
            </Badge>
          ) : (
            <Badge variant="outline" className="text-[10px] text-amber-700 dark:text-amber-300 border-amber-400/50 bg-amber-500/10">
              Click map to drop pin
            </Badge>
          )}
        </div>

        {hasBasePin && (territory.base_address_text || territory.base_pincode) && (
          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 px-0.5">
            <span className="font-semibold text-foreground">Pinned Base:</span>
            <span>{territory.base_address_text || `PIN ${territory.base_pincode}`}</span>
          </p>
        )}

        {/* Search bar */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleGeocodeSearch();
                }
              }}
              placeholder="Search colony, landmark, or PIN (e.g. Mansarovar Jaipur 302020)"
              className="pl-8 h-8 text-xs bg-background"
            />
          </div>
          <button
            type="button"
            onClick={handleGeocodeSearch}
            disabled={searching}
            className="h-8 px-3 rounded-md bg-secondary hover:bg-secondary/80 text-foreground text-xs font-semibold border border-border flex items-center gap-1.5 cursor-pointer"
          >
            {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
            Locate
          </button>
          {hasBasePin && (
            <button
              type="button"
              onClick={() =>
                onTerritoryChange({
                  ...territory,
                  base_coordinates: undefined,
                  base_address_text: undefined,
                  base_pincode: undefined,
                  allowed_pincodes: selectedPincodes,
                  coverage_type: selectedPincodes.length > 0 ? "pincodes" : undefined,
                })
              }
              className="h-8 px-2.5 rounded-md text-[11px] font-medium text-muted-foreground hover:text-destructive border border-border bg-background cursor-pointer"
            >
              Clear Pin
            </button>
          )}
        </div>

        {/* Map Canvas */}
        <div className="h-[220px] w-full rounded-xl overflow-hidden border border-border">
          <UnifiedMap
            center={mapCenter}
            zoom={initialZoom}
            height="220px"
            showBasemapToggle
            fitBoundsPoints={fitBoundsPoints}
            onMapClick={(lat, lng) => setBaseCoords(lat, lng)}
            polygons={polygons}
            markers={
              hasBasePin
                ? [
                    {
                      id: "member-base-pin",
                      lat: mapCenter.lat,
                      lng: mapCenter.lng,
                      color: pinColor,
                      draggable: true,
                      label: "Base Location (drag to adjust)",
                      onDragEnd: (lat, lng) => setBaseCoords(lat, lng),
                    },
                  ]
                : []
            }
          />
        </div>

        {/* 2-Ring Radius Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-2.5">
            <label className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1 mb-1">
              <CircleDot className="w-3 h-3" /> Core Free Ring (km)
            </label>
            <Input
              type="number"
              min={0}
              max={100}
              value={freeKm}
              onChange={(e) => {
                const nextFree = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                const nextMax = Math.max(nextFree, maxKm);
                onTerritoryChange({
                  ...territory,
                  free_radius_km: nextFree,
                  max_radius_km: nextMax,
                  operating_radius_km: nextMax,
                });
              }}
              className="h-8 font-mono text-xs bg-background"
            />
            <p className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80 mt-1">
              ₹0 fee (≈{freeAirKm} km map ring)
            </p>
          </div>

          <div className="rounded-lg border border-blue-200/80 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 p-2.5">
            <label className="text-[10px] font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300 flex items-center gap-1 mb-1">
              <CircleDot className="w-3 h-3" /> Max Coverage Ring (km)
            </label>
            <Input
              type="number"
              min={1}
              max={200}
              value={maxKm}
              onChange={(e) => {
                const nextMax = Math.max(freeKm, Math.min(200, Number(e.target.value) || 1));
                onTerritoryChange({
                  ...territory,
                  max_radius_km: nextMax,
                  operating_radius_km: nextMax,
                });
              }}
              className="h-8 font-mono text-xs bg-background"
            />
            <p className="text-[10px] text-blue-700/80 dark:text-blue-300/80 mt-1">Extended paid travel zone</p>
          </div>

          <div className="rounded-lg border border-border bg-background p-2.5">
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
              Travel Rate (₹/km, 2-way)
            </label>
            <Input
              type="number"
              min={0}
              max={100}
              value={travelRate}
              onChange={(e) => {
                onTerritoryChange({
                  ...territory,
                  travel_rate_per_km: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                });
              }}
              className="h-8 font-mono text-xs"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              ×2 = ₹{travelRate * 2}/km excess (min ₹{travelRate > 0 ? 100 : 0})
            </p>
          </div>
        </div>
      </div>

      {/* ── Section B: Daytime Working Hours & Next-Day Policy ── */}
      <div className="pt-3 border-t border-border space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="text-xs font-bold text-foreground">
              Daytime Working Hours (IST) &amp; Capacity
            </span>
          </div>
          <select
            value={availabilityStatus}
            onChange={(e) => onAvailabilityStatusChange(e.target.value as any)}
            aria-label="Member availability status"
            className={`text-[11px] font-semibold rounded-md px-2 py-1 border bg-background ${
              availabilityStatus === "available"
                ? "border-emerald-400 text-emerald-700 dark:text-emerald-300"
                : availabilityStatus === "busy"
                ? "border-amber-400 text-amber-700 dark:text-amber-300"
                : "border-rose-400 text-rose-700 dark:text-rose-300"
            }`}
          >
            <option value="available">Available</option>
            <option value="busy">Busy Today</option>
            <option value="on_leave">On Leave (Next Day)</option>
          </select>
        </div>

        <div className={`grid grid-cols-2 ${mode === "installer" && onAcceptanceSlaMinutesChange ? "sm:grid-cols-5" : "sm:grid-cols-4"} gap-2.5`}>
          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-1">
              Shift Start (IST)
            </label>
            <Input
              type="time"
              value={wh.start_time}
              onChange={(e) => onWorkingHoursChange({ ...wh, start_time: e.target.value })}
              className="h-8 text-xs font-mono bg-background"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-1">
              Daytime End (IST)
            </label>
            <Input
              type="time"
              value={wh.end_time}
              onChange={(e) => onWorkingHoursChange({ ...wh, end_time: e.target.value })}
              className="h-8 text-xs font-mono bg-background"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-1">
              Hard Job Cap (Opt.)
            </label>
            <Input
              type="number"
              min={1}
              max={30}
              placeholder="Auto"
              value={dailyCapacity ?? ""}
              onChange={(e) => {
                const raw = e.target.value.trim();
                if (!raw) {
                  onDailyCapacityChange(null);
                  return;
                }
                const n = Number(raw);
                onDailyCapacityChange(Number.isFinite(n) && n > 0 ? Math.max(1, Math.min(30, Math.round(n))) : null);
              }}
              className="h-8 text-xs font-mono bg-background"
            />
            <p className="text-[9px] text-muted-foreground mt-0.5 leading-tight">
              Auto ({shiftHoursLabel})
            </p>
          </div>
          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-1">
              Buffer (mins)
            </label>
            <Input
              type="number"
              min={0}
              max={180}
              step={15}
              value={wh.slot_buffer_minutes}
              onChange={(e) =>
                onWorkingHoursChange({
                  ...wh,
                  slot_buffer_minutes: Math.max(0, Math.min(180, Number(e.target.value) || 0)),
                })
              }
              className="h-8 text-xs font-mono bg-background"
            />
          </div>
          {mode === "installer" && onAcceptanceSlaMinutesChange && (
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-1">
                Accept SLA (mins)
              </label>
              <Input
                type="number"
                min={5}
                max={240}
                step={5}
                placeholder="30"
                value={acceptanceSlaMinutes ?? ""}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (!raw) {
                    onAcceptanceSlaMinutesChange(null);
                    return;
                  }
                  const n = Number(raw);
                  onAcceptanceSlaMinutesChange(
                    Number.isFinite(n) && n >= 5 ? Math.max(5, Math.min(240, Math.round(n))) : null
                  );
                }}
                className="h-8 text-xs font-mono bg-background"
              />
              <p className="text-[9px] text-muted-foreground mt-0.5 leading-tight">
                Default 30m (20m urgent)
              </p>
            </div>
          )}
        </div>

        {/* Weekly Off Days */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase mr-1">Weekly Off:</span>
          {WEEK_DAYS.map((day) => {
            const isOff = wh.weekly_off_days.includes(day.id);
            return (
              <button
                key={day.id}
                type="button"
                onClick={() => toggleOffDay(day.id)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                  isOff
                    ? "bg-rose-500/15 border-rose-400 text-rose-700 dark:text-rose-300"
                    : "bg-background border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {day.label}
              </button>
            );
          })}
        </div>

        {/* Overtime Opt-In Consent Toggle */}
        <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 cursor-pointer">
          <input
            type="checkbox"
            checked={wh.accepts_after_hours}
            onChange={(e) =>
              onWorkingHoursChange({
                ...wh,
                accepts_after_hours: e.target.checked,
                overtime_consent_required: true,
              })
            }
            className="mt-0.5 w-4 h-4 rounded"
          />
          <div className="text-[11px] leading-snug">
            <span className="font-semibold text-foreground flex items-center gap-1">
              {wh.accepts_after_hours ? (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              )}
              Can accept after-hours / overtime requests (consent still required)
            </span>
            <span className="text-muted-foreground block mt-0.5">
              Jobs extending beyond <strong>{wh.end_time} IST</strong> automatically default to the next working day morning unless this team explicitly clicks Accept.
            </span>
          </div>
        </label>
      </div>

      {/* ── Section C: Optional Exact PINCODE Overrides ── */}
      <div className="pt-2 border-t border-border">
        <button
          type="button"
          onClick={() => setShowPincodeSection((p) => !p)}
          className="w-full flex items-center justify-between text-xs font-semibold text-foreground hover:text-primary py-1 cursor-pointer"
        >
          <span>
            Optional Exact PINCODE Overrides ({selectedPincodes.length} selected)
          </span>
          {showPincodeSection ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showPincodeSection && (
          <div className="pt-2">
            <TerritoryPincodeSelector
              selectedPincodes={selectedPincodes}
              onChange={(pins) => {
                onSelectedPincodesChange(pins);
                onTerritoryChange({
                  ...territory,
                  allowed_pincodes: pins,
                  coverage_type: hasBasePin && pins.length > 0 ? "hybrid" : hasBasePin ? "radius" : "pincodes",
                });
              }}
              label="Extra Serviceable PINCODEs"
              helperText="Use this in addition to (or instead of) the pinned radius above."
            />
          </div>
        )}
      </div>
    </div>
  );
}
