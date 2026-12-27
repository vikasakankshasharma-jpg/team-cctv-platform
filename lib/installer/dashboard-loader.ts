import { adminDb } from "@/lib/firebase-admin";
import { COLLECTIONS } from "@/lib/constants";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";
import type { Installer, Lead } from "@/types";

export interface InstallerDashboardSnapshotPayload {
  installerId: string;
  installerName: string;
  walletBalance: number;
  slaScore: number;
  jobsCompleted: number;
  activeLeads: Lead[];
  serverTime: string;
}

export async function loadInstallerDashboardSnapshot(
  installerId: string,
  installerNameFallback: string
): Promise<{ payload: InstallerDashboardSnapshotPayload; etag: string }> {
  const [installerDoc, leadsSnap, jobsSnap] = await Promise.all([
    adminDb.collection(COLLECTIONS.INSTALLERS).doc(installerId).get(),
    adminDb
      .collection(COLLECTIONS.LEADS)
      .where("status", "in", ["new", "contacted", "site_visit", "negotiation", "quoted", "booked", "won", "in_progress"])
      .orderBy("created_at", "desc")
      .limit(100)
      .get()
      .catch(() => ({ docs: [] as any[] })),
    adminDb
      .collection("jobs")
      .where("installer_id", "==", installerId)
      .where("status", "in", ["PENDING_DISPATCH", "assigned", "en_route", "in_progress", "pending_customer_approval"])
      .get()
      .catch(() => ({ docs: [] as any[] })),
  ]);

  const installerData = (installerDoc.data() || {}) as Installer;
  const activeLeads: Lead[] = [];

  leadsSnap.docs.forEach((doc: any) => {
    const data = doc.data() || {};
    const assignedId = data.assigned_to_installer_id || data.assigned_installer_id;
    if (
      assignedId === installerId ||
      (Array.isArray(data.broadcasted_to_installer_ids) &&
        data.broadcasted_to_installer_ids.includes(installerId))
    ) {
      activeLeads.push(
        toPlainJson({
          id: doc.id,
          ...data,
          assigned_installer_id: assignedId,
          assigned_to_installer_id: assignedId,
        }) as unknown as Lead
      );
    }
  });

  jobsSnap.docs.forEach((doc: any) => {
    const j = doc.data() || {};
    activeLeads.push(
      toPlainJson({
        id: doc.id,
        customer_name: j.customer?.name || "Installation Job",
        customer_mobile: j.customer?.mobile || "",
        address: {
          pincode: j.address?.pincode,
          city: j.address?.city,
          full_address: j.address?.full_address,
        },
        status: "in_progress",
        assigned_installer_id: installerId,
        assigned_to_installer_id: installerId,
        created_at: j.created_at || new Date().toISOString(),
        job_status: j.status,
      }) as unknown as Lead
    );
  });

  const payload: InstallerDashboardSnapshotPayload = {
    installerId,
    installerName: installerData.name || installerNameFallback || "Installer",
    walletBalance: Number(installerData.wallet_balance || 0),
    slaScore: Number(installerData.sla_score ?? 100),
    jobsCompleted: Number(installerData.jobs_completed || 0),
    activeLeads,
    serverTime: new Date().toISOString(),
  };

  const etag = computeSnapshotEtag({
    installerId,
    walletBalance: payload.walletBalance,
    slaScore: payload.slaScore,
    jobsCompleted: payload.jobsCompleted,
    leads: activeLeads.map((l: any) => [
      l.id,
      l.status,
      l.job_status || "",
      l.acceptance_status || "",
      l.overtime_status || "",
      l.assigned_installer_id || "",
    ]),
  });

  return { payload, etag };
}
