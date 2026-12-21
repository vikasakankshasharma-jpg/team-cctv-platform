"use client";

import {
  Users, MapPin, Plus, Trash2, Save, ShieldCheck, UserPlus, Globe, Search,
  Loader2, CheckCircle2, AlertCircle, ChevronDown, ChevronUp, Check, Pencil,
  X, Map as MapIcon, CircleDot, Hexagon, Maximize2, Minimize2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CoverageAreaMapEditor } from "@/components/admin/CoverageAreaMapEditor";
import { SearchableDropdown } from "@/components/admin/salespersons/SearchableDropdown";
import { getVerifiedQuadrants } from "@/lib/geo/jaipurQuadrants";
import { calculateDistance, isPointInPolygon, getPincodeCoordinates } from "@/lib/geo-utils";

export interface CoverageZoneModalProps {
  handleAddZone: any;
  loading: any;
  isSaving: any;
  showAddZone: any;
  setShowAddZone: any;
  isModalMaximized: any;
  setIsModalMaximized: any;
  expandedPincodes: any;
  setExpandedPincodes: any;
  togglePincodeExpand: any;
  mapToolMode: any;
  setMapToolMode: any;
  showCoverageMap: any;
  setShowCoverageMap: any;
  newZone: any;
  setNewZone: any;
  geoStates: any;
  selectedState: any;
  geoDistricts: any;
  selectedDistrict: any;
  geoTehsils: any;
  selectedTehsil: any;
  setSelectedTehsil: any;
  loadingTehsils: any;
  availablePincodes: any;
  zonePincodeSearch: any;
  setZonePincodeSearch: any;
  hubFilter: any;
  setHubFilter: any;
  filteredAvailablePincodes: any;
  displayedAvailablePincodes: any;
  liveAutoSync: any;
  setLiveAutoSync: any;
  cityBoundary: any;
  quadrantMapMarkers: any;
  pincodeBoundariesOverlay: any;
  cityBoundaryOverlay: any;
  handleTogglePincodePolygon: any;
  handleAutoSelectInsideCityBoundary: any;
  handleToggleQuadrantMarker: any;
  handleAutoSelectInsideMap: any;
  handleFitMapToSelectedPins: any;
  handleClaimAllUncovered: any;
  syncPincodesFromMap: any;
  loadingStates: any;
  loadingDistricts: any;
  loadingOffices: any;
  generatingPins: any;
  handleSelectState: any;
  handleGenerateQuadrants: any;
  handleGenerateAllQuadrants: any;
  handleSelectDistrict: any;
}

export function CoverageZoneModal(props: CoverageZoneModalProps) {
  const { loading, isSaving, showAddZone, setShowAddZone, isModalMaximized, setIsModalMaximized, expandedPincodes, setExpandedPincodes, togglePincodeExpand, mapToolMode, setMapToolMode, showCoverageMap, setShowCoverageMap, newZone, setNewZone, geoStates, selectedState, geoDistricts, selectedDistrict, geoTehsils, selectedTehsil, setSelectedTehsil, loadingTehsils, availablePincodes, zonePincodeSearch, setZonePincodeSearch, hubFilter, setHubFilter, filteredAvailablePincodes, displayedAvailablePincodes, liveAutoSync, setLiveAutoSync, cityBoundary, quadrantMapMarkers, pincodeBoundariesOverlay, cityBoundaryOverlay, handleTogglePincodePolygon, handleAutoSelectInsideCityBoundary, handleToggleQuadrantMarker, handleAutoSelectInsideMap, handleFitMapToSelectedPins, handleClaimAllUncovered, syncPincodesFromMap, loadingStates, loadingDistricts, loadingOffices, generatingPins, handleSelectState, handleGenerateQuadrants, handleGenerateAllQuadrants, handleSelectDistrict, handleAddZone } = props;
  return (
    <>
      {showAddZone && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4">
          <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={() => { setShowAddZone(false); setNewZone({ pincodes: [] }); setIsModalMaximized(false); }} />
          <div className={`relative bg-card w-full flex flex-col rounded-2xl shadow-2xl border border-border animate-in fade-in zoom-in-95 duration-200 overflow-hidden transition-all ${
            isModalMaximized 
              ? "max-w-[97vw] h-[96vh]" 
              : "max-w-3xl max-h-[92vh]"
          }`}>
            {/* Modal Header */}
            <div className="p-4 sm:p-5 pb-3 sm:pb-4 border-b border-border flex items-center justify-between shrink-0 bg-card">
              <div>
                <h2 className="text-xl font-semibold text-foreground tracking-tight mb-0.5">{newZone.id ? "Update Coverage Zone" : "Define Coverage Zone"}</h2>
                <p className="text-xs text-muted-foreground">
                  Select State, District, and Tehsil to view and map all official PINCODEs with single-click Select All.
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button 
                  type="button"
                  onClick={() => setIsModalMaximized((prev: any) => !prev)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  title={isModalMaximized ? "Restore Window Size" : "Maximize Modal to Full Screen"}
                >
                  {isModalMaximized ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
                </button>
                <button 
                  type="button"
                  onClick={() => { setShowAddZone(false); setNewZone({ pincodes: [] }); setIsModalMaximized(false); }}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  title="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            
            {/* Scrollable Modal Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Zone Name</label>
                <Input 
                  type="text" 
                  value={newZone.name || ""} 
                  onChange={e => setNewZone((prev: any) => ({...prev, name: e.target.value}))}
                  placeholder="e.g. Jaipur, Rajasthan"
                />
              </div>

              {/* 3-Tier Cascading Geographic Dropdowns with real-time text filter — ALWAYS VISIBLE */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* 1. State Selector */}
                <SearchableDropdown
                  label="1. Select State"
                  placeholder="Type to filter states (e.g. Rajasthan)"
                  value={selectedState?.slug || ""}
                  displayValue={selectedState?.name || ""}
                  options={geoStates}
                  onSelect={handleSelectState}
                  loading={loadingStates}
                />

                {/* 2. District Selector */}
                <SearchableDropdown
                  label="2. Select District"
                  placeholder={selectedState ? "Type to filter districts (e.g. Jaipur)" : "Select State first"}
                  value={selectedDistrict?.slug || ""}
                  displayValue={selectedDistrict?.name || ""}
                  options={geoDistricts}
                  onSelect={handleSelectDistrict}
                  disabled={!selectedState || loadingDistricts}
                  loading={loadingDistricts}
                />
              </div>

              {/* 3. Tehsil Filter (AI Powered) */}
              {selectedDistrict && (
                <div className="animate-in fade-in duration-200">
                  <SearchableDropdown
                    label="3. Select Tehsil (AI Powered)"
                    placeholder={loadingTehsils ? "AI is analyzing PINCODEs..." : "Select Tehsil..."}
                    value={selectedTehsil}
                    displayValue={selectedTehsil === "all" ? `All Tehsils in ${selectedDistrict.name}` : geoTehsils.find((t: any) => t.value === selectedTehsil)?.label || selectedTehsil}
                    options={geoTehsils}
                    onSelect={(val) => setSelectedTehsil(val)}
                    disabled={loadingTehsils}
                    loading={loadingTehsils}
                  />
                </div>
              )}

              {/* Strategy 1: Interactive Map Polygon & Radius Tool */}
              <div className="flex flex-col gap-2 rounded-xl border border-border bg-card/60 p-3 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-primary" />
                      Map Polygon & Radius Tool
                    </span>
                    <Badge variant="outline" className="text-[10px] py-0 px-1.5 text-muted-foreground">
                      Visual Geo-Fence
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    {/* Auto-Sync Toggle Button */}
                    <button
                      type="button"
                      onClick={() => setLiveAutoSync((prev: any) => !prev)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all flex items-center gap-1.5 ${
                        liveAutoSync
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/20"
                          : "bg-secondary/40 text-muted-foreground border-border hover:text-foreground"
                      }`}
                      title={liveAutoSync ? "Auto-Sync is ON: Dragging map or radius automatically updates selected PINs" : "Auto-Sync is OFF: Manual selection only"}
                    >
                      <span>⚡ Auto-Sync:</span>
                      <span className={liveAutoSync ? "font-bold text-amber-600 dark:text-amber-400" : "font-normal"}>
                        {liveAutoSync ? "ON" : "OFF"}
                      </span>
                    </button>

                    <div className="inline-flex rounded-lg bg-secondary/60 p-0.5 border border-border text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setMapToolMode("radius");
                          setShowCoverageMap(true);
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
                          mapToolMode === "radius"
                            ? "bg-blue-600 text-white shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <CircleDot className="w-3.5 h-3.5" />
                        <span>Radius Tool ({newZone.radius_km || 15}km)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMapToolMode("polygon");
                          setShowCoverageMap(true);
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
                          mapToolMode === "polygon"
                            ? "bg-purple-600 text-white shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Hexagon className="w-3.5 h-3.5" />
                        <span>Polygon Tool ({(newZone.polygon_coordinates || []).length} pts)</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCoverageMap((prev: any) => !prev)}
                      className="px-2.5 py-1 text-xs font-medium rounded-lg border border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground transition-all flex items-center gap-1"
                      title={showCoverageMap ? "Collapse map to save space" : "Expand interactive map"}
                    >
                      {showCoverageMap ? "Collapse Map" : "Expand Map"}
                    </button>
                  </div>
                </div>

                {showCoverageMap && (
                  <div className="animate-in fade-in duration-200 mt-1">
                    <CoverageAreaMapEditor
                      mode={mapToolMode}
                      onModeChange={(m) => setMapToolMode(m)}
                      center={newZone.center_coordinates || { lat: 26.9124, lng: 75.7873 }}
                      onCenterChange={(centerCoords, addrText) => {
                        setNewZone((prev: any) => ({
                          ...prev,
                          center_coordinates: centerCoords,
                          center_address_text: addrText || prev.center_address_text
                        }));
                        if (liveAutoSync) {
                          syncPincodesFromMap(centerCoords, newZone.radius_km || 15, undefined, "radius");
                        }
                      }}
                      radiusKm={newZone.radius_km || 15}
                      onRadiusKmChange={(r) => {
                        setNewZone((prev: any) => ({ ...prev, radius_km: r }));
                        if (liveAutoSync && newZone.center_coordinates) {
                          syncPincodesFromMap(newZone.center_coordinates, r, undefined, "radius");
                        }
                      }}
                      polygonPoints={newZone.polygon_coordinates || []}
                      onPolygonPointsChange={(pts) => {
                        setNewZone((prev: any) => ({ ...prev, polygon_coordinates: pts }));
                        if (liveAutoSync && pts.length >= 3) {
                          syncPincodesFromMap(undefined, undefined, pts, "polygon");
                        }
                      }}
                      height={isModalMaximized ? "560px" : "380px"}
                      allowModeSwitch={false}
                      quadrantMarkers={quadrantMapMarkers}
                      onToggleQuadrantMarker={handleToggleQuadrantMarker}
                      onAutoSelectInsideMap={handleAutoSelectInsideMap}
                      onFitMapToSelectedPins={handleFitMapToSelectedPins}
                      onClaimAllUncovered={handleClaimAllUncovered}
                      hubStatusFilter={hubFilter}
                      onHubStatusFilterChange={setHubFilter}
                      cityBoundary={cityBoundaryOverlay}
                      pincodeBoundaries={pincodeBoundariesOverlay}
                      onTogglePincodePolygon={handleTogglePincodePolygon}
                      onAutoSelectInsideCityBoundary={handleAutoSelectInsideCityBoundary}
                    />
                  </div>
                )}
              </div>

              {/* Strategy 2: 4-Quadrant & PINCODE Matrix */}
              <div className="space-y-4 pt-1">
                <div>
                  <div className="flex justify-between items-center mb-1.5 flex-wrap gap-2">
                  <div className="flex items-center gap-3 flex-wrap">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                      Available PINCODEs {availablePincodes.length > 0 && `(${displayedAvailablePincodes.length !== availablePincodes.length ? `${displayedAvailablePincodes.length} of ${availablePincodes.length}` : availablePincodes.length} Found)`}
                    </label>

                    {/* Quick Hub Status Filter Pills for List */}
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setHubFilter("all")}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-all cursor-pointer ${
                          hubFilter === "all"
                            ? "bg-primary text-primary-foreground shadow-2xs font-bold"
                            : "bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border/50"
                        }`}
                        title="Show all PINCODEs"
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setHubFilter(hubFilter === "covered" ? "all" : "covered")}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                          hubFilter === "covered"
                            ? "bg-emerald-600 text-white shadow-2xs font-bold"
                            : "text-emerald-700 bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/20"
                        }`}
                        title="Filter list to covered PINCODEs & hubs"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Covered
                      </button>
                      <button
                        type="button"
                        onClick={() => setHubFilter(hubFilter === "uncovered" ? "all" : "uncovered")}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                          hubFilter === "uncovered"
                            ? "bg-rose-600 text-white shadow-2xs font-bold"
                            : "text-rose-700 bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/20"
                        }`}
                        title="Filter list to uncovered PINCODEs & hubs"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        Uncovered
                      </button>
                    </div>
                  </div>
                  {availablePincodes.length > 0 && (
                    <div className="flex items-center gap-3">
                      <button 
                        type="button"
                        onClick={handleGenerateAllQuadrants}
                        className="text-xs text-indigo-600 font-bold hover:underline flex items-center gap-1"
                      >
                          ✨ Discover Hubs {(newZone.pincodes && newZone.pincodes.length > 0) ? "(Selected)" : "(All)"}
                        </button>
                      <span className="text-muted-foreground text-xs">•</span>
                      <button 
                        type="button"
                        onClick={() => {
                          const allPins = filteredAvailablePincodes.map((p: any) => p.pincode);
                          setNewZone((prev: any) => ({
                            ...prev,
                            pincodes: Array.from(new Set([...(prev.pincodes || []), ...allPins]))
                          }));
                        }}
                        className="text-xs text-primary font-semibold hover:underline"
                      >
                        Select All
                      </button>
                      <span className="text-muted-foreground text-xs">·</span>
                      <button 
                        type="button"
                        onClick={() => {
                          const currentPins = new Set(filteredAvailablePincodes.map((p: any) => p.pincode));
                          setNewZone((prev: any) => ({
                            ...prev,
                            pincodes: (prev.pincodes || []).filter((p: any) => !currentPins.has(p))
                          }));
                        }}
                        className="text-xs text-destructive font-semibold hover:underline"
                      >
                        Unselect All
                      </button>
                      <span className="text-muted-foreground text-xs">·</span>
                      <button 
                        type="button"
                        onClick={() => {
                          const allPins = filteredAvailablePincodes.map((p: any) => p.pincode);
                          const areAllExpanded = allPins.length > 0 && allPins.every((p: any) => expandedPincodes.has(p));
                          if (areAllExpanded) {
                            setExpandedPincodes(new Set());
                          } else {
                            setExpandedPincodes(new Set(allPins));
                          }
                        }}
                        className="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline flex items-center gap-1"
                      >
                        {filteredAvailablePincodes.length > 0 && filteredAvailablePincodes.every((p: any) => expandedPincodes.has(p.pincode)) ? "Collapse All" : "Expand All Hubs"}
                      </button>
                    </div>
                  )}
                </div>

                {availablePincodes.length > 0 && (
                  <div className="mb-3 relative">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search specific PINCODE or Area..."
                      className="pl-9 h-9 text-sm bg-secondary/30"
                      value={zonePincodeSearch}
                      onChange={(e) => setZonePincodeSearch(e.target.value)}
                    />
                  </div>
                )}

                {loadingOffices ? (
                  <div className="p-8 border rounded-xl bg-muted/20 flex flex-col items-center justify-center gap-2 text-muted-foreground text-xs">
                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                    Fetching all official post offices & pincodes in {selectedDistrict?.name}...
                  </div>
                ) : availablePincodes.length > 0 ? (
                    <div className="p-3 border rounded-xl bg-muted/20 animate-in slide-in-from-top-1">
                      <div className="max-h-64 overflow-y-auto space-y-1.5 pr-2">
                        {displayedAvailablePincodes.length === 0 ? (
                          <div className="text-center p-4 text-xs text-muted-foreground italic">
                            No matching PINCODEs found for "{zonePincodeSearch}"{hubFilter !== "all" ? ` with filter "${hubFilter}"` : ""}.
                          </div>
                        ) : displayedAvailablePincodes.map((p: any) => {
                          const isParentSelected = (newZone.pincodes || []).includes(p.pincode);
                          const verified = getVerifiedQuadrants(p.pincode);
                          const isCompass = (quads: any[]) =>
                            Array.isArray(quads) && quads.some((q: any) =>
                              ['north-west', 'north-east', 'south-east', 'south-west', 'north west', 'north east', 'south west', 'south east'].includes(
                                String(q.zone || '').trim().toLowerCase()
                              )
                            );
                          const effectiveQuadrants = verified || ((p.quadrants && p.quadrants.length > 0 && !isCompass(p.quadrants))
                            ? p.quadrants
                            : (p.allAreas && p.allAreas.length > 0)
                              ? (p.allAreas.slice(0, 6) as string[]).map((a: string) => ({ zone: a, anchor: `${a} Post Office`, coverage: `${a} and surrounding beats` }))
                              : (p.areas && p.areas.length > 0)
                                ? p.areas.map((a: string) => ({ zone: a, anchor: `${a} Post Office`, coverage: `${a} and surrounding beats` }))
                                : [
                                    { zone: p.pincode, anchor: `${p.pincode} Main Office`, coverage: `All areas in ${p.pincode}` }
                                  ]);
                          const isExpanded = expandedPincodes.has(p.pincode);
                          const selectedSubCount = effectiveQuadrants.filter((q: any) => (newZone.pincodes || []).includes(`${p.pincode}:${q.zone}`)).length;

                          return (
                            <div key={p.pincode} className="flex flex-col gap-1 mb-2 bg-white rounded-xl border p-1 shadow-sm transition-all">
                              <div className="flex items-center justify-between group pr-2">
                                <label 
                                  className={`flex-1 flex items-start gap-2.5 p-2 rounded-lg cursor-pointer transition-all ${
                                    isParentSelected 
                                      ? 'bg-primary/10 text-foreground font-medium' 
                                      : 'hover:bg-muted/60 text-muted-foreground'
                                  }`}
                                >
                                  <input 
                                    type="checkbox" 
                                    checked={isParentSelected}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        // Remove any specific sub-areas for this pincode, and just add the parent pincode
                                        setNewZone((prev: any) => ({
                                          ...prev, 
                                          pincodes: Array.from(new Set([
                                            ...(prev.pincodes || []).filter((code: any) => !code.startsWith(p.pincode + ':')), 
                                            p.pincode
                                          ]))
                                        }));
                                      } else {
                                        setNewZone((prev: any) => ({
                                          ...prev, 
                                          pincodes: (prev.pincodes || []).filter((code: any) => code !== p.pincode && !code.startsWith(p.pincode + ':'))
                                        }));
                                      }
                                    }}
                                    className="mt-0.5 rounded border-input text-primary focus:ring-primary h-4 w-4" 
                                  />
                                  <div className="flex flex-col flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                      <div className="flex items-center gap-2">
                                        <span className="text-sm font-semibold tracking-wide">ALL OF {p.pincode}</span>
                                        {isParentSelected ? (
                                          <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 text-[10px] font-bold rounded flex items-center gap-1 border border-emerald-300/60">
                                            ✓ Fully Covered
                                          </span>
                                        ) : selectedSubCount > 0 ? (
                                          <span className="px-1.5 py-0.5 bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 text-[10px] font-bold rounded">
                                            {selectedSubCount} of {effectiveQuadrants.length} Covered
                                          </span>
                                        ) : (
                                          <span className="px-1.5 py-0.5 bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300 text-[10px] font-bold rounded flex items-center gap-1 border border-rose-300/60">
                                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span> Uncovered
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            togglePincodeExpand(p.pincode);
                                          }}
                                          className="px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[10px] font-bold rounded transition-colors flex items-center gap-1"
                                        >
                                          {isExpanded ? (
                                            <>Hide {effectiveQuadrants.length} Hubs <ChevronUp className="w-3 h-3" /></>
                                          ) : (
                                            <>View {effectiveQuadrants.length} Hubs <ChevronDown className="w-3 h-3" /></>
                                          )}
                                        </button>
                                        {(!p.quadrants || p.quadrants.length === 0) && (
                                          <button
                                            type="button"
                                            onClick={(e) => handleGenerateQuadrants(e, p.pincode)}
                                            disabled={generatingPins.has(p.pincode)}
                                            className="px-2 py-0.5 bg-indigo-50 text-indigo-700 text-[10px] font-bold rounded hover:bg-indigo-100 transition-colors flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                                            title="Enrich with AI landmark anchors"
                                          >
                                            {generatingPins.has(p.pincode) ? <Loader2 className="w-3 h-3 animate-spin" /> : "✨"} AI Enrich
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </label>
                              </div>

                              {isExpanded && (
                                <div className="pl-7 pr-2 pb-2 flex flex-col gap-1 border-t pt-2 mt-1">
                                  {effectiveQuadrants
                                    .filter((q: any) => {
                                      const areaCode = `${p.pincode}:${q.zone}`;
                                      const isSelected = isParentSelected || (newZone.pincodes || []).includes(areaCode);
                                      if (hubFilter === "covered") return isSelected;
                                      if (hubFilter === "uncovered") return !isSelected;
                                      return true;
                                    })
                                    .map((q: any) => {
                                      const areaCode = `${p.pincode}:${q.zone}`;
                                      const isSelected = isParentSelected || (newZone.pincodes || []).includes(areaCode);
                                    
                                    return (
                                      <label key={areaCode} className={`flex items-start gap-2 p-1.5 rounded-md cursor-pointer transition-all border ${
                                        isSelected 
                                          ? 'bg-emerald-500/10 text-emerald-950 dark:text-emerald-200 font-medium border-emerald-500/20' 
                                          : 'hover:bg-muted/40 text-muted-foreground border-transparent'
                                      }`}>
                                        <input 
                                          type="checkbox" 
                                          checked={isSelected}
                                          onChange={() => {
                                            handleToggleQuadrantMarker(areaCode, isSelected);
                                          }}
                                          className="mt-0.5 rounded border-input text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5" 
                                        />
                                        <div className="flex flex-col flex-1 min-w-0">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="text-[11px] font-semibold leading-tight">{q.zone} <span className="opacity-70 font-normal">({q.anchor})</span></span>
                                            {isSelected ? (
                                              <span className="text-[9px] font-bold text-emerald-700 bg-emerald-100/90 dark:text-emerald-300 dark:bg-emerald-900/40 px-1.5 py-0.5 rounded border border-emerald-300/60">
                                                ✓ Covered
                                              </span>
                                            ) : (
                                              <span className="text-[9px] font-bold text-rose-700 bg-rose-100/90 dark:text-rose-300 dark:bg-rose-900/40 px-1.5 py-0.5 rounded border border-rose-300/60 flex items-center gap-1">
                                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span> Uncovered
                                              </span>
                                            )}
                                          </div>
                                          {q.coverage && (
                                            <span className="text-[9px] opacity-60 leading-tight mt-0.5">{q.coverage}</span>
                                          )}
                                        </div>
                                      </label>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                ) : selectedDistrict ? (
                  <div className="p-4 border rounded-xl bg-muted/10 text-center text-xs text-muted-foreground">
                    No pincodes returned for this selection.
                  </div>
                ) : (
                  <div className="p-6 border border-dashed rounded-xl bg-muted/10 text-center text-xs text-muted-foreground">
                    Select a State and District above to automatically load all official PINCODEs.
                  </div>
                )}


                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center justify-between mt-4">
                  <span>Selected Pincodes Summary</span>
                  <Badge variant="secondary" className="font-semibold text-primary">
                    {(newZone.pincodes || []).length} Selected
                  </Badge>
                </label>
                <textarea 
                  rows={2}
                  value={newZone.pincodes?.join(", ") || ""} 
                  onChange={e => setNewZone((prev: any) => ({...prev, pincodes: e.target.value.split(",").map((p: any) => p.trim()).filter((p: any) => p !== "")}))}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-mono ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  placeholder="Pincodes will auto-populate here from checkboxes above, or you can paste manually..."
                />
                </div>
              </div>

              {/* Sticky Footer */}
              <div className="p-4 border-t border-border bg-card/95 backdrop-blur-sm flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {mapToolMode === "radius" && newZone.center_coordinates?.lat ? (
                    <Badge variant="secondary" className="font-semibold text-blue-600 px-2.5 py-1 text-xs bg-blue-500/10 border-blue-500/30">
                      🎯 {newZone.radius_km || 15} km Radius
                    </Badge>
                  ) : null}
                  {mapToolMode === "polygon" && (newZone.polygon_coordinates || []).length >= 3 ? (
                    <Badge variant="secondary" className="font-semibold text-purple-600 px-2.5 py-1 text-xs bg-purple-500/10 border-purple-500/30">
                      🔷 {(newZone.polygon_coordinates || []).length} Pts Polygon
                    </Badge>
                  ) : null}
                  <Badge variant="secondary" className="font-semibold text-primary px-2.5 py-1 text-xs">
                    📮 {(newZone.pincodes || []).length} PINs/Quadrants
                  </Badge>
                  {((newZone.pincodes || []).length > 0 && ((mapToolMode === "radius" && !!newZone.center_coordinates?.lat) || (mapToolMode === "polygon" && (newZone.polygon_coordinates || []).length >= 3))) && (
                    <Badge variant="outline" className="font-bold text-emerald-600 px-2 py-0.5 text-[11px] bg-emerald-500/10 border-emerald-500/30">
                      ⚡ Hybrid Strategy Active
                    </Badge>
                  )}
                </div>
                <div className="flex gap-2.5">
                  <button 
                    type="button"
                    onClick={() => { setShowAddZone(false); setNewZone({ pincodes: [] }); }}
                    className="px-5 py-2.5 bg-secondary text-secondary-foreground font-semibold text-sm rounded-xl hover:bg-secondary/80 transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="button"
                    onClick={handleAddZone}
                    disabled={
                      isSaving || 
                      !newZone.name?.trim() || 
                      ((!newZone.pincodes || newZone.pincodes.length === 0) &&
                       (!newZone.center_coordinates?.lat || !newZone.radius_km) &&
                       (!newZone.polygon_coordinates || newZone.polygon_coordinates.length < 3))
                    }
                    className="px-6 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm flex items-center justify-center gap-2 hover:bg-primary/90 transition-all shadow-sm active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
                  >
                    {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />} {newZone.id ? "Update Zone" : "Establish Zone"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
