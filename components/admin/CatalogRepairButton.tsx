"use client";

import { useState } from "react";
import { Database, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslation } from "@/hooks/useTranslation";

export function CatalogRepairButton() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ updated: number; total: number } | null>(null);
  const router = useRouter();

  const runRepair = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/catalog-repair", {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        setResult({
          updated: data.summary.updated,
          total: data.summary.total_documents,
        });
        router.refresh();
      }
    } catch (error) {
      console.error("Repair failed:", error);
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    return (
      <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span className="text-xs font-semibold">
          {t("adm_cat_fixed", { count: String(result.updated) })}
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={runRepair}
      disabled={loading}
      className="w-full px-3 py-2 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground border border-border text-xs font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
    >
      {loading ? (
        <>
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span className="whitespace-nowrap">{t("adm_cat_processing")}</span>
        </>
      ) : (
        <>
          <Database className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">{t("adm_cat_run_script")}</span>
        </>
      )}
    </button>
  );
}
