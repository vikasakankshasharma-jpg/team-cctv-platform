import { requireAdmin } from "@/lib/auth-server";
import { WhatsAppSnapshotShell } from "@/components/whatsapp-hub/WhatsAppSnapshotShell";

export const dynamic = "force-dynamic";

export default async function AdminWhatsAppPage() {
  const session = await requireAdmin();
  const scopeKey = `${session.role || "admin"}:${session.uid || session.user?.uid || "staff"}`;

  return <WhatsAppSnapshotShell scopeKey={scopeKey} />;
}
