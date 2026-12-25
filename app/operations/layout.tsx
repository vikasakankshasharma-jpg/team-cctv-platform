import { redirect } from "next/navigation";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { verifySession } from "@/lib/auth-server";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { RoleHelpDrawer } from "@/components/help/RoleHelpDrawer";
import { LiveZoneClock } from "@/components/shared/LiveZoneClock";

export default async function OperationsLayout({ children }: { children: React.ReactNode }) {
  const session = await verifySession();
  
  if (!session.isAuthenticated) {
    redirect("/login");
  }

  // Allow installers and admins
  if (session.role !== "installer" && session.role !== "super_admin" && session.role !== "operations_manager") {
    redirect("/unauthorized");
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-zinc-900 transition-colors duration-300">
      <header className="bg-white/90 backdrop-blur-xl shadow-xs sticky top-0 z-10 border-b border-zinc-200/80">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-4">
            <Link href="/operations" className="text-xl font-black text-blue-600 tracking-tight">
              <TranslatedText tKey="ops_field_operations" defaultText="Field Operations" />
            </Link>
          </div>
          <div className="flex flex-wrap gap-2 sm:gap-4 items-center">
            <Link 
              href="/admin/dispatch" 
              className="text-xs font-bold text-zinc-700 hover:text-blue-600 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span><TranslatedText tKey="ops_live_dispatch_map" defaultText="Live Dispatch Map" /></span>
            </Link>
            <Link 
              href="/installer/route" 
              className="text-xs font-bold text-zinc-700 hover:text-blue-600 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-blue-50 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span><TranslatedText tKey="ops_my_daily_route" defaultText="My Daily Route" /></span>
            </Link>
            <LiveZoneClock variant="full" className="hidden sm:inline-flex" />
            <RoleHelpDrawer userRole={session.role} helpRole="operations" showFirstVisitChip />
            <span className="text-xs font-bold bg-zinc-100 text-zinc-700 border border-zinc-200 px-3 py-1 rounded-full">
              <TranslatedText tKey="ops_id_prefix" defaultText="ID:" /> {session.user?.uid?.substring(0,6)}
            </span>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-2 sm:px-4 py-6">
        {children}
      </main>
    </div>
  );
}
