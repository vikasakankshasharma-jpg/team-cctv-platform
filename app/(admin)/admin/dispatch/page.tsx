import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import type { Job, Hub, Installer } from "@/types";
import { PageHeader } from "@/components/admin/PageHeader";
import { DispatchHubClient } from "@/components/admin/dispatch/DispatchHubClient";
import { Truck } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Site Visits & Dispatch | Admin Console",
};

export const dynamic = "force-dynamic";

function toPlainSerializable(value: any): any {
  if (value === null || value === undefined) return value;
  if (typeof value === "object") {
    if (typeof value.toDate === "function") {
      try {
        return value.toDate().toISOString();
      } catch {
        return null;
      }
    }
    if (value instanceof Date) return value.toISOString();
    if (typeof value._seconds === "number" && typeof value._nanoseconds === "number") {
      return new Date(value._seconds * 1000 + Math.floor(value._nanoseconds / 1e6)).toISOString();
    }
    if (
      typeof value.seconds === "number" &&
      typeof value.nanoseconds === "number" &&
      Object.keys(value).length <= 3
    ) {
      return new Date(value.seconds * 1000 + Math.floor(value.nanoseconds / 1e6)).toISOString();
    }
    if (Array.isArray(value)) return value.map(toPlainSerializable);
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = toPlainSerializable(v);
    }
    return out;
  }
  return value;
}

export default async function DispatchPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  await requireAdmin();
  const sp = searchParams ? await searchParams : {};

  let jobs: Job[] = [];
  let hubs: Hub[] = [];
  let installers: Installer[] = [];
  let bookings: any[] = [];
  let surveys: any[] = [];

  const serializeDoc = (doc: any) => toPlainSerializable({ id: doc.id, ...doc.data() });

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
        return toPlainSerializable({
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
    console.warn("Failed to load dispatch data from Firestore:", err);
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

  return (
    <div className="space-y-4 pb-8">
      <PageHeader
        title="Site Visits & Dispatch"
        description="Unified field operations for live jobs, technician assignments, site visit bookings, and surveys."
        icon={Truck}
        badge={`${jobs.length} Jobs · ${bookings.length} Visits`}
      />

      <Suspense fallback={null}>
        <DispatchHubClient
          jobs={jobs}
          hubs={hubs}
          installers={installers}
          bookings={bookings}
          surveys={surveys}
          surveyInstallers={surveyInstallers}
          defaultTab={sp.tab || "jobs"}
        />
      </Suspense>
    </div>
  );
}
