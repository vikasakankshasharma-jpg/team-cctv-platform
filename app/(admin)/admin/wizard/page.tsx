import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import type { WizardStep, WizardQuestion, WizardOption } from "@/types";
import { Suspense } from "react";
import { WizardBuilderClient } from "@/components/admin/wizard/WizardBuilderClient";
import { QuotationToolingTabs } from "@/components/admin/wizard/QuotationToolingTabs";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Quotation Tooling Studio | Web Wizard & WhatsApp Bot",
  description: "Keep Website Wizard and 11-language WhatsApp Bot 1:1 aligned on specs, GST-paid pricing, and handoff sync codes.",
};

export const dynamic = "force-dynamic";

export default async function WizardBuilderAdminPage() {
  await requireAdmin();

  // We use the exact same recursive fetch strategy as the API route for parity
  // We explicitly order by position for all levels
  const stepsSnapshot = await adminDb
    .collection("wizard_steps")
    .orderBy("position", "asc")
    .get();

  const wizardSteps: WizardStep[] = [];

  const stepPromises = stepsSnapshot.docs.map(async (stepDoc) => {
    const serializedStep = serializeDoc<any>(stepDoc);
    
    // Fetch questions for this step
    const questionsSnapshot = await stepDoc.ref
      .collection("questions")
      .orderBy("position", "asc")
      .get();
    
    const questionsPromises = questionsSnapshot.docs.map(async (qDoc) => {
      const qSerialized = serializeDoc<any>(qDoc);
      
      // Fetch options for this question
      const optionsSnapshot = await qDoc.ref
        .collection("options")
        .orderBy("position", "asc")
        .get();
      
      const options = optionsSnapshot.docs.map(optDoc => serializeDoc<WizardOption>(optDoc));

      return { ...qSerialized, options };
    });

    const questions = await Promise.all(questionsPromises);
    return { ...serializedStep, questions };
  });

  const resolvedSteps = await Promise.all(stepPromises);
  wizardSteps.push(...resolvedSteps as unknown as WizardStep[]);

  return (
    <Suspense fallback={<div className="space-y-6"><WizardBuilderClient initialSteps={wizardSteps} /></div>}>
      <QuotationToolingTabs
        wizardBuilderNode={<WizardBuilderClient initialSteps={wizardSteps} />}
      />
    </Suspense>
  );
}
