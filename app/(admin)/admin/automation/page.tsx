import { requireAdmin } from "@/lib/auth-server";
import { redirect } from "next/navigation";
import AutomationClient from "./AutomationClient";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Automation & Schedules | Command Centre",
  description: "Control all automated cron jobs, IST schedules, quiet hours, manual triggers, and audit logs.",
};

export const dynamic = "force-dynamic";

export default async function AutomationAdminPage() {
  const session = await requireAdmin();
  const isSuper = String(session.role || "").toLowerCase() === "super_admin";
  if (!isSuper && !session.permissions?.system?.manage_settings) {
    redirect("/admin");
  }

  return <AutomationClient />;
}
