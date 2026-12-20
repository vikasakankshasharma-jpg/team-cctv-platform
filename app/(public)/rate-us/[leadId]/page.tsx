import { RateUsClient } from "@/components/public/RateUsClient";
import { adminDb } from "@/lib/firebase-admin";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { getServerLocale } from "@/lib/i18n/server-locale";
import { buildPageMetadata } from "@/lib/i18n/seo-metadata";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata("rate_us", await getServerLocale());
}

export default async function RateUsPage({ params }: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await params;
  const leadDoc = await adminDb.collection("leads").doc(leadId).get();
  if (!leadDoc.exists) {
    return notFound();
  }

  const lead = leadDoc.data()!;

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center">
        <h2 className="text-2xl font-bold text-slate-900 mb-2"><TranslatedText tKey="rate_how_did_we" defaultText="How did we do?" /></h2>
        <p className="text-slate-600 mb-6 text-sm">
          <TranslatedText tKey="rate_hi" defaultText="Hi" /> {lead.name}<TranslatedText tKey="rate_greeting_post" defaultText=", thank you for choosing TEAM CCTV. Please rate your installation experience." />
        </p>
        <RateUsClient leadId={leadId} customerName={lead.name} />
      </div>
    </div>
  );
}
