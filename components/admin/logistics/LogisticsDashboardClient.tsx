"use client";

import { useState } from "react";
import { 
  PackageSearch, Truck, ShoppingCart, Store, 
  Plus, Search, Building2, AlertTriangle, CheckCircle2 
} from "lucide-react";
import { toast } from "sonner";
import { VendorsTab } from "./VendorsTab";
import { PurchaseOrdersTab } from "./PurchaseOrdersTab";
import { LiveInventoryTab } from "./LiveInventoryTab";

export function LogisticsDashboardClient() {
  const [activeTab, setActiveTab] = useState<"inventory" | "po" | "vendors">("inventory");

  // Mock data for UI construction
  const hubs = ["Delhi NCR Hub", "Mumbai Central Hub", "Bangalore Hub"];
  const [selectedHub, setSelectedHub] = useState("Delhi NCR Hub");

  return (
    <div className="space-y-5">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-foreground tracking-tight flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4 text-primary" />
            </span>
            Logistics &amp; Procurement
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">Manage Just-In-Time (JIT) Hub Inventory, Vendors, and Purchase Orders.</p>
        </div>
        
        {/* Hub Selector (Only show if on inventory tab) */}
        {activeTab === "inventory" && (
          <div className="flex items-center gap-2 bg-card px-3 py-1.5 rounded-lg shadow-xs border border-border">
            <Building2 className="w-4 h-4 text-muted-foreground shrink-0" />
            <select 
              value={selectedHub}
              onChange={(e) => setSelectedHub(e.target.value)}
              className="border-none outline-none font-semibold text-xs text-foreground bg-transparent pr-2"
            >
              {hubs.map(h => <option key={h} value={h}>{h}</option>)}
            </select>
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-border overflow-x-auto">
        <button 
          onClick={() => setActiveTab("inventory")}
          className={`px-4 py-2.5 font-semibold text-xs flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${activeTab === "inventory" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        >
          <PackageSearch className="w-4 h-4" /> Live Inventory
        </button>
        <button 
          onClick={() => setActiveTab("po")}
          className={`px-4 py-2.5 font-semibold text-xs flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${activeTab === "po" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        >
          <ShoppingCart className="w-4 h-4" /> Purchase Orders (PO)
        </button>
        <button 
          onClick={() => setActiveTab("vendors")}
          className={`px-4 py-2.5 font-semibold text-xs flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${activeTab === "vendors" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        >
          <Store className="w-4 h-4" /> Vendors &amp; Suppliers
        </button>
      </div>

      {/* Main Content Area */}
      <div className="bg-card rounded-xl border border-border shadow-xs min-h-[460px]">
        
        {/* INVENTORY TAB */}
        {activeTab === "inventory" && (
          <LiveInventoryTab />
        )}

        {/* PURCHASE ORDERS TAB */}
        {activeTab === "po" && (
          <PurchaseOrdersTab />
        )}

        {/* VENDORS TAB */}
        {activeTab === "vendors" && (
          <VendorsTab />
        )}

      </div>

    </div>
  );
}
