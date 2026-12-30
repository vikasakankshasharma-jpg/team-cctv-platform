"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { 
  MapContainer, 
  TileLayer, 
  Marker, 
  Circle, 
  Polygon, 
  Polyline, 
  Tooltip,
  useMapEvents, 
  useMap 
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Prevent broken CDN image resolution in Next.js/Leaflet
if (typeof window !== "undefined" && L?.Icon?.Default) {
  try {
    delete (L.Icon.Default.prototype as any)._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: "",
      iconUrl: "",
      shadowUrl: "",
    });
  } catch (_) {}
}

export interface MapPoint {
  lat: number;
  lng: number;
}

export interface QuadrantMapMarker {
  id: string; // e.g., "302020:North-East" or "302020"
  pincode: string;
  quadrantName?: string;
  areaName?: string;
  lat: number;
  lng: number;
  isSelected: boolean; // true = Green (Covered), false = Red (Uncovered)
}

export type BasemapType = "google_roads" | "google_satellite" | "osm";

export interface CityBoundaryOverlay {
  name: string;
  rings: [number, number][][];
  center?: { lat: number; lng: number };
}

export interface PincodeBoundaryOverlay {
  pincode: string;
  status: "covered" | "partial" | "uncovered";
  rings: [number, number][][];
  lat: number;
  lng: number;
  office?: string;
  selectedCount?: number;
  totalCount?: number;
}

interface CoverageMapCanvasProps {
  center: MapPoint;
  zoom: number;
  mode: "radius" | "polygon";
  radiusKm: number;
  polygonPoints: MapPoint[];
  onCenterChange: (center: MapPoint) => void;
  onAddPolygonPoint: (point: MapPoint) => void;
  onUpdatePolygonPoint?: (index: number, point: MapPoint) => void;
  quadrantMarkers?: QuadrantMapMarker[];
  onToggleQuadrantMarker?: (id: string, currentlySelected: boolean) => void;
  showHalos?: boolean;
  basemap?: BasemapType;
  cityBoundary?: CityBoundaryOverlay | null;
  pincodeBoundaries?: PincodeBoundaryOverlay[];
  onTogglePincodePolygon?: (pincode: string, currentlyCovered: boolean) => void;
  showCityBoundary?: boolean;
  showPincodePolygons?: boolean;
  showHubMarkers?: boolean | "auto";
}

// Map Center & Fly Controller with automated size invalidation for modals
function MapViewController({ center, zoom }: { center: MapPoint; zoom: number }) {
  const map = useMap();

  useEffect(() => {
    // Invalidate size immediately and with multiple delays to accommodate modal transitions
    map.invalidateSize();
    const t1 = setTimeout(() => map.invalidateSize(), 100);
    const t2 = setTimeout(() => map.invalidateSize(), 300);
    const t3 = setTimeout(() => map.invalidateSize(), 700);

    const onResize = () => map.invalidateSize();
    window.addEventListener("resize", onResize);

    const container = map.getContainer();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && container) {
      observer = new ResizeObserver(() => {
        map.invalidateSize();
      });
      observer.observe(container);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      window.removeEventListener("resize", onResize);
      if (observer) observer.disconnect();
    };
  }, [map]);

  useEffect(() => {
    if (center?.lat && center?.lng) {
      map.flyTo([center.lat, center.lng], zoom, { duration: 0.6 });
    }
  }, [center.lat, center.lng, zoom, map]);
  return null;
}

// Click event listener & zoom tracker on map
function MapInteractionHandler({
  mode,
  onCenterChange,
  onAddPolygonPoint,
  onZoomChange,
}: {
  mode: "radius" | "polygon";
  onCenterChange: (center: MapPoint) => void;
  onAddPolygonPoint: (point: MapPoint) => void;
  onZoomChange?: (z: number) => void;
}) {
  const map = useMapEvents({
    click(e) {
      const lat = e.latlng.lat;
      const lng = e.latlng.lng;
      if (mode === "radius") {
        onCenterChange({ lat, lng });
      } else if (mode === "polygon") {
        onAddPolygonPoint({ lat, lng });
      }
    },
    zoomend() {
      onZoomChange?.(map.getZoom());
    },
  });
  return null;
}

function PincodePolygonLayer({
  item,
  onToggle,
}: {
  item: PincodeBoundaryOverlay;
  onToggle?: (pincode: string, currentlyCovered: boolean) => void;
}) {
  const isCovered = item.status === "covered";
  const isPartial = item.status === "partial";
  const strokeColor = isCovered ? "#16a34a" : isPartial ? "#d97706" : "#dc2626";
  const fillColor = isCovered ? "#22c55e" : isPartial ? "#f59e0b" : "#ef4444";

  const labelIcon = useMemo(() => {
    const bg = isCovered ? "#15803d" : isPartial ? "#b45309" : "#b91c1c";
    return L.divIcon({
      className: "pincode-poly-badge",
      html: `<div style="
        padding: 1px 6px;
        border-radius: 999px;
        background: ${bg};
        color: #ffffff;
        font-size: 10px;
        font-weight: 700;
        font-family: ui-monospace, monospace;
        border: 1.5px solid #ffffff;
        box-shadow: 0 2px 6px rgba(0,0,0,0.35);
        white-space: nowrap;
        cursor: pointer;
        user-select: none;
      ">${item.pincode}</div>`,
      iconSize: [54, 18],
      iconAnchor: [27, 9],
    });
  }, [item.pincode, isCovered, isPartial]);

  const handlers = useMemo(
    () => ({
      click(e: any) {
        L.DomEvent.stopPropagation(e);
        onToggle?.(item.pincode, isCovered);
      },
    }),
    [onToggle, item.pincode, isCovered]
  );

  return (
    <>
      <Polygon
        positions={item.rings as any}
        eventHandlers={handlers}
        pathOptions={{
          color: strokeColor,
          fillColor,
          fillOpacity: isCovered ? 0.24 : isPartial ? 0.24 : 0.09,
          weight: isCovered ? 2.2 : 1.5,
          dashArray: isCovered ? undefined : "4, 4",
        }}
      >
        <Tooltip sticky opacity={0.96}>
          <div style={{ fontSize: "11px", minWidth: "145px" }}>
            <div style={{ fontWeight: 700, color: strokeColor }}>
              {isCovered ? "✓ COVERED PIN" : isPartial ? "◐ PARTIAL PIN" : "⭕ UNCOVERED PIN"} · {item.pincode}
            </div>
            {item.office && <div style={{ color: "#334155", marginTop: "2px" }}>{item.office}</div>}
            {typeof item.selectedCount === "number" && typeof item.totalCount === "number" && (
              <div style={{ color: "#64748b", fontSize: "10px", marginTop: "2px" }}>
                {item.selectedCount}/{item.totalCount} hubs active · Click to toggle
              </div>
            )}
          </div>
        </Tooltip>
      </Polygon>
      <Marker position={[item.lat, item.lng]} icon={labelIcon} eventHandlers={handlers} />
    </>
  );
}

// Custom Draggable Center Marker with Red Bullseye icon
function CenterMarker({
  center,
  onDragEnd
}: {
  center: MapPoint;
  onDragEnd: (p: MapPoint) => void;
}) {
  const markerRef = useRef<any>(null);

  const customCenterIcon = useMemo(() => {
    return L.divIcon({
      className: "coverage-center-marker-icon",
      html: `
        <div style="
          width: 32px;
          height: 32px;
          background: #2563eb;
          color: white;
          border-radius: 50%;
          border: 3px solid #ffffff;
          box-shadow: 0 4px 10px rgba(0,0,0,0.35);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 15px;
          cursor: grab;
        ">
          🎯
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });
  }, []);

  const eventHandlers = useMemo(
    () => ({
      dragend() {
        const m = markerRef.current;
        if (m != null) {
          const latlng = m.getLatLng();
          onDragEnd({ lat: latlng.lat, lng: latlng.lng });
        }
      }
    }),
    [onDragEnd]
  );

  return (
    <Marker
      draggable={true}
      eventHandlers={eventHandlers}
      position={[center.lat, center.lng]}
      ref={markerRef}
      icon={customCenterIcon}
    />
  );
}

// Numbered polygon vertex marker
function PolygonVertexMarker({
  point,
  index,
  onDragEnd
}: {
  point: MapPoint;
  index: number;
  onDragEnd?: (p: MapPoint) => void;
}) {
  const markerRef = useRef<any>(null);

  const vertexIcon = useMemo(() => {
    return L.divIcon({
      className: "polygon-vertex-marker-icon",
      html: `
        <div style="
          width: 24px;
          height: 24px;
          background: #7c3aed;
          color: white;
          border-radius: 50%;
          border: 2px solid #ffffff;
          box-shadow: 0 2px 6px rgba(0,0,0,0.4);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 11px;
          font-weight: 700;
          cursor: grab;
        ">
          ${index + 1}
        </div>
      `,
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });
  }, [index]);

  const eventHandlers = useMemo(
    () => ({
      dragend() {
        const m = markerRef.current;
        if (m != null && onDragEnd) {
          const latlng = m.getLatLng();
          onDragEnd({ lat: latlng.lat, lng: latlng.lng });
        }
      }
    }),
    [onDragEnd]
  );

  return (
    <Marker
      draggable={!!onDragEnd}
      eventHandlers={eventHandlers}
      position={[point.lat, point.lng]}
      ref={markerRef}
      icon={vertexIcon}
    />
  );
}

// Interactive Quadrant micro-zone circle marker
function QuadrantMarkerItem({
  marker,
  onToggle,
  showHalos = true
}: {
  marker: QuadrantMapMarker;
  onToggle?: (id: string, currentlySelected: boolean) => void;
  showHalos?: boolean;
}) {
  const icon = useMemo(() => {
    const isSel = marker.isSelected;
    const bg = isSel ? "#16a34a" : "#dc2626";
    const symbol = isSel ? "✓" : "⭕";
    const isCompass = (name?: string) =>
      !name ||
      ['north-west', 'north-east', 'south-east', 'south-west', 'north west', 'north east', 'south west', 'south east', 'nw', 'ne', 'sw', 'se'].includes(
        String(name).trim().toLowerCase()
      );

    const nameToUse: string = (!isCompass(marker.quadrantName) && marker.quadrantName)
      ? marker.quadrantName
      : (!isCompass(marker.areaName) && marker.areaName)
        ? marker.areaName
        : "Hub";

    const shortCode = nameToUse
      .split(/[\s/&-]+/)
      .map(w => w.charAt(0))
      .slice(0, 2)
      .join('')
      .toUpperCase() || "HB";

    return L.divIcon({
      className: `quadrant-marker-icon`,
      html: `
        <div style="
          min-width: 28px;
          height: 24px;
          padding: 0 5px;
          background: ${bg};
          color: white;
          border-radius: 12px;
          border: 2px solid #ffffff;
          box-shadow: 0 2px 6px rgba(0,0,0,0.35);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 10px;
          font-weight: 700;
          cursor: pointer;
          user-select: none;
          transition: transform 0.15s ease, background 0.2s ease;
        " title="${marker.pincode} ${marker.quadrantName || ''}">
          <span style="font-size: 9px; margin-right: 2px;">${symbol}</span>
          <span>${shortCode}</span>
        </div>
      `,
      iconSize: [30, 24],
      iconAnchor: [15, 12]
    });
  }, [marker.isSelected, marker.quadrantName, marker.pincode]);

  const eventHandlers = useMemo(
    () => ({
      click(e: any) {
        L.DomEvent.stopPropagation(e);
        if (onToggle) {
          onToggle(marker.id, marker.isSelected);
        }
      }
    }),
    [onToggle, marker.id, marker.isSelected]
  );

  return (
    <>
      {/* Visual circle indicating delivery hub coverage halo perimeter */}
      {showHalos && (
        <Circle
          center={[marker.lat, marker.lng]}
          radius={850}
          eventHandlers={eventHandlers}
          pathOptions={{
            color: marker.isSelected ? "#16a34a" : "#dc2626",
            fillColor: marker.isSelected ? "#22c55e" : "#ef4444",
            fillOpacity: marker.isSelected ? 0.28 : 0.14,
            weight: 1.5,
            dashArray: marker.isSelected ? undefined : "4, 4"
          }}
        />
      )}
      {/* Clickable pill marker at delivery hub position */}
      <Marker
        position={[marker.lat, marker.lng]}
        icon={icon}
        eventHandlers={eventHandlers}
      >
        <Tooltip direction="top" offset={[0, -12]} opacity={0.96}>
          <div style={{ fontSize: "11px", minWidth: "140px", padding: "2px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px" }}>
              <span style={{ fontWeight: 700, color: marker.isSelected ? "#15803d" : "#b91c1c" }}>
                {marker.isSelected ? "✓ COVERED" : "⭕ UNCOVERED"}
              </span>
              <span style={{ color: "#6b7280", fontWeight: 600 }}>{marker.pincode}</span>
            </div>
            {marker.quadrantName && (
              <div style={{ fontWeight: 600, marginTop: "2px", color: "#111827" }}>
                {marker.quadrantName} <span style={{ fontSize: "10px", fontWeight: 500, color: "#6b7280" }}>(Delivery Hub)</span>
              </div>
            )}
            {marker.areaName && (
              <div style={{ color: "#4b5563", fontSize: "10px", marginTop: "2px", maxWidth: "180px", whiteSpace: "normal" }}>
                {marker.areaName}
              </div>
            )}
            <div style={{ marginTop: "4px", paddingTop: "4px", borderTop: "1px solid #e5e7eb", color: "#6b7280", fontStyle: "italic", fontSize: "10px" }}>
              {marker.isSelected ? "Click to unselect (reverts to red)" : "Click to select (turns green)"}
            </div>
          </div>
        </Tooltip>
      </Marker>
    </>
  );
}

export default function CoverageMapCanvas({
  center,
  zoom,
  mode,
  radiusKm,
  polygonPoints,
  onCenterChange,
  onAddPolygonPoint,
  onUpdatePolygonPoint,
  quadrantMarkers,
  onToggleQuadrantMarker,
  showHalos = false,
  basemap = "google_roads",
  cityBoundary = null,
  pincodeBoundaries = [],
  onTogglePincodePolygon,
  showCityBoundary = true,
  showPincodePolygons = true,
  showHubMarkers = "auto",
}: CoverageMapCanvasProps) {
  const [liveZoom, setLiveZoom] = useState<number>(zoom);

  useEffect(() => {
    setLiveZoom(zoom);
  }, [zoom]);

  const shouldRenderHubs =
    showHubMarkers === true ||
    (showHubMarkers === "auto" && (pincodeBoundaries.length === 0 || liveZoom >= 14));

  const tileConfig = useMemo(() => {
    switch (basemap) {
      case "google_satellite":
        return {
          key: "esri_satellite",
          url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
          maxNativeZoom: 19,
          maxZoom: 20,
        };
      case "osm":
        return {
          key: "esri_topo",
          // Replaces tile.openstreetmap.org (HTTP 418 policy block) with ₹0 zero-key Esri World Topo Map
          url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
          attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, FAO, NOAA, USGS, OpenStreetMap contributors",
          maxNativeZoom: 17,
          maxZoom: 20,
        };
      case "google_roads":
      default:
        return {
          key: "esri_street",
          // Replaces CARTO Voyager (now requires API key) with ₹0 zero-key Esri World Street Map
          url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
          attribution: "Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, OpenStreetMap contributors",
          maxNativeZoom: 17,
          maxZoom: 20,
        };
    }
  }, [basemap]);

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={zoom}
      style={{ width: "100%", height: "100%", zIndex: 0 }}
      scrollWheelZoom={true}
    >
      <TileLayer
        key={tileConfig.key}
        attribution={tileConfig.attribution}
        url={tileConfig.url}
        maxNativeZoom={tileConfig.maxNativeZoom}
        maxZoom={tileConfig.maxZoom}
      />

      <MapViewController center={center} zoom={zoom} />
      <MapInteractionHandler
        mode={mode}
        onCenterChange={onCenterChange}
        onAddPolygonPoint={onAddPolygonPoint}
        onZoomChange={setLiveZoom}
      />

      {/* Google-Maps-style Dotted Red City / Municipal Boundary Overlay */}
      {showCityBoundary && cityBoundary && cityBoundary.rings && cityBoundary.rings.length > 0 && (
        <Polygon
          positions={cityBoundary.rings as any}
          interactive={false}
          pathOptions={{
            color: "#d93025",
            fillColor: "#d93025",
            fillOpacity: 0.03,
            weight: 3,
            opacity: 0.92,
            dashArray: "3, 7",
          }}
        />
      )}

      {/* Official PINCODE Boundary Polygons (Click to toggle entire PIN) */}
      {showPincodePolygons &&
        pincodeBoundaries.map((pb) => (
          <PincodePolygonLayer key={pb.pincode} item={pb} onToggle={onTogglePincodePolygon} />
        ))}

      {/* Mode A: Circular Radius */}
      {mode === "radius" && (
        <>
          <CenterMarker center={center} onDragEnd={onCenterChange} />
          <Circle
            center={[center.lat, center.lng]}
            radius={radiusKm * 1000}
            pathOptions={{
              color: "#2563eb",
              fillColor: "#3b82f6",
              fillOpacity: 0.22,
              weight: 2
            }}
          />
        </>
      )}

      {/* Mode B: Polygon Drawing */}
      {mode === "polygon" && (
        <>
          {/* Render individual numbered vertex markers */}
          {polygonPoints.map((pt, idx) => (
            <PolygonVertexMarker
              key={`${idx}-${pt.lat}-${pt.lng}`}
              point={pt}
              index={idx}
              onDragEnd={(newPt) => {
                if (onUpdatePolygonPoint) onUpdatePolygonPoint(idx, newPt);
              }}
            />
          ))}

          {/* Polyline if exactly 2 points */}
          {polygonPoints.length === 2 && (
            <Polyline
              positions={polygonPoints.map((p) => [p.lat, p.lng] as [number, number])}
              pathOptions={{ color: "#7c3aed", weight: 3, dashArray: "6, 6" }}
            />
          )}

          {/* Full Polygon if >= 3 points */}
          {polygonPoints.length >= 3 && (
            <Polygon
              positions={polygonPoints.map((p) => [p.lat, p.lng] as [number, number])}
              pathOptions={{
                color: "#7c3aed",
                fillColor: "#8b5cf6",
                fillOpacity: 0.25,
                weight: 2.5
              }}
            />
          )}
        </>
      )}

      {/* Quadrant micro-zone indicators (Zoom-adaptive: auto at zoom >= 13 or when forced ON) */}
      {shouldRenderHubs &&
        quadrantMarkers?.map((marker) => (
          <QuadrantMarkerItem
            key={marker.id}
            marker={marker}
            onToggle={onToggleQuadrantMarker}
            showHalos={showHalos}
          />
        ))}
    </MapContainer>
  );
}
