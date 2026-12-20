import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import type { RecommendationRule } from "@/types";
import { PageHeader } from "@/components/admin/PageHeader";
import { Zap } from "lucide-react";
import RulesClient from "@/components/admin/RulesClient";
import { PricingStudioTabs } from "@/components/admin/pricing/PricingStudioTabs";

export const dynamic = "force-dynamic";

export default async function AdminRulesPage() {
  await requireAdmin();

  // Fetch all recommendation rules, sorted by priority
  const snapshot = await adminDb
    .collection("recommendation_rules")
    .orderBy("priority", "asc")
    .get();

  const rules = snapshot.docs.map(doc => serializeDoc<RecommendationRule>(doc));

  return (
    <div className="space-y-4">
      <PricingStudioTabs />
      <PageHeader 
        icon={Zap} 
        title="Recommendation Logic" 
        description="Define rules that map customer wizard answers to recommended camera configurations."
        badge={`${rules.length} Rules Active`}
      />

      <RulesClient initialRules={rules} />
    </div>
  );
}
