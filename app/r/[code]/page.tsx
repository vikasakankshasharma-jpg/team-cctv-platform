import { redirect } from "next/navigation";
import Link from "next/link";
import { resolveAndConsumeHandoff } from "@/lib/omnichannel/journey-handoff";

export const dynamic = "force-dynamic";

export default async function ResumeHandoffPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const handoff = await resolveAndConsumeHandoff(code, "web");

  if (!handoff) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B0E14] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-[#121721] border border-[#E2E6ED] dark:border-zinc-800 rounded-xl p-6 text-center space-y-4">
          <div className="w-10 h-10 mx-auto rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center justify-center font-bold font-mono text-sm">
            !
          </div>
          <h1 className="text-lg font-bold text-[#0F172A] dark:text-white">
            Resume Link Expired or Invalid
          </h1>
          <p className="text-sm text-[#64748B] dark:text-zinc-400">
            This sync code (<span className="font-mono font-semibold">{String(code).toUpperCase()}</span>) is no longer active. Start a fresh 60-second CCTV quotation with zero loss of clarity.
          </p>
          <Link
            href="/wizard"
            className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-[#0057D9] hover:bg-[#0044AD] text-white text-sm font-semibold transition-colors"
          >
            Start CCTV Quotation →
          </Link>
        </div>
      </div>
    );
  }

  const lang = encodeURIComponent(handoff.language || "en");

  // Exact-point resume redirect based on saved path & step
  if (handoff.web_path === "review" && handoff.lead_id && handoff.quote_id) {
    redirect(`/quote/${handoff.lead_id}/review/${handoff.quote_id}?lang=${lang}&sync=${handoff.code}`);
  }
  if ((handoff.web_path === "catalog" || handoff.web_path === "review") && handoff.lead_id) {
    redirect(`/quote/${handoff.lead_id}?lang=${lang}&sync=${handoff.code}`);
  }

  const qs = new URLSearchParams();
  qs.set("sync", handoff.code);
  qs.set("step", String(Math.max(1, handoff.web_step || 1)));
  qs.set("lang", handoff.language || "en");
  qs.set("source", "wa_handoff");
  if (handoff.phone_number) qs.set("phone", handoff.phone_number);
  if (handoff.lead_id) qs.set("leadId", handoff.lead_id);
  if (handoff.customer_name) qs.set("name", handoff.customer_name);

  const a = handoff.wizard_answers || {};
  if (a.property_type) qs.set("property", String(a.property_type));
  if (Number(a.camera_count || 0) > 0) qs.set("cameras", String(a.camera_count));
  if (a.lead_pincode || a.pincode) qs.set("pincode", String(a.lead_pincode || a.pincode));

  redirect(`/wizard?${qs.toString()}`);
}
