"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { Hub, Installer, Job } from "@/types";
import type {
  UnifiedBasemap,
  UnifiedMapMarker,
  UnifiedMapPolygon,
} from "@/components/maps/UnifiedMap";
import type { CentroidRow } from "@/lib/geo/radius-pincodes";
import { getOffsetDateIST, getTodayIST, formatDateIST, parseDateSafe } from "@/lib/date-utils";
import { DemoBadge, DemoFilterToggle } from "@/components/admin/shared/DemoBadge";
import {
  isDemoRecord,
  matchesDemoFilter,
  type DemoDataFilter,
} from "@/lib/demo/demo-flags";
import { formatPincodeSafe } from "@/lib/utils";
import { TEAM_TYPE_SHORT_LABEL, normalizeInstallerTeamType } from "@/lib/geo/field-dispatch";
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Loader2,
  MapPin,
  Maximize2,
  MessageSquare,
  Phone,
  Search,
  UserCheck,
  X,
} from "lucide-react";

const UnifiedMap = dynamic(() => import("@/components/maps/UnifiedMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[460px] flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-900 text-muted-foreground">
      <Loader2 className="w-6 h-6 animate-spin mb-2 text-[#0057D9]" />
      <p className="text-xs font-medium">Loading live map...</p>
    </div>
  ),
});

export type DispatchKpiFilter = "all" | "awaiting" | "active" | "surveys" | "sla";

export interface DispatchMapWidgetProps {
  jobs?: Job[];
  bookings?: any[];
  surveys?: any[];
  hubs?: Hub[];
  installers?: Installer[];
  activeKpiFilter?: DispatchKpiFilter;
  onClearKpiFilter?: () => void;
}

type LayerKey =
  | "installation"
  | "survey"
  | "booking"
  | "coverage_review"
  | "hub"
  | "technician";

type DateScope = "all" | "today" | "next7";

interface CentroidEntry {
  lat: number;
  lng: number;
  office: string;
  district: string;
  state: string;
}

interface MapPinItem {
  id: string;
  layer: LayerKey;
  title: string;
  subtitle: string;
  statusLabel: string;
  statusTone: "blue" | "emerald" | "violet" | "amber" | "red" | "slate" | "teal";
  badgeText: string;
  color: string;
  lat: number;
  lng: number;
  pincode: string;
  state: string;
  district: string;
  city: string;
  phone10: string;
  leadId: string | null;
  href: string;
  hrefLabel: string;
  assignedName: string | null;
  slotText: string | null;
  dateIST: string | null;
  isUrgent: boolean;
  isAwaiting: boolean;
  isActiveCrew: boolean;
  isSlaRisk: boolean;
  demoCarrier: { id?: string; is_demo?: boolean | null; demo_batch?: string | null };
  freeRadiusKm?: number;
  searchHaystack: string;
  isJaipurMetro: boolean;
}

const JAIPUR_CENTER = { lat: 26.895, lng: 75.802 };

const LAYER_META: Record<
  LayerKey,
  { label: string; color: string; activeClass: string; dotClass: string }
> = {
  installation: {
    label: "Installations",
    color: "#0057D9",
    activeClass:
      "bg-blue-50 text-[#0057D9] border-blue-300 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-700",
    dotClass: "bg-[#0057D9]",
  },
  survey: {
    label: "Surveys",
    color: "#7C3AED",
    activeClass:
      "bg-violet-50 text-violet-700 border-violet-300 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-700",
    dotClass: "bg-violet-600",
  },
  booking: {
    label: "Visit Bookings",
    color: "#059669",
    activeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700",
    dotClass: "bg-emerald-600",
  },
  hub: {
    label: "Hubs",
    color: "#1E293B",
    activeClass:
      "bg-slate-100 text-slate-800 border-slate-400 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-500",
    dotClass: "bg-slate-800 dark:bg-slate-200",
  },
  technician: {
    label: "Technicians",
    color: "#0D9488",
    activeClass:
      "bg-teal-50 text-teal-700 border-teal-300 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-700",
    dotClass: "bg-teal-600",
  },
  coverage_review: {
    label: "Coverage Review",
    color: "#D97706",
    activeClass:
      "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-700",
    dotClass: "bg-amber-600",
  },
};

const LAYER_ORDER: LayerKey[] = [
  "installation",
  "survey",
  "booking",
  "hub",
  "technician",
  "coverage_review",
];

let cachedCentroids: Map<string, CentroidEntry> | null = null;
let centroidPromise: Promise<Map<string, CentroidEntry>> | null = null;

function loadCentroidsOnce(): Promise<Map<string, CentroidEntry>> {
  if (cachedCentroids) return Promise.resolve(cachedCentroids);
  if (centroidPromise) return centroidPromise;
  centroidPromise = fetch("/data/pincode-boundaries/centroids.json")
    .then((res) => (res.ok ? res.json() : []))
    .then((rows: CentroidRow[]) => {
      const map = new Map<string, CentroidEntry>();
      if (Array.isArray(rows)) {
        for (const r of rows) {
          if (!Array.isArray(r) || r.length < 3) continue;
          const pin = String(r[0] || "").replace(/\D/g, "").slice(0, 6);
          const lat = Number(r[1]);
          const lng = Number(r[2]);
          if (pin.length === 6 && Number.isFinite(lat) && Number.isFinite(lng)) {
            map.set(pin, {
              lat,
              lng,
              office: String(r[3] || ""),
              district: String(r[4] || ""),
              state: String(r[5] || ""),
            });
          }
        }
      }
      cachedCentroids = map;
      return map;
    })
    .catch(() => {
      const empty = new Map<string, CentroidEntry>();
      cachedCentroids = empty;
      return empty;
    });
  return centroidPromise;
}

function buildCircleRing(lat: number, lng: number, radiusKm: number, steps = 40): [number, number][][] {
  const ring: [number, number][] = [];
  const latDegPerKm = 1 / 110.574;
  const lngDegPerKm = 1 / (111.32 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const theta = (2 * Math.PI * i) / steps;
    ring.push([lat + Math.sin(theta) * radiusKm * latDegPerKm, lng + Math.cos(theta) * radiusKm * lngDegPerKm]);
  }
  return [ring];
}

function cleanPhone10(raw: any): string {
  const d = String(raw || "").replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : "";
}

function isInJaipurMetro(lat: number, lng: number): boolean {
  return lat >= 26.65 && lat <= 27.15 && lng >= 75.55 && lng <= 76.05;
}

function toISTDateStr(val: any): string | null {
  if (!val) return null;
  if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    return val.trim();
  }
  const d = parseDateSafe(val);
  return d ? formatDateIST(d) : null;
}

function toneBadgeClass(tone: MapPinItem["statusTone"]): string {
  switch (tone) {
    case "red":
      return "bg-red-50 text-red-700 border-red-300 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800";
    case "amber":
      return "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
    case "emerald":
      return "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
    case "violet":
      return "bg-violet-50 text-violet-700 border-violet-300 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800";
    case "teal":
      return "bg-teal-50 text-teal-700 border-teal-300 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800";
    case "slate":
      return "bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600";
    default:
      return "bg-blue-50 text-[#0057D9] border-blue-300 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800";
  }
}

export function DispatchMapWidget({
  jobs,
  bookings,
  surveys,
  hubs,
  installers,
  activeKpiFilter = "all",
  onClearKpiFilter,
}: DispatchMapWidgetProps) {
  const isStandalone = jobs === undefined;
  const [fallbackMarkers, setFallbackMarkers] = useState<any[]>([]);
  const [fallbackLoading, setFallbackLoading] = useState(isStandalone);
  const [centroids, setCentroids] = useState<Map<string, CentroidEntry> | null>(cachedCentroids);

  const [basemap, setBasemap] = useState<UnifiedBasemap>("street");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedState, setSelectedState] = useState("all");
  const [selectedDistrict, setSelectedDistrict] = useState("all");
  const [selectedCity, setSelectedCity] = useState("all");
  const [dateScope, setDateScope] = useState<DateScope>("all");
  const [demoFilter, setDemoFilter] = useState<DemoDataFilter>("all");
  const [enabledLayers, setEnabledLayers] = useState<Record<LayerKey, boolean>>({
    installation: true,
    survey: true,
    booking: true,
    hub: true,
    technician: true,
    coverage_review: true,
  });
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>(JAIPUR_CENTER);
  const [mapZoom, setMapZoom] = useState<number>(11);
  const [fitScope, setFitScope] = useState<"auto" | "all">("auto");
  const [fitVersion, setFitVersion] = useState<number>(1);

  useEffect(() => {
    let active = true;
    if (!centroids) {
      loadCentroidsOnce().then((map) => {
        if (active) setCentroids(map);
      });
    }
    return () => {
      active = false;
    };
  }, [centroids]);

  useEffect(() => {
    if (!isStandalone) return;
    fetch("/api/operations/dispatch-map")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.markers)) setFallbackMarkers(data.markers);
      })
      .catch(console.error)
      .finally(() => setFallbackLoading(false));
  }, [isStandalone]);

  const allPins = useMemo<MapPinItem[]>(() => {
    if (isStandalone) {
      return fallbackMarkers
        .filter((m) => Number.isFinite(m?.coordinates?.lat) && Number.isFinite(m?.coordinates?.lng))
        .map((m) => {
          const lat = Number(m.coordinates.lat);
          const lng = Number(m.coordinates.lng);
          const isDel = m.type === "delivery";
          return {
            id: `fb_${m.id}`,
            layer: isDel ? "booking" : "installation",
            title: String(m.title || "Dispatch Pin"),
            subtitle: `${m.type || "service"} · ${m.status || "pending"}`,
            statusLabel: String(m.status || "pending").replace(/_/g, " "),
            statusTone: isDel ? "emerald" : "blue",
            badgeText: isDel ? "DEL" : "JOB",
            color: isDel ? "#059669" : "#0057D9",
            lat,
            lng,
            pincode: "",
            state: "",
            district: "",
            city: "",
            phone10: "",
            leadId: null,
            href: "/admin/dispatch",
            hrefLabel: "Open Dispatch",
            assignedName: m.agent_id || null,
            slotText: m.time_slot || null,
            dateIST: getTodayIST(),
            isUrgent: false,
            isAwaiting: false,
            isActiveCrew: true,
            isSlaRisk: false,
            demoCarrier: { id: m.id },
            searchHaystack: `${m.title || ""} ${m.status || ""} ${m.agent_id || ""}`.toLowerCase(),
            isJaipurMetro: isInJaipurMetro(lat, lng),
          } as MapPinItem;
        });
    }

    const items: MapPinItem[] = [];
    const seenIds = new Set<string>();
    const now = new Date();
    const installerById = new Map<string, Installer>();
    (installers || []).forEach((inst) => {
      if (inst.id) installerById.set(inst.id, inst);
    });
    const hubById = new Map<string, Hub>();
    (hubs || []).forEach((h) => {
      if (h.id) hubById.set(h.id, h);
    });

    const resolveCoords = (raw: any, fallbackPin: string) => {
      const c = raw?.geo_coord_source === "doc" && Number.isFinite(raw?.geo_lat) && Number.isFinite(raw?.geo_lng)
        ? { lat: Number(raw.geo_lat), lng: Number(raw.geo_lng) }
        : null;
      const cent = fallbackPin.length === 6 ? centroids?.get(fallbackPin) : undefined;
      const lat = c ? c.lat : cent ? cent.lat : Number.isFinite(raw?.geo_lat) ? Number(raw.geo_lat) : null;
      const lng = c ? c.lng : cent ? cent.lng : Number.isFinite(raw?.geo_lng) ? Number(raw.geo_lng) : null;
      const state = String(raw?.geo_state_name || cent?.state || "").trim();
      const district = String(raw?.geo_district || cent?.district || raw?.geo_city || "").trim();
      const city = String(raw?.geo_city || cent?.district || cent?.office || "").trim();
      return { lat, lng, state, district, city, office: cent?.office || "" };
    };

    // 1. Active Jobs (Installations, AMC, Warranty, Surveys)
    for (const j of jobs || []) {
      const jAny = j as any;
      const st = String(j.status || "").toLowerCase();
      if (["completed", "audited", "cancelled"].includes(st)) continue;
      const pin = String(jAny.geo_pincode || formatPincodeSafe(j.address) || jAny.pincode || "").replace(/\D/g, "").slice(0, 6);
      const geo = resolveCoords(jAny, pin);
      if (geo.lat === null || geo.lng === null) continue;

      const isSurvey = String(j.type || "").toLowerCase() === "survey";
      const acc = String(j.acceptance_status || "").toLowerCase();
      const isDeclined = acc === "declined";
      const isExpired = acc === "expired";
      const isSla = Boolean(j.sla_deadline && (parseDateSafe(j.sla_deadline)?.getTime() ?? Infinity) < now.getTime());
      const isAwaiting = !j.installer_id || ["pending", "pending_dispatch", "created", "unassigned"].includes(st);
      const isActiveCrew = ["en_route", "in_transit", "arrived", "dispatched", "assigned", "in_progress", "installing", "pending_customer_approval"].includes(st);
      const isUrgent = isDeclined || isExpired || isSla;

      const layer: LayerKey = isSurvey ? "survey" : "installation";
      const inst = j.installer_id ? installerById.get(j.installer_id) : undefined;
      const instName = inst ? `${(inst as any).full_name || inst.name} [${TEAM_TYPE_SHORT_LABEL[normalizeInstallerTeamType(inst)]}]` : null;
      const name = String(j.customer?.name || jAny.customer_name || (isSurvey ? "Site Survey" : "Installation Job"));
      const statusNice = isDeclined
        ? "Declined — Reassign!"
        : isExpired
        ? "Expired — Reassign!"
        : `${isSurvey ? "Survey" : "Install"} · ${st.replace(/_/g, " ")}`;
      const tone: MapPinItem["statusTone"] = isUrgent ? "red" : isSurvey ? "violet" : isActiveCrew ? "blue" : "amber";
      const color = isUrgent ? "#DC2626" : isSurvey ? "#7C3AED" : "#0057D9";

      const key = `job_${j.id}`;
      seenIds.add(String(j.id));
      items.push({
        id: key,
        layer,
        title: name,
        subtitle: [geo.city || geo.district, pin].filter(Boolean).join(" ") + (j.type ? ` · ${String(j.type).replace(/_/g, " ")}` : ""),
        statusLabel: statusNice,
        statusTone: tone,
        badgeText: isUrgent ? `⚠ ${pin || "JOB"}` : pin || (isSurvey ? "SRV" : "JOB"),
        color,
        lat: geo.lat,
        lng: geo.lng,
        pincode: pin,
        state: geo.state,
        district: geo.district,
        city: geo.city,
        phone10: cleanPhone10(j.customer?.mobile || jAny.mobile_number || jAny.phone),
        leadId: jAny.lead_id || null,
        href: jAny.lead_id ? `/admin/leads/${jAny.lead_id}` : isSurvey ? "/admin/dispatch?tab=surveys" : "/admin/dispatch",
        hrefLabel: jAny.lead_id ? "Open Deal" : isSurvey ? "Open Survey" : "Open Queue",
        assignedName: instName,
        slotText: j.time_slot || null,
        dateIST: toISTDateStr(j.scheduled_at || jAny.site_visit_date || jAny.preferred_date || jAny.created_at),
        isUrgent,
        isAwaiting,
        isActiveCrew,
        isSlaRisk: isSla,
        demoCarrier: { id: j.id, is_demo: jAny.is_demo, demo_batch: jAny.demo_batch },
        searchHaystack: `${j.id} ${name} ${pin} ${geo.state} ${geo.district} ${geo.city} ${instName || ""} ${st} ${j.type || ""}`.toLowerCase(),
        isJaipurMetro: isInJaipurMetro(geo.lat, geo.lng),
      });
    }

    // 2. Active Site Visit Bookings & Coverage Reviews
    for (const b of bookings || []) {
      const bId = String(b.id || "");
      if (b.source_collection === "site_surveys" && seenIds.has(bId)) continue;
      const st = String(b.status || "").toLowerCase();
      if (["completed", "cancelled", "rejected"].includes(st)) continue;
      const pin = String(b.geo_pincode || b.pincode || formatPincodeSafe(b.address) || "").replace(/\D/g, "").slice(0, 6);
      const geo = resolveCoords(b, pin);
      if (geo.lat === null || geo.lng === null) continue;

      const isCovReview = st === "coverage_review_pending";
      const isPaidVisit = String(b.visit_payment_status || "").toLowerCase() === "paid" || Number(b.visit_fee_paid || 0) > 0;
      const layer: LayerKey = isCovReview ? "coverage_review" : "booking";
      const statusLabel = isCovReview
        ? "Coverage Review"
        : isPaidVisit
        ? `Visit Paid · ₹${Number(b.visit_fee_paid || 500)} Adj.`
        : `Visit · ${st.replace(/_/g, " ")}`;
      const tone: MapPinItem["statusTone"] = isCovReview ? "amber" : "emerald";
      const color = isCovReview ? "#D97706" : "#059669";
      const name = String(b.customer_name || b.name || "Site Visit Booking");

      seenIds.add(bId);
      items.push({
        id: `bk_${bId}`,
        layer,
        title: name,
        subtitle: [geo.city || geo.district, pin, geo.state].filter(Boolean).join(" · "),
        statusLabel,
        statusTone: tone,
        badgeText: pin || (isCovReview ? "REV" : "VIS"),
        color,
        lat: geo.lat,
        lng: geo.lng,
        pincode: pin,
        state: geo.state,
        district: geo.district,
        city: geo.city,
        phone10: cleanPhone10(b.mobile_number || b.phone || b.customer_phone),
        leadId: b.lead_id || null,
        href: b.lead_id ? `/admin/leads/${b.lead_id}` : "/admin/dispatch?tab=bookings",
        hrefLabel: b.lead_id ? "Open Deal" : "Open Booking",
        assignedName: b.assigned_installer_name || null,
        slotText: [b.preferred_date || b.scheduled_date, b.time_slot].filter(Boolean).join(" · ") || null,
        dateIST: toISTDateStr(b.preferred_date || b.scheduled_date || b.created_at),
        isUrgent: isCovReview,
        isAwaiting: st === "pending" || isCovReview,
        isActiveCrew: st === "assigned",
        isSlaRisk: false,
        demoCarrier: { id: bId, is_demo: b.is_demo, demo_batch: b.demo_batch },
        searchHaystack: `${bId} ${name} ${pin} ${geo.state} ${geo.district} ${geo.city} ${st}`.toLowerCase(),
        isJaipurMetro: isInJaipurMetro(geo.lat, geo.lng),
      });
    }

    // 3. Unlinked Site Surveys
    for (const s of surveys || []) {
      const sId = String(s.id || "");
      if (seenIds.has(sId)) continue;
      const st = String(s.status || "").toLowerCase();
      if (["completed", "cancelled", "audited"].includes(st)) continue;
      const pin = String(s.geo_pincode || s.pincode || formatPincodeSafe(s.address) || "").replace(/\D/g, "").slice(0, 6);
      const geo = resolveCoords(s, pin);
      if (geo.lat === null || geo.lng === null) continue;

      items.push({
        id: `srv_${sId}`,
        layer: "survey",
        title: String(s.customer_name || "Site Survey"),
        subtitle: [geo.city || geo.district, pin].filter(Boolean).join(" · "),
        statusLabel: `Survey · ${st.replace(/_/g, " ")}`,
        statusTone: "violet",
        badgeText: pin || "SRV",
        color: "#7C3AED",
        lat: geo.lat,
        lng: geo.lng,
        pincode: pin,
        state: geo.state,
        district: geo.district,
        city: geo.city,
        phone10: cleanPhone10(s.customer_phone || s.mobile_number || s.phone),
        leadId: s.lead_id || null,
        href: s.lead_id ? `/admin/leads/${s.lead_id}` : "/admin/dispatch?tab=surveys",
        hrefLabel: s.lead_id ? "Open Deal" : "Open Survey",
        assignedName: s.assigned_installer_name || null,
        slotText: [s.preferred_date || s.scheduled_date, s.time_slot].filter(Boolean).join(" · ") || null,
        dateIST: toISTDateStr(s.preferred_date || s.scheduled_date || s.created_at),
        isUrgent: false,
        isAwaiting: !s.assigned_installer_id,
        isActiveCrew: Boolean(s.assigned_installer_id),
        isSlaRisk: false,
        demoCarrier: { id: sId, is_demo: s.is_demo, demo_batch: s.demo_batch },
        searchHaystack: `${sId} ${s.customer_name || ""} ${pin} ${geo.state} ${geo.district} ${geo.city} ${st}`.toLowerCase(),
        isJaipurMetro: isInJaipurMetro(geo.lat, geo.lng),
      });
    }

    // 4. Active Hubs (+ 10km Free-Zone Rings)
    for (const h of hubs || []) {
      const hAny = h as any;
      const pin = String(hAny.geo_pincode || hAny.pincode || "").replace(/\D/g, "").slice(0, 6);
      const geo = resolveCoords(hAny, pin);
      if (geo.lat === null || geo.lng === null) continue;
      const freeKm = Number(hAny.free_radius_km || hAny.service_radius_km || 10);
      const hubName = String(h.name || "Service Hub");
      items.push({
        id: `hub_${h.id}`,
        layer: "hub",
        title: hubName,
        subtitle: `${freeKm}km Free Service Zone${geo.city ? ` · ${geo.city}` : ""}`,
        statusLabel: `Hub · ${freeKm}km Free`,
        statusTone: "slate",
        badgeText: "HUB",
        color: "#1E293B",
        lat: geo.lat,
        lng: geo.lng,
        pincode: pin,
        state: geo.state || "Rajasthan",
        district: geo.district || "Jaipur",
        city: geo.city || hAny.city_name || "Jaipur",
        phone10: cleanPhone10(hAny.contact_phone || hAny.phone),
        leadId: null,
        href: "/admin/hubs",
        hrefLabel: "Manage Hubs",
        assignedName: null,
        slotText: `${Array.isArray(h.pincode_coverage) ? h.pincode_coverage.length : 0} linked PINs`,
        dateIST: null,
        isUrgent: false,
        isAwaiting: false,
        isActiveCrew: false,
        isSlaRisk: false,
        demoCarrier: { id: h.id, is_demo: hAny.is_demo, demo_batch: hAny.demo_batch },
        freeRadiusKm: Math.min(Math.max(freeKm, 2), 40),
        searchHaystack: `${h.id} ${hubName} ${geo.city} ${geo.state} hub`.toLowerCase(),
        isJaipurMetro: isInJaipurMetro(geo.lat, geo.lng),
      });
    }

    // 5. Active Technicians (plot when own coords/PIN exist, or fallback to linked hub coords)
    for (const inst of installers || []) {
      const iAny = inst as any;
      const pin = String(iAny.geo_pincode || "").replace(/\D/g, "").slice(0, 6);
      let geo = resolveCoords(iAny, pin);
      if (geo.lat === null || geo.lng === null) {
        const linkedHubId = iAny.hub_id || iAny.base_hub_id || iAny.primary_hub_id;
        const linkedHub: any = linkedHubId ? hubById.get(linkedHubId) : undefined;
        if (linkedHub && Number.isFinite(linkedHub.geo_lat) && Number.isFinite(linkedHub.geo_lng)) {
          geo = {
            lat: Number(linkedHub.geo_lat),
            lng: Number(linkedHub.geo_lng),
            state: String(linkedHub.geo_state_name || ""),
            district: String(linkedHub.geo_district || ""),
            city: String(linkedHub.geo_city || linkedHub.city_name || ""),
            office: "",
          };
        }
      }
      if (geo.lat === null || geo.lng === null) continue;
      const techName = String(iAny.full_name || inst.name || "Technician");
      const teamLabel = TEAM_TYPE_SHORT_LABEL[normalizeInstallerTeamType(inst)];
      items.push({
        id: `tech_${inst.id}`,
        layer: "technician",
        title: techName,
        subtitle: `${teamLabel} Crew${geo.city ? ` · ${geo.city}` : ""}`,
        statusLabel: `Tech · ${teamLabel}`,
        statusTone: "teal",
        badgeText: "TECH",
        color: "#0D9488",
        lat: geo.lat,
        lng: geo.lng,
        pincode: pin,
        state: geo.state,
        district: geo.district,
        city: geo.city,
        phone10: cleanPhone10(inst.mobile_number || iAny.phone),
        leadId: null,
        href: "/admin/installers",
        hrefLabel: "Manage Tech",
        assignedName: null,
        slotText: inst.working_hours?.start_time && inst.working_hours?.end_time
          ? `${inst.working_hours.start_time} – ${inst.working_hours.end_time} IST`
          : null,
        dateIST: null,
        isUrgent: false,
        isAwaiting: false,
        isActiveCrew: true,
        isSlaRisk: false,
        demoCarrier: { id: inst.id, is_demo: iAny.is_demo, demo_batch: iAny.demo_batch },
        searchHaystack: `${inst.id} ${techName} ${teamLabel} ${geo.city} ${geo.state} tech`.toLowerCase(),
        isJaipurMetro: isInJaipurMetro(geo.lat, geo.lng),
      });
    }

    return items;
  }, [isStandalone, fallbackMarkers, jobs, bookings, surveys, hubs, installers, centroids]);

  // Apply non-layer filters (Search, Geo cascade, Date scope, Demo toggle, KPI filter)
  const preLayerPins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const todayStr = getTodayIST();
    const plus7Str = getOffsetDateIST(7);

    return allPins.filter((p) => {
      if (!matchesDemoFilter(p.demoCarrier, demoFilter)) return false;
      if (selectedState !== "all" && p.state !== selectedState) return false;
      if (selectedDistrict !== "all" && p.district !== selectedDistrict) return false;
      if (selectedCity !== "all" && p.city !== selectedCity) return false;

      if (activeKpiFilter === "awaiting" && !p.isAwaiting) return false;
      if (activeKpiFilter === "active" && !(p.isActiveCrew || p.layer === "technician")) return false;
      if (activeKpiFilter === "surveys" && p.layer !== "survey") return false;
      if (activeKpiFilter === "sla" && !p.isSlaRisk) return false;

      if (dateScope !== "all" && p.layer !== "hub" && p.layer !== "technician") {
        if (!p.dateIST) return false;
        if (dateScope === "today" && p.dateIST !== todayStr) return false;
        if (dateScope === "next7" && (p.dateIST < todayStr || p.dateIST > plus7Str)) return false;
      }

      if (q && !p.searchHaystack.includes(q)) return false;
      return true;
    });
  }, [allPins, demoFilter, selectedState, selectedDistrict, selectedCity, activeKpiFilter, dateScope, searchQuery]);

  const layerCounts = useMemo(() => {
    const counts: Record<LayerKey, number> = {
      installation: 0,
      survey: 0,
      booking: 0,
      hub: 0,
      technician: 0,
      coverage_review: 0,
    };
    for (const p of preLayerPins) counts[p.layer]++;
    return counts;
  }, [preLayerPins]);

  const demoCounts = useMemo(() => {
    let demo = 0;
    for (const p of allPins) if (isDemoRecord(p.demoCarrier)) demo++;
    return { all: allPins.length, real: allPins.length - demo, demo };
  }, [allPins]);

  const dateCounts = useMemo(() => {
    const todayStr = getTodayIST();
    const plus7Str = getOffsetDateIST(7);
    let today = 0;
    let next7 = 0;
    for (const p of allPins) {
      if (p.layer === "hub" || p.layer === "technician") continue;
      if (!p.dateIST) continue;
      if (p.dateIST === todayStr) today++;
      if (p.dateIST >= todayStr && p.dateIST <= plus7Str) next7++;
    }
    return { all: allPins.length, today, next7 };
  }, [allPins]);

  const stateOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of allPins) if (p.state) map.set(p.state, (map.get(p.state) || 0) + 1);
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [allPins]);

  const districtOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of allPins) {
      if (selectedState !== "all" && p.state !== selectedState) continue;
      if (p.district) map.set(p.district, (map.get(p.district) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [allPins, selectedState]);

  const cityOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of allPins) {
      if (selectedState !== "all" && p.state !== selectedState) continue;
      if (selectedDistrict !== "all" && p.district !== selectedDistrict) continue;
      if (p.city) map.set(p.city, (map.get(p.city) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [allPins, selectedState, selectedDistrict]);

  // Visible pins after interactive layer toggles + deterministic spiral jitter for overlapping same-PIN coordinates
  const visiblePins = useMemo(() => {
    const rawVisible = preLayerPins.filter((p) => enabledLayers[p.layer]);
    const buckets = new Map<string, MapPinItem[]>();
    for (const p of rawVisible) {
      const key = `${p.lat.toFixed(4)}_${p.lng.toFixed(4)}`;
      const list = buckets.get(key) || [];
      list.push(p);
      buckets.set(key, list);
    }
    const jittered: MapPinItem[] = [];
    for (const list of buckets.values()) {
      if (list.length === 1) {
        jittered.push(list[0]);
        continue;
      }
      // Keep hubs anchored at their exact position, fan other stacked pins cleanly around a ~300m circle
      const hubsHere = list.filter((x) => x.layer === "hub");
      const others = list.filter((x) => x.layer !== "hub");
      jittered.push(...hubsHere);
      const radius = 0.0032;
      others.forEach((p, idx) => {
        const angle = (2 * Math.PI * idx) / others.length + (hubsHere.length > 0 ? 0.45 : 0);
        jittered.push({
          ...p,
          lat: p.lat + Math.sin(angle) * radius,
          lng: p.lng + Math.cos(angle) * radius,
        });
      });
    }
    return jittered;
  }, [preLayerPins, enabledLayers]);

  // Queue ordering: urgent/declined/SLA first, then surveys, bookings, coverage review, installations, hubs, techs
  const orderedQueue = useMemo(() => {
    const weight = (p: MapPinItem) => {
      if (p.isUrgent) return 0;
      if (p.layer === "installation") return 1;
      if (p.layer === "survey") return 2;
      if (p.layer === "coverage_review") return 3;
      if (p.layer === "booking") return 4;
      if (p.layer === "hub") return 5;
      return 6;
    };
    return [...visiblePins].sort((a, b) => weight(a) - weight(b) || a.title.localeCompare(b.title));
  }, [visiblePins]);

  const outsideJaipurPins = useMemo(
    () => visiblePins.filter((p) => !p.isJaipurMetro && p.layer !== "hub"),
    [visiblePins]
  );

  const selectedPin = useMemo(
    () => visiblePins.find((p) => p.id === selectedPinId) || null,
    [visiblePins, selectedPinId]
  );

  const fitBoundsPoints = useMemo(() => {
    const jaipurPins = visiblePins.filter((p) => p.isJaipurMetro);
    const hasGeoOverride =
      selectedState !== "all" || selectedDistrict !== "all" || selectedCity !== "all";
    const pool =
      fitScope === "all" || hasGeoOverride || jaipurPins.length < 2
        ? visiblePins
        : jaipurPins;
    return pool.map((p) => ({ lat: p.lat, lng: p.lng }));
  }, [visiblePins, fitScope, selectedState, selectedDistrict, selectedCity]);

  const mapMarkers = useMemo<UnifiedMapMarker[]>(
    () =>
      visiblePins.map((p) => ({
        id: p.id,
        lat: p.lat,
        lng: p.lng,
        badgeText: p.badgeText,
        color: p.id === selectedPinId ? "#0F172A" : p.color,
        label: `${p.title} · ${p.statusLabel}`,
        onClick: () => {
          setSelectedPinId(p.id);
          setMapCenter({ lat: p.lat, lng: p.lng });
        },
      })),
    [visiblePins, selectedPinId]
  );

  const hubPolygons = useMemo<UnifiedMapPolygon[]>(
    () =>
      visiblePins
        .filter((p) => p.layer === "hub" && p.freeRadiusKm)
        .map((p) => ({
          id: `ring_${p.id}`,
          rings: buildCircleRing(p.lat, p.lng, p.freeRadiusKm || 10),
          color: "#334155",
          fillColor: "#0057D9",
          fillOpacity: 0.06,
          weight: 1.5,
          dashArray: "6 5",
          tooltip: `${p.title} · ${p.freeRadiusKm || 10}km Free Zone`,
        })),
    [visiblePins]
  );

  const outsideSummary = useMemo(() => {
    const labels: string[] = [];
    for (const p of outsideJaipurPins) {
      const short = p.state === "Delhi" ? `DL ${p.pincode}` : p.state === "Tamil Nadu" ? `TN ${p.pincode}` : p.city ? `${p.city} ${p.pincode}` : p.pincode;
      if (short && !labels.includes(short)) labels.push(short);
      if (labels.length >= 3) break;
    }
    return labels.join(", ");
  }, [outsideJaipurPins]);

  const triggerFit = (scope: "auto" | "all") => {
    setFitScope(scope);
    setFitVersion((v) => v + 1);
  };

  if (fallbackLoading) {
    return (
      <div className="w-full min-h-[520px] flex flex-col items-center justify-center text-muted-foreground bg-slate-50/40 dark:bg-slate-900/40">
        <Loader2 className="w-7 h-7 animate-spin mb-3 text-[#0057D9]" />
        <p className="text-xs font-medium">Loading live dispatch pins...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col bg-[var(--surface)]">
      {/* Row 1: Search, Cascading Location Filters, Date Window, Demo Toggle */}
      <div className="p-3 border-b border-[var(--border)] bg-[var(--surface2)]/25 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search job, customer, PIN, hub, tech..."
              className="w-full h-8 pl-8 pr-7 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] outline-none focus:border-[#0057D9]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter map by State"
            value={selectedState}
            onChange={(e) => {
              setSelectedState(e.target.value);
              setSelectedDistrict("all");
              setSelectedCity("all");
              setFitVersion((v) => v + 1);
            }}
            className="h-8 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] outline-none cursor-pointer max-w-[140px]"
          >
            <option value="all">All States</option>
            {stateOptions.map(([s, c]) => (
              <option key={s} value={s}>{s} ({c})</option>
            ))}
          </select>

          <select
            aria-label="Filter map by District"
            value={selectedDistrict}
            onChange={(e) => {
              setSelectedDistrict(e.target.value);
              setSelectedCity("all");
              setFitVersion((v) => v + 1);
            }}
            className="h-8 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] outline-none cursor-pointer max-w-[145px]"
          >
            <option value="all">All Districts</option>
            {districtOptions.map(([d, c]) => (
              <option key={d} value={d}>{d} ({c})</option>
            ))}
          </select>

          <select
            aria-label="Filter map by City"
            value={selectedCity}
            onChange={(e) => {
              setSelectedCity(e.target.value);
              setFitVersion((v) => v + 1);
            }}
            className="h-8 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] outline-none cursor-pointer max-w-[145px]"
          >
            <option value="all">All Cities</option>
            {cityOptions.map(([c, n]) => (
              <option key={c} value={c}>{c} ({n})</option>
            ))}
          </select>

          <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[11px] font-semibold">
            {(
              [
                { id: "all", label: `All Active (${dateCounts.all})` },
                { id: "today", label: `Today (${dateCounts.today})` },
                { id: "next7", label: `Next 7D (${dateCounts.next7})` },
              ] as { id: DateScope; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setDateScope(opt.id);
                  setFitVersion((v) => v + 1);
                }}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  dateScope === opt.id
                    ? "bg-[#EFF6FF] text-[#0057D9] dark:bg-blue-950/60 dark:text-blue-300"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {demoCounts.demo > 0 && (
            <DemoFilterToggle
              value={demoFilter}
              onChange={(next) => {
                setDemoFilter(next);
                setFitVersion((v) => v + 1);
              }}
              counts={demoCounts}
            />
          )}

          {activeKpiFilter !== "all" && onClearKpiFilter && (
            <button
              type="button"
              onClick={onClearKpiFilter}
              className="h-8 px-2.5 rounded-lg border border-blue-200 bg-blue-50 text-[#0057D9] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-blue-100"
            >
              <span>KPI: {activeKpiFilter}</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Row 2: Interactive Layer Toggle Pills + Basemap Switcher + Fit Pins */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {LAYER_ORDER.map((key) => {
              const meta = LAYER_META[key];
              const active = enabledLayers[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setEnabledLayers((prev) => ({ ...prev, [key]: !prev[key] }));
                    setFitVersion((v) => v + 1);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? meta.activeClass
                      : "bg-[var(--surface)] border-[var(--border)] text-[var(--muted)] opacity-60 hover:opacity-100"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${active ? meta.dotClass : "bg-slate-400"}`} />
                  <span>{meta.label} ({layerCounts[key]})</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[11px] font-semibold">
              {(
                [
                  { id: "street", label: "Street" },
                  { id: "osm", label: "Topo" },
                  { id: "satellite", label: "Satellite" },
                ] as { id: UnifiedBasemap; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setBasemap(m.id)}
                  className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                    basemap === m.id
                      ? "bg-[#0057D9] text-white"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => triggerFit(fitScope === "all" ? "all" : "auto")}
              className="h-7 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface2)] text-[11px] font-semibold text-[var(--text)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="Re-center map on visible pins"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Fit Pins</span>
            </button>
          </div>
        </div>
      </div>

      {/* Row 3: 30/70 Split View (Queue Panel | Live Interactive Map) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(290px,31%)_1fr] min-h-[560px]">
        {/* Left Queue Panel (~30%) */}
        <div className="border-b lg:border-b-0 lg:border-r border-[var(--border)] flex flex-col max-h-[360px] lg:max-h-[600px]">
          <div className="px-3.5 py-2.5 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-2 shrink-0">
            <p className="text-[11px] font-bold text-[var(--text)]">
              {visiblePins.length} Pin{visiblePins.length === 1 ? "" : "s"} Shown on Map
              <span className="font-normal text-[var(--muted)]">
                {" "}· {selectedState !== "all" ? selectedState : "Jaipur & Pan-India"}
              </span>
            </p>
            {visiblePins.length !== allPins.length && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedState("all");
                  setSelectedDistrict("all");
                  setSelectedCity("all");
                  setDateScope("all");
                  setDemoFilter("all");
                  setEnabledLayers({
                    installation: true,
                    survey: true,
                    booking: true,
                    hub: true,
                    technician: true,
                    coverage_review: true,
                  });
                  onClearKpiFilter?.();
                  triggerFit("auto");
                }}
                className="text-[10px] font-semibold text-[#0057D9] hover:underline cursor-pointer shrink-0"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {orderedQueue.length === 0 ? (
              <div className="py-12 px-4 text-center text-[var(--muted)]">
                <MapPin className="w-7 h-7 mx-auto mb-2 opacity-30" />
                <p className="text-xs font-semibold text-[var(--text)]">No matching map pins</p>
                <p className="text-[11px] mt-0.5">
                  Try toggling layers on or resetting your filters.
                </p>
              </div>
            ) : (
              orderedQueue.map((item) => {
                const isSelected = item.id === selectedPinId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedPinId(item.id);
                      setMapCenter({ lat: item.lat, lng: item.lng });
                      setMapZoom(14);
                    }}
                    className={`w-full text-left rounded-xl border p-3 transition-all cursor-pointer ${
                      isSelected
                        ? "border-[#0057D9] bg-blue-50/50 dark:bg-blue-950/30 ring-2 ring-[#0057D9]/20"
                        : item.isUrgent
                        ? "border-red-200 dark:border-red-900/60 bg-[var(--surface)] hover:border-red-400"
                        : "border-[var(--border)] bg-[var(--surface)] hover:border-[#0057D9]/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold capitalize whitespace-nowrap ${toneBadgeClass(
                          item.statusTone
                        )}`}
                      >
                        {item.isUrgent && <AlertTriangle className="w-2.5 h-2.5 shrink-0" />}
                        {item.statusLabel}
                      </span>
                      <DemoBadge record={item.demoCarrier} />
                    </div>
                    <p className="text-xs font-bold text-[var(--text)] truncate">{item.title}</p>
                    <p className="text-[11px] text-[var(--muted)] mt-0.5 truncate">
                      {item.subtitle || item.pincode || "India"}
                    </p>
                    {(item.assignedName || item.slotText) && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-[var(--muted)] font-medium truncate">
                        {item.assignedName ? (
                          <>
                            <UserCheck className="w-3 h-3 text-[#0057D9] shrink-0" />
                            <span className="truncate">{item.assignedName}</span>
                          </>
                        ) : (
                          <>
                            <Calendar className="w-3 h-3 text-slate-500 shrink-0" />
                            <span className="truncate">{item.slotText}</span>
                          </>
                        )}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Live Map Canvas (~70%) */}
        <div className="relative min-h-[460px] lg:min-h-[600px]">
          <UnifiedMap
            preferGoogle={false}
            basemap={basemap}
            showBasemapToggle={false}
            center={mapCenter}
            zoom={mapZoom}
            markers={mapMarkers}
            polygons={hubPolygons}
            fitBoundsPoints={fitBoundsPoints}
            fitBoundsKey={`${fitScope}_${fitVersion}_${activeKpiFilter}`}
            height="100%"
            widgetKey="admin-dispatch-god-view"
            className="rounded-none"
          />

          {/* Floating Selected-Pin Action Popover */}
          {selectedPin && (
            <div className="absolute top-3 right-3 z-[500] w-[calc(100%-24px)] max-w-[300px] rounded-xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-slate-200 dark:border-zinc-700 shadow-xl p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {selectedPin.title}
                    </span>
                    <DemoBadge record={selectedPin.demoCarrier} />
                  </div>
                  <span
                    className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold capitalize ${toneBadgeClass(
                      selectedPin.statusTone
                    )}`}
                  >
                    {selectedPin.statusLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPinId(null)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-0.5 cursor-pointer shrink-0"
                  aria-label="Close pin card"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-zinc-800 pt-2">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#0057D9] shrink-0" />
                  <span className="truncate">
                    {[selectedPin.city, selectedPin.state].filter(Boolean).join(", ") || "India"}
                    {selectedPin.pincode ? ` · ${selectedPin.pincode}` : ""}
                  </span>
                </div>
                {selectedPin.assignedName && (
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">Assigned: {selectedPin.assignedName}</span>
                  </div>
                )}
                {selectedPin.slotText && (
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{selectedPin.slotText}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 pt-1">
                {selectedPin.phone10 && (
                  <>
                    <a
                      href={`tel:+91${selectedPin.phone10}`}
                      className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 dark:text-slate-100"
                    >
                      <Phone className="w-3 h-3 text-[#0057D9]" />
                      <span>Call</span>
                    </a>
                    <Link
                      href={`/admin/whatsapp?phone=91${selectedPin.phone10}`}
                      className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>WhatsApp</span>
                    </Link>
                  </>
                )}
                <Link
                  href={selectedPin.href}
                  className="ml-auto inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-[#0057D9] hover:bg-blue-700 text-white text-[11px] font-semibold whitespace-nowrap"
                >
                  <span>{selectedPin.hrefLabel}</span>
                  <ArrowUpRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          )}

          {/* Bottom-Left Pan-India Pill */}
          {outsideJaipurPins.length > 0 && fitScope !== "all" && (
            <button
              type="button"
              onClick={() => triggerFit("all")}
              className="absolute bottom-3 left-3 z-[450] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-slate-200 dark:border-zinc-700 shadow-md text-[11px] font-semibold text-slate-800 dark:text-slate-100 hover:border-[#0057D9] cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
              <span>
                Pan-India pins: {outsideJaipurPins.length} outside Jaipur
                {outsideSummary ? ` (${outsideSummary})` : ""}
              </span>
              <span className="text-[#0057D9] font-bold">→ Fit All</span>
            </button>
          )}
          {fitScope === "all" && outsideJaipurPins.length > 0 && (
            <button
              type="button"
              onClick={() => triggerFit("auto")}
              className="absolute bottom-3 left-3 z-[450] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-slate-200 dark:border-zinc-700 shadow-md text-[11px] font-semibold text-[#0057D9] hover:bg-blue-50 cursor-pointer"
            >
              <span>Back to Jaipur Core →</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
