import { requireAdmin } from "@/lib/auth-server";
import { listWhatsAppInbox } from "@/lib/whatsapp/inbox-service";
import { WhatsAppAdminHub } from "@/components/whatsapp-hub/WhatsAppAdminHub";

export const dynamic = "force-dynamic";

export default async function AdminWhatsAppPage() {
  await requireAdmin();
  const data = await listWhatsAppInbox({ isAdmin: true });

  return (
    <WhatsAppAdminHub
      initialConversations={data.conversations}
      initialAnalytics={data.analytics}
      initialLiveConfigured={data.liveDeliveryConfigured}
    />
  );
}
