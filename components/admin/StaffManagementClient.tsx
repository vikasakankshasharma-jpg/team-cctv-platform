"use client";

import { useState, useEffect } from "react";
import { 
  ShieldAlert, ShieldCheck, Search, Plus, 
  MapPin, Check, X, Building2, Users, FileBox, Zap, IndianRupee 
} from "lucide-react";

type PermissionGroup = {
  crm_sales: Record<string, boolean>;
  operations: Record<string, boolean>;
  catalog: Record<string, boolean>;
  financial: Record<string, boolean>;
  system: Record<string, boolean>;
};

const DEFAULT_PERMISSIONS: PermissionGroup = {
  crm_sales: { view_all_leads: false, reassign_leads: false, override_quotation_price: false, approve_price_match: false, manage_campaigns: false },
  operations: { manage_dispatch: false, manage_installers: false, manage_hubs: false },
  catalog: { edit_catalog: false, run_imports: false, manage_compatibility: false },
  financial: { edit_global_pricing: false, view_financials: false, process_refunds: false, approve_payouts: false, reconcile_cash: false, export_tax_reports: false },
  system: { manage_staff: false, manage_settings: false, view_audit_logs: false }
};

const ROLE_TEMPLATES: Record<string, PermissionGroup> = {
  "super_admin": {
    crm_sales: { view_all_leads: true, reassign_leads: true, override_quotation_price: true, approve_price_match: true, manage_campaigns: true },
    operations: { manage_dispatch: true, manage_installers: true, manage_hubs: true },
    catalog: { edit_catalog: true, run_imports: true, manage_compatibility: true },
    financial: { edit_global_pricing: true, view_financials: true, process_refunds: true, approve_payouts: true, reconcile_cash: true, export_tax_reports: true },
    system: { manage_staff: true, manage_settings: true, view_audit_logs: true }
  },
  "sales_manager": {
    ...DEFAULT_PERMISSIONS,
    crm_sales: { view_all_leads: true, reassign_leads: true, override_quotation_price: true, approve_price_match: true, manage_campaigns: true },
  },
  "dispatch_coordinator": {
    ...DEFAULT_PERMISSIONS,
    operations: { manage_dispatch: true, manage_installers: false, manage_hubs: false },
  },
  "inventory_admin": {
    ...DEFAULT_PERMISSIONS,
    catalog: { edit_catalog: true, run_imports: true, manage_compatibility: false },
  },
  "internal_accountant": {
    ...DEFAULT_PERMISSIONS,
    financial: { edit_global_pricing: false, view_financials: true, process_refunds: true, approve_payouts: true, reconcile_cash: true, export_tax_reports: true },
  },
  "external_ca": {
    ...DEFAULT_PERMISSIONS,
    financial: { edit_global_pricing: false, view_financials: true, process_refunds: false, approve_payouts: false, reconcile_cash: false, export_tax_reports: true },
  }
};

const PERMISSION_LABELS: Record<string, string> = {
  view_all_leads: "View All Leads (Global)",
  reassign_leads: "Re-assign Leads",
  override_quotation_price: "Override Quotes / Discounts",
  approve_price_match: "Approve Price Matches",
  manage_campaigns: "Manage Marketing Campaigns",
  manage_dispatch: "Manage Dispatch & Logistics",
  manage_installers: "Manage Verified Installers",
  manage_hubs: "Manage City Hubs & Geographies",
  edit_catalog: "Edit Product Catalog Specs",
  run_imports: "Run Vendor CSV Imports",
  manage_compatibility: "Manage Hardware Compatibility Rules",
  edit_global_pricing: "Edit Global Pricing & Margins",
  view_financials: "View Profitability & Financials",
  process_refunds: "Process Payment Refunds",
  approve_payouts: "Approve Commission Payouts",
  reconcile_cash: "Reconcile Offline Cash",
  export_tax_reports: "Export Tax & Govt Reports (GSTR, TDS)",
  manage_staff: "Manage Staff Roles & Access",
  manage_settings: "Manage System Settings (API Keys)",
  view_audit_logs: "View System Audit Logs",
};

export function StaffManagementClient() {
  const [staffList, setStaffList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    name: "", email: "", mobile_number: "", role_template: "custom", hub_id: "all", is_active: true
  });
  const [geoScopeMode, setGeoScopeMode] = useState<"all_india" | "states" | "hubs" | "pincodes" | "own">("all_india");
  const [geoScopeValues, setGeoScopeValues] = useState("");
  const [permissions, setPermissions] = useState<PermissionGroup>(DEFAULT_PERMISSIONS);

  const fetchStaff = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/staff");
      const data = await res.json();
      if (data.success) setStaffList(data.staffList);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStaff();
  }, []);

  const handleTemplateChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const template = e.target.value;
    setFormData({ ...formData, role_template: template });
    if (ROLE_TEMPLATES[template]) {
      // Deep copy to avoid mutation
      setPermissions(JSON.parse(JSON.stringify(ROLE_TEMPLATES[template])));
    } else {
      setPermissions(JSON.parse(JSON.stringify(DEFAULT_PERMISSIONS)));
    }
  };

  const togglePermission = (group: keyof PermissionGroup, key: string) => {
    setFormData({ ...formData, role_template: "custom" }); // Switch to custom if manually toggled
    setPermissions(prev => ({
      ...prev,
      [group]: { ...prev[group], [key]: !prev[group][key] }
    }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const tokens = geoScopeValues
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
      const geo_scope = {
        mode: geoScopeMode,
        states: geoScopeMode === "states" ? tokens.map((s) => s.toUpperCase()) : [],
        hub_ids: geoScopeMode === "hubs" ? tokens : [],
        pincodes: geoScopeMode === "pincodes" ? tokens.map((p) => p.replace(/\D/g, "")).filter((p) => p.length === 6) : [],
      };
      const payload = {
        ...formData,
        hub_id: geoScopeMode === "hubs" && tokens[0] ? tokens[0] : geoScopeMode === "all_india" ? "all" : formData.hub_id,
        permissions: { ...permissions, geo_scope },
      };
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setIsModalOpen(false);
        fetchStaff();
      } else {
        alert(data.error || "Failed to save.");
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  const openEditModal = (staff: any) => {
    setIsEditingExisting(true);
    setFormData({
      name: staff.name,
      email: staff.email,
      mobile_number: staff.mobile_number,
      role_template: staff.role || "custom",
      hub_id: staff.hub_id || "all",
      is_active: staff.is_active ?? true,
    });
    const gs = staff.permissions?.geo_scope;
    const mode = gs?.mode || (staff.hub_id && staff.hub_id !== "all" ? "hubs" : "all_india");
    setGeoScopeMode(mode);
    setGeoScopeValues(
      mode === "states"
        ? (gs?.states || []).join(", ")
        : mode === "hubs"
        ? (gs?.hub_ids || (staff.hub_id && staff.hub_id !== "all" ? [staff.hub_id] : [])).join(", ")
        : mode === "pincodes"
        ? (gs?.pincodes || []).join(", ")
        : ""
    );
    setPermissions({
      crm_sales: { ...DEFAULT_PERMISSIONS.crm_sales, ...(staff.permissions?.crm_sales || {}) },
      operations: { ...DEFAULT_PERMISSIONS.operations, ...(staff.permissions?.operations || {}) },
      catalog: { ...DEFAULT_PERMISSIONS.catalog, ...(staff.permissions?.catalog || {}) },
      financial: { ...DEFAULT_PERMISSIONS.financial, ...(staff.permissions?.financial || {}) },
      system: { ...DEFAULT_PERMISSIONS.system, ...(staff.permissions?.system || {}) },
    });
    setIsModalOpen(true);
  };

  const openNewModal = () => {
    setIsEditingExisting(false);
    setFormData({ name: "", email: "", mobile_number: "", role_template: "custom", hub_id: "all", is_active: true });
    setGeoScopeMode("all_india");
    setGeoScopeValues("");
    setPermissions(JSON.parse(JSON.stringify(DEFAULT_PERMISSIONS)));
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* Section toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#0057D9] dark:text-blue-400" />
            Internal Staff Directory
          </h2>
          <p className="text-xs text-[var(--muted)] mt-0.5">Manage internal roles, granular permissions, and territory scoping.</p>
        </div>
        <button
          onClick={openNewModal}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 bg-[#0057D9] hover:bg-[#0044AD] text-white text-xs font-semibold rounded-lg transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Invite Staff Member
        </button>
      </div>

      {/* Staff Grid */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
        <div className="p-3.5 border-b border-[var(--border)] bg-[var(--surface2)]/40 flex gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
            <input type="text" placeholder="Search staff..." className="w-full h-9 pl-9 pr-3 border border-[var(--border2)] bg-[var(--bg)] text-[var(--text)] text-xs rounded-lg outline-none focus:ring-2 focus:ring-[#0057D9]/20" />
          </div>
        </div>
        {loading ? (
          <div className="p-10 text-center text-xs text-[var(--muted)]">Loading staff directory...</div>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[var(--surface2)]/70 border-b border-[var(--border)] text-[10.5px] font-semibold text-[var(--muted)] uppercase tracking-wider">
              <tr>
                <th className="px-4 py-2.5">Name &amp; Contact</th>
                <th className="px-3 py-2.5">Role Template</th>
                <th className="px-3 py-2.5">Territory / Hub</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] text-[12.5px]">
              {staffList.map((staff) => (
                <tr key={staff.id} className="hover:bg-blue-50/30 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-bold text-gray-900">{staff.name}</div>
                    <div className="text-gray-500 text-xs mt-1">{staff.email}</div>
                    <div className="text-gray-500 text-xs">{staff.mobile_number}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-xs font-semibold uppercase tracking-wide">
                      {staff.role?.replace("_", " ")}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1.5 text-gray-600">
                      <MapPin className="w-4 h-4 shrink-0" />
                      {(() => {
                        const gs = staff.permissions?.geo_scope;
                        if (gs?.mode === "states" && gs.states?.length) return `States: ${gs.states.join(", ")}`;
                        if (gs?.mode === "hubs" && gs.hub_ids?.length) return `Hubs: ${gs.hub_ids.join(", ")}`;
                        if (gs?.mode === "pincodes" && gs.pincodes?.length) return `PINs: ${gs.pincodes.length}`;
                        if (gs?.mode === "own") return "Own Records Only";
                        return staff.hub_id === "all" || !staff.hub_id ? "All-India (Global)" : staff.hub_id;
                      })()}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {staff.is_active ? (
                      <span className="flex items-center gap-1.5 text-green-600 font-medium">
                        <span className="w-2 h-2 rounded-full bg-green-500"></span> Active
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-red-600 font-medium">
                        <span className="w-2 h-2 rounded-full bg-red-500"></span> Suspended
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button onClick={() => openEditModal(staff)} className="text-blue-600 font-medium hover:underline">Edit Powers</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>

      {/* Slide-over / Modal for Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-3xl bg-gray-50 h-full overflow-y-auto shadow-2xl flex flex-col slide-in-from-right-full duration-300">
            
            {/* Header */}
            <div className="sticky top-0 z-10 bg-white border-b px-6 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">{isEditingExisting ? "Edit Staff Powers" : "Invite New Staff"}</h2>
                <p className="text-sm text-gray-500">Configure role templates and granular authorizations.</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-100 rounded-full"><X className="w-6 h-6" /></button>
            </div>

            <div className="p-6 space-y-8 flex-1">
              
              {/* Identity & Scope */}
              <div className="bg-white p-6 rounded-2xl border shadow-sm space-y-4">
                <h3 className="font-bold flex items-center gap-2"><Users className="w-5 h-5 text-gray-400"/> Identity & Territory Scope</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 mb-1">Full Name</label>
                    <input type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full p-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" placeholder="e.g. Rahul Sharma" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 mb-1">Email Address (Login ID)</label>
                    <input type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} disabled={isEditingExisting} className="w-full p-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100" placeholder="rahul@example.com" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 mb-1">Mobile Number</label>
                    <input type="text" value={formData.mobile_number} onChange={e => setFormData({...formData, mobile_number: e.target.value})} className="w-full p-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" placeholder="9876543210" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 mb-1">Pan-India Geo-Scope</label>
                    <select value={geoScopeMode} onChange={e => setGeoScopeMode(e.target.value as any)} className="w-full p-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-white">
                      <option value="all_india">All-India (Global Access)</option>
                      <option value="states">Specific States (e.g. RJ, GJ, MH)</option>
                      <option value="hubs">Specific Hubs (e.g. JPR-01, DEL-01)</option>
                      <option value="pincodes">Specific 6-Digit PIN Codes</option>
                      <option value="own">Own Assigned Records Only</option>
                    </select>
                  </div>
                  {(geoScopeMode === "states" || geoScopeMode === "hubs" || geoScopeMode === "pincodes") && (
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-gray-500 mb-1">
                        {geoScopeMode === "states"
                          ? "Allowed 2-Letter State Codes (comma-separated)"
                          : geoScopeMode === "hubs"
                          ? "Allowed Hub IDs (comma-separated)"
                          : "Allowed 6-Digit PIN Codes (comma-separated)"}
                      </label>
                      <input
                        type="text"
                        value={geoScopeValues}
                        onChange={e => setGeoScopeValues(e.target.value)}
                        className="w-full p-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
                        placeholder={
                          geoScopeMode === "states"
                            ? "RJ, GJ, MH, TN"
                            : geoScopeMode === "hubs"
                            ? "hub_jaipur, hub_delhi, hub_mumbai"
                            : "302012, 302021, 302004"
                        }
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Roles & Powers */}
              <div className="bg-white p-6 rounded-2xl border shadow-sm space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-gray-400"/> Granular Access Control</h3>
                  <select value={formData.role_template} onChange={handleTemplateChange} className="p-2 border rounded-lg font-medium text-sm bg-gray-50 outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="custom">Custom Permissions</option>
                    <option value="super_admin">Template: Super Admin</option>
                    <option value="sales_manager">Template: Sales Manager</option>
                    <option value="dispatch_coordinator">Template: Dispatch Coordinator</option>
                    
                    <option value="inventory_admin">Template: Inventory Admin</option>
                    <option value="internal_accountant">Template: Internal Accountant</option>
                    <option value="external_ca">Template: External CA (Auditor)</option>

                  </select>
                </div>

                {/* Permissions Grid */}
                <div className="space-y-8">
                  {/* CRM & Sales */}
                  <div>
                    <h4 className="text-sm font-bold text-blue-800 bg-blue-50 p-2 px-3 rounded-lg mb-3 flex items-center gap-2"><Zap className="w-4 h-4"/> CRM & Sales Powers</h4>
                    <div className="grid grid-cols-2 gap-3 px-2">
                      {Object.keys(permissions.crm_sales).map(key => (
                        <label key={key} className="flex items-center gap-3 cursor-pointer group">
                          <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${permissions.crm_sales[key] ? 'bg-blue-600 border-blue-600' : 'bg-white border-gray-300 group-hover:border-blue-400'}`}>
                            {permissions.crm_sales[key] && <Check className="w-3.5 h-3.5 text-white" />}
                          </div>
                          <input type="checkbox" className="hidden" checked={permissions.crm_sales[key]} onChange={() => togglePermission("crm_sales", key)} />
                          <span className="text-sm text-gray-700 font-medium select-none">{PERMISSION_LABELS[key] || key}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Operations */}
                  <div>
                    <h4 className="text-sm font-bold text-orange-800 bg-orange-50 p-2 px-3 rounded-lg mb-3 flex items-center gap-2"><Building2 className="w-4 h-4"/> Operations & Dispatch</h4>
                    <div className="grid grid-cols-2 gap-3 px-2">
                      {Object.keys(permissions.operations).map(key => (
                        <label key={key} className="flex items-center gap-3 cursor-pointer group">
                          <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${permissions.operations[key] ? 'bg-orange-600 border-orange-600' : 'bg-white border-gray-300 group-hover:border-orange-400'}`}>
                            {permissions.operations[key] && <Check className="w-3.5 h-3.5 text-white" />}
                          </div>
                          <input type="checkbox" className="hidden" checked={permissions.operations[key]} onChange={() => togglePermission("operations", key)} />
                          <span className="text-sm text-gray-700 font-medium select-none">{PERMISSION_LABELS[key] || key}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Catalog */}
                  <div>
                    <h4 className="text-sm font-bold text-purple-800 bg-purple-50 p-2 px-3 rounded-lg mb-3 flex items-center gap-2"><FileBox className="w-4 h-4"/> Catalog & Inventory</h4>
                    <div className="grid grid-cols-2 gap-3 px-2">
                      {Object.keys(permissions.catalog).map(key => (
                        <label key={key} className="flex items-center gap-3 cursor-pointer group">
                          <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${permissions.catalog[key] ? 'bg-purple-600 border-purple-600' : 'bg-white border-gray-300 group-hover:border-purple-400'}`}>
                            {permissions.catalog[key] && <Check className="w-3.5 h-3.5 text-white" />}
                          </div>
                          <input type="checkbox" className="hidden" checked={permissions.catalog[key]} onChange={() => togglePermission("catalog", key)} />
                          <span className="text-sm text-gray-700 font-medium select-none">{PERMISSION_LABELS[key] || key}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Financial (HIGH RISK) */}
                  <div>
                    <h4 className="text-sm font-bold text-red-800 bg-red-50 p-2 px-3 rounded-lg mb-3 flex items-center gap-2"><IndianRupee className="w-4 h-4"/> Financial & Pricing (High Risk)</h4>
                    <div className="grid grid-cols-2 gap-3 px-2">
                      {Object.keys(permissions.financial).map(key => (
                        <label key={key} className="flex items-center gap-3 cursor-pointer group">
                          <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${permissions.financial[key] ? 'bg-red-600 border-red-600' : 'bg-white border-gray-300 group-hover:border-red-400'}`}>
                            {permissions.financial[key] && <Check className="w-3.5 h-3.5 text-white" />}
                          </div>
                          <input type="checkbox" className="hidden" checked={permissions.financial[key]} onChange={() => togglePermission("financial", key)} />
                          <span className="text-sm text-gray-700 font-medium select-none">{PERMISSION_LABELS[key] || key}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* System (CRITICAL) */}
                  <div>
                    <h4 className="text-sm font-bold text-gray-800 bg-gray-200 p-2 px-3 rounded-lg mb-3 flex items-center gap-2"><ShieldAlert className="w-4 h-4"/> System Administration (Critical)</h4>
                    <div className="grid grid-cols-2 gap-3 px-2">
                      {Object.keys(permissions.system).map(key => (
                        <label key={key} className="flex items-center gap-3 cursor-pointer group">
                          <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${permissions.system[key] ? 'bg-gray-800 border-gray-800' : 'bg-white border-gray-300 group-hover:border-gray-500'}`}>
                            {permissions.system[key] && <Check className="w-3.5 h-3.5 text-white" />}
                          </div>
                          <input type="checkbox" className="hidden" checked={permissions.system[key]} onChange={() => togglePermission("system", key)} />
                          <span className="text-sm text-gray-700 font-medium select-none">{PERMISSION_LABELS[key] || key}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                </div>
              </div>

            </div>

            {/* Footer */}
            <div className="sticky bottom-0 bg-white border-t p-4 flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={formData.is_active} onChange={e => setFormData({...formData, is_active: e.target.checked})} className="w-4 h-4 text-blue-600" />
                <span className="text-sm font-bold text-gray-700">Account is Active</span>
              </label>
              <div className="flex items-center gap-3">
                <button onClick={() => setIsModalOpen(false)} className="px-5 py-2.5 text-gray-600 font-medium hover:bg-gray-100 rounded-xl">Cancel</button>
                <button onClick={handleSave} disabled={isSaving} className="px-8 py-2.5 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 shadow-lg shadow-blue-500/30 disabled:opacity-50">
                  {isSaving ? "Saving Powers..." : "Save & Assign Powers"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
