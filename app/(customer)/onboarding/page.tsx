import { redirect } from "next/navigation";
import { verifySession } from "@/lib/auth-server";
import { OnboardingClient } from "@/components/auth/OnboardingClient";

export const metadata = {
  title: "Complete KYC Onboarding | TEAM CCTV",
  description: "Complete your PAN & GST verification to activate your account.",
};

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const session = await verifySession();
  if (!session.isAuthenticated) {
    redirect("/login?redirect=/onboarding");
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B0E14] py-10 md:py-16 px-4">
      <div className="max-w-lg mx-auto space-y-5">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-[#111827] dark:text-white tracking-tight">
            Complete Account Verification
          </h1>
          <p className="text-sm text-[#4B5563] dark:text-slate-400 mt-1">
            Verify your PAN details to activate portal access. (New installer applications live at{" "}
            <a href="/for-installers" className="text-[#0057D9] underline font-medium">
              /for-installers
            </a>
            .)
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E6ED] dark:border-slate-800 bg-white dark:bg-[#121721] p-5 sm:p-6">
          <OnboardingClient />
        </div>
      </div>
    </div>
  );
}
