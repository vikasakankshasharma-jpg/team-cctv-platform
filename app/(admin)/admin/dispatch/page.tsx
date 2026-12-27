import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth-server";
import { DispatchSnapshotShell } from "@/components/admin/dispatch/DispatchSnapshotShell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Site Visits & Dispatch | Admin Console",
};

export const dynamic = "force-dynamic";

export default async function DispatchPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const session = await requireAdmin();
  const sp = searchParams ? await searchParams : {};
  const scopeKey = `${session.role || "admin"}:${session.uid || session.user?.uid || "staff"}`;

  return (
    <Suspense fallback={<div className="h-64 rounded-xl bg-[var(--surface2)]/40 animate-pulse" />}>
      <DispatchSnapshotShell scopeKey={scopeKey} defaultTab={sp.tab || "jobs"} />
    </Suspense>
  );
}
