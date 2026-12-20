import { redirect } from "next/navigation";
import { verifySession } from "@/lib/auth-server";
import { DeliveryRoutePlannerClient } from "@/components/delivery/DeliveryRoutePlannerClient";
import { OfflineBanner } from "@/components/shared/OfflineBanner";
import { PwaInstallBanner } from "@/components/shared/PwaInstallBanner";

export const metadata = {
  title: "Delivery Daily Route Planner | TEAM CCTV",
  description: "Daily hardware dispatch route sequencing, online payment lock check, and 4-digit OTP verification (Zero-Cash Authority)",
};

export const dynamic = "force-dynamic";

export default async function DeliveryRoutePage() {
  const session = await verifySession();
  if (!session.isAuthenticated) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-zinc-950 p-4 sm:p-6 lg:p-8">
      <OfflineBanner />
      <div className="max-w-6xl mx-auto">
        <PwaInstallBanner role="delivery" className="mb-6" />
        <DeliveryRoutePlannerClient />
      </div>
    </div>
  );
}
