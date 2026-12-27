import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";
import type { Installer, InstallerApplication } from "@/types";

export interface AdminInstallersSnapshotPayload {
  installers: Installer[];
  applications: InstallerApplication[];
  serverTime: string;
}

export async function loadAdminInstallersSnapshot(): Promise<{
  payload: AdminInstallersSnapshotPayload;
  etag: string;
}> {
  const [installersSnap, appSnap] = await Promise.all([
    adminDb
      .collection("installers")
      .orderBy("created_at", "desc")
      .limit(150)
      .get()
      .catch(() => adminDb.collection("installers").limit(150).get().catch(() => ({ docs: [] as any[] }))),
    adminDb
      .collection("installer_applications")
      .orderBy("created_at", "desc")
      .limit(100)
      .get()
      .catch(() =>
        adminDb.collection("installer_applications").limit(100).get().catch(() => ({ docs: [] as any[] }))
      ),
  ]);

  const installers = installersSnap.docs.map((doc: any) => toPlainJson(serializeDoc<Installer>(doc)));
  const applications = appSnap.docs.map((doc: any) => toPlainJson(serializeDoc<InstallerApplication>(doc)));

  const payload: AdminInstallersSnapshotPayload = {
    installers,
    applications,
    serverTime: new Date().toISOString(),
  };

  const etag = computeSnapshotEtag({
    installers: installers.map((i: any) => [i.id, i.is_active ? 1 : 0, i.kyc_status || "", i.team_type || ""]),
    applications: applications.map((a: any) => [a.id, a.status || ""]),
  });

  return { payload, etag };
}
