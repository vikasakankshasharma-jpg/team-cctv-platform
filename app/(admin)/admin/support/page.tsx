import { Suspense } from "react";
import { adminDb } from "@/lib/firebase-admin";
import { requireAdmin } from "@/lib/auth-server";
import { serializeDoc } from "@/lib/serialization";
import { SupportHubClient } from "@/components/admin/support/SupportHubClient";
import { PageHeader } from "@/components/admin/PageHeader";
import { ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  await requireAdmin();
  const sp = searchParams ? await searchParams : {};

  let tickets: any[] = [];
  let installers: any[] = [];

  try {
    const [ticketsSnap, installersSnap] = await Promise.all([
      adminDb.collection("support_tickets").orderBy("created_at", "desc").limit(50).get(),
      adminDb.collection("installers").where("is_active", "==", true).limit(50).get(),
    ]);
    tickets = ticketsSnap.docs.map((d) => serializeDoc<any>(d));
    installers = installersSnap.docs.map((d) => ({
      id: d.id,
      name: d.data().name || d.data().full_name || "Technician",
      phone: d.data().mobile_number || d.data().phone || "",
    }));
  } catch (err) {
    console.warn("⚠️ Failed to load support tickets from Firestore:", err);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ShieldCheck}
        title="Support, Warranty & AMC"
        description="Unified post-install desk for repair tickets, warranty policies, and AMC renewals."
        badge={`${tickets.length} Tickets`}
      />

      <Suspense fallback={null}>
        <SupportHubClient
          initialTickets={tickets}
          availableInstallers={installers}
          defaultTab={sp.tab || "tickets"}
        />
      </Suspense>
    </div>
  );
}
