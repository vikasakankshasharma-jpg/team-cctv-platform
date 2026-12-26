"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  loadGoogleMapsSdk,
  observeGoogleMapErrorOverlay,
  recordDynamicMapLoadOncePerWidget,
  subscribeGoogleMapsAuthFailure,
} from "@/lib/maps/google-maps-loader";
import type {
  UnifiedBasemap,
  UnifiedMapMarker,
  UnifiedMapPolygon,
  UnifiedMapPolyline,
} from "./UnifiedMap";

interface GoogleUnifiedMapProps {
  center: { lat: number; lng: number };
  zoom: number;
  markers: UnifiedMapMarker[];
  polylines: UnifiedMapPolyline[];
  polygons: UnifiedMapPolygon[];
  basemap: UnifiedBasemap;
  fitBoundsPoints?: { lat: number; lng: number }[];
  onMapClick?: (lat: number, lng: number) => void;
  onUnavailable: (reason?: string) => void;
  widgetKey?: string;
}

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function makeBadgeSvgDataUrl(text: string, color: string): string {
  const safeText = String(text || "•").replace(/[<>&"]/g, "");
  const width = Math.max(28, safeText.length * 7 + 14);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="28" viewBox="0 0 ${width} 28">
    <rect x="1.5" y="1.5" width="${width - 3}" height="25" rx="12.5" fill="${color}" stroke="#ffffff" stroke-width="2.5"/>
    <text x="${width / 2}" y="18" text-anchor="middle" fill="#ffffff" font-family="Inter,Arial,sans-serif" font-size="11" font-weight="700">${safeText}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function makePinSvgDataUrl(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="46" viewBox="0 0 36 46">
    <path d="M18 0C8.06 0 0 8.06 0 18C0 29.5 18 46 18 46C18 46 36 29.5 36 18C36 8.06 27.94 0 18 0Z" fill="${color}" stroke="#ffffff" stroke-width="1.5"/>
    <circle cx="18" cy="17" r="7" fill="#FFFFFF"/>
    <circle cx="18" cy="17" r="3.5" fill="${color}"/>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

/**
 * Official Google Dynamic Maps JS API visual renderer (100% ToS-safe, lazy-loaded).
 * Shows real Google Maps roads, streets, colonies, shops, temples, schools & famous places.
 * Never caches, downloads, or stores Google tiles/responses.
 */
export default function GoogleUnifiedMap({
  center,
  zoom,
  markers,
  polylines,
  polygons,
  basemap,
  fitBoundsPoints,
  onMapClick,
  onUnavailable,
  widgetKey = "unified-map",
}: GoogleUnifiedMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const [mapReady, setMapReady] = useState(false);
  const overlaysRef = useRef<any[]>([]);
  const infoWindowRef = useRef<any>(null);
  const fittedRef = useRef(false);
  const onMapClickRef = useRef(onMapClick);
  const onUnavailableRef = useRef(onUnavailable);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
    onUnavailableRef.current = onUnavailable;
  }, [onMapClick, onUnavailable]);

  // 1. Lazy-load Google Maps JS SDK and initialize map once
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
          mapTypeId: basemap === "satellite" ? "hybrid" : "roadmap",
          streetViewControl: false,
          fullscreenControl: false,
          mapTypeControl: false,
          clickableIcons: true, // Keep real Google POIs / famous places clickable & readable
          gestureHandling: "greedy",
        });

        gmap.addListener("click", (e: any) => {
          if (e?.latLng && onMapClickRef.current) {
            onMapClickRef.current(e.latLng.lat(), e.latLng.lng());
          }
        });

        infoWindowRef.current = new gm.InfoWindow();
        mapRef.current = gmap;
        setMapReady(true);
        recordDynamicMapLoadOncePerWidget(widgetKey);
      }
    });

    return () => {
      cancelled = true;
      unsubAuth();
      stopErrObserver();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Sync basemap type (Google Roadmap vs Hybrid Satellite with street/place labels)
  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    mapRef.current.setMapTypeId(basemap === "satellite" ? "hybrid" : "roadmap");
  }, [basemap, mapReady]);

  // 3. Sync center / zoom smoothly
  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    if (fitBoundsPoints && fitBoundsPoints.length >= 2 && !fittedRef.current) return;
    const current = mapRef.current.getCenter();
    if (!current || Math.abs(current.lat() - center.lat) > 0.00001 || Math.abs(current.lng() - center.lng) > 0.00001) {
      mapRef.current.panTo({ lat: center.lat, lng: center.lng });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lng, mapReady]);

  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    if (fitBoundsPoints && fitBoundsPoints.length >= 2 && !fittedRef.current) return;
    if (mapRef.current.getZoom() !== zoom) {
      mapRef.current.setZoom(zoom);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, mapReady]);

  // 4. Fit bounds once when multiple stops / ring points provided
  useEffect(() => {
    const gm = (window as any).google?.maps;
    if (!mapReady || !mapRef.current || !gm?.LatLngBounds) return;
    if (fitBoundsPoints && fitBoundsPoints.length >= 2 && !fittedRef.current) {
      fittedRef.current = true;
      const bounds = new gm.LatLngBounds();
      fitBoundsPoints.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
      mapRef.current.fitBounds(bounds, 24);
    } else if (!fitBoundsPoints || fitBoundsPoints.length < 2) {
      fittedRef.current = false;
    }
  }, [fitBoundsPoints, mapReady]);

  // 5. Render overlays (Polygons, Dashed Boundaries, Polylines, Markers)
  useEffect(() => {
    const map = mapRef.current;
    const gm = (window as any).google?.maps;
    if (!mapReady || !map || !gm) return;

    // Clear previous overlays
    overlaysRef.current.forEach((ov) => {
      try {
        ov.setMap(null);
      } catch {}
    });
    overlaysRef.current = [];

    // Polygons (including Google-Maps-style dotted red border rings)
    polygons.forEach((poly, idx) => {
      const isDashed = Boolean(poly.dashArray);
      const paths = (poly.rings || []).map((ring) => ring.map(([lat, lng]) => ({ lat, lng })));
      const strokeColor = poly.color || "#B91C1C";
      const fillColor = poly.fillColor || strokeColor;

      const gPoly = new gm.Polygon({
        paths,
        strokeColor,
        strokeOpacity: isDashed ? 0 : 0.9,
        strokeWeight: poly.weight ?? 2.2,
        fillColor,
        fillOpacity: poly.fillOpacity ?? 0.05,
        clickable: Boolean(poly.onClick || poly.tooltip || onMapClickRef.current),
        zIndex: poly.zIndex ?? idx + 1,
        map,
      });

      if (isDashed) {
        paths.forEach((path) => {
          const line = new gm.Polyline({
            path,
            strokeOpacity: 0,
            icons: [
              {
                icon: {
                  path: "M 0,-1 0,1",
                  strokeOpacity: 0.95,
                  strokeColor,
                  scale: Math.max(2, poly.weight ?? 2.2),
                },
                offset: "0",
                repeat: "10px",
              },
            ],
            clickable: false,
            zIndex: (poly.zIndex ?? idx + 1) + 1,
            map,
          });
          overlaysRef.current.push(line);
        });
      }

      if (poly.onClick) {
        gPoly.addListener("click", () => poly.onClick?.());
      } else if (onMapClickRef.current) {
        // Decorative rings (e.g. 2-ring radius overlays) must let map clicks drop/move the pin underneath
        gPoly.addListener("click", (e: any) => {
          if (e?.latLng && onMapClickRef.current) {
            onMapClickRef.current(e.latLng.lat(), e.latLng.lng());
          }
        });
      }

      if (poly.tooltip && infoWindowRef.current) {
        gPoly.addListener("mouseover", (e: any) => {
          infoWindowRef.current.setContent(
            `<div style="font-size:11px;font-weight:700;color:#0F172A;padding:2px 4px;">${escapeHtml(poly.tooltip || "")}</div>`
          );
          if (e?.latLng) {
            infoWindowRef.current.setPosition(e.latLng);
            infoWindowRef.current.open({ map });
          }
        });
        gPoly.addListener("mouseout", () => {
          infoWindowRef.current.close();
        });
      }

      overlaysRef.current.push(gPoly);
    });

    // Route polylines
    polylines.forEach((line) => {
      const isDashed = Boolean(line.dashArray);
      const gLine = new gm.Polyline({
        path: line.path.map((p) => ({ lat: p.lat, lng: p.lng })),
        strokeColor: line.color || "#0057D9",
        strokeOpacity: isDashed ? 0 : line.opacity ?? 0.85,
        strokeWeight: line.weight ?? 3.5,
        ...(isDashed
          ? {
              icons: [
                {
                  icon: {
                    path: "M 0,-1 0,1",
                    strokeOpacity: 0.85,
                    strokeColor: line.color || "#0057D9",
                    scale: 2.5,
                  },
                  offset: "0",
                  repeat: "10px",
                },
              ],
            }
          : {}),
        map,
      });
      overlaysRef.current.push(gLine);
    });

    // Markers
    markers.forEach((marker) => {
      const color = marker.color || "#0057D9";
      const safeText = String(marker.badgeText || "").replace(/[<>&"]/g, "");
      const badgeWidth = Math.max(28, safeText.length * 7 + 14);
      const iconUrl = marker.badgeText ? makeBadgeSvgDataUrl(marker.badgeText, color) : makePinSvgDataUrl(color);
      const gMarker = new gm.Marker({
        position: { lat: marker.lat, lng: marker.lng },
        map,
        draggable: Boolean(marker.draggable),
        optimized: false,
        zIndex: 100,
        title: marker.label || marker.title || "",
        icon: {
          url: iconUrl,
          scaledSize: marker.badgeText ? new gm.Size(badgeWidth, 28) : new gm.Size(36, 46),
          anchor: marker.badgeText ? new gm.Point(badgeWidth / 2, 14) : new gm.Point(18, 45),
        },
      });

      gMarker.addListener("click", () => {
        if (marker.onClick) marker.onClick();
        if ((marker.title || marker.subtitle) && infoWindowRef.current) {
          const html = `<div style="font-size:12px;color:#0F172A;min-width:140px;">
            ${marker.title ? `<div style="font-weight:700;">${marker.title}</div>` : ""}
            ${marker.subtitle ? `<div style="color:#475569;margin-top:2px;">${marker.subtitle}</div>` : ""}
          </div>`;
          infoWindowRef.current.setContent(html);
          infoWindowRef.current.open({ anchor: gMarker, map });
        }
      });

      if (marker.draggable && marker.onDragEnd) {
        gMarker.addListener("dragend", (e: any) => {
          if (e?.latLng) {
            marker.onDragEnd?.(e.latLng.lat(), e.latLng.lng());
          }
        });
      }

      overlaysRef.current.push(gMarker);
    });

    return () => {
      overlaysRef.current.forEach((ov) => {
        try {
          ov.setMap(null);
        } catch {}
      });
      overlaysRef.current = [];
    };
  }, [markers, polylines, polygons, mapReady]);

  return <div ref={containerRef} className="w-full h-full" />;
}
