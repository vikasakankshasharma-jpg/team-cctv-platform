import { redirect } from "next/navigation";
import { PartnerLoginClient } from "@/components/partner/PartnerLoginClient";
import { verifySession } from "@/lib/auth-server";
import { getDashboardPathForRole } from "@/lib/auth-lock-policy";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Partner Login | TEAM CCTV",
  description: "Secure OTP access for referral agents.",
};

export default async function PartnerLoginPage() {
  const partnerSession = await verifySession("partner");
  const session = partnerSession.isAuthenticated ? partnerSession : await verifySession();
  if (session.isAuthenticated && session.role) {
    redirect(getDashboardPathForRole(session.role));
  }

  return <PartnerLoginClient />;
}
