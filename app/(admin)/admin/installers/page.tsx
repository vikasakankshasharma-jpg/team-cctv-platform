import { requireAdmin } from "@/lib/auth-server";
import { InstallersSnapshotShell } from "@/components/admin/InstallersSnapshotShell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verified Installers | Intelligence Hub",
};

export const dynamic = "force-dynamic";

export default async function InstallersAdminPage() {
  const session = await requireAdmin();
  const scopeKey = `${session.role || "admin"}:${session.uid || session.user?.uid || "staff"}`;

  return <InstallersSnapshotShell scopeKey={scopeKey} />;
}
