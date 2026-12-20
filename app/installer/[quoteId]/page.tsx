import { adminDb } from "@/lib/firebase-admin";
import { notFound, redirect } from "next/navigation";
import { verifySession } from "@/lib/auth-server";
import { verifyInstallerSession } from "@/lib/auth-installer";
import InstallerClient from "./InstallerClient";

export const dynamic = "force-dynamic";

export default async function InstallerPage({ params }: { params: Promise<{ quoteId: string }> }) {
  const { quoteId } = await params;

  const instSession = await verifyInstallerSession();
  const globalSession = instSession?.isAuthenticated ? null : await verifySession();
  const role = String(globalSession?.role || "").toLowerCase();
  const authorized =
    Boolean(instSession?.isAuthenticated) ||
    Boolean(globalSession?.isAuthenticated && !["customer", "partner"].includes(role));
  if (!authorized) {
    redirect(`/installer/login?redirect=${encodeURIComponent(`/installer/jobs/${quoteId}`)}`);
  }

  const quoteSnap = await adminDb.collection("quotes").doc(quoteId).get();
  if (!quoteSnap.exists) return notFound();

  const quoteData = quoteSnap.data();

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B0E14] pb-20">
      <InstallerClient quoteId={quoteId} quoteData={JSON.parse(JSON.stringify(quoteData))} />
    </div>
  );
}
