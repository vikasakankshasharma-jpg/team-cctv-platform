"use client";

import { useState, useMemo } from "react";
import { Download, Calendar, TrendingUp, Users, Package, BadgeDollarSign, Filter } from "lucide-react";
import type { Lead, PricingResult, Product } from "@/types";
import { PageHeader } from "./PageHeader";
import { AnalyticsChart } from "./AnalyticsChart";
import Papa from "papaparse";

interface ReportEntry {
  lead: Lead;
  quote: PricingResult | null;
}

interface ReportsClientProps {
  data: ReportEntry[];
  products: Product[];
  promoters: { id: string; name: string; business_name?: string }[];
}

type ReportType = "sales" | "leads" | "products" | "promoters";

export function ReportsClient({ data: allData, products, promoters }: ReportsClientProps) {
  const [reportType, setReportType] = useState<ReportType>("sales");
  
  // Default date range: Last 30 days
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  
  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().split("T")[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split("T")[0]);

  // Apply Date Filter
  const filteredData = useMemo(() => {
    return allData.filter(({ lead }) => {
      const createdAt = (lead.created_at as any)?.seconds
        ? new Date((lead.created_at as any).seconds * 1000)
        : new Date(lead.created_at as string);
      
      const start = new Date(startDate);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);

      return createdAt >= start && createdAt <= end;
    });
  }, [allData, startDate, endDate]);

  const wonData = useMemo(() => filteredData.filter(d => d.lead.status === "won" && d.quote), [filteredData]);

  // Aggregates for Sales
  const salesAggregates = useMemo(() => {
    const totalQuoteValue = wonData.reduce((acc, curr) => acc + curr.quote!.total_payable, 0);
    const avgQuoteValue = wonData.length > 0 ? Math.round(totalQuoteValue / wonData.length) : 0;
    const ipCount = wonData.filter(e => e.lead.technology_choice === 'IP').length;
    const hdCount = wonData.filter(e => e.lead.technology_choice === 'HD').length;

    const addonFrequency: Record<string, number> = {};
    wonData.forEach(e => {
      e.quote!.addons.forEach(addon => {
        addonFrequency[addon.display_name] = (addonFrequency[addon.display_name] || 0) + 1;
      });
    });

    const sortedAddons = Object.entries(addonFrequency).sort((a, b) => b[1] - a[1]);
    const topAddon = sortedAddons.length > 0 
      ? { name: sortedAddons[0][0], percentage: `${Math.round((sortedAddons[0][1] / wonData.length) * 100)}%` }
      : { name: "N/A", percentage: "0%" };

    const revenueTrend: Record<string, number> = {};
    wonData.forEach(e => {
      const dateStr = new Date((e.lead.created_at as any)?.seconds ? (e.lead.created_at as any).seconds * 1000 : e.lead.created_at as string).toISOString().split('T')[0];
      revenueTrend[dateStr] = (revenueTrend[dateStr] || 0) + e.quote!.total_payable;
    });

    return { totalQuoteValue, avgQuoteValue, ipCount, hdCount, topAddon, revenueTrend: Object.entries(revenueTrend).map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date)) };
  }, [wonData]);

  // Aggregates for Leads
  const leadsAggregates = useMemo(() => {
    const total = filteredData.length;
    const quoted = filteredData.filter(d => d.lead.status === "quoted" || d.lead.status === "won" || d.lead.status === "lost").length;
    const won = wonData.length;
    return {
      total,
      quoted,
      won,
      conversionRate: total > 0 ? Math.round((won / total) * 100) : 0,
      quotedRate: total > 0 ? Math.round((quoted / total) * 100) : 0
    };
  }, [filteredData, wonData]);

  // Aggregates for Promoters
  const promoterAggregates = useMemo(() => {
    const pMap: Record<string, { leads: number, won: number, revenue: number, name: string }> = {};
    filteredData.forEach(d => {
      const pId = d.lead.promoter_id || "organic";
      const pName = (d.lead as any).promoter_name || "Organic Direct";
      
      if (!pMap[pId]) pMap[pId] = { leads: 0, won: 0, revenue: 0, name: pName };
      pMap[pId].leads += 1;
      
      if (d.lead.status === "won" && d.quote) {
        pMap[pId].won += 1;
        pMap[pId].revenue += d.quote.total_payable;
      }
    });
    return Object.values(pMap).sort((a, b) => b.revenue - a.revenue);
  }, [filteredData]);

  // Aggregates for Products
  const productAggregates = useMemo(() => {
    const total = products.length;
    const avgMargin = total > 0 ? Math.round(products.reduce((acc, p) => acc + (p.margin_percentage || 0), 0) / total) : 0;
    const active = products.filter(p => p.is_active).length;
    return { total, avgMargin, active };
  }, [products]);

  const exportToCSV = () => {
    let exportData: any[] = [];
    let filename = "";

    if (reportType === "sales") {
      filename = `Sales_Report_${startDate}_to_${endDate}.csv`;
      exportData = wonData.map(({ lead, quote }) => ({
        "Customer Name": lead.customer_name,
        "Mobile": lead.mobile_number,
        "Property Type": lead.property_type,
        "Tech Choice": lead.technology_choice,
        "Promoter": (lead as any).promoter_name || "ORGANIC",
        "Net Taxable (Rs)": quote!.net_taxable_amount,
        "Total Payable (Rs)": quote!.total_payable,
        "Plan": quote!.plan_type,
        "Date": new Date(((lead.created_at as any)?.seconds ? (lead.created_at as any).seconds * 1000 : lead.created_at) as string).toLocaleDateString()
      }));
    } else if (reportType === "leads") {
      filename = `Leads_Pipeline_Report_${startDate}_to_${endDate}.csv`;
      exportData = filteredData.map(({ lead }) => ({
        "Customer Name": lead.customer_name,
        "Mobile": lead.mobile_number,
        "Status": lead.status,
        "Property Type": lead.property_type,
        "Tech Choice": lead.technology_choice,
        "Source": (lead as any).promoter_name || "ORGANIC",
        "Date Created": new Date(((lead.created_at as any)?.seconds ? (lead.created_at as any).seconds * 1000 : lead.created_at) as string).toLocaleDateString()
      }));
    } else if (reportType === "products") {
      filename = `Product_Intelligence_Report_${new Date().toISOString().split('T')[0]}.csv`;
      exportData = products.map(p => ({
        "Display Name": p.display_name,
        "SKU": p.technical_name,
        "Category": p.category,
        "Technology": p.technologies?.join(', '),
        "Base Cost (Rs)": p.base_cost,
        "Margin (%)": p.margin_percentage,
        "Unit Price (Rs)": p.unit_price,
        "Active": p.is_active ? "Yes" : "No"
      }));
    } else if (reportType === "promoters") {
      filename = `Promoter_Performance_${startDate}_to_${endDate}.csv`;
      exportData = promoterAggregates.map(p => ({
        "Promoter Name": p.name,
        "Total Leads Generated": p.leads,
        "Deals Won": p.won,
        "Conversion Rate (%)": p.leads > 0 ? Math.round((p.won / p.leads) * 100) : 0,
        "Total Revenue Generated (Rs)": p.revenue
      }));
    }

    const csv = Papa.unparse(exportData);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Filter}
        title="Analytics & Transactions"
        description="Filter, analyze, and export transaction, SKU, and partner ledgers."
        badge={`${filteredData.length} Records in Range`}
        action={
          <div className="flex items-center gap-4 bg-white dark:bg-zinc-900 p-2 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
             <div className="flex flex-col">
                <span className="text-[9px] font-black text-zinc-400 uppercase tracking-widest px-2">Start Date</span>
                <input 
                  type="date" 
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className="bg-transparent text-xs font-bold text-zinc-900 dark:text-white border-none outline-none focus:ring-0 px-2"
                />
             </div>
             <div className="w-[1px] h-8 bg-zinc-200 dark:bg-zinc-800" />
             <div className="flex flex-col">
                <span className="text-[9px] font-black text-zinc-400 uppercase tracking-widest px-2">End Date</span>
                <input 
                  type="date" 
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  className="bg-transparent text-xs font-bold text-zinc-900 dark:text-white border-none outline-none focus:ring-0 px-2"
                />
             </div>
          </div>
        }
      />

      <div className="flex overflow-x-auto gap-2 pb-2 custom-scrollbar">
        {[
          { id: "sales", label: "Sales & Revenue", icon: TrendingUp },
          { id: "leads", label: "Leads Pipeline", icon: Users },
          { id: "products", label: "Product Intelligence", icon: Package },
          { id: "promoters", label: "Promoter Performance", icon: BadgeDollarSign }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setReportType(tab.id as ReportType)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-xs transition-colors whitespace-nowrap ${
              reportType === tab.id 
                ? "bg-primary text-primary-foreground shadow-xs" 
                : "bg-card text-muted-foreground hover:text-foreground border border-border"
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
        
        <div className="ml-auto">
          <button
            onClick={exportToCSV}
            className="group flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2.5 rounded-lg font-semibold text-xs transition-colors shadow-xs whitespace-nowrap"
          >
            <Download className="w-4 h-4 group-hover:-translate-y-0.5 transition-transform" />
            Export {reportType} CSV
          </button>
        </div>
      </div>

      {/* DYNAMIC REPORT CONTENT */}
      {reportType === "sales" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
           <div className="bg-card border border-border rounded-xl p-6">
             <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Total Revenue Generated</p>
             <p className="text-3xl font-bold text-foreground">₹{salesAggregates.totalQuoteValue.toLocaleString('en-IN')}</p>
             <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mt-2">{wonData.length} Closed Deals</p>
           </div>
           <div className="bg-card border border-border rounded-xl p-6">
             <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Average Deal Size</p>
             <p className="text-3xl font-bold text-foreground">₹{salesAggregates.avgQuoteValue.toLocaleString('en-IN')}</p>
             <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-2">IP: {salesAggregates.ipCount} | HD: {salesAggregates.hdCount}</p>
           </div>
           <div className="bg-card border border-border rounded-xl p-6">
             <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Top Attached Add-On</p>
             <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 leading-tight">{salesAggregates.topAddon.name}</p>
             <p className="text-xs font-medium text-amber-600 dark:text-amber-400 mt-2">Attached to {salesAggregates.topAddon.percentage} of won deals</p>
           </div>
           <div className="md:col-span-3">
             <AnalyticsChart data={salesAggregates.revenueTrend} title="Revenue Acquisition Flow (Selected Range)" />
           </div>
        </div>
      )}

      {reportType === "leads" && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
           <div className="bg-card border border-border rounded-xl p-6">
             <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Total Acquired Leads</p>
             <p className="text-4xl font-bold text-foreground">{leadsAggregates.total}</p>
           </div>
           <div className="bg-card border border-border rounded-xl p-6">
             <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Proceeded to Quote</p>
             <p className="text-4xl font-bold text-blue-600 dark:text-blue-400">{leadsAggregates.quotedRate}%</p>
             <p className="text-xs font-medium text-muted-foreground mt-2">{leadsAggregates.quoted} out of {leadsAggregates.total}</p>
           </div>
           <div className="bg-card border border-border rounded-xl p-6">
             <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Deals Won</p>
             <p className="text-4xl font-bold text-emerald-600 dark:text-emerald-400">{leadsAggregates.won}</p>
           </div>
           <div className="bg-card border border-border rounded-xl p-6">
             <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Global Conversion Rate</p>
             <p className="text-4xl font-bold text-emerald-600 dark:text-emerald-400">{leadsAggregates.conversionRate}%</p>
           </div>
        </div>
      )}

      {reportType === "products" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
           <div className="bg-card border border-border rounded-xl p-6">
             <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Total Catalog Size</p>
             <p className="text-4xl font-bold text-foreground">{productAggregates.total}</p>
             <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mt-2">{productAggregates.active} Active SKUs</p>
           </div>
           <div className="bg-card border border-border rounded-xl p-6">
             <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Average Gross Margin</p>
             <p className="text-4xl font-bold text-emerald-600 dark:text-emerald-400">{productAggregates.avgMargin}%</p>
             <p className="text-xs font-medium text-muted-foreground mt-2">Across all products</p>
           </div>
           <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-6 flex flex-col justify-center items-center text-center">
             <Package className="w-10 h-10 text-amber-500 mb-3" />
             <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">To edit products, use Bulk Catalog Import/Export.</p>
           </div>
        </div>
      )}

      {reportType === "promoters" && (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
           <div className="overflow-x-auto">
             <table className="w-full text-left text-sm">
               <thead className="bg-muted/60 border-b border-border text-muted-foreground uppercase text-[11px] tracking-wider font-semibold">
                 <tr>
                   <th className="px-4 md:px-6 py-4">Promoter / Source</th>
                   <th className="px-4 md:px-6 py-4 text-center">Total Leads</th>
                   <th className="px-4 md:px-6 py-4 text-center">Deals Won</th>
                   <th className="px-4 md:px-6 py-4 text-center">Conversion</th>
                   <th className="px-4 md:px-6 py-4 text-right">Revenue Generated</th>
                 </tr>
               </thead>
               <tbody className="divide-y divide-border font-medium text-foreground">
                 {promoterAggregates.map((p, idx) => (
                   <tr key={idx} className="hover:bg-muted/40">
                     <td className="px-4 md:px-6 py-4 font-semibold text-foreground">{p.name}</td>
                     <td className="px-4 md:px-6 py-4 text-center">{p.leads}</td>
                     <td className="px-4 md:px-6 py-4 text-center text-blue-600 dark:text-blue-400 font-semibold">{p.won}</td>
                     <td className="px-4 md:px-6 py-4 text-center text-emerald-600 dark:text-emerald-400 font-semibold">{p.leads > 0 ? Math.round((p.won/p.leads)*100) : 0}%</td>
                     <td className="px-4 md:px-6 py-4 text-right font-semibold text-foreground">₹{p.revenue.toLocaleString('en-IN')}</td>
                   </tr>
                 ))}
                 {promoterAggregates.length === 0 && (
                   <tr>
                     <td colSpan={5} className="px-4 md:px-6 py-12 text-center text-muted-foreground text-sm font-medium">No Promoter Activity in Range</td>
                   </tr>
                 )}
               </tbody>
             </table>
           </div>
        </div>
      )}

    </div>
  );
}
