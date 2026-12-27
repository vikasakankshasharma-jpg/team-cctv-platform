import { AdminHeader } from "@/components/admin/AdminHeader";
import { Sidebar } from "@/components/admin/Sidebar";
import { OmniSearch } from "@/components/admin/OmniSearch";
import { verifySession } from "@/lib/auth-server";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { InactivityGuard } from "@/components/auth/InactivityGuard";
import { RolePwaInstallPrompt } from "@/components/shared/RolePwaInstallPrompt";
import { SnapshotScopeGuard } from "@/components/shared/SnapshotScopeGuard";
import { getDashboardPathForRole } from "@/lib/auth-lock-policy";

const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-space" });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata = {
  manifest: "/manifest-admin.json",
  title: "Admin Portal | CCTVQuotation"
};

const adminThemeVars: React.CSSProperties = {
  backgroundColor: 'var(--bg)',
  color: 'var(--text)',
} as React.CSSProperties;

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Strictly check for an admin session to access admin portal
  const session = await verifySession("admin");
  
  const headersList = await headers();
  const currentPath = headersList.get("x-pathname") || "";

  if (currentPath === "/admin/login") {
    // If they are on the login page but ALREADY have an admin/staff session, send them to their dashboard
    if (session.isAuthenticated && session.role && !["customer", "partner", "installer"].includes(session.role.toLowerCase())) {
      redirect(getDashboardPathForRole(session.role));
    }
    return (
      <div className={`${spaceGrotesk.variable} ${jetbrainsMono.variable} font-sans`}>
        {children}
      </div>
    );
  }

  // If not authenticated with an ADMIN session, check if they have ANOTHER session to redirect them away
  if (!session.isAuthenticated) {
    const globalSession = await verifySession(); // Checks all cookies
    if (globalSession.isAuthenticated) {
      const r = globalSession.role as string;
      if (r === "customer") redirect("/customer/dashboard");
      if (r === "partner") redirect("/partner/dashboard");
      if (r === "installer") redirect("/installer/dashboard");
    }
    // If absolutely no session, force them to login
    redirect("/admin/login");
  }

  const snapshotScopeKey = `${session.role || "admin"}:${session.uid || session.user?.uid || "staff"}`;

  return (
    <div className={`admin-theme ${spaceGrotesk.variable} ${jetbrainsMono.variable} flex h-screen overflow-hidden font-sans bg-[var(--bg)] text-[var(--text)]`}
      style={adminThemeVars}
    >
      <SnapshotScopeGuard scopeKey={snapshotScopeKey} />
      <InactivityGuard
        userEmail={session.user?.email || session.user?.phone_number || "Admin User"}
        userRole={session.role || "admin"}
      />
      <RolePwaInstallPrompt role="admin" hideFloatingPill disableAutoPrompt />
      <OmniSearch />
      <Sidebar
        userRole={session.role || "admin"}
        userPermissions={session.permissions || null}
        userEmail={session.user?.email || session.user?.phone_number || "Admin User"}
      />

      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden relative">
        <div className="hidden md:block shrink-0">
          <AdminHeader
            userEmail={session.user?.email || session.user?.phone_number || "Unknown"}
            userRole={session.role || "admin"}
          />
        </div>

        <main className="flex-1 min-w-0 overflow-y-auto px-3.5 sm:px-5 lg:px-6 pt-16 pb-20 md:pt-5 md:pb-6 lg:pt-6 relative bg-[var(--bg)]">
          <div className="max-w-7xl mx-auto min-w-0">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
