"use client";

import { useState, useRef } from "react";
import { Download, Upload, AlertTriangle, CheckCircle2, FileSpreadsheet, RefreshCw } from "lucide-react";
import type { Product } from "@/types";
import { toast } from "sonner";
import Papa from "papaparse";
import { bulkUpdateProducts } from "@/app/actions/bulk-operations";
import { useRouter } from "next/navigation";
import { ReviewImportModal, ReviewRow } from "@/components/admin/ReviewImportModal";

interface BulkOperationsClientProps {
  products: Product[];
}

export function BulkOperationsClient({ products }: BulkOperationsClientProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [parsedData, setParsedData] = useState<Partial<Product>[] | null>(null);
  const [reviewRows, setReviewRows] = useState<ReviewRow[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [importStats, setImportStats] = useState({ updated: 0, new: 0, total: 0 });

  const handleExport = () => {
    setIsExporting(true);
    try {
      // Prepare data for export. 
      // We stringify arrays like compatible_paths so they can be parsed back easily.
      const exportData = products.map(p => ({
        id: p.id,
        display_name: p.display_name,
        technical_name: p.technical_name,
        category: p.category,
        technologies: p.technologies ? p.technologies.join(', ') : "Common",
        base_cost: p.base_cost,
        margin_percentage: p.margin_percentage,
        unit_price: p.unit_price,
        hsn_code: p.hsn_code || "",
        gst_rate: p.gst_rate ?? 18,
        is_active: p.is_active,
        compatible_paths: p.compatible_paths ? p.compatible_paths.join(" | ") : "",
        catalog_path: p.catalog_path || ""
      }));

      const csv = Papa.unparse(exportData);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Product_Catalog_Export_${new Date().toISOString().split('T')[0]}.csv`;
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Catalog exported successfully!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to export catalog.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = results.data as Record<string, string>[];
        
        // Map raw CSV strings back to appropriate types
        const structuredData: Partial<Product>[] = rows.map(row => {
          const prod: Partial<Product> = {
            id: row.id?.trim() || undefined, // If blank, it will be treated as a new product
            display_name: row.display_name,
            technical_name: row.technical_name,
            category: row.category as any,
            technologies: row.technologies ? String(row.technologies).split(',').map(t => t.trim()) as any[] : ["Common"],
            base_cost: parseFloat(row.base_cost) || 0,
            margin_percentage: parseFloat(row.margin_percentage) || 0,
            unit_price: parseFloat(row.unit_price) || 0,
            hsn_code: row.hsn_code ? String(row.hsn_code).trim() : undefined,
            gst_rate: parseFloat(row.gst_rate) || 18,
            is_active: row.is_active === "true" || row.is_active === "TRUE",
            catalog_path: row.catalog_path || undefined
          };

          if (row.compatible_paths) {
            prod.compatible_paths = row.compatible_paths.split("|").map(s => s.trim()).filter(Boolean);
          } else {
            prod.compatible_paths = [];
          }

          return prod;
        });

        const newCount = structuredData.filter(p => !p.id).length;
        const updatedCount = structuredData.length - newCount;

        const newReviewRows: ReviewRow[] = structuredData.map(prod => {
          const isMissingName = !prod.display_name?.trim();
          const isInvalidCost = typeof prod.base_cost !== "number" || isNaN(prod.base_cost) || prod.base_cost < 0;
          
          const errors: string[] = [];
          if (isMissingName) errors.push("Missing Display Name");
          if (isInvalidCost) errors.push("Invalid or missing Base Cost");

          if (errors.length > 0) {
            return { action: "ERROR", parsed: prod, errors };
          }

          if (!prod.id) {
            return { action: "NEW", parsed: prod };
          }

          const existing = products.find(p => p.id === prod.id);
          if (!existing) {
            errors.push(`Product ID ${prod.id} not found in database for update.`);
            return { action: "ERROR", parsed: prod, errors };
          }

          // Calculate changed fields
          const changedFields: string[] = [];
          if (existing.base_cost !== prod.base_cost) changedFields.push("Base Cost");
          if (existing.display_name !== prod.display_name) changedFields.push("Display Name");
          if (existing.category !== prod.category) changedFields.push("Category");
          if (existing.unit_price !== prod.unit_price) changedFields.push("Unit Price");
          if (existing.is_active !== prod.is_active) changedFields.push("Active Status");

          return { action: "UPDATE", parsed: prod, oldProduct: existing, changedFields };
        });

        setReviewRows(newReviewRows);
        setImportStats({ updated: updatedCount, new: newCount, total: structuredData.length });
        setParsedData(structuredData);
        setIsModalOpen(true);
      },
      error: (error) => {
        console.error("CSV Parse Error:", error);
        toast.error("Invalid CSV file format.");
      }
    });
  };

  const executeImport = async () => {
    if (!parsedData || reviewRows.length === 0) return;
    setIsImporting(true);
    
    try {
      // Only import valid rows (NEW and UPDATE)
      const validRows = reviewRows.filter(r => r.action !== "ERROR").map(r => r.parsed);
      
      if (validRows.length === 0) {
        toast.error("No valid rows to import.");
        setIsImporting(false);
        setIsModalOpen(false);
        return;
      }

      const result = await bulkUpdateProducts(validRows);
      
      const errorCount = reviewRows.filter(r => r.action === "ERROR").length;
      if (errorCount > 0) {
        toast.success(`Successfully processed ${result.count} products! Skipped ${errorCount} rows with errors.`);
      } else {
        toast.success(`Successfully processed ${result.count} products!`);
      }

      setParsedData(null); // Reset UI
      setReviewRows([]);
      setIsModalOpen(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      router.refresh();
    } catch (error: any) {
      toast.error(error.message || "Bulk import failed.");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
      
      {/* EXPORT CARD */}
      <div className="bg-card rounded-xl border border-border p-5 sm:p-7 shadow-xs flex flex-col items-center text-center">
        <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/15 flex items-center justify-center mb-4">
          <Download className="w-6 h-6 text-primary" />
        </div>
        <h3 className="text-lg font-bold text-foreground mb-1.5">Export Catalog</h3>
        <p className="text-xs text-muted-foreground mb-6 max-w-xs leading-relaxed">
          Download a complete CSV backup of all <strong className="text-foreground">{products.length}</strong> products. All Cost and Retail prices are GST-Paid (18% GST inclusive).
        </p>
        <button
          onClick={handleExport}
          disabled={isExporting}
          className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-5 py-3 rounded-lg font-semibold text-xs transition-colors shadow-xs disabled:opacity-50"
        >
          {isExporting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
          Generate CSV
        </button>
      </div>

      {/* IMPORT CARD */}
      <div className="bg-card rounded-xl border border-border p-5 sm:p-7 shadow-xs flex flex-col items-center text-center">
        
        {!parsedData ? (
          <>
            <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mb-4">
              <Upload className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            </div>
            <h3 className="text-lg font-bold text-foreground mb-1.5">Import Modifications</h3>
            <p className="text-xs text-muted-foreground mb-6 max-w-xs leading-relaxed">
              Upload your modified CSV. Submitted Base Cost and Unit Price are GST-Paid (18% GST inclusive). Ensure you do not alter the <strong className="text-foreground">id</strong> column if you are updating existing products.
            </p>
            
            <input 
              type="file" 
              accept=".csv" 
              className="hidden" 
              ref={fileInputRef}
              onChange={handleFileSelect}
            />
            
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-3 rounded-lg font-semibold text-xs transition-colors shadow-xs"
            >
              <Upload className="w-4 h-4" />
              Select CSV File
            </button>
          </>
        ) : (
          <div className="w-full text-left space-y-4">
            <div className="flex items-center gap-3 border-b border-border pb-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div>
                <h4 className="text-foreground font-bold text-sm">Data Parsed Successfully</h4>
                <p className="text-xs text-muted-foreground">{importStats.total} rows detected</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
               <div className="bg-secondary/40 p-3.5 rounded-lg border border-border">
                  <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Existing Products to Update</div>
                  <div className="text-2xl font-bold tabular-nums text-primary mt-1">{importStats.updated}</div>
               </div>
               <div className="bg-secondary/40 p-3.5 rounded-lg border border-border">
                  <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">New Products to Create</div>
                  <div className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">{importStats.new}</div>
               </div>
            </div>

            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3.5 rounded-lg flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                This action overwrites matching products in Firestore with the values from your CSV.
              </p>
            </div>

            <div className="flex gap-2.5">
              <button
                onClick={() => { setParsedData(null); setReviewRows([]); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                disabled={isImporting}
                className="flex-1 py-2.5 rounded-lg font-semibold text-xs text-foreground bg-secondary hover:bg-secondary/80 border border-border transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={() => setIsModalOpen(true)}
                disabled={isImporting}
                className="flex-[2] flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground py-2.5 rounded-lg font-semibold text-xs transition-colors disabled:opacity-50"
              >
                {isImporting ? <RefreshCw className="w-4 h-4 animate-spin" /> : "Review Changes"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* REVIEW MODAL */}
      <ReviewImportModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={executeImport}
        isImporting={isImporting}
        rows={reviewRows}
      />

    </div>
  );
}
