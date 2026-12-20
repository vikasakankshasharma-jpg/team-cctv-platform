import { Suspense } from "react";
import { Database } from "lucide-react";
import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { PageHeader } from "@/components/admin/PageHeader";
import { InventoryHubClient } from "@/components/admin/inventory/InventoryHubClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Stock & Procurement Hub | Admin",
  description: "Unified warehouse stock, purchase orders, vendors, serial verification, ledger, and reconciliation.",
};

export default async function InventoryHubPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  await requireAdmin();
  const sp = searchParams ? await searchParams : {};

  let hubs: { id: string; name: string; city_name?: string }[] = [];
  try {
    const snap = await adminDb.collection("hubs").get();
    hubs = snap.docs
      .filter((d) => d.data().is_active !== false)
      .map((d) => ({
        id: d.id,
        name: d.data().name || d.data().city_name || d.id,
        city_name: d.data().city_name || "",
      }));
  } catch {
    hubs = [];
  }

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Database}
        title="Stock & Procurement"
        description="Unified warehouse stock across live hubs, purchase orders, vendors, serial tracking, and ledger reconciliation."
        badge={`${hubs.length} Live Hubs`}
      />

      <Suspense fallback={null}>
        <InventoryHubClient initialHubs={hubs} defaultTab={sp.tab || "stock"} />
      </Suspense>
    </div>
  );
}
