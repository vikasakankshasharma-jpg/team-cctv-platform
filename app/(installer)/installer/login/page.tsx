import { redirect } from "next/navigation";
import { InstallerLoginClient } from "@/components/installer/InstallerLoginClient";
import { verifySession } from "@/lib/auth-server";
import { getDashboardPathForRole } from "@/lib/auth-lock-policy";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Installer Login | TEAM CCTV",
  description: "Secure OTP access for field operations and installers.",
};

export default async function InstallerLoginPage() {
  const instSession = await verifySession("installer");
  const session = instSession.isAuthenticated ? instSession : await verifySession();
  if (session.isAuthenticated && session.role) {
    redirect(getDashboardPathForRole(session.role));
  }

  return <InstallerLoginClient />;
}
