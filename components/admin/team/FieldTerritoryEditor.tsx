"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Layers,
  Sparkles,
  X,
  Pentagon,
  Undo2,
  Building2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { TerritoryPincodeSelector, type PinRingStatusHint } from "@/components/admin/TerritoryPincodeSelector";
import {
  DEFAULT_FREE_RADIUS_KM,
  DEFAULT_MAX_RADIUS_KM,
  DEFAULT_TRAVEL_RATE_PER_KM,
  DEFAULT_WORKING_HOURS,
  buildCirclePolygonRing,
} from "@/lib/geo/field-dispatch";
import {
  collectShardPrefixes,
  evaluateAssignedPinsAgainstRings,
  findPincodesInRadius,
  loadAllIndiaCentroids,
  loadBoundaryShard,
  normalizeShardRings,
  type CentroidRow,
  type RadiusPinMatch,
  type ShardBoundaryEntry,
} from "@/lib/geo/radius-pincodes";
import { buildDeterministicQuadrantsFromPolygon } from "@/lib/geo/quadrant-builder";
import type { FieldTerritoryConfig, FieldWorkingHours } from "@/types";
import type { UnifiedMapPolygon } from "@/components/maps/UnifiedMap";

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
  const [resolvingBase, setResolvingBase] = useState(false);
  const [showPincodeSection, setShowPincodeSection] = useState(selectedPincodes.length > 0);
  const [showPinBoundaries, setShowPinBoundaries] = useState(false);
  const [loadingBoundaries, setLoadingBoundaries] = useState(false);
  const [centroids, setCentroids] = useState<CentroidRow[] | null>(null);
  const [shardPolys, setShardPolys] = useState<Record<string, ShardBoundaryEntry>>({});
  const [ringPreview, setRingPreview] = useState<{ mode: "free" | "max"; matches: RadiusPinMatch[] } | null>(null);
  const [drawMode, setDrawMode] = useState(false);
  const [draftPoly, setDraftPoly] = useState<Array<{ lat: number; lng: number }>>([]);
  const [subAreaPinInput, setSubAreaPinInput] = useState<string>("");
  const [subAreaOpen, setSubAreaOpen] = useState(false);
  const [subAreaLoading, setSubAreaLoading] = useState(false);
  const [showNoiseOffices, setShowNoiseOffices] = useState(false);
  const [subAreaData, setSubAreaData] = useState<{
    pincode: string;
    source: string;
    quadrant_origin?: "curated_jaipur" | "official_polygon";
    rings?: [number, number][][];
    quadrants: Array<{ zone: string; anchor: string; coverage: string; compassZone?: string; lat?: number; lng?: number }>;
    post_offices: Array<{ name: string; type: string; delivery: boolean; kind: string }>;
    noise_offices: Array<{ name: string; type: string; delivery: boolean; kind: string }>;
  } | null>(null);
  const [plotQuadrantsOnMap, setPlotQuadrantsOnMap] = useState(false);

  const savedPolygon = useMemo(
    () => (Array.isArray(territory.polygon_coordinates) ? territory.polygon_coordinates : []),
    [territory.polygon_coordinates]
  );
  const isStrictPolygon = territory.coverage_type === "polygon" && savedPolygon.length >= 3;

  // Refs keep async reverse-geocode & map polygon click listeners free from stale closures
  const reverseReqRef = useRef(0);
  const territoryRef = useRef(territory);
  const selectedPinsRef = useRef(selectedPincodes);
  useEffect(() => {
    territoryRef.current = territory;
  }, [territory]);
  useEffect(() => {
    selectedPinsRef.current = selectedPincodes;
  }, [selectedPincodes]);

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

  const selectedPinsSet = useMemo(() => new Set(selectedPincodes), [selectedPincodes]);

  // Lazy-load centroids when user opens PIN section (with existing PINs), toggles boundaries, or previews ring
  const ensureCentroidsLoaded = useCallback(async (): Promise<CentroidRow[]> => {
    if (centroids && centroids.length > 0) return centroids;
    const rows = await loadAllIndiaCentroids();
    if (rows.length > 0) setCentroids(rows);
    return rows;
  }, [centroids]);

  useEffect(() => {
    if (hasBasePin && showPincodeSection && selectedPincodes.length > 0 && !centroids) {
      ensureCentroidsLoaded();
    }
  }, [hasBasePin, showPincodeSection, selectedPincodes.length, centroids, ensureCentroidsLoaded]);

  // PINs within the current Max Ring (fast local bbox check on cached centroids)
  const radiusMatches = useMemo(() => {
    if (!hasBasePin || !centroids || centroids.length === 0) return [];
    return findPincodesInRadius(centroids, {
      center: mapCenter,
      freeRoadKm: freeKm,
      maxAirKm: maxKm,
      travelRatePerKm: travelRate,
    });
  }, [hasBasePin, centroids, mapCenter, freeKm, maxKm, travelRate]);

  // Evaluate assigned PINs (including manual overrides outside the circle)
  const pinStatuses = useMemo<Record<string, PinRingStatusHint> | undefined>(() => {
    if (!hasBasePin || !centroids || centroids.length === 0 || selectedPincodes.length === 0) {
      return undefined;
    }
    const raw = evaluateAssignedPinsAgainstRings(selectedPincodes, centroids, {
      center: mapCenter,
      freeRoadKm: freeKm,
      maxAirKm: maxKm,
      travelRatePerKm: travelRate,
    });
    const out: Record<string, PinRingStatusHint> = {};
    for (const [pin, st] of Object.entries(raw)) {
      out[pin] = {
        zone: st.zone,
        air_km: st.air_km,
        road_km: st.road_km,
        surcharge: st.surcharge,
        office: st.office,
      };
    }
    return out;
  }, [hasBasePin, centroids, selectedPincodes, mapCenter, freeKm, maxKm, travelRate]);

  const outsideAssignedCount = useMemo(() => {
    if (!pinStatuses) return 0;
    return selectedPincodes.filter((pin) => pinStatuses[pin]?.zone === "outside").length;
  }, [pinStatuses, selectedPincodes]);

  // Lazy-fetch only the 1-6 needed 3-digit shard JSONs when "Show PIN Boundaries" is active
  useEffect(() => {
    if (!showPinBoundaries || !hasBasePin) return;
    let cancelled = false;
    setLoadingBoundaries(true);
    ensureCentroidsLoaded()
      .then(async (rows) => {
        if (cancelled || rows.length === 0) return;
        const nearby = findPincodesInRadius(rows, {
          center: mapCenter,
          freeRoadKm: freeKm,
          maxAirKm: maxKm,
          travelRatePerKm: travelRate,
        }).slice(0, 60);
        const prefixes = collectShardPrefixes(
          [...nearby.map((m) => m.pincode), ...selectedPinsRef.current],
          6
        );
        const loaded = await Promise.all(prefixes.map((pref) => loadBoundaryShard(pref)));
        if (cancelled) return;
        const merged: Record<string, ShardBoundaryEntry> = {};
        loaded.forEach((shard) => Object.assign(merged, shard));
        setShardPolys(merged);
      })
      .finally(() => {
        if (!cancelled) setLoadingBoundaries(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showPinBoundaries, hasBasePin, mapCenter, freeKm, maxKm, travelRate, ensureCentroidsLoaded]);

  const togglePinFromMap = useCallback(
    (pin: string) => {
      const curr = selectedPinsRef.current;
      const next = curr.includes(pin) ? curr.filter((p) => p !== pin) : [...curr, pin];
      const latestT = territoryRef.current;
      const hasPin = Boolean(
        latestT.base_coordinates &&
          typeof latestT.base_coordinates.lat === "number" &&
          typeof latestT.base_coordinates.lng === "number"
      );
      onSelectedPincodesChange(next);
      onTerritoryChange({
        ...latestT,
        allowed_pincodes: next,
        coverage_type: hasPin && next.length > 0 ? "hybrid" : hasPin ? "radius" : next.length > 0 ? "pincodes" : undefined,
      });
      if (next.length > 0) setShowPincodeSection(true);
    },
    [onSelectedPincodesChange, onTerritoryChange]
  );

  const openRingPreview = async (mode: "free" | "max") => {
    if (!hasBasePin) return;
    setLoadingBoundaries(true);
    try {
      const rows = await ensureCentroidsLoaded();
      const allInMax = findPincodesInRadius(rows, {
        center: mapCenter,
        freeRoadKm: freeKm,
        maxAirKm: maxKm,
        travelRatePerKm: travelRate,
      });
      const matches = mode === "free" ? allInMax.filter((m) => m.zone === "free") : allInMax;
      setRingPreview({ mode, matches });
      setShowPincodeSection(true);
    } finally {
      setLoadingBoundaries(false);
    }
  };

  const applyRingPreview = (strategy: "merge" | "replace") => {
    if (!ringPreview) return;
    const picked = ringPreview.matches.map((m) => m.pincode);
    const next =
      strategy === "replace"
        ? Array.from(new Set(picked))
        : Array.from(new Set([...selectedPincodes, ...picked]));
    onSelectedPincodesChange(next);
    onTerritoryChange({
      ...territory,
      allowed_pincodes: next,
      coverage_type: hasBasePin && next.length > 0 ? "hybrid" : hasBasePin ? "radius" : next.length > 0 ? "pincodes" : undefined,
    });
    setRingPreview(null);
    setShowPincodeSection(true);
  };

  const inspectSubAreas = useCallback(async (rawPin?: string) => {
    const pin = String(rawPin ?? subAreaPinInput ?? territoryRef.current.base_pincode ?? selectedPinsRef.current[0] ?? "")
      .replace(/\D/g, "")
      .slice(0, 6);
    if (pin.length !== 6) return;
    setSubAreaPinInput(pin);
    setSubAreaOpen(true);
    setSubAreaLoading(true);
    setShowNoiseOffices(false);
    try {
      const [res, shard] = await Promise.all([
        fetch(`/api/geo/subareas?pin=${encodeURIComponent(pin)}`),
        loadBoundaryShard(pin.slice(0, 3)),
      ]);
      const data = res.ok
        ? await res.json()
        : { pincode: pin, source: "none", quadrants: [], post_offices: [], noise_offices: [] };
      const shardEntry = shard?.[pin];
      const rings = normalizeShardRings(shardEntry);

      if (Array.isArray(data.quadrants) && data.quadrants.length > 0) {
        setSubAreaData({
          ...data,
          quadrant_origin: "curated_jaipur",
          rings: rings.length > 0 ? rings : undefined,
        });
      } else if (shardEntry && typeof shardEntry.lat === "number" && typeof shardEntry.lng === "number") {
        // Zero-cost, zero-AI official India Post polygon 4-quadrant parity for ALL 19,312 Indian PINs
        const derived = buildDeterministicQuadrantsFromPolygon({
          pincode: pin,
          rings,
          center: { lat: shardEntry.lat, lng: shardEntry.lng },
          office: shardEntry.o,
          district: shardEntry.d,
          state: shardEntry.c,
        });
        setSubAreaData({
          ...data,
          quadrant_origin: "official_polygon",
          rings: rings.length > 0 ? rings : undefined,
          quadrants: derived,
        });
      } else {
        setSubAreaData(data);
      }
    } catch {
      setSubAreaData(null);
    } finally {
      setSubAreaLoading(false);
    }
  }, [subAreaPinInput]);

  const handleToggleDrawMode = () => {
    if (!drawMode) {
      setShowPinBoundaries(false);
      setDraftPoly(savedPolygon.length >= 3 ? [...savedPolygon] : []);
      setDrawMode(true);
    } else {
      setDrawMode(false);
      setDraftPoly([]);
    }
  };

  const handleSavePolygon = (modeType: "polygon" | "hybrid") => {
    if (draftPoly.length < 3) return;
    onTerritoryChange({
      ...territory,
      polygon_coordinates: draftPoly.map((p) => ({
        lat: Number(p.lat.toFixed(6)),
        lng: Number(p.lng.toFixed(6)),
      })),
      coverage_type: modeType,
    });
    setDrawMode(false);
    setDraftPoly([]);
  };

  const handleClearPolygon = () => {
    setDrawMode(false);
    setDraftPoly([]);
    onTerritoryChange({
      ...territory,
      polygon_coordinates: undefined,
      coverage_type:
        hasBasePin && selectedPincodes.length > 0
          ? "hybrid"
          : hasBasePin
          ? "radius"
          : selectedPincodes.length > 0
          ? "pincodes"
          : undefined,
    });
  };

  const polygons = useMemo<UnifiedMapPolygon[]>(() => {
    const list: UnifiedMapPolygon[] = [];
    if (hasBasePin) {
      if (maxKm > 0) {
        list.push({
          id: "outer-ring",
          rings: [buildCirclePolygonRing(mapCenter, maxKm)],
          color: "#0057D9",
          fillColor: "#0057D9",
          fillOpacity: isStrictPolygon ? 0.02 : 0.05,
          weight: isStrictPolygon ? 1.2 : 2,
          dashArray: "6 5",
          zIndex: 1,
          tooltip: `Outer Max Ring: ${maxKm} km map radius (Paid travel beyond ${freeKm} km road / ~${freeAirKm} km air)`,
        });
      }
      if (freeAirKm > 0) {
        list.push({
          id: "inner-ring",
          rings: [buildCirclePolygonRing(mapCenter, freeAirKm)],
          color: "#0F7B4D",
          fillColor: "#0F7B4D",
          fillOpacity: isStrictPolygon ? 0.04 : 0.12,
          weight: isStrictPolygon ? 1.2 : 2,
          zIndex: 2,
          tooltip: `Core Free Ring: ${freeKm} km road (~${freeAirKm} km map radius · ₹0 extra travel)`,
        });
      }
    }

    // Active custom split polygon (draft while drawing, or saved polygon)
    const activePoly = drawMode ? draftPoly : savedPolygon;
    if (activePoly.length >= 3) {
      const closedRing = [...activePoly, activePoly[0]].map((p) => [p.lat, p.lng] as [number, number]);
      list.push({
        id: drawMode ? "custom-draft-poly" : "custom-saved-poly",
        rings: [closedRing],
        color: "#7C3AED",
        fillColor: "#7C3AED",
        fillOpacity: drawMode ? 0.24 : isStrictPolygon ? 0.2 : 0.12,
        weight: 2.5,
        dashArray: drawMode ? "5 4" : undefined,
        zIndex: 80,
        tooltip: drawMode
          ? `Draft Split Zone (${draftPoly.length} pts) — Save below`
          : isStrictPolygon
          ? "Strict Custom Split Zone (Only GPS points inside match)"
          : "Custom Pocket Zone (Added on top of radius/PINs)",
      });
    }

    if (plotQuadrantsOnMap && subAreaData?.rings && subAreaData.rings.length > 0) {
      list.push({
        id: `inspect-pin-border-${subAreaData.pincode}`,
        rings: subAreaData.rings,
        color: "#0F766E",
        fillColor: "#0F766E",
        fillOpacity: 0.08,
        weight: 2.2,
        dashArray: "6 4",
        zIndex: 75,
        tooltip: `PIN ${subAreaData.pincode} Official Boundary (${subAreaData.quadrant_origin === "curated_jaipur" ? "Curated 4-Quadrants" : "Polygon 4-Quadrants"})`,
      });
    }

    if (hasBasePin && showPinBoundaries && centroids && centroids.length > 0) {
      const renderPins = new Map<string, { zone: "free" | "extended" | "outside"; road_km: number; surcharge: number; office: string }>();
      radiusMatches.slice(0, 60).forEach((m) => {
        renderPins.set(m.pincode, { zone: m.zone, road_km: m.road_km, surcharge: m.surcharge, office: m.office });
      });
      if (pinStatuses) {
        selectedPincodes.forEach((pin) => {
          if (!renderPins.has(pin) && pinStatuses[pin]) {
            renderPins.set(pin, {
              zone: pinStatuses[pin].zone,
              road_km: pinStatuses[pin].road_km,
              surcharge: pinStatuses[pin].surcharge,
              office: pinStatuses[pin].office || "",
            });
          }
        });
      }

      let polyIdx = 10;
      renderPins.forEach((meta, pin) => {
        const rings = normalizeShardRings(shardPolys[pin]);
        if (rings.length === 0) return;
        const isAssigned = selectedPinsSet.has(pin);
        const color =
          isAssigned && meta.zone === "outside"
            ? "#D97706"
            : isAssigned
            ? "#6D28D9"
            : meta.zone === "free"
            ? "#0F7B4D"
            : "#0057D9";
        const zoneText =
          meta.zone === "free"
            ? `Free Ring · ${meta.road_km} km road · ₹0 travel`
            : meta.zone === "extended"
            ? `Extended Ring · ${meta.road_km} km road · +₹${meta.surcharge} travel`
            : `Outside Max Ring · ${meta.road_km} km road · +₹${meta.surcharge} travel`;
        list.push({
          id: `pin-poly-${pin}`,
          rings,
          color,
          fillColor: color,
          fillOpacity: isAssigned ? 0.28 : 0.1,
          weight: isAssigned ? 2.4 : 1.3,
          zIndex: isAssigned ? 50 + polyIdx : polyIdx,
          tooltip: `${pin}${meta.office ? ` · ${meta.office}` : ""} — ${zoneText} (${isAssigned ? "Assigned · click to remove" : "Click to assign"})`,
          onClick: () => togglePinFromMap(pin),
        });
        polyIdx += 1;
      });
    }

    return list;
  }, [
    hasBasePin,
    mapCenter,
    freeKm,
    freeAirKm,
    maxKm,
    showPinBoundaries,
    centroids,
    radiusMatches,
    pinStatuses,
    selectedPincodes,
    selectedPinsSet,
    shardPolys,
    togglePinFromMap,
    drawMode,
    draftPoly,
    savedPolygon,
    isStrictPolygon,
    plotQuadrantsOnMap,
    subAreaData,
  ]);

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

  const resolveAndStampBase = (cleanLat: number, cleanLng: number, fallbackLabel: string) => {
    const reqId = ++reverseReqRef.current;
    setResolvingBase(true);
    fetch(`/api/geo/reverse?lat=${encodeURIComponent(String(cleanLat))}&lng=${encodeURIComponent(String(cleanLng))}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (reqId !== reverseReqRef.current || !data) return;
        const pin = /^\d{6}$/.test(String(data.pincode || "")) ? String(data.pincode) : undefined;
        const parts = [data.locality, data.city || data.district, data.state].filter(
          (v, i, arr) => Boolean(v) && arr.indexOf(v) === i
        );
        const prettyAddress =
          parts.length > 0
            ? `${parts.join(", ")}${pin ? ` · PIN ${pin}` : ""}`
            : data.display_name || fallbackLabel;
        const latest = territoryRef.current;
        onTerritoryChange({
          ...latest,
          base_coordinates: { lat: cleanLat, lng: cleanLng },
          base_address_text: prettyAddress,
          base_pincode: pin,
          allowed_pincodes: selectedPinsRef.current,
          coverage_type: selectedPinsRef.current.length > 0 ? "hybrid" : "radius",
        });
      })
      .catch(() => {
        // Non-fatal; coordinate pin remains saved cleanly
      })
      .finally(() => {
        if (reqId === reverseReqRef.current) setResolvingBase(false);
      });
  };

  const setBaseCoords = (lat: number, lng: number, addressText?: string, pincode?: string) => {
    const cleanLat = Number(lat.toFixed(6));
    const cleanLng = Number(lng.toFixed(6));
    const isManualMove = addressText === undefined;
    const validPin = pincode && /^\d{6}$/.test(pincode) ? pincode : undefined;
    const fallbackLabel = isManualMove
      ? `Custom pin (${cleanLat.toFixed(4)}°N, ${cleanLng.toFixed(4)}°E)`
      : validPin && !addressText.includes(validPin)
      ? `${addressText} · PIN ${validPin}`
      : addressText;

    onTerritoryChange({
      ...territory,
      base_coordinates: { lat: cleanLat, lng: cleanLng },
      base_address_text: isManualMove ? `Resolving area & PIN... (${cleanLat.toFixed(4)}°N, ${cleanLng.toFixed(4)}°E)` : fallbackLabel,
      base_pincode: validPin,
      free_radius_km: freeKm,
      max_radius_km: maxKm,
      operating_radius_km: maxKm,
      travel_rate_per_km: travelRate,
      allowed_pincodes: selectedPincodes,
      coverage_type: selectedPincodes.length > 0 ? "hybrid" : "radius",
    });

    // Auto-detect real locality + city + official PIN on drag/click, or when search lacks a PIN
    if (isManualMove || !validPin) {
      resolveAndStampBase(cleanLat, cleanLng, fallbackLabel);
    } else {
      reverseReqRef.current += 1;
      setResolvingBase(false);
    }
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
        const searchPin = /^\d{6}$/.test(String(first?.pincode || ""))
          ? String(first.pincode)
          : (q.match(/\b\d{6}\b/) || [])[0];
        setBaseCoords(lat, lng, first?.display_name || first?.label || q, searchPin);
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
          <p className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-1.5 px-0.5">
            <span className="font-semibold text-foreground">Pinned Base:</span>
            {resolvingBase && <Loader2 className="w-3 h-3 animate-spin text-[#0057D9]" />}
            <span>{territory.base_address_text || `PIN ${territory.base_pincode}`}</span>
            {territory.base_pincode && (
              <Badge variant="outline" className="font-mono text-[9px] px-1.5 py-0 border-primary/30 text-primary">
                PIN {territory.base_pincode}
              </Badge>
            )}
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
              onClick={() => {
                reverseReqRef.current += 1;
                setResolvingBase(false);
                setShowPinBoundaries(false);
                setRingPreview(null);
                onTerritoryChange({
                  ...territory,
                  base_coordinates: undefined,
                  base_address_text: undefined,
                  base_pincode: undefined,
                  allowed_pincodes: selectedPincodes,
                  coverage_type: selectedPincodes.length > 0 ? "pincodes" : undefined,
                });
              }}
              className="h-8 px-2.5 rounded-md text-[11px] font-medium text-muted-foreground hover:text-destructive border border-border bg-background cursor-pointer"
            >
              Clear Pin
            </button>
          )}
        </div>

        {/* Map Canvas */}
        <div className="h-[240px] w-full rounded-xl overflow-hidden border border-border">
          <UnifiedMap
            center={mapCenter}
            zoom={initialZoom}
            height="240px"
            showBasemapToggle
            fitBoundsPoints={fitBoundsPoints}
            onMapClick={(lat, lng) => {
              if (drawMode) {
                setDraftPoly((prev) => [...prev, { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) }]);
              } else {
                setBaseCoords(lat, lng);
              }
            }}
            polygons={polygons}
            markers={[
              ...(hasBasePin
                ? [
                    {
                      id: "member-base-pin",
                      lat: mapCenter.lat,
                      lng: mapCenter.lng,
                      color: pinColor,
                      draggable: !drawMode,
                      label: "Base Location (drag to adjust)",
                      onDragEnd: (lat: number, lng: number) => setBaseCoords(lat, lng),
                    },
                  ]
                : []),
              ...(plotQuadrantsOnMap && subAreaData?.quadrants
                ? subAreaData.quadrants
                    .filter((q) => typeof q.lat === "number" && typeof q.lng === "number")
                    .map((q) => {
                      const short =
                        q.compassZone === "North-West"
                          ? "NW"
                          : q.compassZone === "North-East"
                          ? "NE"
                          : q.compassZone === "South-West"
                          ? "SW"
                          : q.compassZone === "South-East"
                          ? "SE"
                          : "Q";
                      return {
                        id: `quad-${subAreaData.pincode}-${short}`,
                        lat: q.lat!,
                        lng: q.lng!,
                        badgeText: short,
                        color: "#0F766E",
                        title: `${subAreaData.pincode} · ${q.anchor}`,
                        subtitle: q.coverage,
                      };
                    })
                : []),
              ...(drawMode
                ? draftPoly.map((pt, idx) => ({
                    id: `poly-pt-${idx}`,
                    lat: pt.lat,
                    lng: pt.lng,
                    badgeText: String(idx + 1),
                    color: "#7C3AED",
                    title: `Corner ${idx + 1}`,
                  }))
                : []),
            ]}
          />
        </div>

        {/* All-India Smart PIN Boundary, Custom Polygon Split & Ring Picker Controls (₹0 extra cost) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {hasBasePin && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setDrawMode(false);
                    setShowPinBoundaries((v) => !v);
                  }}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    showPinBoundaries
                      ? "bg-violet-600 text-white border-violet-700 hover:bg-violet-700"
                      : "bg-background text-foreground border-border hover:bg-secondary"
                  }`}
                >
                  {loadingBoundaries ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Layers className="w-3 h-3" />
                  )}
                  {showPinBoundaries ? "Hide PIN Boundaries" : "Show PIN Boundaries"}
                </button>

                <button
                  type="button"
                  disabled={loadingBoundaries}
                  onClick={() => openRingPreview("free")}
                  className="h-7 px-2.5 rounded-md text-[11px] font-semibold border border-emerald-400/70 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/20 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3 h-3" />
                  Pick Free Ring PINs
                </button>

                <button
                  type="button"
                  disabled={loadingBoundaries}
                  onClick={() => openRingPreview("max")}
                  className="h-7 px-2.5 rounded-md text-[11px] font-semibold border border-blue-400/70 bg-blue-500/10 text-blue-800 dark:text-blue-200 hover:bg-blue-500/20 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3 h-3" />
                  Pick Max Ring PINs
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleToggleDrawMode}
              className={`h-7 px-2.5 rounded-md text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
                drawMode
                  ? "bg-purple-700 text-white border-purple-800 hover:bg-purple-800"
                  : savedPolygon.length >= 3
                  ? "bg-purple-500/15 text-purple-800 dark:text-purple-200 border-purple-400/70"
                  : "bg-background text-foreground border-border hover:bg-secondary"
              }`}
            >
              <Pentagon className="w-3 h-3" />
              {drawMode ? "Cancel Draw" : savedPolygon.length >= 3 ? "Edit Split Zone" : "Draw Split Zone"}
            </button>

            <button
              type="button"
              onClick={() => {
                if (subAreaOpen) {
                  setSubAreaOpen(false);
                } else {
                  const defaultPin = subAreaPinInput || territory.base_pincode || selectedPincodes[0] || "";
                  if (/^\d{6}$/.test(defaultPin)) {
                    inspectSubAreas(defaultPin);
                  } else {
                    setSubAreaOpen(true);
                  }
                }
              }}
              className={`h-7 px-2.5 rounded-md text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
                subAreaOpen
                  ? "bg-slate-800 text-white border-slate-900 dark:bg-slate-200 dark:text-slate-900"
                  : "bg-background text-foreground border-border hover:bg-secondary"
              }`}
            >
              <Building2 className="w-3 h-3" />
              Sub-Areas (₹0)
            </button>
          </div>

          {showPinBoundaries ? (
            <span className="text-[10px] text-muted-foreground flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-600" /> Free
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-blue-600" /> Paid
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-violet-600" /> Assigned
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500" /> Outside
              </span>
              <span>· Click border to toggle</span>
            </span>
          ) : savedPolygon.length >= 3 && !drawMode ? (
            <span className="text-[10px] text-purple-700 dark:text-purple-300 font-semibold">
              {isStrictPolygon ? "Strict Split Zone active" : "Custom Pocket Zone active"} ({savedPolygon.length} corners)
            </span>
          ) : (
            <span className="text-[10px] text-muted-foreground">
              Map zoom/pan never alters PINs · Zero-cost verified data
            </span>
          )}
        </div>

        {/* Custom Polygon Split Editor Bar */}
        {(drawMode || savedPolygon.length >= 3) && (
          <div className="rounded-lg border border-purple-300/80 dark:border-purple-800/70 bg-purple-50/70 dark:bg-purple-950/25 p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            {drawMode ? (
              <>
                <span className="text-purple-900 dark:text-purple-200">
                  <strong>Drawing Split Zone:</strong> Click corners on map along highway/railway/river (
                  <span className="font-mono font-bold">{draftPoly.length}</span> pts · min 3).
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={draftPoly.length === 0}
                    onClick={() => setDraftPoly((p) => p.slice(0, -1))}
                    className="h-7 px-2 rounded-md border border-border bg-background hover:bg-secondary text-foreground font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <Undo2 className="w-3 h-3" /> Undo
                  </button>
                  <button
                    type="button"
                    disabled={draftPoly.length < 3}
                    onClick={() => handleSavePolygon("polygon")}
                    className="h-7 px-2.5 rounded-md bg-purple-700 hover:bg-purple-800 text-white font-semibold cursor-pointer disabled:opacity-40"
                    title="Only GPS coordinates inside this shape match this member (falls back to PIN if no GPS)"
                  >
                    Save Strict Split Only
                  </button>
                  <button
                    type="button"
                    disabled={draftPoly.length < 3}
                    onClick={() => handleSavePolygon("hybrid")}
                    className="h-7 px-2.5 rounded-md border border-purple-500/60 bg-background hover:bg-purple-500/10 text-purple-800 dark:text-purple-200 font-semibold cursor-pointer disabled:opacity-40"
                    title="Add this polygon pocket on top of the 2-ring radius / PIN list"
                  >
                    Save as Extra Pocket
                  </button>
                </div>
              </>
            ) : (
              <>
                <span className="text-purple-900 dark:text-purple-200">
                  <strong>Saved Custom Zone ({savedPolygon.length} corners):</strong>{" "}
                  {isStrictPolygon
                    ? "Strict mode — matches ONLY customers inside this shape (PIN fallback if customer has no GPS pin)."
                    : "Hybrid mode — matches this shape IN ADDITION to the 2-ring radius / PIN list."}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onTerritoryChange({
                        ...territory,
                        coverage_type: isStrictPolygon ? "hybrid" : "polygon",
                      })
                    }
                    className="h-6 px-2 rounded border border-purple-400/70 bg-background hover:bg-purple-500/10 text-purple-800 dark:text-purple-200 text-[10px] font-semibold cursor-pointer"
                  >
                    Switch to {isStrictPolygon ? "Extra Pocket" : "Strict Split"}
                  </button>
                  <button
                    type="button"
                    onClick={handleClearPolygon}
                    className="h-6 px-2 rounded border border-rose-300 bg-background hover:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[10px] font-semibold cursor-pointer"
                  >
                    Clear Zone
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Zero-Cost Sub-Area & India Post Office Inspector (0 AI, 0 Firestore) */}
        {subAreaOpen && (
          <div className="rounded-lg border border-border bg-background p-2.5 space-y-2 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-primary" />
                <span className="font-bold text-foreground">PIN Sub-Areas Inspector</span>
                <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10">
                  ₹0 Verified · No AI
                </Badge>
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  value={subAreaPinInput}
                  onChange={(e) => setSubAreaPinInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      inspectSubAreas(subAreaPinInput);
                    }
                  }}
                  placeholder="6-digit PIN"
                  className="h-6 w-24 text-[11px] font-mono px-2"
                />
                <button
                  type="button"
                  disabled={subAreaLoading || subAreaPinInput.length !== 6}
                  onClick={() => inspectSubAreas(subAreaPinInput)}
                  className="h-6 px-2 rounded bg-primary text-primary-foreground text-[10px] font-semibold cursor-pointer disabled:opacity-40"
                >
                  {subAreaLoading ? "Loading..." : "Lookup"}
                </button>
                <button
                  type="button"
                  onClick={() => setSubAreaOpen(false)}
                  className="text-muted-foreground hover:text-foreground cursor-pointer"
                  aria-label="Close sub-area inspector"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {subAreaLoading ? (
              <p className="text-muted-foreground flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin" /> Loading verified India Post / quadrant sub-areas...
              </p>
            ) : !subAreaData ? (
              <p className="text-muted-foreground">
                Enter any 6-digit Indian PIN above to view curated market quadrants (Jaipur) or filtered India Post S.O./B.O. villages & colonies.
              </p>
            ) : (
              <div className="space-y-2">
                {subAreaData.quadrants.length > 0 && (
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                        {subAreaData.quadrant_origin === "curated_jaipur"
                          ? `Curated 4-Quadrant Landmarks (${subAreaData.pincode})`
                          : `Official Polygon 4-Quadrants (${subAreaData.pincode})`}
                      </div>
                      {subAreaData.quadrants.some((q) => typeof q.lat === "number" && typeof q.lng === "number") && (
                        <button
                          type="button"
                          onClick={() => setPlotQuadrantsOnMap((v) => !v)}
                          className={`h-5 px-2 rounded text-[9px] font-bold border cursor-pointer transition-colors ${
                            plotQuadrantsOnMap
                              ? "bg-teal-700 text-white border-teal-800"
                              : "bg-teal-500/10 text-teal-800 dark:text-teal-200 border-teal-400/60 hover:bg-teal-500/20"
                          }`}
                        >
                          {plotQuadrantsOnMap ? "Hide Quadrants on Map" : "Plot 4 Quadrants on Map"}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {subAreaData.quadrants.map((q) => (
                        <div
                          key={q.zone}
                          className="rounded border border-violet-200 dark:border-violet-800/60 bg-violet-50/60 dark:bg-violet-950/25 px-2 py-1"
                        >
                          <div className="flex items-center justify-between gap-1 font-semibold text-foreground text-[10px]">
                            <span className="truncate">{q.anchor}</span>
                            {q.compassZone && (
                              <span className="text-[9px] text-violet-700 dark:text-violet-300 shrink-0">
                                {q.compassZone}
                              </span>
                            )}
                          </div>
                          <div className="text-[9px] text-muted-foreground line-clamp-2">{q.coverage}</div>
                          {typeof q.lat === "number" && typeof q.lng === "number" && (
                            <div className="text-[8px] font-mono text-teal-700 dark:text-teal-300 mt-0.5">
                              {q.lat.toFixed(4)}°N, {q.lng.toFixed(4)}°E
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {subAreaData.post_offices.length > 0 && (
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Clean Area / Village Post Offices ({subAreaData.post_offices.length})
                        <span className="font-normal normal-case ml-1">
                          · {subAreaData.source === "live_india_post" ? "India Post Live API" : "Static India Post"}
                        </span>
                      </span>
                      {subAreaData.noise_offices.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowNoiseOffices((v) => !v)}
                          className="text-[9px] text-muted-foreground hover:text-foreground underline cursor-pointer"
                        >
                          {showNoiseOffices
                            ? "Hide building/ext counters"
                            : `+${subAreaData.noise_offices.length} govt/ext counters hidden`}
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {subAreaData.post_offices.map((po) => (
                        <span
                          key={po.name}
                          className={`text-[10px] px-1.5 py-0.5 rounded border ${
                            po.kind === "village"
                              ? "bg-amber-500/10 border-amber-400/50 text-amber-900 dark:text-amber-200"
                              : "bg-muted/50 border-border text-foreground"
                          }`}
                          title={po.type || po.kind}
                        >
                          {po.name}
                        </span>
                      ))}
                      {showNoiseOffices &&
                        subAreaData.noise_offices.map((po) => (
                          <span
                            key={po.name}
                            className="text-[10px] px-1.5 py-0.5 rounded border border-dashed border-border text-muted-foreground"
                            title={`Filtered building/counter: ${po.name}`}
                          >
                            {po.name}
                          </span>
                        ))}
                    </div>
                  </div>
                )}

                {subAreaData.quadrants.length === 0 && subAreaData.post_offices.length === 0 && (
                  <p className="text-muted-foreground">
                    No post-office sub-areas returned for {subAreaData.pincode}. Use the 2-ring radius or Draw Split Zone on the map above.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Inline Ring-to-PIN Preview Panel (Zero Silent Overwrite) */}
        {ringPreview && (
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-foreground">
                <span className="font-bold">
                  {ringPreview.mode === "free"
                    ? `Free Ring Preview (${freeKm} km road · ₹0 travel):`
                    : `Max Ring Preview (${maxKm} km map radius):`}
                </span>{" "}
                <span className="font-mono font-semibold">{ringPreview.matches.length}</span> PIN(s) found
                {ringPreview.mode === "max" && (
                  <span className="text-muted-foreground">
                    {" "}
                    ({ringPreview.matches.filter((m) => m.zone === "free").length} Free ·{" "}
                    {ringPreview.matches.filter((m) => m.zone === "extended").length} Paid)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setRingPreview(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Close ring preview"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {ringPreview.matches.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                No PIN centroids fall inside this ring yet. Try increasing the ring radius or pick manually below.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1 max-h-[82px] overflow-y-auto">
                  {ringPreview.matches.slice(0, 40).map((m) => (
                    <span
                      key={m.pincode}
                      title={`${m.pincode}${m.office ? ` · ${m.office}` : ""} · ${m.road_km} km road`}
                      className={`font-mono text-[10px] px-1.5 py-0.5 rounded border ${
                        m.zone === "free"
                          ? "bg-emerald-500/10 border-emerald-400/50 text-emerald-800 dark:text-emerald-200"
                          : "bg-blue-500/10 border-blue-400/50 text-blue-800 dark:text-blue-200"
                      }`}
                    >
                      {m.pincode}
                      {m.zone === "extended" && m.surcharge > 0 ? ` (+₹${m.surcharge})` : ""}
                    </span>
                  ))}
                  {ringPreview.matches.length > 40 && (
                    <span className="text-[10px] text-muted-foreground px-1 py-0.5">
                      +{ringPreview.matches.length - 40} more
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => applyRingPreview("merge")}
                    className="h-7 px-2.5 rounded-md bg-[#0057D9] hover:bg-[#0046B0] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    + Add to Existing ({selectedPincodes.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => applyRingPreview("replace")}
                    className="h-7 px-2.5 rounded-md border border-border bg-background hover:bg-secondary text-foreground text-[11px] font-semibold cursor-pointer"
                  >
                    Replace List ({ringPreview.matches.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRingPreview(null)}
                    className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}
          </div>
        )}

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
          <span className="flex items-center gap-2">
            <span>Optional Exact PINCODE Overrides ({selectedPincodes.length} selected)</span>
            {outsideAssignedCount > 0 && (
              <Badge
                variant="outline"
                className="text-[10px] border-amber-400/70 bg-amber-500/15 text-amber-800 dark:text-amber-200 px-1.5 py-0"
              >
                ⚠ {outsideAssignedCount} outside ring
              </Badge>
            )}
          </span>
          {showPincodeSection ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showPincodeSection && (
          <div className="pt-2">
            <TerritoryPincodeSelector
              selectedPincodes={selectedPincodes}
              pinStatuses={pinStatuses}
              maxRadiusKm={hasBasePin ? maxKm : undefined}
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
