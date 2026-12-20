import VendorImportClient from "./VendorImportClient";
import { CatalogHubTabs } from "@/components/admin/catalog/CatalogHubTabs";

export default function VendorImportPage() {
  return (
    <div className="space-y-4">
      <CatalogHubTabs />
      <div className="flex flex-col h-[calc(100vh-10rem)]">
        <div className="flex-1 overflow-y-auto">
          <VendorImportClient />
        </div>
      </div>
    </div>
  );
}
