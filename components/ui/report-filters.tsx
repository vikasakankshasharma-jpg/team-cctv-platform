"use client";

import React, { useState, useEffect } from "react";
import { Calendar, Filter, Download } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { getTodayIST } from "@/lib/date-utils";

export interface ReportFilterState {
  startDate: string;
  endDate: string;
  branchId?: string;
  salespersonId?: string;
  technicianId?: string;
}

interface ReportFiltersProps {
  initialFilters?: Partial<ReportFilterState>;
  onFilterChange: (filters: ReportFilterState) => void;
  onExport?: (filters: ReportFilterState) => void;
  showBranch?: boolean;
  showPersonnel?: boolean;
}

export function ReportFilters({ initialFilters, onFilterChange, onExport, showBranch, showPersonnel }: ReportFiltersProps) {
  const { t } = useTranslation();
  // IST-locked date initialization (Asia/Kolkata, zero browser timezone drift)
  const today = new Date();
  const istParts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(today).split("-");
  const firstDayOfMonthIST = `${istParts[0]}-${istParts[1]}-01`;
  
  const [filters, setFilters] = useState<ReportFilterState>({
    startDate: initialFilters?.startDate || firstDayOfMonthIST,
    endDate: initialFilters?.endDate || getTodayIST(),
    branchId: initialFilters?.branchId || "",
    salespersonId: initialFilters?.salespersonId || "",
    technicianId: initialFilters?.technicianId || ""
  });

  const [prevInitialFilters, setPrevInitialFilters] = React.useState(initialFilters);
  
  // Sync state if URL changes externally (derived state pattern)
  if (initialFilters && initialFilters !== prevInitialFilters) {
    const hasChanged = JSON.stringify(initialFilters) !== JSON.stringify(prevInitialFilters);
    setPrevInitialFilters(initialFilters);
    
    if (hasChanged) {
      setFilters(prev => ({ ...prev, ...initialFilters }));
    }
  }
  const handleApply = () => {
    onFilterChange(filters);
  };

  return (
    <div className="bg-white p-4 rounded-lg shadow-sm border flex flex-wrap gap-4 items-end mb-6">
      
      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-gray-700">{t("rpt_start_date", "Start Date")}</label>
        <div className="relative">
          <Calendar className="absolute left-2 top-2.5 h-4 w-4 text-gray-500" />
          <input 
            type="date"
            className="pl-8 border rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            value={filters.startDate}
            onChange={(e) => setFilters({...filters, startDate: e.target.value})}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-gray-700">{t("rpt_end_date", "End Date")}</label>
        <div className="relative">
          <Calendar className="absolute left-2 top-2.5 h-4 w-4 text-gray-500" />
          <input 
            type="date"
            className="pl-8 border rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            value={filters.endDate}
            onChange={(e) => setFilters({...filters, endDate: e.target.value})}
          />
        </div>
      </div>

      {showBranch && (
         <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">{t("rpt_branch", "Branch")}</label>
            <select 
               className="border rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none min-w-[150px]"
               value={filters.branchId}
               onChange={(e) => setFilters({...filters, branchId: e.target.value})}
            >
               <option value="">{t("rpt_all_branches", "All Branches")}</option>
               <option value="MAIN">{t("rpt_main_hq", "Main HQ")}</option>
            </select>
         </div>
      )}

      {showPersonnel && (
         <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">{t("rpt_personnel", "Personnel")}</label>
            <select 
               className="border rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none min-w-[150px]"
               value={filters.salespersonId || filters.technicianId}
               onChange={(e) => setFilters({...filters, salespersonId: e.target.value})}
            >
               <option value="">{t("rpt_all_personnel", "All Personnel")}</option>
            </select>
         </div>
      )}

      <div className="flex flex-wrap gap-2 ml-auto">
        <button 
          onClick={handleApply}
          className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm transition-colors shadow-sm whitespace-normal text-center leading-snug"
        >
          <Filter className="h-4 w-4 shrink-0" />
          {t("rpt_apply_filters", "Apply Filters")}
        </button>
        
        {onExport && (
          <button 
            onClick={() => onExport(filters)}
            className="flex items-center justify-center gap-2 bg-gray-50 hover:bg-gray-100 text-gray-800 px-4 py-2 border rounded-md text-sm transition-colors shadow-sm whitespace-normal text-center leading-snug"
          >
            <Download className="h-4 w-4 shrink-0" />
            {t("rpt_export", "Export")}
          </button>
        )}
      </div>
    </div>
  );
}
