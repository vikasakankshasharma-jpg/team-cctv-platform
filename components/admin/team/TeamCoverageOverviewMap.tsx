"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { MapPin, Layers, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  DEFAULT_FREE_RADIUS_KM,
  DEFAULT_MAX_RADIUS_KM,
  buildCirclePolygonRing,
  normalizeInstallerTeamType,
} from "@/lib/geo/field-dispatch";
import type { Hub, Installer, Salesperson } from "@/types";
import type { UnifiedMapMarker, UnifiedMapPolygon } from "@/components/maps/UnifiedMap";

const UnifiedMap = dynamic(() => import("@/components/maps/UnifiedMap"), { ssr: false });

interface TeamCoverageOverviewMapProps {
  salespersons: Salesperson[];
}

/**
 * Live Team-Derived Coverage Map powered by <UnifiedMap /> (Google Dynamic Maps + OSM fallback).
 * Displays actual coverage derived from each field member's pinned base location:
 *   - Owned Service Teams (Emerald)
 *   - Alliance / Dealer Tie-Ups (Cobalt Blue)
 *   - Freelancers (Amber)
 *   - In-House Salespersons (Violet)
 *   - Physical Stock Hubs (Slate)
 */
export function TeamCoverageOverviewMap({ salespersons }: TeamCoverageOverviewMapProps) {
  const [installers, setInstallers] = useState<Installer[]>([]);
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [loading, setLoading] = useState(true);
  const [layers, setLayers] = useState({
    owned: true,
    alliance: true,
    freelancer: true,
    sales: true,
    hubs: true,
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/team/coverage-snapshot").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ])
      .then(([snap]) => {
        if (!active || !snap) return;
        if (Array.isArray(snap.installers)) setInstallers(snap.installers);
        if (Array.isArray(snap.hubs)) setHubs(snap.hubs);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const { markers, polygons, counts } = useMemo(() => {
    const m: UnifiedMapMarker[] = [];
    const p: UnifiedMapPolygon[] = [];
    const c = { owned: 0, alliance: 0, freelancer: 0, sales: 0, hubs: 0 };

    installers.forEach((inst) => {
      if (inst.is_active === false || inst.kyc_status === "suspended") return;
      const base = inst.territory?.base_coordinates;
      if (!base?.lat || !base?.lng) return;
      const tt = normalizeInstallerTeamType(inst);
      c[tt] += 1;
      if (!layers[tt]) return;

      const color = tt === "owned" ? "#0F7B4D" : tt === "alliance" ? "#0057D9" : "#B45309";
      const badge = tt === "owned" ? "OWN" : tt === "alliance" ? "AL" : "FR";
      const freeKm = Math.max(0, Number(inst.territory?.free_radius_km ?? DEFAULT_FREE_RADIUS_KM));
      const maxKm = Math.max(freeKm, Number(inst.territory?.max_radius_km ?? inst.territory?.operating_radius_km ?? DEFAULT_MAX_RADIUS_KM));

      if (maxKm > freeKm && inst.territory?.coverage_type !== "polygon") {
        p.push({
          id: `inst-max-${inst.id}`,
          rings: [buildCirclePolygonRing(base, maxKm)],
          color,
          fillColor: color,
          fillOpacity: 0.05,
          weight: 1.5,
          dashArray: "5 5",
          tooltip: `${inst.name} (${tt}) — Extended ${maxKm} km`,
        });
      }
      const customPoly = inst.territory?.polygon_coordinates;
      if (Array.isArray(customPoly) && customPoly.length >= 3) {
        p.push({
          id: `inst-poly-${inst.id}`,
          rings: [customPoly.map((pt) => [pt.lat, pt.lng] as [number, number])],
          color: "#7C3AED",
          fillColor: "#7C3AED",
          fillOpacity: inst.territory?.coverage_type === "polygon" ? 0.16 : 0.09,
          weight: 2.2,
          tooltip: `${inst.name} (${tt}) — ${
            inst.territory?.coverage_type === "polygon" ? "Strict Custom Split Zone" : "Custom Zone Pocket"
          }`,
        });
      }

      if (freeKm > 0 && inst.territory?.coverage_type !== "polygon") {
        // Align visual green ring with field-dispatch.ts (roadKm = airKm * 1.35 <= freeKm)
        const freeAirKm = Number((freeKm / 1.35).toFixed(1));
        p.push({
          id: `inst-free-${inst.id}`,
          rings: [buildCirclePolygonRing(base, freeAirKm)],
          color,
          fillColor: color,
          fillOpacity: 0.12,
          weight: 2,
          tooltip: `${inst.name} (${tt}) — Core Free ${freeKm} km road (~${freeAirKm} km map ring)`,
        });
      }

      m.push({
        id: `inst-pin-${inst.id}`,
        lat: base.lat,
        lng: base.lng,
        badgeText: badge,
        color,
        title: `${inst.name} (${tt.toUpperCase()})`,
        subtitle: `${freeKm}/${maxKm} km · ${inst.working_hours?.start_time || "09:30"}–${inst.working_hours?.end_time || "18:30"} IST`,
      });
    });

    salespersons.forEach((sp) => {
      if (sp.is_active === false) return;
      const base = sp.territory?.base_coordinates;
      if (!base?.lat || !base?.lng) return;
      c.sales += 1;
      if (!layers.sales) return;
      const maxKm = Math.max(0, Number(sp.territory?.max_radius_km ?? sp.territory?.operating_radius_km ?? 15));
      if (maxKm > 0) {
        p.push({
          id: `sp-max-${sp.id}`,
          rings: [buildCirclePolygonRing(base, maxKm)],
          color: "#6D28D9",
          fillColor: "#6D28D9",
          fillOpacity: 0.06,
          weight: 1.5,
          dashArray: "4 4",
          tooltip: `${sp.name} (In-House Sales) — ${maxKm} km`,
        });
      }
      m.push({
        id: `sp-pin-${sp.id}`,
        lat: base.lat,
        lng: base.lng,
        badgeText: "S",
        color: "#6D28D9",
        title: `${sp.name} (In-House Sales)`,
        subtitle: `${maxKm} km · ${sp.working_hours?.start_time || "09:30"}–${sp.working_hours?.end_time || "18:30"} IST`,
      });
    });

    hubs.forEach((h) => {
      if (h.is_active === false) return;
      const lat = Number((h as any).latitude ?? h.location?.coordinates?.lat);
      const lng = Number((h as any).longitude ?? h.location?.coordinates?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      c.hubs += 1;
      if (!layers.hubs) return;
      m.push({
        id: `hub-${h.id}`,
        lat,
        lng,
        badgeText: "HUB",
        color: "#0F172A",
        title: `${h.name} (Stock Hub)`,
        subtitle: `${h.pincode_coverage?.length || 0} PINs · Stock cap ${h.stock_capacity || 0}`,
      });
    });

    return { markers: m, polygons: p, counts: c };
  }, [installers, salespersons, hubs, layers]);

  const toggleLayer = (key: keyof typeof layers) =>
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm">
      <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-muted/20">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#0057D9]" />
          <span className="text-xs font-bold text-foreground">
            Live Team-Derived Coverage Map (3-Tier Service + In-House Sales + Hubs)
          </span>
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {([
            { key: "owned", label: `Owned (${counts.owned})`, cls: "border-emerald-500/40 text-emerald-700 bg-emerald-500/10" },
            { key: "alliance", label: `Alliance (${counts.alliance})`, cls: "border-blue-500/40 text-blue-700 bg-blue-500/10" },
            { key: "freelancer", label: `Freelance (${counts.freelancer})`, cls: "border-amber-500/40 text-amber-700 bg-amber-500/10" },
            { key: "sales", label: `Sales (${counts.sales})`, cls: "border-violet-500/40 text-violet-700 bg-violet-500/10" },
            { key: "hubs", label: `Hubs (${counts.hubs})`, cls: "border-slate-500/40 text-slate-700 dark:text-slate-200 bg-slate-500/10" },
          ] as const).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => toggleLayer(item.key)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-opacity cursor-pointer ${item.cls} ${
                layers[item.key] ? "opacity-100" : "opacity-40"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-[340px] w-full relative">
        <UnifiedMap
          center={{ lat: 26.9124, lng: 75.7873 }}
          zoom={11}
          height="340px"
          showBasemapToggle
          markers={markers}
          polygons={polygons}
          fitBoundsPoints={markers.map((m) => ({ lat: m.lat, lng: m.lng }))}
        />
        {!loading && markers.length === 0 && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-[400] bg-background/95 border border-border rounded-lg px-3 py-1.5 text-[11px] font-medium text-muted-foreground shadow-sm flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-amber-500" />
            Pin base locations in Installers or Salespersons profiles to visualize live 2-ring coverage.
          </div>
        )}
      </div>

      <div className="px-3.5 py-2 border-t border-border flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted-foreground bg-muted/10">
        <span>Solid ring = Core Free Travel Zone · Dashed ring = Extended Paid Travel Zone</span>
        <Badge variant="outline" className="text-[10px] font-mono">
          {markers.length} Pinned Anchor{markers.length === 1 ? "" : "s"}
        </Badge>
      </div>
    </div>
  );
}
