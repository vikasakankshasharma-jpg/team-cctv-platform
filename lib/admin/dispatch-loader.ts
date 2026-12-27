import { adminDb } from "@/lib/firebase-admin";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";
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
    const [jobsSnap, hubsSnap, installersSnap, bookingsSnap, surveysSnap] = await Promise.all([
      adminDb.collection("jobs").orderBy("created_at", "desc").limit(50).get().catch(() => ({ docs: [] })),
      adminDb.collection("hubs").where("is_active", "==", true).get().catch(() => ({ docs: [] })),
      adminDb.collection("installers").where("is_active", "==", true).get().catch(() => ({ docs: [] })),
      adminDb.collection("site_visit_bookings").orderBy("created_at", "desc").limit(50).get().catch(() => ({ docs: [] })),
      adminDb.collection("site_surveys").orderBy("created_at", "desc").limit(50).get().catch(() => ({ docs: [] })),
    ]);

    jobs = jobsSnap.docs.map(serializeDoc) as Job[];
    hubs = hubsSnap.docs.map(serializeDoc) as Hub[];
    installers = installersSnap.docs.map(serializeDoc) as Installer[];
    surveys = surveysSnap.docs.map(serializeDoc);

    const seenBookingIds = new Set<string>();
    const bookingDocs = bookingsSnap.docs.map((doc: any) => {
      seenBookingIds.add(doc.id);
      return serializeDoc(doc);
    });
    const surveyFallbackBookings = surveysSnap.docs
      .filter((doc: any) => !seenBookingIds.has(doc.id))
      .map((doc: any) => {
        const d = doc.data() as any;
        return toPlainJson({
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
        });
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
    jobs: jobs.map((j: any) => [j.id, j.status, j.acceptance_status || "", j.installer_id || ""]),
    bookings: bookings.map((b: any) => [b.id, b.status, b.preferred_date || ""]),
    surveys: surveys.map((s: any) => [s.id, s.status, s.assigned_installer_id || ""]),
    hubCount: hubs.length,
    installerCount: installers.length,
  };

  return {
    payload,
    etag: computeSnapshotEtag(etagFingerprint),
  };
}
