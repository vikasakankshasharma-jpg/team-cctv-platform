import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { getBaselineCatalogData } from "@/lib/baseline-quote";
import { serializeDoc, toPlainSerializable } from "@/lib/serialization";
import type { Product } from "@/types";
import { PageHeader } from "@/components/admin/PageHeader";
import { CatalogHubTabs } from "@/components/admin/catalog/CatalogHubTabs";
import { Database } from "lucide-react";
import { BulkOperationsClient } from "./BulkOperationsClient";

export const dynamic = "force-dynamic";

export default async function BulkOperationsPage() {
  await requireAdmin();

  let products: Product[] = [];
  try {
    const productsSnapshot = await adminDb.collection("products").get();
    products = productsSnapshot.docs.map((doc) => serializeDoc<Product>(doc));
  } catch (err) {
    console.warn("⚠️ Failed to load products in BulkOperationsPage, using baseline catalog:", err);
    const catalog = await getBaselineCatalogData();
    products = toPlainSerializable(catalog.products || []);
  }

  if (products.length === 0) {
    const catalog = await getBaselineCatalogData();
    products = toPlainSerializable(catalog.products || []);
  }

  return (
    <div className="space-y-4">
      <CatalogHubTabs />
      <PageHeader
        icon={Database}
        title="Bulk Catalog Import & Export"
        description="Export your product catalog to CSV, edit in bulk, and import validated changes."
      />

      <BulkOperationsClient products={products} />
    </div>
  );
}
