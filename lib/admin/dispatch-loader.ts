import { adminDb } from "@/lib/firebase-admin";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";
import { extractLeadLocation } from "@/lib/geo/pincode-resolver";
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

    const enrichGeo = (raw: any) => {
      const loc = extractLeadLocation(raw, raw);
      return {
        ...raw,
        geo_pincode: raw.geo_pincode || loc.pincode || null,
        geo_state_name: raw.geo_state_name || loc.state || null,
        geo_district: raw.geo_district || raw.detected_district || raw.address?.district || loc.city || null,
        geo_city: raw.geo_city || loc.city || null,
      };
    };

    const jobById = new Map<string, Job>();
    [...openJobsSnap.docs, ...recentJobsSnap.docs].forEach((doc: any) => {
      if (!jobById.has(doc.id)) jobById.set(doc.id, enrichGeo(serializeDoc(doc)) as Job);
    });
    jobs = Array.from(jobById.values());
    hubs = hubsSnap.docs.map(serializeDoc) as Hub[];
    installers = installersSnap.docs.map(serializeDoc) as Installer[];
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
    jobs: jobs.map((j: any) => [j.id, j.status, j.acceptance_status || "", j.installer_id || "", j.geo_state_name || "", j.geo_district || "", j.geo_city || ""]),
    bookings: bookings.map((b: any) => [b.id, b.status, b.preferred_date || "", b.geo_state_name || "", b.geo_district || "", b.geo_city || ""]),
    surveys: surveys.map((s: any) => [s.id, s.status, s.assigned_installer_id || ""]),
    hubCount: hubs.length,
    installerCount: installers.length,
  };

  return {
    payload,
    etag: computeSnapshotEtag(etagFingerprint),
  };
}
