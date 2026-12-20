import { adminDb } from "@/lib/firebase-admin";
import { requireAdmin } from "@/lib/auth-server";
import { serializeDoc } from "@/lib/serialization";
import { SupportTicketsClient } from "@/components/admin/support/SupportTicketsClient";
import { PageHeader } from "@/components/admin/PageHeader";
import { LifeBuoy } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminSupportPage() {
  await requireAdmin();

  let tickets: any[] = [];
  let installers: any[] = [];

  try {
    const ticketsSnap = await adminDb.collection("support_tickets").orderBy("created_at", "desc").limit(50).get();
    tickets = ticketsSnap.docs.map(d => serializeDoc<any>(d));

    const installersSnap = await adminDb.collection("installers").where("is_active", "==", true).limit(50).get();
    installers = installersSnap.docs.map(d => ({
      id: d.id,
      name: d.data().name || d.data().full_name || "Technician",
      phone: d.data().mobile_number || d.data().phone || ""
    }));
  } catch (err) {
    console.warn("⚠️ Failed to load support tickets from Firestore:", err);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        icon={LifeBuoy}
        title="Support & Warranty Desk"
        description="Manage AMC visits, repair tickets, and installer dispatch."
        badge={`${tickets.length} Tickets`}
      />

      <SupportTicketsClient initialTickets={tickets} availableInstallers={installers} />
    </div>
  );
}
