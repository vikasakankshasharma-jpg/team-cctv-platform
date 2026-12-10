import { redirect } from "next/navigation";
import { CustomerLoginClient } from "@/components/customer/CustomerLoginClient";
import type { Metadata } from "next";
import { getServerLocale } from "@/lib/i18n/server-locale";
import { buildPageMetadata } from "@/lib/i18n/seo-metadata";
import { verifySession } from "@/lib/auth-server";
import { getDashboardPathForRole } from "@/lib/auth-lock-policy";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata("customer_login", await getServerLocale());
}

export default async function CustomerLoginPage() {
  const customerSession = await verifySession("customer");
  const session = customerSession.isAuthenticated ? customerSession : await verifySession();
  if (session.isAuthenticated && session.role) {
    redirect(getDashboardPathForRole(session.role));
  }

  return <CustomerLoginClient />;
}
