"use client";

import { useEffect, useState, useRef, Fragment, useMemo, useCallback } from "react";

import { 
  Users, 
  MapPin, 
  Plus, 
  Trash2, 
  Save, 
  ShieldCheck, 
  UserPlus, 
  Globe, 
  Search,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Check,
  Pencil,
  X,
  Map as MapIcon,
  CircleDot,
  Hexagon,
  Maximize2,
  Minimize2
} from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { toast } from "sonner";
import type { Salesperson, CoverageZone } from "@/types";
import { TerritoryMatrix } from "./TerritoryMatrix";
import { computeDistrictPincodes, getPincodeCoordinates, calculateDistance, isPointInPolygon } from "@/lib/geo-utils";
import { CoverageAreaMapEditor } from "@/components/admin/CoverageAreaMapEditor";
import type {
  QuadrantMapMarker,
  CityBoundaryOverlay,
  PincodeBoundaryOverlay,
} from "@/components/admin/CoverageMapCanvas";
import { getVerifiedQuadrants } from "@/lib/geo/jaipurQuadrants";
import {
  loadDistrictBoundaries,
  isPointInBoundaryRings,
  type CityBoundaryShape,
  type PincodeBoundaryShape,
} from "@/lib/geo/boundary-client";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SearchableDropdown } from "@/components/admin/salespersons/SearchableDropdown";
import { AddAgentModal } from "@/components/admin/salespersons/AddAgentModal";
import { EditAgentModal } from "@/components/admin/salespersons/EditAgentModal";
import { CoverageZoneModal } from "@/components/admin/salespersons/CoverageZoneModal";



function formatCreatedDate(val: any): string {
  if (!val) return "Recently";
  if (typeof val === "string") {
    const d = new Date(val);
    return isNaN(d.getTime()) ? "Recently" : d.toLocaleDateString();
  }
  if (typeof val === "number") {
    return new Date(val).toLocaleDateString();
  }
  if (val.seconds || val._seconds) {
    const sec = val.seconds || val._seconds;
    return new Date(sec * 1000).toLocaleDateString();
  }
  return "Recently";
}

export default function SalespersonsClient() {
  const isLoaded = false;

  const [salespersons, setSalespersons] = useState<Salesperson[]>([]);
  const [zones, setZones] = useState<CoverageZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"directory" | "matrix">("directory");

  const filteredSalespersons = useMemo(() => {
    if (!globalSearch.trim()) return salespersons;
    const q = globalSearch.toLowerCase();
    return salespersons.filter(s => {
      if (s.name?.toLowerCase().includes(q)) return true;
      if (s.mobile_number?.includes(q)) return true;
      if (s.email?.toLowerCase().includes(q)) return true;
      const assignedZones = zones.filter(z => (s.assigned_zone_ids || []).includes(z.id!));
      for (const z of assignedZones) {
        if (z.name?.toLowerCase().includes(q)) return true;
        if (z.pincodes?.some(pin => pin.includes(q))) return true;
      }
      return false;
    });
  }, [salespersons, zones, globalSearch]);

  const filteredZones = useMemo(() => {
    if (!globalSearch.trim()) return zones;
    const q = globalSearch.toLowerCase();
    return zones.filter(z => {
      if (z.name?.toLowerCase().includes(q)) return true;
      if (z.pincodes?.some(pin => pin.includes(q))) return true;
      return false;
    });
  }, [zones, globalSearch]);

  // Form states
  const [showAddSalesperson, setShowAddSalesperson] = useState(false);
  const [editingSalesperson, setEditingSalesperson] = useState<Salesperson | null>(null);
  const [newSalesperson, setNewSalesperson] = useState<Partial<Salesperson>>({
    is_active: true,
    assigned_zone_ids: []
  });

  const [showAddZone, setShowAddZone] = useState(false);
  const [isModalMaximized, setIsModalMaximized] = useState(false);
  const [showZoneMap, setShowZoneMap] = useState(false);
  const [expandedPincodes, setExpandedPincodes] = useState<Set<string>>(new Set());
  const togglePincodeExpand = (pincode: string) => {
    setExpandedPincodes(prev => {
      const next = new Set(prev);
      if (next.has(pincode)) next.delete(pincode);
      else next.add(pincode);
      return next;
    });
  };
  const [modalMapQuery, setModalMapQuery] = useState<{ type: 'district' | 'pincode'; query: string } | null>(null);
  const [zoneDefinitionMode, setZoneDefinitionMode] = useState<"pincodes" | "radius" | "polygon" | "hybrid">("hybrid");
  const [mapToolMode, setMapToolMode] = useState<"radius" | "polygon">("radius");
  const [showCoverageMap, setShowCoverageMap] = useState<boolean>(true);
  const [newZone, setNewZone] = useState<Partial<CoverageZone>>({
    pincodes: [],
    radius_km: 15,
    center_coordinates: { lat: 26.9124, lng: 75.7873 },
    polygon_coordinates: []
  });

  // Geographic Hierarchy State (State -> District -> Tehsil -> Pincodes)
  const [geoStates, setGeoStates] = useState<{ label: string; value: string }[]>([]);
  const [selectedState, setSelectedState] = useState<{ name: string; slug: string } | null>(null);
  const [geoDistricts, setGeoDistricts] = useState<{ label: string; value: string }[]>([]);
  const [selectedDistrict, setSelectedDistrict] = useState<{ name: string; slug: string } | null>(null);
  
  // Tehsils State
  const [geoTehsils, setGeoTehsils] = useState<{ label: string; value: string; pincodes: string[] }[]>([]);
  const [selectedTehsil, setSelectedTehsil] = useState<string>("all");
  const [loadingTehsils, setLoadingTehsils] = useState(false);

  const [districtOffices, setDistrictOffices] = useState<any[]>([]);
  const [availablePincodes, setAvailablePincodes] = useState<{ pincode: string; areas: string[]; allAreas?: string[]; quadrants?: any[]; lat?: number; lng?: number; radius?: number }[]>([]);

  const [zonePincodeSearch, setZonePincodeSearch] = useState("");
  const [hubFilter, setHubFilter] = useState<"all" | "covered" | "uncovered">("all");
  
  const filteredAvailablePincodes = useMemo(() => {
    let result = availablePincodes;
    if (selectedTehsil && selectedTehsil !== "all") {
      const tehsilData = geoTehsils.find(t => t.value === selectedTehsil);
      if (tehsilData) {
        result = result.filter(p => tehsilData.pincodes.includes(p.pincode));
      }
    }
    if (zonePincodeSearch.trim()) {
      const q = zonePincodeSearch.toLowerCase();
      result = result.filter(p => 
        p.pincode.includes(q) || 
        (p.areas || []).some((a: string) => a.toLowerCase().includes(q))
      );
    }
    return result;
  }, [availablePincodes, zonePincodeSearch, selectedTehsil, geoTehsils]);

  // Filtered PINCODEs list based on hubFilter (all, covered, uncovered)
  const displayedAvailablePincodes = useMemo(() => {
    if (hubFilter === "all") return filteredAvailablePincodes;
    return filteredAvailablePincodes.filter(p => {
      const isParentSelected = (newZone.pincodes || []).includes(p.pincode);
      const verified = getVerifiedQuadrants(p.pincode);
      const isCompass = (quads: any[]) =>
        Array.isArray(quads) && quads.some((q: any) =>
          ['north-west', 'north-east', 'south-east', 'south-west', 'north west', 'north east', 'south west', 'south east'].includes(
            String(q.zone || '').trim().toLowerCase()
          )
        );
      const effectiveQuadrants = verified || ((p.quadrants && p.quadrants.length > 0 && !isCompass(p.quadrants))
        ? p.quadrants
        : (p.allAreas && p.allAreas.length > 0)
          ? (p.allAreas.slice(0, 6) as string[]).map((a: string) => ({ zone: a, anchor: `${a} Post Office`, coverage: `${a} and surrounding beats` }))
          : (p.areas && p.areas.length > 0)
            ? p.areas.map((a: string) => ({ zone: a, anchor: `${a} Post Office`, coverage: `${a} and surrounding beats` }))
            : [
                { zone: p.pincode, anchor: `${p.pincode} Main Office`, coverage: `All areas in ${p.pincode}` }
              ]);
      const selectedSubCount = effectiveQuadrants.filter((q: any) => (newZone.pincodes || []).includes(`${p.pincode}:${q.zone}`)).length;

      if (hubFilter === "covered") {
        return isParentSelected || selectedSubCount > 0;
      }
      if (hubFilter === "uncovered") {
        return !isParentSelected || selectedSubCount < effectiveQuadrants.length;
      }
      return true;
    });
  }, [filteredAvailablePincodes, newZone.pincodes, hubFilter]);

  const [liveAutoSync, setLiveAutoSync] = useState<boolean>(true);
  const [cityBoundary, setCityBoundary] = useState<CityBoundaryShape | null>(null);
  const [pincodeBoundaryMap, setPincodeBoundaryMap] = useState<Record<string, PincodeBoundaryShape>>({});

  // Load Google-Maps-style City Boundary + Official PINCODE Polygon Boundaries whenever zone modal city/PINs change
  useEffect(() => {
    if (!showAddZone) return;
    const city = selectedDistrict?.name || newZone.city || "";
    const state = selectedState?.name || newZone.state || "";
    const pins = filteredAvailablePincodes.map((p) => p.pincode);
    if (!city && pins.length === 0) return;

    let cancelled = false;
    loadDistrictBoundaries({ city, state, pincodes: pins })
      .then(({ cityBoundary: cb, pincodeMap }) => {
        if (cancelled) return;
        setCityBoundary(cb);
        setPincodeBoundaryMap(pincodeMap);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [showAddZone, selectedDistrict?.name, selectedState?.name, newZone.city, newZone.state, filteredAvailablePincodes]);

  // Helper: resolve authoritative PIN coordinates (Official Polygon Centroid > Known Boundary > Cleaned Office Coords)
  const getAuthoritativePinCoords = useCallback(
    (p: { pincode: string; lat?: number; lng?: number }) => {
      const polyShape = pincodeBoundaryMap[p.pincode];
      if (polyShape?.lat && polyShape?.lng) {
        return { lat: polyShape.lat, lng: polyShape.lng };
      }
      const verifiedCoords = getPincodeCoordinates(p.pincode);
      if (verifiedCoords) return verifiedCoords;
      if (p.lat && p.lng) return { lat: p.lat, lng: p.lng };
      return null;
    },
    [pincodeBoundaryMap]
  );

  // Quadrant micro-zone map markers (Red for uncovered, Green for covered)
  const quadrantMapMarkers = useMemo<QuadrantMapMarker[]>(() => {
    const markers: QuadrantMapMarker[] = [];
    const selectedSet = new Set(newZone.pincodes || []);

    filteredAvailablePincodes.forEach(p => {
      const baseCoords = getAuthoritativePinCoords(p);
      if (!baseCoords) return;

      const isParentSelected = selectedSet.has(p.pincode);
      const verified = getVerifiedQuadrants(p.pincode);
      const isCompass = (quads: any[]) =>
        Array.isArray(quads) && quads.some((q: any) =>
          ['north-west', 'north-east', 'south-east', 'south-west', 'north west', 'north east', 'south west', 'south east'].includes(
            String(q.zone || '').trim().toLowerCase()
          )
        );
      const activeQuadrants = verified || (p.quadrants && !isCompass(p.quadrants) ? p.quadrants : null);
      const hasQuadrants = activeQuadrants && activeQuadrants.length > 0;

      if (hasQuadrants) {
        const count = activeQuadrants.length;
        activeQuadrants.forEach((q: any, idx: number) => {
          const zoneName = q.zone || "Central";
          const tag = `${p.pincode}:${zoneName}`;
          const isQuadSelected = isParentSelected || selectedSet.has(tag);

          const hasSeededCoords = typeof q.lat === "number" && typeof q.lng === "number" && !Number.isNaN(q.lat) && !Number.isNaN(q.lng);
          let lat = baseCoords.lat;
          let lng = baseCoords.lng;

          if (hasSeededCoords) {
            lat = q.lat;
            lng = q.lng;
          } else if (count > 1) {
            // Subtle <=250m micro-ring around official PIN centroid only when unseeded
            const angle = (2 * Math.PI * idx) / count;
            lat = baseCoords.lat + 0.0022 * Math.cos(angle);
            lng = baseCoords.lng + 0.0022 * Math.sin(angle);
          }

          markers.push({
            id: tag,
            pincode: p.pincode,
            quadrantName: zoneName,
            areaName: q.anchor || q.coverage || (p.areas && p.areas[0]) || p.pincode,
            lat,
            lng,
            isSelected: isQuadSelected
          });
        });
      } else {
        const subList = (p.allAreas && p.allAreas.length > 0)
          ? p.allAreas.slice(0, 6)
          : (p.areas && p.areas.length > 0)
            ? p.areas
            : [p.pincode];
        const count = subList.length;

        subList.forEach((areaName: string, idx: number) => {
          const tag = `${p.pincode}:${areaName}`;
          const isQuadSelected = isParentSelected || selectedSet.has(tag);
          const angle = count > 1 ? (2 * Math.PI * idx) / count : 0;
          const dLat = count > 1 ? 0.0025 * Math.cos(angle) : 0;
          const dLng = count > 1 ? 0.0025 * Math.sin(angle) : 0;

          markers.push({
            id: tag,
            pincode: p.pincode,
            quadrantName: areaName,
            areaName: areaName,
            lat: baseCoords.lat + dLat,
            lng: baseCoords.lng + dLng,
            isSelected: isQuadSelected
          });
        });
      }
    });

    return markers;
  }, [filteredAvailablePincodes, newZone.pincodes, getAuthoritativePinCoords]);

  // Official PINCODE boundary polygons with Green / Amber / Red coverage status
  const pincodeBoundariesOverlay = useMemo<PincodeBoundaryOverlay[]>(() => {
    const selectedSet = new Set(newZone.pincodes || []);
    const list: PincodeBoundaryOverlay[] = [];

    filteredAvailablePincodes.forEach((p) => {
      const shape = pincodeBoundaryMap[p.pincode];
      if (!shape || !shape.rings || shape.rings.length === 0) return;

      const isParentSelected = selectedSet.has(p.pincode);
      const verified = getVerifiedQuadrants(p.pincode);
      const isCompass = (quads: any[]) =>
        Array.isArray(quads) &&
        quads.some((q: any) =>
          ["north-west", "north-east", "south-east", "south-west", "north west", "north east", "south west", "south east"].includes(
            String(q.zone || "").trim().toLowerCase()
          )
        );
      const activeQuads = verified || (p.quadrants && !isCompass(p.quadrants) ? p.quadrants : null);
      const totalCount =
        activeQuads && activeQuads.length > 0
          ? activeQuads.length
          : p.allAreas && p.allAreas.length > 0
            ? Math.min(6, p.allAreas.length)
            : p.areas && p.areas.length > 0
              ? p.areas.length
              : 1;

      let selectedCount = 0;
      if (isParentSelected) {
        selectedCount = totalCount;
      } else {
        Array.from(selectedSet).forEach((entry) => {
          if (entry.startsWith(`${p.pincode}:`)) selectedCount++;
        });
      }

      const status: "covered" | "partial" | "uncovered" =
        isParentSelected || (totalCount > 0 && selectedCount >= totalCount)
          ? "covered"
          : selectedCount > 0
            ? "partial"
            : "uncovered";

      if (hubFilter === "covered" && status === "uncovered") return;
      if (hubFilter === "uncovered" && status === "covered") return;

      list.push({
        pincode: p.pincode,
        status,
        rings: shape.rings,
        lat: shape.lat,
        lng: shape.lng,
        office: shape.office || (p.areas && p.areas[0]) || undefined,
        selectedCount,
        totalCount,
      });
    });

    return list;
  }, [filteredAvailablePincodes, pincodeBoundaryMap, newZone.pincodes, hubFilter]);

  const cityBoundaryOverlay = useMemo<CityBoundaryOverlay | null>(() => {
    if (!cityBoundary || !cityBoundary.rings || cityBoundary.rings.length === 0) return null;
    return {
      name: cityBoundary.name,
      rings: cityBoundary.rings,
      center: cityBoundary.center,
    };
  }, [cityBoundary]);

  const handleTogglePincodePolygon = (pin: string, currentlyCovered: boolean) => {
    handleToggleQuadrantMarker(pin, currentlyCovered);
  };

  const handleAutoSelectInsideCityBoundary = () => {
    if (!cityBoundary || !cityBoundary.rings || cityBoundary.rings.length === 0) {
      toast.error("City municipal boundary is not loaded yet");
      return;
    }

    const insidePins = new Set<string>();
    filteredAvailablePincodes.forEach((p) => {
      const coords = getAuthoritativePinCoords(p);
      if (coords && isPointInBoundaryRings(coords, cityBoundary.rings)) {
        insidePins.add(p.pincode);
      }
    });

    if (insidePins.size === 0) {
      toast.info(`No loaded PINCODEs fall inside ${cityBoundary.name} boundary`);
      return;
    }

    setNewZone((prev) => {
      const cleanedExisting = (prev.pincodes || []).filter((entry) => !insidePins.has(entry.split(":")[0]));
      return {
        ...prev,
        pincodes: Array.from(new Set([...cleanedExisting, ...insidePins])),
        ...(cityBoundary.center ? { center_coordinates: cityBoundary.center } : {}),
      };
    });
    toast.success(`Snapped selection to ${insidePins.size} official PINCODEs inside ${cityBoundary.name} boundary!`);
  };

  // Toggle quadrant circle on the map between Red (uncovered) and Green (covered)
  const handleToggleQuadrantMarker = (id: string, currentlySelected: boolean) => {
    setNewZone(prev => {
      const current = new Set(prev.pincodes || []);
      if (id.includes(":")) {
        const [pin] = id.split(":");
        if (currentlySelected) {
          // If parent pincode was selected, break it down to the remaining 3 quadrants
          if (current.has(pin)) {
            current.delete(pin);
            const pData = availablePincodes.find(p => p.pincode === pin);
            const activeQuads = getVerifiedQuadrants(pin) || pData?.quadrants;
            if (activeQuads) {
              activeQuads.forEach(q => {
                const qTag = `${pin}:${q.zone}`;
                if (qTag !== id) current.add(qTag);
              });
            }
          } else {
            current.delete(id);
          }
        } else {
          // Was uncovered (Red) -> now covered (Green)
          current.add(id);
          // If all hubs for this pincode are now covered, consolidate into parent
          const pData = availablePincodes.find(p => p.pincode === pin);
          const activeQuads = getVerifiedQuadrants(pin) || pData?.quadrants;
          if (activeQuads && activeQuads.length > 0) {
            const allSelected = activeQuads.every(q => current.has(`${pin}:${q.zone}`));
            if (allSelected) {
              activeQuads.forEach(q => current.delete(`${pin}:${q.zone}`));
              current.add(pin);
            }
          }
        }
      } else {
        // Base pincode
        if (currentlySelected) {
          current.delete(id);
          Array.from(current).forEach(item => {
            if (item.startsWith(`${id}:`)) current.delete(item);
          });
        } else {
          Array.from(current).forEach(item => {
            if (item.startsWith(`${id}:`)) current.delete(item);
          });
          current.add(id);
        }
      }

      return { ...prev, pincodes: Array.from(current) };
    });
  };

  // Smart Sync: Auto-select PINs and quadrants inside current map radius or polygon
  const handleAutoSelectInsideMap = () => {
    if (mapToolMode === "radius") {
      if (!newZone.center_coordinates?.lat || !newZone.radius_km) {
        toast.error("Center coordinates and radius are required");
        return;
      }
      const center = newZone.center_coordinates;
      const radiusKm = newZone.radius_km;

      const insideIds: string[] = [];
      quadrantMapMarkers.forEach(m => {
        const dist = calculateDistance(center, { lat: m.lat, lng: m.lng });
        if (dist <= radiusKm) {
          insideIds.push(m.id);
        }
      });

      if (insideIds.length === 0) {
        toast.info("No PINs or Quadrants fall within the current radius circle");
        return;
      }

      setNewZone(prev => ({
        ...prev,
        pincodes: Array.from(new Set([...(prev.pincodes || []), ...insideIds]))
      }));
      toast.success(`Auto-selected ${insideIds.length} micro-zones within ${radiusKm}km radius!`);
    } else {
      const poly = newZone.polygon_coordinates || [];
      if (poly.length < 3) {
        toast.error("Please add at least 3 polygon boundary points first");
        return;
      }

      const insideIds: string[] = [];
      quadrantMapMarkers.forEach(m => {
        if (isPointInPolygon({ lat: m.lat, lng: m.lng }, poly)) {
          insideIds.push(m.id);
        }
      });

      if (insideIds.length === 0) {
        toast.info("No PINs or Quadrants fall within the current polygon perimeter");
        return;
      }

      setNewZone(prev => ({
        ...prev,
        pincodes: Array.from(new Set([...(prev.pincodes || []), ...insideIds]))
      }));
      toast.success(`Auto-selected ${insideIds.length} micro-zones inside polygon perimeter!`);
    }
  };

  // Smart Sync: Fit Map Radius / Polygon around all currently selected PINs
  const handleFitMapToSelectedPins = () => {
    const selectedMarkers = quadrantMapMarkers.filter(m => m.isSelected);
    if (selectedMarkers.length === 0) {
      toast.error("Please select at least one PINCODE or Quadrant first");
      return;
    }

    const sumLat = selectedMarkers.reduce((acc, m) => acc + m.lat, 0);
    const sumLng = selectedMarkers.reduce((acc, m) => acc + m.lng, 0);
    const centerLat = sumLat / selectedMarkers.length;
    const centerLng = sumLng / selectedMarkers.length;
    const newCenter = { lat: centerLat, lng: centerLng };

    let maxDistKm = 0;
    selectedMarkers.forEach(m => {
      const dist = calculateDistance(newCenter, { lat: m.lat, lng: m.lng });
      if (dist > maxDistKm) maxDistKm = dist;
    });

    const enclosingRadiusKm = Math.max(5, Math.ceil(maxDistKm + 2));

    if (mapToolMode === "radius") {
      setNewZone(prev => ({
        ...prev,
        center_coordinates: newCenter,
        radius_km: enclosingRadiusKm
      }));
      toast.success(`Map radius fitted to ${enclosingRadiusKm}km around ${selectedMarkers.length} selected areas`);
    } else {
      const minLat = Math.min(...selectedMarkers.map(m => m.lat)) - 0.015;
      const maxLat = Math.max(...selectedMarkers.map(m => m.lat)) + 0.015;
      const minLng = Math.min(...selectedMarkers.map(m => m.lng)) - 0.015;
      const maxLng = Math.max(...selectedMarkers.map(m => m.lng)) + 0.015;

      const boundingPoly = [
        { lat: maxLat, lng: minLng },
        { lat: maxLat, lng: maxLng },
        { lat: minLat, lng: maxLng },
        { lat: minLat, lng: minLng },
      ];

      setNewZone(prev => ({
        ...prev,
        center_coordinates: newCenter,
        polygon_coordinates: boundingPoly
      }));
      toast.success(`Map polygon perimeter fitted around ${selectedMarkers.length} selected areas`);
    }
  };

  // Gap Filler: Claim all remaining uncovered (Red) quadrants
  const handleClaimAllUncovered = () => {
    const uncoveredIds = quadrantMapMarkers.filter(m => !m.isSelected).map(m => m.id);
    if (uncoveredIds.length === 0) {
      toast.info("All areas in this list are already covered!");
      return;
    }

    setNewZone(prev => ({
      ...prev,
      pincodes: Array.from(new Set([...(prev.pincodes || []), ...uncoveredIds]))
    }));
    toast.success(`Claimed ${uncoveredIds.length} uncovered micro-zones! All are now covered.`);
  };

  // Live / Automatic Sync helper: syncs selected PINs & micro-zones from current map center, radius, or polygon
  const syncPincodesFromMap = useCallback((
    center?: { lat: number; lng: number },
    radiusKm?: number,
    polygon?: { lat: number; lng: number }[],
    mode: "radius" | "polygon" = mapToolMode
  ) => {
    const c = center || newZone.center_coordinates;
    const r = radiusKm !== undefined ? radiusKm : (newZone.radius_km || 15);
    const poly = polygon || newZone.polygon_coordinates || [];

    if (mode === "radius") {
      if (!c?.lat || !r) return;
      const insideIds: string[] = [];
      quadrantMapMarkers.forEach(m => {
        const dist = calculateDistance(c, { lat: m.lat, lng: m.lng });
        if (dist <= r) {
          insideIds.push(m.id);
        }
      });

      // Group quadrants by base pincode to check if all 4 are inside
      const pinCountMap: Record<string, number> = {};
      insideIds.forEach(id => {
        const [pin] = id.split(":");
        pinCountMap[pin] = (pinCountMap[pin] || 0) + 1;
      });

      const consolidated: string[] = [];
      const addedBasePins = new Set<string>();
      insideIds.forEach(id => {
        const [pin, q] = id.split(":");
        const pData = availablePincodes.find(p => p.pincode === pin);
        const totalHubs = (getVerifiedQuadrants(pin) || pData?.quadrants)?.length || 4;
        if (q && pinCountMap[pin] >= totalHubs) {
          if (!addedBasePins.has(pin)) {
            consolidated.push(pin);
            addedBasePins.add(pin);
          }
        } else if (!q && pinCountMap[pin] >= totalHubs) {
          if (!addedBasePins.has(pin)) {
            consolidated.push(pin);
            addedBasePins.add(pin);
          }
        } else {
          consolidated.push(id);
        }
      });

      setNewZone(prev => ({
        ...prev,
        pincodes: Array.from(new Set(consolidated))
      }));
    } else {
      if (poly.length < 3) return;
      const insideIds: string[] = [];
      quadrantMapMarkers.forEach(m => {
        if (isPointInPolygon({ lat: m.lat, lng: m.lng }, poly)) {
          insideIds.push(m.id);
        }
      });

      const pinCountMap: Record<string, number> = {};
      insideIds.forEach(id => {
        const [pin] = id.split(":");
        pinCountMap[pin] = (pinCountMap[pin] || 0) + 1;
      });

      const consolidated: string[] = [];
      const addedBasePins = new Set<string>();
      insideIds.forEach(id => {
        const [pin, q] = id.split(":");
        const pData = availablePincodes.find(p => p.pincode === pin);
        const totalHubs = (getVerifiedQuadrants(pin) || pData?.quadrants)?.length || 4;
        if (q && pinCountMap[pin] >= totalHubs) {
          if (!addedBasePins.has(pin)) {
            consolidated.push(pin);
            addedBasePins.add(pin);
          }
        } else if (!q && pinCountMap[pin] >= totalHubs) {
          if (!addedBasePins.has(pin)) {
            consolidated.push(pin);
            addedBasePins.add(pin);
          }
        } else {
          consolidated.push(id);
        }
      });

      setNewZone(prev => ({
        ...prev,
        pincodes: Array.from(new Set(consolidated))
      }));
    }
  }, [mapToolMode, newZone.center_coordinates, newZone.radius_km, newZone.polygon_coordinates, quadrantMapMarkers]);


  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingOffices, setLoadingOffices] = useState(false);
  const [generatingPins, setGeneratingPins] = useState<Set<string>>(new Set());

  // Load all States on modal open
  useEffect(() => {
    if (showAddZone && geoStates.length === 0) {
      setLoadingStates(true);
      fetch(`/api/admin/geo?type=states&_t=${Date.now()}`)
        .then(async r => {
          if (!r.ok) throw new Error("Proxy error");
          const data = await r.json();
          if (data.error || !Array.isArray(data)) throw new Error(data.error || "Invalid format");
          return data;
        })
        .catch(() => {
          throw new Error("Local Indian geo registry unavailable");
        })
        .then(data => {
          if (Array.isArray(data)) {
            const sorted = data
              .map((s: any) => ({ label: s.name, value: s.slug }))
              .sort((a, b) => a.label.localeCompare(b.label));
            setGeoStates(sorted);
          }
        })
        .catch(err => {
          console.error(err);
          toast.error("Failed to load Indian states");
        })
        .finally(() => setLoadingStates(false));
    }
  }, [showAddZone, geoStates.length]);

  // Handle State Selection
  const handleSelectState = (slug: string, name: string) => {
    setSelectedState({ name, slug });
    setSelectedDistrict(null);
    setModalMapQuery(null);
    setGeoDistricts([]);
    setSelectedTehsil("all");
    setGeoTehsils([]);
    setDistrictOffices([]);
    setAvailablePincodes([]);
    setLoadingDistricts(true);

    fetch(`/api/admin/geo?type=districts&state=${slug}&_t=${Date.now()}`)
      .then(async r => {
        if (!r.ok) throw new Error("Proxy error");
        const data = await r.json();
        if (data.error || !data.districts || !Array.isArray(data.districts)) throw new Error(data.error || "Invalid format");
        return data;
      })
      .catch(() => {
        throw new Error("Local Indian district registry unavailable");
      })
      .then(data => {
        if (data?.districts && Array.isArray(data.districts)) {
          const sorted = data.districts
            .map((d: any) => ({ label: d.name, value: d.slug }))
            .sort((a: any, b: any) => a.label.localeCompare(b.label));
          setGeoDistricts(sorted);
        }
      })
      .catch((err) => {
        console.error(err);
        toast.error("Failed to load districts");
      })
      .finally(() => setLoadingDistricts(false));
  };

  // Helper to compute grouped pincodes from offices with verified district coordinates
  const computePincodesFromOffices = (offices: any[]) => {
    return computeDistrictPincodes(offices);
  };


  // Handle District Selection
  
  const handleGenerateQuadrants = async (e: React.MouseEvent, pin: string) => {
    e.preventDefault();
    e.stopPropagation();
    setGeneratingPins(prev => new Set(prev).add(pin));
    try {
      const res = await fetch(`/api/pincode/${pin}`);
      if (res.ok) {
        const data = await res.json();
        if (data.quadrants && data.quadrants.length > 0) {
          // Immediately update availablePincodes in local state so UI reflects it instantly
          setAvailablePincodes(prev => prev.map(p => {
            if (p.pincode === pin) {
              return { ...p, quadrants: data.quadrants };
            }
            return p;
          }));
          setDistrictOffices(prev => prev.map(o => {
            if (o.pincode === pin) {
              return { ...o, quadrants: data.quadrants };
            }
            return o;
          }));
          toast.success(`Discovered delivery hubs for ${pin}`);
        }
        if (selectedState && selectedDistrict) {
          await handleSelectDistrict(selectedDistrict.slug, selectedDistrict.name, true);
        }
      }
    } catch(err) {
      console.error(err);
    } finally {
      setGeneratingPins(prev => {
        const next = new Set(prev);
        next.delete(pin);
        return next;
      });
    }
  };


  const handleGenerateAllQuadrants = async () => {
    let targetPins: string[] = [];
    if (newZone.pincodes && newZone.pincodes.length > 0) {
      const selectedBasePins = Array.from(new Set(newZone.pincodes.map(p => p.split(':')[0])));
      targetPins = filteredAvailablePincodes
        .filter(p => selectedBasePins.includes(p.pincode) && (!p.quadrants || p.quadrants.length === 0))
        .map(p => p.pincode);
    } else {
      targetPins = filteredAvailablePincodes
        .filter(p => !p.quadrants || p.quadrants.length === 0)
        .map(p => p.pincode);
    }

    if (targetPins.length === 0) {
      toast.success("Target pincodes already have delivery hubs discovered!");
      return;
    }
    
    toast.loading(`Discovering delivery hubs for ${targetPins.length} pincodes... This may take up to ${Math.ceil(targetPins.length * 4.5 / 60)} minutes.`, { id: "genAll" });
    
    // Process sequentially to stay strictly under Gemini 15 RPM free tier limit
    const batchSize = 1;
    for (let i = 0; i < targetPins.length; i += batchSize) {
      const batch = targetPins.slice(i, i + batchSize);
      
      batch.forEach(pin => setGeneratingPins(prev => new Set(prev).add(pin)));
      
      await Promise.all(batch.map(async (pin) => {
        try {
          const res = await fetch(`/api/pincode/${pin}`);
          if (res.ok) {
            const data = await res.json();
            if (data.quadrants && data.quadrants.length > 0) {
              setAvailablePincodes(prev => prev.map(p => {
                if (p.pincode === pin) {
                  return { ...p, quadrants: data.quadrants };
                }
                return p;
              }));
              setDistrictOffices(prev => prev.map(o => {
                if (o.pincode === pin) {
                  return { ...o, quadrants: data.quadrants };
                }
                return o;
              }));
            }
          }
        } catch (err) {
          console.error("Failed to generate for pin", pin, err);
        } finally {
          setGeneratingPins(prev => {
            const next = new Set(prev);
            next.delete(pin);
            return next;
          });
        }
      }));
      
      // Wait 4.5 seconds between requests to avoid 429 Too Many Requests (15 RPM limit)
      if (i + batchSize < targetPins.length) {
        await new Promise(r => setTimeout(r, 4500));
      }
    }
    
    toast.success("Finished discovering delivery hubs!", { id: "genAll" });
    if (selectedState && selectedDistrict) {
      await handleSelectDistrict(selectedDistrict.slug, selectedDistrict.name, true);
    }
  };

  const handleSelectDistrict = (slug: string, name: string, forceRefresh = false) => {
    if (!selectedState) return;
    setSelectedDistrict({ name, slug });
    setModalMapQuery({ type: 'district', query: name });
    setSelectedTehsil("all");
    setGeoTehsils([]);
    setLoadingOffices(true);
    setLoadingTehsils(true);

    fetch(`/api/admin/geo?type=offices&state=${selectedState.slug}&district=${slug}&_t=${Date.now()}${forceRefresh ? '&refresh=true' : ''}`)
      .then(async r => {
        if (!r.ok) throw new Error("Proxy error");
        const data = await r.json();
        if (data.error || !data.offices || !Array.isArray(data.offices)) throw new Error(data.error || "Invalid format");
        return data;
      })
      .catch(() => {
        throw new Error("Local Indian office registry unavailable");
      })
      .then(data => {
        const offices = data?.offices || [];
        setDistrictOffices(offices);

        // Group Pincodes
        const grouped = computePincodesFromOffices(offices);
        setAvailablePincodes(grouped);

        // Derive coordinates to center map on the selected district
        let districtCenter: { lat: number; lng: number } | undefined;
        if (grouped.length > 0 && grouped[0].pincode) {
          const coords = getPincodeCoordinates(grouped[0].pincode);
          if (coords) districtCenter = coords;
        }

        // Auto suggest zone name if empty, and sync city, state, center_coordinates
        setNewZone(prev => ({
          ...prev,
          name: prev.name || `${name}, ${selectedState.name}`,
          city: name,
          state: selectedState.name,
          ...(districtCenter ? { center_coordinates: districtCenter } : {})
        }));

        toast.success(`Loaded ${grouped.length} pincodes in ${name}`);

        // Fetch Tehsils in background
        fetch(`/api/admin/geo/tehsils?state=${selectedState.slug}&district=${slug}`)
          .then(res => res.json())
          .then(tehsilData => {
            if (tehsilData && !tehsilData.error) {
              const tehsilOpts = [
                { label: `All Tehsils in ${name}`, value: "all", pincodes: [] },
                ...Object.keys(tehsilData).map(tName => ({
                  label: `${tName} (${tehsilData[tName].length} PINs)`,
                  value: tName,
                  pincodes: tehsilData[tName]
                }))
              ];
              setGeoTehsils(tehsilOpts);
            }
          })
          .catch(e => console.error("Failed to load tehsils", e))
          .finally(() => setLoadingTehsils(false));

      })
      .catch((err) => {
        console.error(err);
        toast.error("Failed to load district pincodes");
        setLoadingTehsils(false);
      })
      .finally(() => setLoadingOffices(false));
  };

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    try {
      const [sRes, zRes] = await Promise.all([
        fetch("/api/admin/salespersons"),
        fetch("/api/admin/coverage-zones")
      ]);
      setSalespersons(await sRes.json());
      setZones(await zRes.json());
    } catch (err) {
      console.error(err);
      toast.error("Failed to load data");
    } finally {
      setLoading(false);
    }
  }


  async function handleUpdateSalesperson() {
    if (!editingSalesperson || !editingSalesperson.id) return;
    if (!editingSalesperson.name || !editingSalesperson.mobile_number) {
      toast.error("Name and Mobile are required");
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch(`/api/admin/salespersons/${editingSalesperson.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingSalesperson)
      });
      if (res.ok) {
        toast.success("Agent information updated successfully");
        setEditingSalesperson(null);
        fetchData();
      } else {
        toast.error("Failed to update agent");
      }
    } catch (err) {
      toast.error("Error updating agent");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAddSalesperson() {
    if (!newSalesperson.name || !newSalesperson.mobile_number) {
      toast.error("Name and Mobile are required");
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/salespersons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newSalesperson)
      });
      if (res.ok) {
        toast.success("Salesperson added");
        setShowAddSalesperson(false);
        setNewSalesperson({ is_active: true, assigned_zone_ids: [] });
        fetchData();
      }
    } catch (err) {
      toast.error("Error adding salesperson");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAddZone() {
    if (!newZone.name?.trim()) {
      toast.error("Zone name is required");
      return;
    }

    const hasPincodes = Boolean(newZone.pincodes && newZone.pincodes.length > 0);
    const hasRadius = Boolean(mapToolMode === "radius" && newZone.center_coordinates?.lat && newZone.radius_km);
    const hasPolygon = Boolean(mapToolMode === "polygon" && newZone.polygon_coordinates && newZone.polygon_coordinates.length >= 3);

    if (!hasPincodes && !hasRadius && !hasPolygon) {
      toast.error("Please configure at least one coverage boundary: select PINCODEs/Quadrants or set a Map area");
      return;
    }

    let finalCoverageType: "pincodes" | "radius" | "polygon" | "hybrid" = "pincodes";
    if (hasPincodes && (hasRadius || hasPolygon)) {
      finalCoverageType = "hybrid";
    } else if (hasRadius) {
      finalCoverageType = "radius";
    } else if (hasPolygon) {
      finalCoverageType = "polygon";
    } else {
      finalCoverageType = "pincodes";
    }

    setIsSaving(true);
    try {
      const enrichedPincodesData = (newZone.pincodes || [])
        .map(pin => availablePincodes.find(p => p.pincode === pin))
        .filter(Boolean);
        
      const payload: CoverageZone = {
        name: newZone.name?.trim() || "",
        city: newZone.city || selectedDistrict?.name || "Jaipur",
        state: newZone.state || selectedState?.name || "Rajasthan",
        pincodes: newZone.pincodes || [],
        pincodes_data: enrichedPincodesData,
        is_active: newZone.is_active ?? true,
        coverage_type: finalCoverageType,
        center_coordinates: newZone.center_coordinates,
        radius_km: newZone.radius_km || 15,
        polygon_coordinates: newZone.polygon_coordinates || [],
        center_address_text: newZone.center_address_text,
      };

      const isEditing = !!newZone.id;
      const url = isEditing ? `/api/admin/coverage-zones/${newZone.id}` : "/api/admin/coverage-zones";
      const method = isEditing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        toast.success(isEditing ? "Zone updated" : "Zone added");
        setShowAddZone(false);
        setNewZone({ pincodes: [] });
        fetchData();
      }
    } catch (err) {
      toast.error("Error saving zone");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteSalesperson(id: string) {
    if (!confirm("Are you sure?")) return;
    try {
      await fetch(`/api/admin/salespersons/${id}`, { method: "DELETE" });
      setSalespersons(prev => prev.filter(s => s.id !== id));
      toast.success("Salesperson removed");
    } catch (err) {
      toast.error("Delete failed");
    }
  }

  async function handleDeleteZone(id: string) {
    if (!confirm("Delete zone? This won't remove salespersons but will unassign this zone.")) return;
    try {
      await fetch(`/api/admin/coverage-zones/${id}`, { method: "DELETE" });
      setZones(prev => prev.filter(z => z.id !== id));
      toast.success("Zone removed");
    } catch (err) {
      toast.error("Delete failed");
    }
  }



  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader 
        icon={Users} 
        title="Sales Team & Territories" 
        description="Manage geographic lead assignments and sales staff credentials."
        badge={`${salespersons.length} Active`}
      />

      {/* PHASE 1: Metrics & Global Search */}
      <div className="space-y-4">
        {/* Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="p-4 rounded-xl flex items-center justify-between border-border shadow-sm bg-card transition-all">
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Total Salespersons</p>
              <h4 className="text-2xl font-bold text-foreground tracking-tight">{salespersons.length}</h4>
            </div>
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
              <Users className="w-5 h-5" />
            </div>
          </Card>
          
          <Card 
            onClick={() => setActiveTab("matrix")}
            className="p-4 rounded-xl flex items-center justify-between border-border shadow-sm bg-card transition-all cursor-pointer hover:bg-success/5 hover:border-success/30"
            title="Click to view full Territory Matrix"
          >
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Active Coverage</p>
              <h4 className="text-2xl font-bold text-foreground tracking-tight">
                {(() => {
                  const uniquePins = new Set([
                    ...zones.flatMap(z => z.pincodes || []),
                    ...salespersons.flatMap(s => [...(s.assigned_pincodes || []), ...(s.territory?.allowed_pincodes || [])]),
                  ]).size;
                  const radiusCount =
                    zones.filter(z => (z.radius_km || 0) > 0 && z.center_coordinates?.lat).length +
                    salespersons.filter(s => s.territory?.base_coordinates?.lat).length;
                  if (uniquePins > 0 && radiusCount > 0) return `${uniquePins} PINs + ${radiusCount} Radius`;
                  if (uniquePins > 0) return `${uniquePins} PINs`;
                  if (radiusCount > 0) return `${radiusCount} Radius Zone${radiusCount > 1 ? "s" : ""}`;
                  return "0";
                })()}
              </h4>
            </div>
            <div className="w-10 h-10 rounded-full bg-success/10 flex items-center justify-center text-success">
              <MapPin className="w-5 h-5" />
            </div>
          </Card>

          <Card 
            onClick={() => setActiveTab("matrix")}
            className="p-4 rounded-xl flex items-center justify-between border-border shadow-sm bg-card transition-all cursor-pointer hover:bg-secondary/30"
            title="Click to view full Territory Matrix"
          >
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Zone Presets</p>
              <h4 className="text-2xl font-bold text-foreground tracking-tight">{zones.length}</h4>
            </div>
            <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center text-secondary-foreground">
              <Globe className="w-5 h-5" />
            </div>
          </Card>
        </div>

        {/* Global Search Bar */}
        <div className="relative">
          <Search className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input 
            className="pl-12 text-sm bg-card border-border shadow-sm focus:bg-background h-12 rounded-xl text-foreground"
            placeholder="Search by salesperson name, mobile number, PINCODE, or city..."
            value={globalSearch}
            onChange={e => setGlobalSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-border pb-px mt-6">
        <button 
          onClick={() => setActiveTab("directory")}
          className={`px-4 py-2 text-sm font-semibold border-b-2 transition-colors ${activeTab === "directory" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        >
          Directory
        </button>
        <button 
          onClick={() => setActiveTab("matrix")}
          className={`px-4 py-2 text-sm font-semibold border-b-2 transition-colors ${activeTab === "matrix" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        >
          Territory Matrix
        </button>
      </div>

      {activeTab === "directory" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mt-6">
        
        {/* Salespersons List */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-foreground tracking-tight">Active Agents</h3>
            <button 
              onClick={() => setShowAddSalesperson(true)}
              className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-full text-xs font-semibold hover:bg-primary/90 transition-all shadow-sm active:scale-95"
            >
              <UserPlus className="w-4 h-4" /> Add Agent
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredSalespersons.length === 0 ? (
              <div className="col-span-2 p-8 text-center text-muted-foreground bg-secondary/20 rounded-2xl border border-dashed border-border">
                No salespersons found.
              </div>
            ) : null}
            {filteredSalespersons.map(s => (
              <Card key={s.id} className="p-5 rounded-2xl shadow-sm hover:shadow-md transition-all group relative border-border bg-card">
                <div className="absolute top-3.5 right-3.5 flex items-center gap-1 opacity-90 group-hover:opacity-100 transition-all">
                  <button 
                    onClick={() => setEditingSalesperson(s)}
                    title="Edit Agent Details"
                    className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg transition-all"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={() => handleDeleteSalesperson(s.id!)}
                    title="Remove Agent"
                    className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-all"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-bold text-lg">
                    {s.name.charAt(0)}
                  </div>
                  <div>
                    <h4 className="font-semibold text-foreground tracking-tight">{s.name}</h4>
                    <p className="text-xs font-medium text-muted-foreground mt-0.5">{s.mobile_number}</p>
                    {s.email && (
                      <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400 mt-0.5">{s.email}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                   <div className="flex flex-wrap gap-1.5">
                     <Badge className="text-[10px] bg-[#0F7B4D]/10 text-[#0F7B4D] border border-[#0F7B4D]/25 font-semibold">
                       In-House
                     </Badge>
                     {s.territory?.base_coordinates?.lat && (
                       <Badge variant="outline" className="text-[10px] font-mono border-[#0057D9]/30 text-[#0057D9]">
                         Pin {s.territory.free_radius_km ?? 10}/{s.territory.max_radius_km ?? s.territory.operating_radius_km ?? 25} km
                       </Badge>
                     )}
                     {s.working_hours?.start_time && (
                       <Badge variant="outline" className="text-[10px] font-mono text-muted-foreground">
                         {s.working_hours.start_time}–{s.working_hours.end_time} IST
                       </Badge>
                     )}
                     {s.assigned_zone_ids && s.assigned_zone_ids.length > 0 ? (
                       s.assigned_zone_ids.map(zid => {
                         const zone = zones.find(z => z.id === zid);
                         return (
                           <Badge key={zid} variant="secondary" className="text-[10px] uppercase font-semibold">
                             {zone?.name || zid}
                           </Badge>
                         );
                       })
                     ) : (
                       <Badge variant="outline" className="text-[10px] text-muted-foreground uppercase font-semibold">
                          All Zones (Unrestricted)
                        </Badge>
                     )}
                   </div>
                   
                   <div className="flex items-center justify-between pt-3 border-t border-border">
                      <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${s.is_active ? 'bg-success/10 text-success border border-success/20' : 'bg-destructive/10 text-destructive border border-destructive/20'}`}>
                        {s.is_active ? 'Online' : 'Offline'}
                      </span>
                      <span className="text-[10px] font-medium text-muted-foreground italic">
                         Added {formatCreatedDate(s.created_at)}
                      </span>
                   </div>
                </div>
              </Card>
            ))}
          </div>
        </div>

        {/* Zones Column */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-foreground tracking-tight">Zone Presets <span className="text-xs font-normal text-muted-foreground">(Optional)</span></h3>
            <button 
              onClick={() => { 
                setNewZone({ 
                  pincodes: [],
                  radius_km: 15,
                  center_coordinates: { lat: 26.9124, lng: 75.7873 },
                  polygon_coordinates: []
                }); 
                setMapToolMode("radius");
                setShowCoverageMap(true);
                setShowAddZone(true); 
              }}
              className="p-2 bg-secondary text-secondary-foreground rounded-full hover:bg-primary/10 hover:text-primary transition-all"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3">
            {filteredZones.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground bg-secondary/20 rounded-2xl border border-dashed border-border">
                No coverage zones found.
              </div>
            ) : null}
            {filteredZones.map(z => {
              const isPoly = z.coverage_type === "polygon" || (z.polygon_coordinates && z.polygon_coordinates.length >= 3);
              const isHybrid = z.coverage_type === "hybrid" || (Boolean(z.pincodes?.length) && (Boolean(z.radius_km) || (z.polygon_coordinates && z.polygon_coordinates.length >= 3)));
              const zoneMode = z.coverage_type || (z.radius_km ? "radius" : (isPoly ? "polygon" : "pincodes"));
              return (
              <Card 
                key={z.id} 
                className="p-4 rounded-xl flex items-center justify-between group border-border shadow-sm bg-card cursor-pointer hover:bg-secondary/20 transition-all" 
                onClick={() => { 
                  setNewZone(z); 
                  setMapToolMode(isPoly ? "polygon" : "radius");
                  setShowCoverageMap(true);
                  setShowAddZone(true); 
                }}
              >
                <div className="flex-1 min-w-0 pr-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h5 className="text-sm font-semibold text-foreground tracking-tight flex items-center gap-2">
                      {z.name}
                      <span className="text-[10px] font-medium text-muted-foreground bg-secondary px-1.5 py-0.5 rounded-full">
                        {salespersons.filter(s => (s.assigned_zone_ids || []).includes(z.id!)).length} Agents
                      </span>
                    </h5>
                    {isHybrid ? (
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-indigo-500/10 text-indigo-600 border-indigo-500/30 gap-1 font-semibold">
                        ⚡ Hybrid ({z.pincodes?.length || 0} PINs + Map)
                      </Badge>
                    ) : zoneMode === "radius" ? (
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-blue-500/10 text-blue-600 border-blue-500/30 gap-1 font-semibold">
                        🎯 {z.radius_km || 15} km Radius
                      </Badge>
                    ) : zoneMode === "polygon" ? (
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-purple-500/10 text-purple-600 border-purple-500/30 gap-1 font-semibold">
                        🔷 Polygon ({z.polygon_coordinates?.length || 0} pts)
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-emerald-500/10 text-emerald-600 border-emerald-500/30 gap-1 font-semibold">
                        📮 {z.pincodes?.length || 0} PINs
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground font-medium mt-1 truncate max-w-full" title={zoneMode === "radius" ? (z.center_address_text || `${z.radius_km} km radius`) : (z.pincodes?.join(", ") || "")}>
                    {isHybrid
                      ? `${z.pincodes?.length || 0} PINs · ${z.polygon_coordinates && z.polygon_coordinates.length >= 3 ? `${z.polygon_coordinates.length} pts polygon` : `${z.radius_km || 15} km radius`}`
                      : zoneMode === "radius" 
                      ? (z.center_address_text ? `Centered: ${z.center_address_text}` : `Center: ${z.center_coordinates?.lat.toFixed(3) || "26.912"}, ${z.center_coordinates?.lng.toFixed(3) || "75.787"} (${z.radius_km || 15} km)`)
                      : zoneMode === "polygon"
                      ? `${z.polygon_coordinates?.length || 0} boundary points defined`
                      : (z.pincodes?.join(", ") || "No pincodes assigned")}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button 
                    onClick={(e) => { 
                      e.stopPropagation(); 
                      setNewZone(z); 
                      setMapToolMode(isPoly ? "polygon" : "radius");
                      setShowCoverageMap(true);
                      setShowAddZone(true); 
                    }}
                    className="p-2 text-muted-foreground hover:text-primary opacity-0 group-hover:opacity-100 transition-all"
                    title="Edit Zone"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={(e) => { e.stopPropagation(); handleDeleteZone(z.id!); }}
                    className="p-2 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-all"
                    title="Delete Zone"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </Card>
              );
            })}
          </div>
        </div>
      </div>
      )}

      {activeTab === "matrix" && (
        <TerritoryMatrix zones={zones} salespersons={salespersons} isLoaded={isLoaded} onRefresh={fetchData} />
      )}

      {/* Modals */}
      <AddAgentModal
        zones={zones}
        isSaving={isSaving}
        showAddSalesperson={showAddSalesperson}
        setShowAddSalesperson={setShowAddSalesperson}
        newSalesperson={newSalesperson}
        setNewSalesperson={setNewSalesperson}
        handleAddSalesperson={handleAddSalesperson}
      />

      
      {/* Edit Agent Modal */}
      <EditAgentModal
        zones={zones}
        isSaving={isSaving}
        editingSalesperson={editingSalesperson}
        setEditingSalesperson={setEditingSalesperson}
        handleUpdateSalesperson={handleUpdateSalesperson}
      />

      <CoverageZoneModal
        loading={loading}
        isSaving={isSaving}
        showAddZone={showAddZone}
        setShowAddZone={setShowAddZone}
        isModalMaximized={isModalMaximized}
        setIsModalMaximized={setIsModalMaximized}
        expandedPincodes={expandedPincodes}
        setExpandedPincodes={setExpandedPincodes}
        togglePincodeExpand={togglePincodeExpand}
        mapToolMode={mapToolMode}
        setMapToolMode={setMapToolMode}
        showCoverageMap={showCoverageMap}
        setShowCoverageMap={setShowCoverageMap}
        newZone={newZone}
        setNewZone={setNewZone}
        geoStates={geoStates}
        selectedState={selectedState}
        geoDistricts={geoDistricts}
        selectedDistrict={selectedDistrict}
        geoTehsils={geoTehsils}
        selectedTehsil={selectedTehsil}
        setSelectedTehsil={setSelectedTehsil}
        loadingTehsils={loadingTehsils}
        availablePincodes={availablePincodes}
        zonePincodeSearch={zonePincodeSearch}
        setZonePincodeSearch={setZonePincodeSearch}
        hubFilter={hubFilter}
        setHubFilter={setHubFilter}
        filteredAvailablePincodes={filteredAvailablePincodes}
        displayedAvailablePincodes={displayedAvailablePincodes}
        liveAutoSync={liveAutoSync}
        setLiveAutoSync={setLiveAutoSync}
        cityBoundary={cityBoundary}
        quadrantMapMarkers={quadrantMapMarkers}
        pincodeBoundariesOverlay={pincodeBoundariesOverlay}
        cityBoundaryOverlay={cityBoundaryOverlay}
        handleTogglePincodePolygon={handleTogglePincodePolygon}
        handleAutoSelectInsideCityBoundary={handleAutoSelectInsideCityBoundary}
        handleToggleQuadrantMarker={handleToggleQuadrantMarker}
        handleAutoSelectInsideMap={handleAutoSelectInsideMap}
        handleFitMapToSelectedPins={handleFitMapToSelectedPins}
        handleClaimAllUncovered={handleClaimAllUncovered}
        syncPincodesFromMap={syncPincodesFromMap}
        loadingStates={loadingStates}
        loadingDistricts={loadingDistricts}
        loadingOffices={loadingOffices}
        generatingPins={generatingPins}
        handleSelectState={handleSelectState}
        handleGenerateQuadrants={handleGenerateQuadrants}
        handleGenerateAllQuadrants={handleGenerateAllQuadrants}
        handleSelectDistrict={handleSelectDistrict}
        handleAddZone={handleAddZone}
      />
    </div>
  );
}


