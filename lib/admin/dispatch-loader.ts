import { adminDb } from "@/lib/firebase-admin";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";
import { extractLeadLocation } from "@/lib/geo/pincode-resolver";
import { getPincodeCoordinates } from "@/lib/geo-utils";
import type { Job, Hub, Installer } from "@/types";

export interface AdminDispatchSnapshotPayload {
  jobs: Job[];
  hubs: Hub[];
  installers: Installer[];
  bookings: any[];
  surveys: any[];
  surveyInstallers: { id: string; name: string; phone: string; team_label?: string }[];
  serverTime: string;
}

export async function loadAdminDispatchSnapshot(): Promise<{
  payload: AdminDispatchSnapshotPayload;
  etag: string;
}> {
  let jobs: Job[] = [];
  let hubs: Hub[] = [];
  let installers: Installer[] = [];
  let bookings: any[] = [];
  let surveys: any[] = [];

  const serializeDoc = (doc: any) => toPlainJson({ id: doc.id, ...doc.data() });

  try {
    const [
      openJobsSnap,
      recentJobsSnap,
      hubsSnap,
      installersSnap,
      openBookingsSnap,
      recentBookingsSnap,
      surveysSnap,
    ] = await Promise.all([
      adminDb
        .collection("jobs")
        .where("status", "in", [
          "PENDING_DISPATCH",
          "BACKORDERED",
          "ASSIGNED",
          "IN_TRANSIT",
          "ARRIVED",
          "IN_PROGRESS",
          "ON_HOLD",
        ])
        .get()
        .catch(() => ({ docs: [] })),
      adminDb.collection("jobs").orderBy("created_at", "desc").limit(100).get().catch(() => ({ docs: [] })),
      adminDb.collection("hubs").where("is_active", "==", true).get().catch(() => ({ docs: [] })),
      adminDb.collection("installers").where("is_active", "==", true).get().catch(() => ({ docs: [] })),
      adminDb
        .collection("site_visit_bookings")
        .where("status", "in", ["pending", "confirmed", "assigned", "rescheduled", "coverage_review_pending"])
        .get()
        .catch(() => ({ docs: [] })),
      adminDb.collection("site_visit_bookings").orderBy("created_at", "desc").limit(100).get().catch(() => ({ docs: [] })),
      adminDb.collection("site_surveys").orderBy("created_at", "desc").limit(100).get().catch(() => ({ docs: [] })),
    ]);

    const isIndiaCoord = (lat: any, lng: any): boolean => {
      const a = Number(lat);
      const b = Number(lng);
      return Number.isFinite(a) && Number.isFinite(b) && a >= 6 && a <= 38 && b >= 67 && b <= 99;
    };

    const extractCoords = (raw: any): { lat: number; lng: number } | null => {
      const candidates = [
        raw?.address?.coordinates,
        raw?.coordinates,
        raw?.base_coordinates,
        raw?.current_location,
        raw?.last_location,
        raw?.location,
        raw?.geo,
        { lat: raw?.latitude ?? raw?.lat, lng: raw?.longitude ?? raw?.lng },
      ];
      for (const c of candidates) {
        if (!c || typeof c !== "object") continue;
        const lat = c.lat ?? c.latitude;
        const lng = c.lng ?? c.longitude ?? c.lon;
        if (isIndiaCoord(lat, lng)) {
          return { lat: Number(lat), lng: Number(lng) };
        }
      }
      return null;
    };

    const resolveHubFallback = (raw: any): { lat: number; lng: number } | null => {
      const name = String(raw?.name || "").toLowerCase();
      if (name.includes("mi road") || (name.includes("jaipur") && name.includes("central"))) {
        return { lat: 26.9154, lng: 75.8189 };
      }
      if (name.includes("mansarovar") || (name.includes("jaipur") && name.includes("south"))) {
        return { lat: 26.8505, lng: 75.7647 };
      }
      if (name.includes("jhotwara")) {
        return { lat: 26.9455, lng: 75.7524 };
      }
      if (name.includes("vaishali")) {
        return { lat: 26.9116, lng: 75.7443 };
      }
      return null;
    };

    const enrichGeo = (raw: any) => {
      const loc = extractLeadLocation(raw, raw);
      const pin = String(
        raw.geo_pincode || loc.pincode || raw.pincode || raw.address?.pincode || ""
      )
        .replace(/\D/g, "")
        .slice(0, 6);
      const directCoords = extractCoords(raw);
      const pinCoords = !directCoords && pin.length === 6 ? getPincodeCoordinates(pin) : null;
      return {
        ...raw,
        geo_pincode: pin || null,
        geo_state_name: raw.geo_state_name || loc.state || null,
        geo_district: raw.geo_district || raw.detected_district || raw.address?.district || loc.city || null,
        geo_city: raw.geo_city || loc.city || null,
        geo_lat: directCoords?.lat ?? pinCoords?.lat ?? null,
        geo_lng: directCoords?.lng ?? pinCoords?.lng ?? null,
        geo_coord_source: directCoords ? "doc" : pinCoords ? "pincode" : null,
      };
    };

    const enrichHubGeo = (raw: any) => {
      const directCoords = extractCoords(raw);
      const pinList: any[] = Array.isArray(raw.pincode_coverage) ? raw.pincode_coverage : [];
      const rawPin = String(raw.pincode || pinList[0] || "").replace(/\D/g, "").slice(0, 6);
      const pinCoords = !directCoords && rawPin.length === 6 ? getPincodeCoordinates(rawPin) : null;
      const fallback = !directCoords && !pinCoords ? resolveHubFallback(raw) : null;
      const chosen = directCoords || pinCoords || fallback;
      return {
        ...raw,
        geo_pincode: rawPin || null,
        geo_state_name: raw.geo_state_name || raw.state || "Rajasthan",
        geo_district: raw.geo_district || raw.district || raw.city_name || "Jaipur",
        geo_city: raw.geo_city || raw.city_name || "Jaipur",
        geo_lat: chosen?.lat ?? null,
        geo_lng: chosen?.lng ?? null,
        geo_coord_source: directCoords ? "doc" : pinCoords ? "pincode" : fallback ? "hub_fallback" : null,
      };
    };

    const enrichInstallerGeo = (raw: any) => {
      const directCoords = extractCoords(raw);
      const covList: any[] = Array.isArray(raw.territory?.pincode_coverage)
        ? raw.territory.pincode_coverage
        : [];
      const rawPin = String(
        raw.base_pincode || raw.home_pincode || raw.pincode || raw.territory?.base_pincode || covList[0] || ""
      )
        .replace(/\D/g, "")
        .slice(0, 6);
      const pinCoords = !directCoords && rawPin.length === 6 ? getPincodeCoordinates(rawPin) : null;
      return {
        ...raw,
        geo_pincode: rawPin || null,
        geo_state_name: raw.geo_state_name || raw.state || null,
        geo_district: raw.geo_district || raw.district || null,
        geo_city: raw.geo_city || raw.city_name || raw.city || null,
        geo_lat: directCoords?.lat ?? pinCoords?.lat ?? null,
        geo_lng: directCoords?.lng ?? pinCoords?.lng ?? null,
        geo_coord_source: directCoords ? "doc" : pinCoords ? "pincode" : null,
      };
    };

    const jobById = new Map<string, Job>();
    [...openJobsSnap.docs, ...recentJobsSnap.docs].forEach((doc: any) => {
      if (!jobById.has(doc.id)) jobById.set(doc.id, enrichGeo(serializeDoc(doc)) as Job);
    });
    jobs = Array.from(jobById.values());
    hubs = hubsSnap.docs.map((doc: any) => enrichHubGeo(serializeDoc(doc))) as Hub[];
    installers = installersSnap.docs.map((doc: any) => enrichInstallerGeo(serializeDoc(doc))) as Installer[];
    surveys = surveysSnap.docs.map((doc: any) => enrichGeo(serializeDoc(doc)));

    const seenBookingIds = new Set<string>();
    const bookingDocs: any[] = [];
    for (const doc of [...openBookingsSnap.docs, ...recentBookingsSnap.docs]) {
      if (seenBookingIds.has(doc.id)) continue;
      seenBookingIds.add(doc.id);
      bookingDocs.push(enrichGeo(serializeDoc(doc)));
    }
    const surveyFallbackBookings = surveysSnap.docs
      .filter((doc: any) => !seenBookingIds.has(doc.id))
      .map((doc: any) => {
        const d = doc.data() as any;
        return enrichGeo(toPlainJson({
          id: doc.id,
          source_collection: "site_surveys",
          customer_name: d.customer_name || "Site Survey",
          mobile_number: d.customer_phone || d.mobile_number || "",
          address: d.address || d.site_address || "",
          pincode: d.pincode || "",
          preferred_date: d.preferred_date || d.scheduled_date || "",
          time_slot: d.time_slot || "",
          status: d.status || "pending",
          created_at: d.created_at,
        }));
      });
    bookings = [...bookingDocs, ...surveyFallbackBookings];
  } catch (err) {
    console.warn("Failed to load dispatch snapshot from Firestore:", err);
  }

  const surveyInstallers = installers.map((i: any) => {
    const tt =
      i.team_type === "owned"
        ? "Owned"
        : i.team_type === "alliance" || i.entity_type === "firm"
        ? "Alliance"
        : "Freelancer";
    return {
      id: i.id,
      name: i.name || i.full_name || "Technician",
      phone: i.mobile_number || i.phone || "",
      team_label: tt,
    };
  });

  const payload: AdminDispatchSnapshotPayload = {
    jobs,
    hubs,
    installers,
    bookings,
    surveys,
    surveyInstallers,
    serverTime: new Date().toISOString(),
  };

  const etagFingerprint = {
    jobs: jobs.map((j: any) => [j.id, j.status, j.acceptance_status || "", j.installer_id || "", j.geo_state_name || "", j.geo_district || "", j.geo_city || "", j.geo_lat != null ? 1 : 0]),
    bookings: bookings.map((b: any) => [b.id, b.status, b.preferred_date || "", b.geo_state_name || "", b.geo_district || "", b.geo_city || "", b.geo_lat != null ? 1 : 0]),
    surveys: surveys.map((s: any) => [s.id, s.status, s.assigned_installer_id || "", s.geo_lat != null ? 1 : 0]),
    hubs: hubs.map((h: any) => [h.id, h.geo_lat != null ? 1 : 0]),
    installers: installers.map((i: any) => [i.id, i.geo_lat != null ? 1 : 0]),
    hubCount: hubs.length,
    installerCount: installers.length,
  };

  return {
    payload,
    etag: computeSnapshotEtag(etagFingerprint),
  };
}
