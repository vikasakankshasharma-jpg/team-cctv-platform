import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";

export interface AdminSupportSnapshotPayload {
  tickets: any[];
  installers: { id: string; name: string; phone: string }[];
  serverTime: string;
}

export async function loadAdminSupportSnapshot(): Promise<{
  payload: AdminSupportSnapshotPayload;
  etag: string;
}> {
  let tickets: any[] = [];
  let installers: { id: string; name: string; phone: string }[] = [];

  try {
    const [ticketsSnap, installersSnap] = await Promise.all([
      adminDb.collection("support_tickets").orderBy("created_at", "desc").limit(50).get(),
      adminDb.collection("installers").where("is_active", "==", true).limit(50).get(),
    ]);
    tickets = ticketsSnap.docs.map((d) => toPlainJson(serializeDoc<any>(d)));
    installers = installersSnap.docs.map((d) => ({
      id: d.id,
      name: String(d.data().name || d.data().full_name || "Technician"),
      phone: String(d.data().mobile_number || d.data().phone || ""),
    }));
  } catch (err) {
    console.warn("Failed to load support snapshot from Firestore:", err);
  }

  const payload: AdminSupportSnapshotPayload = {
    tickets,
    installers,
    serverTime: new Date().toISOString(),
  };

  const etag = computeSnapshotEtag({
    tickets: tickets.map((t: any) => [t.id, t.status, t.assigned_installer_id || "", t.updated_at || ""]),
    installersCount: installers.length,
  });

  return { payload, etag };
}
