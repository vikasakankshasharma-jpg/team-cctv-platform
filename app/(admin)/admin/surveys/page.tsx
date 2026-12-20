import { adminDb } from "@/lib/firebase-admin";
import { requireAdmin } from "@/lib/auth-server";
import { serializeDoc } from "@/lib/serialization";
import { SurveyManagerClient } from "@/components/admin/SurveyManagerClient";
import { PageHeader } from "@/components/admin/PageHeader";
import { CalendarCheck2 } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminSurveysPage() {
  await requireAdmin();

  let surveys: any[] = [];
  let installers: any[] = [];

  try {
    const surveysSnap = await adminDb.collection("site_surveys").orderBy("created_at", "desc").limit(50).get();
    surveys = surveysSnap.docs.map(d => serializeDoc<any>(d));

    const installersSnap = await adminDb.collection("installers").where("is_active", "==", true).limit(50).get();
    installers = installersSnap.docs.map(d => ({
      id: d.id,
      name: d.data().name || d.data().full_name || "Technician",
      phone: d.data().mobile_number || d.data().phone || ""
    }));
  } catch (err) {
    console.warn("⚠️ Failed to load surveys from Firestore:", err);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        icon={CalendarCheck2}
        title="Site Surveys Hub"
        description="Manage and assign requested physical site inspections across active territories."
        badge={`${surveys.length} Surveys`}
      />

      <SurveyManagerClient initialSurveys={surveys} availableInstallers={installers} />
    </div>
  );
}
