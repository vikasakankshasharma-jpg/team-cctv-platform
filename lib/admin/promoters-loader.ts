import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import { computeSnapshotEtag, toPlainJson } from "@/lib/snapshot-etag";
import type { Promoter } from "@/types";

export interface AdminPromotersSnapshotPayload {
  promoters: (Promoter & { id: string })[];
  cardLayouts: { id: string; name: string }[];
  serverTime: string;
}

export async function loadAdminPromotersSnapshot(): Promise<{
  payload: AdminPromotersSnapshotPayload;
  etag: string;
}> {
  const [promotersSnap, layoutsSnap] = await Promise.all([
    adminDb
      .collection("promoters")
      .orderBy("total_ex_tax_business", "desc")
      .limit(150)
      .get()
      .catch(() => adminDb.collection("promoters").limit(150).get().catch(() => ({ docs: [] as any[] }))),
    adminDb
      .collection("comparison_card_layouts")
      .limit(50)
      .get()
      .catch(() => ({ docs: [] as any[] })),
  ]);

  const promoters = promotersSnap.docs.map((doc: any) =>
    toPlainJson(serializeDoc<Promoter>(doc))
  ) as (Promoter & { id: string })[];
  const cardLayouts = layoutsSnap.docs.map((doc: any) => ({
    id: doc.id,
    name: String(doc.data().name || doc.id),
  }));

  const payload: AdminPromotersSnapshotPayload = {
    promoters,
    cardLayouts,
    serverTime: new Date().toISOString(),
  };

  const etag = computeSnapshotEtag({
    promoters: promoters.map((p: any) => [p.id, p.status || "", p.total_ex_tax_business || 0, p.is_active ? 1 : 0]),
    layoutCount: cardLayouts.length,
  });

  return { payload, etag };
}
