"use client";

import { useSearchParams } from "next/navigation";
import {
  Wallet,
  Banknote,
  BadgeDollarSign,
  ReceiptText,
  CreditCard,
  FileDown,
} from "lucide-react";
import { HubTabs } from "@/components/admin/navigation/HubTabs";
import { FinanceDashboardClient } from "@/components/admin/finance/FinanceDashboardClient";
import { BillingDashboardClient } from "@/components/admin/finance/BillingDashboardClient";
import { FinanceExportsClient } from "@/components/admin/FinanceExportsClient";
import { InvoicesTab } from "@/components/admin/finance/InvoicesTab";
import { CommissionLedgerClient } from "@/components/admin/CommissionLedgerClient";
import SettlementsClient from "@/app/(admin)/admin/operations/settlements/SettlementsClient";

interface FinanceHubClientProps {
  commissions: any[];
  commissionNameMap: Record<string, { name: string; role: string }>;
  commissionStats: { totalPending: number; totalPaid: number };
  verifications: any[];
  canExportTax: boolean;
  defaultTab?: string;
}

export function FinanceHubClient({
  commissions,
  commissionNameMap,
  commissionStats,
  verifications,
  canExportTax,
  defaultTab = "payables",
}: FinanceHubClientProps) {
  const searchParams = useSearchParams();
  const activeTab = searchParams?.get("tab") || defaultTab;

  const pendingSettlements = verifications.filter(
    (v) => String(v.status || "").toLowerCase() === "pending"
  ).length;
  const pendingCommissions = commissions.filter(
    (c) => String(c.status || "").toLowerCase() === "pending"
  ).length;

  const tabs = [
    { id: "payables", label: "Payables & Payouts", icon: Wallet },
    {
      id: "settlements",
      label: "Cash & Offline Approvals",
      icon: Banknote,
      badge: pendingSettlements || undefined,
      badgeTone: "amber" as const,
    },
    {
      id: "commissions",
      label: "Commissions Ledger",
      icon: BadgeDollarSign,
      badge: pendingCommissions || undefined,
    },
    { id: "invoices", label: "Invoices & Receipts", icon: ReceiptText },
    { id: "billing", label: "Cloud Costs & Budgets", icon: CreditCard },
    ...(canExportTax ? [{ id: "exports", label: "Tax Exports", icon: FileDown }] : []),
  ];

  return (
    <div>
      <HubTabs activeTab={activeTab} tabs={tabs} />

      {activeTab === "settlements" ? (
        <SettlementsClient initialData={verifications} />
      ) : activeTab === "commissions" ? (
        <CommissionLedgerClient
          initialRecords={commissions}
          nameMap={commissionNameMap}
          stats={commissionStats}
        />
      ) : activeTab === "invoices" ? (
        <InvoicesTab />
      ) : activeTab === "billing" ? (
        <BillingDashboardClient />
      ) : activeTab === "exports" && canExportTax ? (
        <FinanceExportsClient />
      ) : (
        <FinanceDashboardClient />
      )}
    </div>
  );
}
