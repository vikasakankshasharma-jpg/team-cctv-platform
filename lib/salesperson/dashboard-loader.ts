import { adminDb } from "@/lib/firebase-admin";
import { findSalespersonByUid } from "@/lib/salesperson-utils";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";
import type { Lead } from "@/types";

export interface SalespersonDashboardSnapshotPayload {
  spId: string;
  spName: string;
  totalAssigned: number;
  wonLeads: number;
  activeCount: number;
  todayFollowUps: number;
  conversionRate: number;
  activeLeads: Lead[];
  trendMonths: { label: string; wins: number }[];
  serverTime: string;
}

export async function loadSalespersonDashboardSnapshot(
  uid: string
): Promise<{ payload: SalespersonDashboardSnapshotPayload; etag: string }> {
  let totalAssigned = 0;
  let wonLeads = 0;
  let activeCount = 0;
  let todayFollowUps = 0;
  let activeLeads: Lead[] = [];
  let spId = "";
  let spName = "";
  const monthlyWins: Record<string, number> = {};

  const spDoc = await findSalespersonByUid(uid);
  if (spDoc) {
    spId = spDoc.id;
    spName = spDoc.name;

    const [assignedSnap, assignedSnap2, broadcastSnap] = await Promise.all([
      adminDb
        .collection("leads")
        .where("assigned_to_salesperson_id", "==", spId)
        .orderBy("created_at", "desc")
        .limit(150)
        .get()
        .catch(() => ({ docs: [] as any[] })),
      adminDb
        .collection("leads")
        .where("assigned_salesperson_id", "==", spId)
        .orderBy("created_at", "desc")
        .limit(150)
        .get()
        .catch(() => ({ docs: [] as any[] })),
      adminDb
        .collection("leads")
        .where("broadcasted_to_salesperson_ids", "array-contains", spId)
        .orderBy("created_at", "desc")
        .limit(100)
        .get()
        .catch(() => ({ docs: [] as any[] })),
    ]);

    const mergedDocs = new Map<string, any>();
    assignedSnap.docs.forEach((d: any) => mergedDocs.set(d.id, d));
    assignedSnap2.docs.forEach((d: any) => mergedDocs.set(d.id, d));
    broadcastSnap.docs.forEach((d: any) => mergedDocs.set(d.id, d));

    totalAssigned = mergedDocs.size;

    const allLeads = Array.from(mergedDocs.values()).map((doc) => {
      const raw = doc.data() || {};
      const dt = raw.created_at?.toDate?.() ?? new Date(raw.created_at);
      return {
        id: doc.id,
        raw,
        createdAtMs: Number.isNaN(dt.getTime()) ? 0 : dt.getTime(),
        createdAtDate: Number.isNaN(dt.getTime()) ? new Date() : dt,
      };
    });

    allLeads.sort((a, b) => b.createdAtMs - a.createdAtMs);

    allLeads.forEach(({ raw, createdAtDate, createdAtMs }) => {
      if (raw.status === "won") {
        wonLeads++;
        const key = `${createdAtDate.getFullYear()}-${String(createdAtDate.getMonth() + 1).padStart(2, "0")}`;
        monthlyWins[key] = (monthlyWins[key] || 0) + 1;
      }
      if (raw.status !== "won" && raw.status !== "lost") activeCount++;

      const ageHours = createdAtMs > 0 ? (Date.now() - createdAtMs) / 3600000 : Infinity;
      if (raw.status === "contacted" && ageHours > 24 && ageHours < 72) {
        todayFollowUps++;
      } else if (raw.status === "new" && ageHours < 4) {
        todayFollowUps++;
      }
    });

    activeLeads = allLeads
      .filter(({ raw }) => raw.status !== "won" && raw.status !== "lost")
      .slice(0, 6)
      .map(({ id, raw, createdAtDate }) =>
        toPlainJson({
          id,
          ...raw,
          created_at: createdAtDate.toISOString(),
        }) as unknown as Lead
      );
  }

  const conversionRate = totalAssigned > 0 ? Math.round((wonLeads / totalAssigned) * 100) : 0;

  const trendMonths: { label: string; wins: number }[] = [];
  for (let i = 4; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    trendMonths.push({
      label: d.toLocaleString("default", { month: "short" }),
      wins: monthlyWins[key] || 0,
    });
  }

  const payload: SalespersonDashboardSnapshotPayload = {
    spId,
    spName,
    totalAssigned,
    wonLeads,
    activeCount,
    todayFollowUps,
    conversionRate,
    activeLeads,
    trendMonths,
    serverTime: new Date().toISOString(),
  };

  const etag = computeSnapshotEtag({
    spId,
    totalAssigned,
    wonLeads,
    activeCount,
    todayFollowUps,
    activeLeads: activeLeads.map((l: any) => [l.id, l.status, l.updated_at || ""]),
    trendMonths,
  });

  return { payload, etag };
}
