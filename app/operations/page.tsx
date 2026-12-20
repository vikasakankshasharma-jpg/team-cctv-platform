import { redirect } from "next/navigation";
import { verifySession } from "@/lib/auth-server";

export const dynamic = "force-dynamic";

export default async function OperationsRedirectPage() {
  const session = await verifySession();
  if (!session.isAuthenticated) redirect("/login");
  const role = String(session.role || "").toLowerCase();
  if (role === "installer") redirect("/installer/jobs");
  redirect("/admin/dispatch");
}
