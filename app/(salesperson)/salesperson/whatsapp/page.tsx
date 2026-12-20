import { redirect } from "next/navigation";
import { verifySession } from "@/lib/auth-server";
import { findSalespersonByUid } from "@/lib/salesperson-utils";
import { listWhatsAppInbox } from "@/lib/whatsapp/inbox-service";
import { SalespersonWhatsAppHub } from "@/components/whatsapp-hub/SalespersonWhatsAppHub";

export const dynamic = "force-dynamic";

export default async function SalespersonWhatsAppPage() {
  const session = await verifySession();
  const role = String(session.role || "").toLowerCase();

  if (
    !session.isAuthenticated ||
    !session.user ||
    !["sales_staff", "sales_manager", "admin", "super_admin"].includes(role)
  ) {
    redirect("/admin/login");
  }

  let isAdminView = true;
  let salespersonId: string | undefined;
  let displayName = session.user.email?.split("@")[0] || "Sales Representative";

  if (role === "sales_staff") {
    isAdminView = false;
    const sp = await findSalespersonByUid(session.user.uid);
    if (!sp) {
      return (
        <div className="p-8 rounded-2xl bg-white dark:bg-[#111b21] border border-zinc-200 dark:border-white/10 text-center space-y-2">
          <h1 className="text-lg font-black text-zinc-900 dark:text-white">
            Sales Profile Not Linked
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Aapka account abhi Sales Representative profile se link nahi hua hai. Kripya Admin se sampark karein.
          </p>
        </div>
      );
    }
    salespersonId = sp.id;
    displayName = sp.name || displayName;
  }

  const data = await listWhatsAppInbox(
    isAdminView ? { isAdmin: true } : { isAdmin: false, salespersonId }
  );

  return (
    <SalespersonWhatsAppHub
      initialConversations={data.conversations}
      initialLiveConfigured={data.liveDeliveryConfigured}
      salespersonName={displayName}
    />
  );
}
