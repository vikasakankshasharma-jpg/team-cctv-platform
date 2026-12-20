"use client";

import { Zap } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useParams, useRouter } from "next/navigation";

export function GetQuotationButton() {
  const { t } = useTranslation();
  const params = useParams();
  const router = useRouter();
  
  const handleClick = () => {
    if (params?.city) {
      router.push(`/wizard?city=${encodeURIComponent(String(params.city))}`);
    } else {
      router.push("/wizard");
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-semibold text-xs rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
    >
      <Zap className="w-3.5 h-3.5 shrink-0" />
      <span>{t('get_quote', 'Get Quotation')}</span>
    </button>
  );
}
