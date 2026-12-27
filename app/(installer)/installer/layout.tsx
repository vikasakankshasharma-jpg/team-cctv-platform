import { verifyInstallerSession } from "@/lib/auth-installer";
import { InstallerSidebar } from "@/components/installer/InstallerSidebar";

import { redirect } from "next/navigation";
import { OfflineBanner } from "@/components/shared/OfflineBanner";
import { RolePwaInstallPrompt } from "@/components/shared/RolePwaInstallPrompt";
import { SnapshotScopeGuard } from "@/components/shared/SnapshotScopeGuard";

import { headers } from "next/headers";

export default async function InstallerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headersList = await headers();
  const currentPath = headersList.get("x-pathname") || "";
  
  // Allow the login page to render without authentication
  if (currentPath === "/installer/login") {
    return <>{children}</>;
  }

  const session = await verifyInstallerSession();
  
  if (!session || !session.isAuthenticated) {
    redirect('/installer/login');
  }

  return (
    <div className="flex h-screen bg-zinc-50 dark:bg-zinc-950 overflow-hidden">
      <SnapshotScopeGuard scopeKey={`installer:${session.installerId || session.uid || "field"}`} />
      <OfflineBanner />
      <RolePwaInstallPrompt role="installer" />
      <InstallerSidebar installerName={session.installerName || "Installer"} />
      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 pt-[72px] pb-24 md:pt-6 md:pb-8 scrollbar-none bg-[#F7F8FA] dark:bg-[#0B0E14]">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
