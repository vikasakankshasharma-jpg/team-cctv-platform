import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { getBaselineCatalogData } from "@/lib/baseline-quote";
import { serializeDoc, toPlainSerializable } from "@/lib/serialization";
import type { Addon } from "@/types";
import { AddonsClient } from "@/components/admin/AddonsClient";
import { PricingStudioTabs } from "@/components/admin/pricing/PricingStudioTabs";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Add-ons & Options | Command Centre",
  description: "Configure system enhancers, storage expansions, and installation logic rules.",
};

export const dynamic = "force-dynamic";

export default async function AddonsAdminPage() {
  await requireAdmin();

  let addons: Addon[] = [];
  try {
    const snapshot = await adminDb.collection("addons").where("is_deleted", "==", false).get();
    addons = snapshot.docs.map((doc) => serializeDoc<Addon>(doc));
  } catch (err) {
    console.warn("⚠️ Failed to fetch addons from Firestore, falling back to cached baseline:", err);
    const catalog = await getBaselineCatalogData();
    addons = toPlainSerializable(catalog.addons || []);
  }

  addons.sort((a, b) => (a.display_name || "").localeCompare(b.display_name || ""));

  return (
    <div className="space-y-4">
      <PricingStudioTabs />
      <AddonsClient initialAddons={addons} />
    </div>
  );
}
