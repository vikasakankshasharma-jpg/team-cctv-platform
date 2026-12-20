import { verifyInstallerSession } from "@/lib/auth-installer";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { Wrench } from "lucide-react";
import type { Metadata } from "next";
import InstallerJobDetailClient from "@/components/installer/InstallerJobDetailClient";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { adminDb } from "@/lib/firebase-admin";

export const metadata: Metadata = {
  title: "Job Details | Installer Portal",
};

export const dynamic = "force-dynamic";

export default async function InstallerJobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await verifyInstallerSession();

  if (!session.isAuthenticated) {
    redirect("/installer/login");
  }

  const installerId = session.installerId!;

  // Fetch lead to verify assignment
  const leadDoc = await adminDb.collection("leads").doc(id).get();
  if (!leadDoc.exists) {
    redirect("/installer/jobs");
  }

  const lead = leadDoc.data();
  // Ensure the installer is authorized to view this job
  const isAssigned = lead?.assigned_to_installer_id === installerId || lead?.assigned_installer_id === installerId;
  const isBroadcasted = lead?.broadcasted_to_installer_ids?.includes(installerId);

  if (!isAssigned && !isBroadcasted) {
    redirect("/installer/jobs");
  }

  // Get the latest quote to show hardware requirements
  let hardware: any[] = [];
  const candidateQuoteId = lead?.won_quote_id || lead?.latest_quote_id || lead?.last_quote_id;
  if (candidateQuoteId) {
     let quoteDoc = await adminDb.collection("quotes").doc(candidateQuoteId).get();
     if (!quoteDoc.exists) {
        quoteDoc = await adminDb.collection("leads").doc(id).collection("quotes").doc(candidateQuoteId).get();
     }
     if (quoteDoc.exists) {
        const snapshot = quoteDoc.data()?.configuration_snapshot || quoteDoc.data()?.items || [];
        
        // Enrich snapshot with live product metadata for scanner ops
        const enrichedHardware = await Promise.all(snapshot.map(async (item: any) => {
          if (item.product_id) {
            const pDoc = await adminDb.collection("products").doc(item.product_id).get();
            if (pDoc.exists) {
              const pData = pDoc.data();
              return {
                ...item,
                has_serial_number: pData?.has_serial_number ?? false,
                warranty_months: pData?.warranty_months ?? null,
                sku: pData?.sku || pData?.internal_sku || item.sku
              };
            }
          }
          return { ...item, has_serial_number: false };
        }));

        hardware = enrichedHardware;
     }
  }

  // Fetch Job details
  let job: any = null;
  let hub: any = null;
  const jobsSnap = await adminDb.collection("jobs").where("lead_id", "==", id).limit(1).get();
  if (!jobsSnap.empty) {
    job = { id: jobsSnap.docs[0].id, ...jobsSnap.docs[0].data() };
    if (job.hub_id) {
      const hubDoc = await adminDb.collection("hubs").doc(job.hub_id).get();
      if (hubDoc.exists) {
        hub = { id: hubDoc.id, ...hubDoc.data() };
      }
    }
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-700">
      <PageHeader
        icon={Wrench}
        title={<TranslatedText tKey="inst_job_details_title" defaultText="Job Details" />}
        description={<TranslatedText tKey="inst_job_details_desc" defaultText="View dispatch notes, hardware list, and upload installation photos." />}
      />
      
      <InstallerJobDetailClient 
        leadId={id} 
        lead={JSON.parse(JSON.stringify(lead))} 
        hardware={JSON.parse(JSON.stringify(hardware))}
        isAssigned={isAssigned}
        job={job ? JSON.parse(JSON.stringify(job)) : null}
        hub={hub ? JSON.parse(JSON.stringify(hub)) : null}
      />
    </div>
  );
}
