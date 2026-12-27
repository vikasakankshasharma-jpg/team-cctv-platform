import { redirect } from "next/navigation";
import { verifyInstallerSession } from "@/lib/auth-installer";
import { InstallerDashboardSnapshotShell } from "@/components/installer/InstallerDashboardSnapshotShell";

export const dynamic = "force-dynamic";

export default async function InstallerDashboardPage() {
  const session = await verifyInstallerSession();
  if (!session.isAuthenticated || !session.installerId) redirect("/installer/login");

  const scopeKey = `installer:${session.installerId}`;
  return (
    <InstallerDashboardSnapshotShell
      scopeKey={scopeKey}
      installerId={session.installerId}
      installerName={session.installerName || "Installer"}
    />
  );
}
