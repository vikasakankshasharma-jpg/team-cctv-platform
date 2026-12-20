import React from "react";
import { requireAdmin } from "@/lib/auth-server";
import { BeatPlannerWorkspace } from "@/components/crm/BeatPlannerWorkspace";
import { TeamHubTabs } from "@/components/admin/team/TeamHubTabs";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Territory Beat Planner & Routes | Admin CRM",
  description: "Plan and optimize daily field routes for Customer Site Surveys and B2B Channel Partner visits.",
};

export const dynamic = "force-dynamic";

export default async function AdminBeatPlansPage() {
  await requireAdmin();

  return (
    <div className="space-y-4">
      <TeamHubTabs />
      <BeatPlannerWorkspace isAdmin={true} />
    </div>
  );
}
