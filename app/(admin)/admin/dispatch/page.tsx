import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import type { Job, Hub, Installer } from "@/types";
import { PageHeader } from "@/components/admin/PageHeader";
import { DispatchClient } from "@/components/admin/DispatchClient";
import { OperationsSubNav } from "@/components/admin/navigation/AdminSubNav";
import { Truck } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dispatch & Live Jobs | Admin Console",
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
    if (value instanceof Date) {
      return value.toISOString();
    }
    if (
      typeof value._seconds === "number" &&
      typeof value._nanoseconds === "number"
    ) {
      return new Date(value._seconds * 1000 + Math.floor(value._nanoseconds / 1e6)).toISOString();
    }
    if (
      typeof value.seconds === "number" &&
      typeof value.nanoseconds === "number" &&
      Object.keys(value).length <= 3
    ) {
      return new Date(value.seconds * 1000 + Math.floor(value.nanoseconds / 1e6)).toISOString();
    }
    if (Array.isArray(value)) {
      return value.map(toPlainSerializable);
    }
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = toPlainSerializable(v);
    }
    return out;
  }
  return value;
}

export default async function DispatchPage() {
  await requireAdmin();

  let jobs: Job[] = [];
  let hubs: Hub[] = [];
  let installers: Installer[] = [];

  const serializeDoc = (doc: any) => toPlainSerializable({ id: doc.id, ...doc.data() });

  try {
    const [jobsSnap, hubsSnap, installersSnap] = await Promise.all([
      adminDb.collection("jobs").orderBy("created_at", "desc").limit(50).get(),
      adminDb.collection("hubs").where("is_active", "==", true).get(),
      adminDb.collection("installers").where("is_active", "==", true).get(),
    ]);

    jobs = jobsSnap.docs.map(serializeDoc) as Job[];
    hubs = hubsSnap.docs.map(serializeDoc) as Hub[];
    installers = installersSnap.docs.map(serializeDoc) as Installer[];
  } catch (err) {
    console.warn("Failed to load dispatch data from Firestore, using baseline state:", err);
    hubs = [
      {
        id: "hub_jaipur_central",
        name: "Jaipur Central Hub",
        city: "Jaipur",
        address: "MI Road, Jaipur, Rajasthan",
        pincodes: ["302001", "302002", "302003", "302004", "302015"],
        is_active: true,
      } as any,
    ];
    installers = [
      {
        id: "inst_1",
        full_name: "Ramesh Sharma",
        phone: "+91 98290 11223",
        status: "available",
        assigned_pincodes: ["302001", "302002"],
        rating: 4.9,
        is_active: true,
      } as any,
    ];
  }

  return (
    <div className="space-y-4 pb-8 animate-in fade-in duration-300">
      <OperationsSubNav />
      <PageHeader
        title="Dispatch & Live Jobs"
        description="Live tracking, hub & technician assignment, payment gate checks, and SLA monitoring."
        icon={Truck}
      />

      <DispatchClient jobs={jobs} hubs={hubs} installers={installers} />
    </div>
  );
}
