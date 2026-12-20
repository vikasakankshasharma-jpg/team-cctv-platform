"use client";

import {
  FolderTree, Inbox, Play, CheckCircle2, XCircle, RefreshCw, Trash2,
  CheckSquare, Square, Plus, Settings, ChevronLeft, ChevronRight,
  ShieldAlert, AlertTriangle, Check, RotateCcw, ExternalLink, X, Copy,
  Upload, Search,
} from "lucide-react";
import type { Vendor, VendorSyncSettings, VendorSyncRunRecord } from "@/types";
import { buildVendorLiveCheckUrl, resolveVendorSyncPricing } from "@/lib/vendor/vendor-url";
import { computeSyncedLooseRates, resolveLooseUnitInfo } from "@/lib/vendor/loose-rate-sync";

export interface VendorManagementModalProps {
  t: any;
  vendors: any;
  isVendorModalOpen: any;
  setIsVendorModalOpen: any;
  newVendorName: any;
  setNewVendorName: any;
  newVendorPrefix: any;
  setNewVendorPrefix: any;
  newVendorDomain: any;
  setNewVendorDomain: any;
  newVendorExtractor: any;
  setNewVendorExtractor: any;
  editingVendorId: any;
  setEditingVendorId: any;
  editVendorDomain: any;
  setEditVendorDomain: any;
  editVendorPreset: any;
  setEditVendorPreset: any;
  isUpdatingVendor: any;
  handleAddVendor: any;
  handleDeleteVendor: any;
  handleUpdateVendor: any;
}

export function VendorManagementModal(props: VendorManagementModalProps) {
  const { t, vendors, isVendorModalOpen, setIsVendorModalOpen, newVendorName, setNewVendorName, newVendorPrefix, setNewVendorPrefix, newVendorDomain, setNewVendorDomain, newVendorExtractor, setNewVendorExtractor, editingVendorId, setEditingVendorId, editVendorDomain, setEditVendorDomain, editVendorPreset, setEditVendorPreset, isUpdatingVendor, handleAddVendor, handleDeleteVendor, handleUpdateVendor } = props;
  return (
    <>
      {isVendorModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-background rounded-xl shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[80vh]">
            <div className="p-4 border-b flex justify-between items-center">
              <h3 className="font-semibold text-lg">{t("adm_vi_mng_v")}</h3>
              <button onClick={() => setIsVendorModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-4 overflow-y-auto flex-1 space-y-4">
              {/* Add New Vendor Form */}
              <div className="bg-muted/30 p-4 rounded-lg border space-y-3">
                <h4 className="text-sm font-medium">{t("adm_vi_add_v")}</h4>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <input 
                      type="text" 
                      placeholder={t("adm_vi_v_name_ph")}
                      value={newVendorName}
                      onChange={e => setNewVendorName(e.target.value)}
                      className="w-full bg-background border rounded px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="w-24">
                    <input 
                      type="text" 
                      placeholder={t("adm_vi_v_pref_ph")}
                      value={newVendorPrefix}
                      onChange={e => setNewVendorPrefix(e.target.value.toUpperCase())}
                      className="w-full bg-background border rounded px-3 py-2 text-sm uppercase"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Website domain (e.g. megajaipur.com)"
                    value={newVendorDomain}
                    onChange={e => {
                      const val = e.target.value;
                      setNewVendorDomain(val);
                      if (val.toLowerCase().includes("megajaipur")) setNewVendorExtractor("megajaipur");
                    }}
                    className="flex-1 bg-background border rounded px-3 py-2 text-xs font-mono"
                  />
                  <select
                    value={newVendorExtractor}
                    onChange={e => setNewVendorExtractor(e.target.value as "megajaipur" | "generic_auto")}
                    className="bg-background border rounded px-2.5 py-2 text-xs font-semibold"
                    aria-label="Extractor Preset"
                  >
                    <option value="generic_auto">Universal Auto</option>
                    <option value="megajaipur">MegaJaipur</option>
                  </select>
                </div>
                <button 
                  onClick={handleAddVendor}
                  className="w-full bg-indigo-500 text-white rounded py-2 text-sm font-medium hover:bg-indigo-600 transition-colors flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4 shrink-0" /> {t("adm_vi_btn_add_v")}
                </button>
              </div>

              {/* Vendor List */}
              <div className="space-y-2">
                <h4 className="text-sm font-medium text-muted-foreground">{t("adm_vi_exist_v")}</h4>
                {vendors.length === 0 ? (
                  <p className="text-sm text-muted-foreground italic">{t("adm_vi_no_v")}</p>
                ) : (
                  vendors.map((v: any) => (
                    <div key={v.id} className="p-3 bg-card border rounded-lg space-y-2">
                      <div className="flex justify-between items-center gap-2">
                        <div>
                          <p className="font-medium text-sm">{v.name}</p>
                          <p className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                            <span>{t("adm_vi_pref_lbl")} <span className="font-mono bg-muted px-1 rounded">{v.prefix}</span></span>
                            {v.website_domain && <span className="font-mono text-[11px] text-indigo-500">{v.website_domain}</span>}
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted">
                              {v.extractor_preset === "megajaipur" ? "MegaJaipur" : "Universal Auto"}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (editingVendorId === v.id) {
                                setEditingVendorId(null);
                              } else {
                                setEditingVendorId(v.id!);
                                setEditVendorDomain(v.website_domain || "");
                                setEditVendorPreset(v.extractor_preset === "megajaipur" ? "megajaipur" : "generic_auto");
                              }
                            }}
                            className="px-2 py-1 text-[11px] font-medium rounded border hover:bg-muted transition-colors"
                          >
                            {editingVendorId === v.id ? "Cancel" : "Edit"}
                          </button>
                          <button 
                            onClick={() => handleDeleteVendor(v.id!)}
                            className="p-2 text-destructive hover:bg-destructive/10 rounded-md transition-colors"
                            title={t("adm_vi_del_v_tit")}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      {editingVendorId === v.id && (
                        <div className="pt-2 border-t flex items-center gap-2 flex-wrap">
                          <input
                            type="text"
                            placeholder="Website domain (e.g. vendor.com)"
                            value={editVendorDomain}
                            onChange={(e) => setEditVendorDomain(e.target.value)}
                            className="flex-1 min-w-[140px] bg-background border rounded px-2.5 py-1.5 text-xs font-mono"
                          />
                          <select
                            value={editVendorPreset}
                            onChange={(e) => setEditVendorPreset(e.target.value as "megajaipur" | "generic_auto")}
                            className="bg-background border rounded px-2 py-1.5 text-xs font-semibold"
                          >
                            <option value="generic_auto">Universal Auto</option>
                            <option value="megajaipur">MegaJaipur</option>
                          </select>
                          <button
                            type="button"
                            disabled={isUpdatingVendor}
                            onClick={() => handleUpdateVendor(v.id!)}
                            className="px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                          >
                            {isUpdatingVendor ? "Saving..." : "Save"}
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
