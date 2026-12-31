"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Tooltip,
  Polyline,
  Polygon,
  CircleMarker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const GoogleUnifiedMap = dynamic(() => import("./GoogleUnifiedMap"), { ssr: false });

// Strip broken default Leaflet icon URLs so bundlers never render broken "Mark" images
if (typeof window !== "undefined" && L?.Icon?.Default) {
  try {
    delete (L.Icon.Default.prototype as any)._getIconUrl;
    L.Icon.Default.mergeOptions({ iconRetinaUrl: "", iconUrl: "", shadowUrl: "" });
  } catch {
    // SSR safe
  }
}

export type UnifiedBasemap = "street" | "satellite" | "osm";

export interface UnifiedMapMarker {
  id: string;
  lat: number;
  lng: number;
  label?: string;
  badgeText?: string;
  color?: string;
  title?: string;
  subtitle?: string;
  draggable?: boolean;
  onDragEnd?: (lat: number, lng: number) => void;
  onClick?: () => void;
}

export interface UnifiedMapPolyline {
  id: string;
  path: { lat: number; lng: number }[];
  color?: string;
  weight?: number;
  opacity?: number;
  dashArray?: string;
}

export interface UnifiedMapPolygon {
  id: string;
  rings: [number, number][][];
  color?: string;
  fillColor?: string;
  fillOpacity?: number;
  weight?: number;
  dashArray?: string;
  tooltip?: string;
  zIndex?: number;
  onClick?: () => void;
}

export interface UnifiedMapProps {
  center: { lat: number; lng: number };
  zoom?: number;
  markers?: UnifiedMapMarker[];
  polylines?: UnifiedMapPolyline[];
  polygons?: UnifiedMapPolygon[];
  basemap?: UnifiedBasemap;
  showBasemapToggle?: boolean;
  fitBoundsPoints?: { lat: number; lng: number }[];
  fitBoundsKey?: string | number;
  onMapClick?: (lat: number, lng: number) => void;
  className?: string;
  height?: string;
  widgetKey?: string;
  preferGoogle?: boolean;
}

function createPinIcon(marker: UnifiedMapMarker) {
  const color = marker.color || "#0057D9";
  if (marker.badgeText) {
    return L.divIcon({
      className: "unified-map-badge-pin",
      html: `<div style="
        min-width:26px;height:26px;padding:0 6px;border-radius:9999px;
        background:${color};color:#ffffff;font-weight:700;font-size:11px;
        display:flex;align-items:center;justify-content:center;
        border:2px solid #ffffff;box-shadow:0 2px 8px rgba(15,23,42,0.35);
        font-family:Inter,system-ui,sans-serif;white-space:nowrap;
      ">${marker.badgeText}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });
  }

  return L.divIcon({
    className: "unified-map-drop-pin",
    html: `<div style="position:relative;width:36px;height:44px;cursor:${marker.draggable ? "grab" : "pointer"};">
      <svg width="34" height="42" viewBox="0 0 36 46" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 6px rgba(15,23,42,0.32));">
        <path d="M18 0C8.06 0 0 8.06 0 18C0 29.5 18 46 18 46C18 46 36 29.5 36 18C36 8.06 27.94 0 18 0Z" fill="${color}"/>
        <circle cx="18" cy="17" r="7" fill="#FFFFFF"/>
        <circle cx="18" cy="17" r="3.5" fill="${color}"/>
      </svg>
    </div>`,
    iconSize: [34, 42],
    iconAnchor: [17, 41],
  });
}

function ResizeAndViewportSync({
  center,
  zoom,
  fitBoundsPoints,
  fitBoundsKey,
}: {
  center: { lat: number; lng: number };
  zoom: number;
  fitBoundsPoints?: { lat: number; lng: number }[];
  fitBoundsKey?: string | number;
}) {
  const map = useMap();
  const fittedRef = useRef(false);
  const lastFitKeyRef = useRef<string | number | undefined>(undefined);
  const lastCenterRef = useRef<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    const container = map.getContainer();
    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(container);
    const t1 = setTimeout(() => map.invalidateSize({ animate: false }), 120);
    const t2 = setTimeout(() => map.invalidateSize({ animate: false }), 350);
    return () => {
      ro.disconnect();
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [map]);

  useEffect(() => {
    if (fitBoundsPoints && fitBoundsPoints.length >= 2) {
      const shouldRefit =
        !fittedRef.current ||
        (fitBoundsKey !== undefined && lastFitKeyRef.current !== fitBoundsKey);
      if (shouldRefit) {
        fittedRef.current = true;
        lastFitKeyRef.current = fitBoundsKey;
        lastCenterRef.current = { lat: center.lat, lng: center.lng };
        const bounds = L.latLngBounds(fitBoundsPoints.map((p) => [p.lat, p.lng] as [number, number]));
        map.fitBounds(bounds, { padding: [44, 44], maxZoom: 14 });
        return;
      }
    }
    if (!fitBoundsPoints || fitBoundsPoints.length < 2) {
      fittedRef.current = false;
      lastFitKeyRef.current = undefined;
    }
  }, [fitBoundsPoints, fitBoundsKey, map]);

  useEffect(() => {
    if (typeof center.lat === "number" && typeof center.lng === "number") {
      const prev = lastCenterRef.current;
      const changed =
        !prev ||
        Math.abs(prev.lat - center.lat) > 0.00001 ||
        Math.abs(prev.lng - center.lng) > 0.00001;
      if (!changed) return;
      lastCenterRef.current = { lat: center.lat, lng: center.lng };
      map.setView([center.lat, center.lng], map.getZoom() || zoom, { animate: true });
    }
  }, [center.lat, center.lng, zoom, map]);

  return null;
}

function ClickBridge({ onClick }: { onClick?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onClick?.(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

const DraggableMarkerItem = ({ marker }: { marker: UnifiedMapMarker }) => {
  const ref = useRef<any>(null);
  const icon = useMemo(() => createPinIcon(marker), [marker.color, marker.badgeText, marker.draggable]);

  const handlers = useMemo(
    () => ({
      click() {
        marker.onClick?.();
      },
      dragend() {
        const m = ref.current;
        if (m && marker.onDragEnd) {
          const p = m.getLatLng();
          marker.onDragEnd(p.lat, p.lng);
        }
      },
    }),
    [marker]
  );

  return (
    <Marker
      ref={ref}
      position={[marker.lat, marker.lng]}
      draggable={Boolean(marker.draggable)}
      eventHandlers={handlers}
      icon={icon}
    >
      {marker.label && (
        <Tooltip direction="top" offset={[0, -14]}>
          <span className="text-xs font-semibold">{marker.label}</span>
        </Tooltip>
      )}
      {(marker.title || marker.subtitle) && (
        <Popup>
          <div className="text-xs space-y-0.5 min-w-[140px]">
            {marker.title && <p className="font-bold text-slate-900">{marker.title}</p>}
            {marker.subtitle && <p className="text-slate-600">{marker.subtitle}</p>}
          </div>
        </Popup>
      )}
    </Marker>
  );
};

/**
 * Single Canonical Hybrid Map Engine (`<UnifiedMap />`).
 * - Primary: Official Google Dynamic Maps JS API (full Indian roads, streets, shops, temples,
 *   schools, famous places & Hybrid Satellite; ₹0 up to 70,000 loads/mo India free tier,
 *   lazy-loaded only when mounted, ZERO tile scraping or storage).
 * - Automatic Fallback: Free ₹0 zero-key Esri World Street / Topo / Satellite tiles if over the
 *   80% free-tier safety cap (56,000/mo), missing key, auth failure, or offline.
 */
export default function UnifiedMap({
  center,
  zoom = 12,
  markers = [],
  polylines = [],
  polygons = [],
  basemap: initialBasemap = "street",
  showBasemapToggle = false,
  fitBoundsPoints,
  fitBoundsKey,
  onMapClick,
  className = "",
  height = "100%",
  widgetKey = "unified-map",
  preferGoogle = true,
}: UnifiedMapProps) {
  const [basemap, setBasemap] = useState<UnifiedBasemap>(initialBasemap);
  const [googleAvailable, setGoogleAvailable] = useState<boolean>(preferGoogle);

  useEffect(() => {
    setBasemap(initialBasemap);
  }, [initialBasemap]);

  const useGoogle = googleAvailable && preferGoogle && basemap !== "osm";

  const tile = useMemo(() => {
    if (basemap === "satellite") {
      return {
        key: "esri-sat",
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
        maxNativeZoom: 19,
        maxZoom: 20,
      };
    }
    if (basemap === "osm") {
      return {
        key: "esri-topo",
        // Replaces tile.openstreetmap.org (HTTP 418 policy block) with ₹0 zero-key Esri World Topo Map
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
        attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, FAO, NOAA, USGS, OpenStreetMap contributors",
        maxNativeZoom: 17,
        maxZoom: 20,
      };
    }
    return {
      key: "esri-street",
      // Replaces CARTO Voyager (now requires API key) with ₹0 zero-key Esri World Street Map
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      attribution: "Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, OpenStreetMap contributors",
      maxNativeZoom: 17,
      maxZoom: 20,
    };
  }, [basemap]);

  return (
    <div className={`relative w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-900 ${className}`} style={{ height }}>
      <style jsx global>{`
        .unified-map-badge-pin,
        .unified-map-drop-pin {
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
        }
      `}</style>

      {useGoogle ? (
        <GoogleUnifiedMap
          center={center}
          zoom={zoom}
          markers={markers}
          polylines={polylines}
          polygons={polygons}
          basemap={basemap}
          fitBoundsPoints={fitBoundsPoints}
          onMapClick={onMapClick}
          widgetKey={widgetKey}
          onUnavailable={() => setGoogleAvailable(false)}
        />
      ) : (
        <MapContainer
          center={[center.lat, center.lng]}
          zoom={zoom}
          style={{ width: "100%", height: "100%", zIndex: 0 }}
          scrollWheelZoom
        >
          <TileLayer
            key={tile.key}
            url={tile.url}
            attribution={tile.attribution}
            maxNativeZoom={tile.maxNativeZoom}
            maxZoom={tile.maxZoom}
          />
          <ResizeAndViewportSync
            center={center}
            zoom={zoom}
            fitBoundsPoints={fitBoundsPoints}
            fitBoundsKey={fitBoundsKey}
          />
          <ClickBridge onClick={onMapClick} />

          {polygons.map((poly) => (
            <Polygon
              key={poly.id}
              positions={poly.rings as any}
              interactive={Boolean(poly.onClick || poly.tooltip)}
              eventHandlers={{
                click: (e: any) => {
                  if (poly.onClick) {
                    L.DomEvent.stopPropagation(e);
                    poly.onClick();
                  } else if (onMapClick && e?.latlng) {
                    onMapClick(e.latlng.lat, e.latlng.lng);
                  }
                },
              }}
              pathOptions={{
                color: poly.color || "#B91C1C",
                fillColor: poly.fillColor || poly.color || "#B91C1C",
                fillOpacity: poly.fillOpacity ?? 0.06,
                weight: poly.weight ?? 2.2,
                dashArray: poly.dashArray,
              }}
            >
              {poly.tooltip && <Tooltip sticky>{poly.tooltip}</Tooltip>}
            </Polygon>
          ))}

          {polylines.map((line) => (
            <Polyline
              key={line.id}
              positions={line.path.map((p) => [p.lat, p.lng] as [number, number])}
              pathOptions={{
                color: line.color || "#0057D9",
                weight: line.weight ?? 3,
                opacity: line.opacity ?? 0.85,
                dashArray: line.dashArray,
              }}
            />
          ))}

          {markers.map((marker) =>
            marker.badgeText || marker.draggable || marker.title || marker.subtitle || marker.label ? (
              <DraggableMarkerItem key={marker.id} marker={marker} />
            ) : (
              <CircleMarker
                key={marker.id}
                center={[marker.lat, marker.lng]}
                radius={7}
                pathOptions={{
                  color: "#FFFFFF",
                  weight: 2,
                  fillColor: marker.color || "#0057D9",
                  fillOpacity: 1,
                }}
                eventHandlers={marker.onClick ? { click: marker.onClick } : undefined}
              />
            )
          )}
        </MapContainer>
      )}

      {showBasemapToggle && (
        <div className="absolute top-3 left-3 z-[400] inline-flex rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 p-0.5 shadow-sm text-[11px] font-semibold">
          {(["street", "satellite", "osm"] as UnifiedBasemap[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setBasemap(m)}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                basemap === m
                  ? "bg-[#0057D9] text-white"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {m === "street" ? (googleAvailable && preferGoogle ? "Google Map" : "Street") : m === "satellite" ? "Satellite" : "Topo"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
