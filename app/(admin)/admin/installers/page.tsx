import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import type { Installer, InstallerApplication } from "@/types";
import { InstallersClient } from "@/components/admin/InstallersClient";
import { TeamHubTabs } from "@/components/admin/team/TeamHubTabs";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verified Installers | Intelligence Hub",
};

export const dynamic = "force-dynamic";

export default async function InstallersAdminPage() {
  await requireAdmin();

  let installers: Installer[] = [];
  try {
    const snapshot = await adminDb.collection("installers").orderBy("created_at", "desc").get();
    installers = snapshot.docs.map((doc) => serializeDoc<Installer>(doc));
  } catch {
    const snapshot = await adminDb.collection("installers").get();
    installers = snapshot.docs.map((doc) => serializeDoc<Installer>(doc));
  }

  let applications: InstallerApplication[] = [];
  try {
    const appSnapshot = await adminDb.collection("installer_applications").orderBy("created_at", "desc").get();
    applications = appSnapshot.docs.map((doc) => serializeDoc<InstallerApplication>(doc));
  } catch {
    try {
      const appSnapshot = await adminDb.collection("installer_applications").get();
      applications = appSnapshot.docs.map((doc) => serializeDoc<InstallerApplication>(doc));
    } catch {
      applications = [];
    }
  }

  return (
    <div className="space-y-4">
      <TeamHubTabs />
      <InstallersClient initialInstallers={installers} initialApplications={applications} />
    </div>
  );
}
