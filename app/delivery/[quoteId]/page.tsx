import { adminDb } from "@/lib/firebase-admin";
import { notFound, redirect } from "next/navigation";
import { verifySession } from "@/lib/auth-server";
import DeliveryClient from "./DeliveryClient";

export const dynamic = "force-dynamic";

export default async function DeliveryPage({
  params,
  searchParams,
}: {
  params: Promise<{ quoteId: string }> | { quoteId: string };
  searchParams?: Promise<{ token?: string }>;
}) {
  const resolvedParams = await Promise.resolve(params);
  const resolvedSearch = searchParams ? await searchParams : {};
  const quoteId = resolvedParams.quoteId;

  const quoteDoc = await adminDb.collection("quotes").doc(quoteId).get();
  if (!quoteDoc.exists) return notFound();

  const quoteData = quoteDoc.data() || {};

  // Require either matching delivery_token magic link OR authenticated internal/admin session
  const hasValidToken = Boolean(
    resolvedSearch.token &&
      quoteData.delivery_token &&
      resolvedSearch.token === quoteData.delivery_token
  );
  if (!hasValidToken) {
    const session = await verifySession();
    const role = String(session.role || "").toLowerCase();
    if (!session.isAuthenticated || ["customer", "partner"].includes(role)) {
      redirect("/login");
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B0E14] flex flex-col items-center justify-center p-4">
      <DeliveryClient quoteId={quoteId} quote={JSON.parse(JSON.stringify(quoteData))} />
    </div>
  );
}
