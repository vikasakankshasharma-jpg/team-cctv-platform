import { adminDb } from "@/lib/firebase-admin";
import { computeSnapshotEtag } from "@/lib/snapshot-etag";

export interface AdminInventoryHubSnapshotPayload {
  hubs: { id: string; name: string; city_name?: string }[];
  serverTime: string;
}

export async function loadAdminInventoryHubSnapshot(): Promise<{
  payload: AdminInventoryHubSnapshotPayload;
  etag: string;
}> {
  let hubs: { id: string; name: string; city_name?: string }[] = [];
  try {
    const snap = await adminDb.collection("hubs").get();
    hubs = snap.docs
      .filter((d) => d.data().is_active !== false)
      .map((d) => ({
        id: d.id,
        name: String(d.data().name || d.data().city_name || d.id),
        city_name: String(d.data().city_name || ""),
      }));
  } catch {
    hubs = [];
  }

  const payload: AdminInventoryHubSnapshotPayload = {
    hubs,
    serverTime: new Date().toISOString(),
  };

  return { payload, etag: computeSnapshotEtag(hubs) };
}
