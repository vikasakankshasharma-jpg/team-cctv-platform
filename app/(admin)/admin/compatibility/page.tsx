import { requireAdmin } from "@/lib/auth-server";
import { CompatibilityMatrix } from "@/components/admin/CompatibilityMatrix";
import { PricingStudioTabs } from "@/components/admin/pricing/PricingStudioTabs";
import { adminDb } from "@/lib/firebase-admin";
import { getBaselineCatalogData } from "@/lib/baseline-quote";
import { serializeDoc, toPlainSerializable } from "@/lib/serialization";
import type { Product } from "@/types";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Compatibility Matrix | TEAM CCTV Admin",
  description: "Visual map of product compatibility — which cameras work with which recorders and accessories.",
};

export const dynamic = "force-dynamic";

export default async function CompatibilityPage() {
  await requireAdmin();

  let products: Product[] = [];

  try {
    const snapshot = await adminDb.collection("products").get();
    products = snapshot.docs
      .filter((doc) => doc.data().is_deleted !== true)
      .map((doc) => serializeDoc<Product>(doc));
  } catch (error) {
    console.warn("Compatibility Matrix: Failed to fetch products, using baseline catalog:", error);
    const catalog = await getBaselineCatalogData();
    products = toPlainSerializable(catalog.products || []);
  }

  if (products.length === 0) {
    const catalog = await getBaselineCatalogData();
    products = toPlainSerializable(catalog.products || []);
  }

  products.sort((a, b) => (a.category || "").localeCompare(b.category || "") || (a.display_name || "").localeCompare(b.display_name || ""));

  return (
    <div className="space-y-4">
      <PricingStudioTabs />
      <CompatibilityMatrix initialProducts={products} />
    </div>
  );
}
