"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  loadGoogleMapsSdk,
  observeGoogleMapErrorOverlay,
  recordDynamicMapLoadOncePerWidget,
  subscribeGoogleMapsAuthFailure,
} from "@/lib/maps/google-maps-loader";
import type {
  BasemapType,
  CityBoundaryOverlay,
  MapPoint,
  PincodeBoundaryOverlay,
  QuadrantMapMarker,
} from "../admin/CoverageMapCanvas";

interface GoogleCoverageCanvasProps {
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
  onUnavailable: (reason?: string) => void;
}

function makeCenterBullseyeUrl(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="12" fill="#0057D9" fill-opacity="0.22" stroke="#0057D9" stroke-width="2"/>
    <circle cx="16" cy="16" r="7" fill="#0057D9" stroke="#ffffff" stroke-width="2.5"/>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function makeShortCode(marker: QuadrantMapMarker): string {
  const name = marker.quadrantName || marker.areaName || "H";
  const words = name.replace(/[^a-zA-Z0-9\s]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function makeHubBadgeUrl(code: string, isSelected: boolean): string {
  const bg = isSelected ? "#0F7B4D" : "#B91C1C";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="38" height="22" viewBox="0 0 38 22">
    <rect x="1" y="1" width="36" height="20" rx="10" fill="${bg}" stroke="#ffffff" stroke-width="2"/>
    <text x="19" y="14.5" text-anchor="middle" fill="#ffffff" font-family="Inter,Arial,sans-serif" font-size="9.5" font-weight="700">${isSelected ? "✓" : "○"} ${code}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function makePinBadgeUrl(pin: string, status: "covered" | "partial" | "uncovered"): string {
  const bg = status === "covered" ? "#0F7B4D" : status === "partial" ? "#B45309" : "#B91C1C";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="54" height="20" viewBox="0 0 54 20">
    <rect x="1" y="1" width="52" height="18" rx="9" fill="${bg}" stroke="#ffffff" stroke-width="1.5"/>
    <text x="27" y="13.5" text-anchor="middle" fill="#ffffff" font-family="ui-monospace,monospace" font-size="10" font-weight="700">${pin}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

/**
 * Official Google Dynamic Maps Coverage Studio Canvas (100% ToS-safe, lazy-loaded).
 * Shows real Google Maps roads, streets, temples, schools, famous places & Satellite Hybrid,
 * overlaid with our permanent ₹0 India Post PIN polygons, dotted red City Limit, and real hub pins.
 */
export default function GoogleCoverageCanvas({
  center,
  zoom,
  mode,
  radiusKm,
  polygonPoints,
  onCenterChange,
  onAddPolygonPoint,
  onUpdatePolygonPoint,
  quadrantMarkers = [],
  onToggleQuadrantMarker,
  showHalos = false,
  basemap = "google_roads",
  cityBoundary = null,
  pincodeBoundaries = [],
  onTogglePincodePolygon,
  showCityBoundary = true,
  showPincodePolygons = true,
  showHubMarkers = "auto",
  onUnavailable,
}: GoogleCoverageCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const overlaysRef = useRef<any[]>([]);
  const infoWindowRef = useRef<any>(null);
  const [liveZoom, setLiveZoom] = useState<number>(zoom);
  const [ready, setReady] = useState(false);

  const modeRef = useRef(mode);
  const onCenterChangeRef = useRef(onCenterChange);
  const onAddPolygonPointRef = useRef(onAddPolygonPoint);
  const onUpdatePolygonPointRef = useRef(onUpdatePolygonPoint);
  const onUnavailableRef = useRef(onUnavailable);

  useEffect(() => {
    modeRef.current = mode;
    onCenterChangeRef.current = onCenterChange;
    onAddPolygonPointRef.current = onAddPolygonPoint;
    onUpdatePolygonPointRef.current = onUpdatePolygonPoint;
    onUnavailableRef.current = onUnavailable;
  }, [mode, onCenterChange, onAddPolygonPoint, onUpdatePolygonPoint, onUnavailable]);

  useEffect(() => {
    let cancelled = false;
    const unsubAuth = subscribeGoogleMapsAuthFailure((reason) => {
      if (!cancelled) onUnavailableRef.current(reason);
    });
    const stopErrObserver = observeGoogleMapErrorOverlay(containerRef.current, (reason) => {
      if (!cancelled) onUnavailableRef.current(reason);
    });

    loadGoogleMapsSdk().then((res) => {
      if (cancelled) return;
      const gm = (window as any).google?.maps;
      if (!res.ok || !gm?.Map || !containerRef.current) {
        onUnavailableRef.current(res.reason || "unavailable");
        return;
      }

      if (!mapRef.current) {
        const gmap = new gm.Map(containerRef.current, {
          center: { lat: center.lat, lng: center.lng },
          zoom,
          mapTypeId: basemap === "google_satellite" ? "hybrid" : "roadmap",
          streetViewControl: false,
          fullscreenControl: false,
          mapTypeControl: false,
          clickableIcons: true,
          gestureHandling: "greedy",
        });

        gmap.addListener("zoom_changed", () => {
          const z = gmap.getZoom();
          if (typeof z === "number") setLiveZoom(z);
        });

        gmap.addListener("click", (e: any) => {
          if (!e?.latLng) return;
          const pt = { lat: e.latLng.lat(), lng: e.latLng.lng() };
          if (modeRef.current === "radius") {
            onCenterChangeRef.current(pt);
          } else {
            onAddPolygonPointRef.current(pt);
          }
        });

        infoWindowRef.current = new gm.InfoWindow();
        mapRef.current = gmap;
        recordDynamicMapLoadOncePerWidget("admin-coverage-studio");
        setReady(true);
      }
    });

    return () => {
      cancelled = true;
      unsubAuth();
      stopErrObserver();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setMapTypeId(basemap === "google_satellite" ? "hybrid" : "roadmap");
  }, [basemap]);

  useEffect(() => {
    if (!mapRef.current) return;
    const c = mapRef.current.getCenter();
    if (!c || Math.abs(c.lat() - center.lat) > 0.0002 || Math.abs(c.lng() - center.lng) > 0.0002) {
      mapRef.current.panTo({ lat: center.lat, lng: center.lng });
    }
  }, [center.lat, center.lng]);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setZoom(zoom);
    setLiveZoom(zoom);
  }, [zoom]);

  const shouldRenderHubs =
    showHubMarkers === true ||
    (showHubMarkers === "auto" && (pincodeBoundaries.length === 0 || liveZoom >= 14));

  useEffect(() => {
    const map = mapRef.current;
    const gm = (window as any).google?.maps;
    if (!ready || !map || !gm) return;

    overlaysRef.current.forEach((ov) => {
      try {
        ov.setMap(null);
      } catch {}
    });
    overlaysRef.current = [];

    // 1. Google-Maps-style dotted red City / Municipal boundary
    if (showCityBoundary && cityBoundary?.rings?.length) {
      cityBoundary.rings.forEach((ring) => {
        const path = ring.map(([lat, lng]) => ({ lat, lng }));
        const fill = new gm.Polygon({
          paths: path,
          strokeOpacity: 0,
          fillColor: "#d93025",
          fillOpacity: 0.025,
          clickable: false,
          map,
        });
        const outline = new gm.Polyline({
          path,
          strokeOpacity: 0,
          icons: [
            {
              icon: { path: "M 0,-1 0,1", strokeOpacity: 0.95, strokeColor: "#d93025", scale: 3 },
              offset: "0",
              repeat: "10px",
            },
          ],
          clickable: false,
          map,
        });
        overlaysRef.current.push(fill, outline);
      });
    }

    // 2. Official India Post PINCODE polygons with hover tooltip & click-to-toggle
    if (showPincodePolygons && pincodeBoundaries.length > 0) {
      pincodeBoundaries.forEach((pb) => {
        const isCovered = pb.status === "covered";
        const isPartial = pb.status === "partial";
        const strokeColor = isCovered ? "#0F7B4D" : isPartial ? "#B45309" : "#B91C1C";
        const fillColor = isCovered ? "#22c55e" : isPartial ? "#f59e0b" : "#ef4444";

        const paths = pb.rings.map((r) => r.map(([lat, lng]) => ({ lat, lng })));
        const poly = new gm.Polygon({
          paths,
          strokeColor,
          strokeOpacity: isCovered ? 0.95 : 0.75,
          strokeWeight: isCovered ? 2.2 : 1.5,
          fillColor,
          fillOpacity: isCovered ? 0.2 : isPartial ? 0.2 : 0.08,
          clickable: true,
          map,
        });

        const toggle = () => onTogglePincodePolygon?.(pb.pincode, isCovered);
        poly.addListener("click", toggle);

        if (infoWindowRef.current) {
          poly.addListener("mouseover", (e: any) => {
            const label = isCovered ? "✓ COVERED" : isPartial ? "◐ PARTIAL" : "○ UNCOVERED";
            infoWindowRef.current.setContent(
              `<div style="font-size:11px;min-width:145px;color:#0F172A;">
                <div style="font-weight:700;color:${strokeColor};">${label} · ${pb.pincode}</div>
                ${pb.office ? `<div style="color:#334155;margin-top:2px;">${pb.office}</div>` : ""}
                ${
                  typeof pb.selectedCount === "number" && typeof pb.totalCount === "number"
                    ? `<div style="color:#64748b;font-size:10px;margin-top:2px;">${pb.selectedCount}/${pb.totalCount} hubs active · Click to toggle</div>`
                    : ""
                }
              </div>`
            );
            if (e?.latLng) {
              infoWindowRef.current.setPosition(e.latLng);
              infoWindowRef.current.open({ map });
            }
          });
          poly.addListener("mouseout", () => infoWindowRef.current.close());
        }

        const badge = new gm.Marker({
          position: { lat: pb.lat, lng: pb.lng },
          optimized: false,
          icon: {
            url: makePinBadgeUrl(pb.pincode, pb.status),
            scaledSize: new gm.Size(54, 20),
            anchor: new gm.Point(27, 10),
          },
          map,
        });
        badge.addListener("click", toggle);
        overlaysRef.current.push(poly, badge);
      });
    }

    // 3. Radius Tool
    if (mode === "radius") {
      const centerPin = new gm.Marker({
        position: { lat: center.lat, lng: center.lng },
        draggable: true,
        optimized: false,
        title: "Drag to reposition coverage center",
        icon: {
          url: makeCenterBullseyeUrl(),
          scaledSize: new gm.Size(32, 32),
          anchor: new gm.Point(16, 16),
        },
        map,
      });
      centerPin.addListener("dragend", (e: any) => {
        if (e?.latLng) onCenterChangeRef.current({ lat: e.latLng.lat(), lng: e.latLng.lng() });
      });

      const circle = new gm.Circle({
        center: { lat: center.lat, lng: center.lng },
        radius: radiusKm * 1000,
        strokeColor: "#0057D9",
        strokeOpacity: 0.9,
        strokeWeight: 2,
        fillColor: "#3b82f6",
        fillOpacity: 0.14,
        clickable: false,
        map,
      });
      overlaysRef.current.push(centerPin, circle);
    }

    // 4. Polygon Drawing Tool
    if (mode === "polygon") {
      polygonPoints.forEach((pt, idx) => {
        const vm = new gm.Marker({
          position: { lat: pt.lat, lng: pt.lng },
          draggable: Boolean(onUpdatePolygonPointRef.current),
          label: { text: String(idx + 1), color: "#ffffff", fontSize: "11px", fontWeight: "bold" },
          icon: {
            path: gm.SymbolPath.CIRCLE,
            fillColor: "#7c3aed",
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 2,
            scale: 12,
          },
          map,
        });
        vm.addListener("dragend", (e: any) => {
          if (e?.latLng && onUpdatePolygonPointRef.current) {
            onUpdatePolygonPointRef.current(idx, { lat: e.latLng.lat(), lng: e.latLng.lng() });
          }
        });
        overlaysRef.current.push(vm);
      });

      if (polygonPoints.length === 2) {
        overlaysRef.current.push(
          new gm.Polyline({
            path: polygonPoints,
            strokeColor: "#7c3aed",
            strokeWeight: 3,
            map,
          })
        );
      } else if (polygonPoints.length >= 3) {
        overlaysRef.current.push(
          new gm.Polygon({
            paths: polygonPoints,
            strokeColor: "#7c3aed",
            strokeWeight: 2.5,
            fillColor: "#8b5cf6",
            fillOpacity: 0.2,
            clickable: false,
            map,
          })
        );
      }
    }

    // 5. Zoom-adaptive real-landmark Hub markers (halos OFF by default)
    if (shouldRenderHubs && quadrantMarkers.length > 0) {
      quadrantMarkers.forEach((m) => {
        if (showHalos) {
          overlaysRef.current.push(
            new gm.Circle({
              center: { lat: m.lat, lng: m.lng },
              radius: 850,
              strokeColor: m.isSelected ? "#0F7B4D" : "#B91C1C",
              strokeOpacity: 0.45,
              strokeWeight: 1,
              fillColor: m.isSelected ? "#22c55e" : "#ef4444",
              fillOpacity: 0.1,
              clickable: false,
              map,
            })
          );
        }

        const hubMarker = new gm.Marker({
          position: { lat: m.lat, lng: m.lng },
          optimized: false,
          title: `${m.quadrantName || m.areaName} (${m.pincode})`,
          icon: {
            url: makeHubBadgeUrl(makeShortCode(m), m.isSelected),
            scaledSize: new gm.Size(38, 22),
            anchor: new gm.Point(19, 11),
          },
          map,
        });
        hubMarker.addListener("click", () => onToggleQuadrantMarker?.(m.id, m.isSelected));
        overlaysRef.current.push(hubMarker);
      });
    }
  }, [
    ready,
    mode,
    center,
    radiusKm,
    polygonPoints,
    showCityBoundary,
    cityBoundary,
    showPincodePolygons,
    pincodeBoundaries,
    shouldRenderHubs,
    quadrantMarkers,
    showHalos,
    onTogglePincodePolygon,
    onToggleQuadrantMarker,
  ]);

  return <div ref={containerRef} className="w-full h-full" />;
}
