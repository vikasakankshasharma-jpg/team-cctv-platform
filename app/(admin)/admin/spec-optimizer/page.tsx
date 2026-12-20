import SpecOptimizerClient from "./SpecOptimizerClient";
import { CatalogHubTabs } from "@/components/admin/catalog/CatalogHubTabs";

export const metadata = {
  title: "Spec Optimizer | CCTV Quotation Admin",
  description: "Retroactively apply learned specifications to existing products.",
};

export default function SpecOptimizerPage() {
  return (
    <div className="space-y-4">
      <CatalogHubTabs />
      <SpecOptimizerClient />
    </div>
  );
}
