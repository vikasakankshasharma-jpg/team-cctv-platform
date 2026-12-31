"use client";

import { useSearchParams } from "next/navigation";
import { Truck, Calendar, CalendarCheck2 } from "lucide-react";
import type { Job, Hub, Installer } from "@/types";
import { HubTabs } from "@/components/admin/navigation/HubTabs";
import { DispatchClient } from "@/components/admin/DispatchClient";
import { BookingsClient } from "@/components/admin/BookingsClient";
import { SurveyManagerClient } from "@/components/admin/SurveyManagerClient";

interface DispatchHubClientProps {
  jobs: Job[];
  hubs: Hub[];
  installers: Installer[];
  bookings: any[];
  surveys: any[];
  surveyInstallers: { id: string; name: string; phone: string; team_label?: string }[];
  defaultTab?: string;
}

export function DispatchHubClient({
  jobs,
  hubs,
  installers,
  bookings,
  surveys,
  surveyInstallers,
  defaultTab = "jobs",
}: DispatchHubClientProps) {
  const searchParams = useSearchParams();
  const activeTab = searchParams?.get("tab") || defaultTab;

  return (
    <div>
      <HubTabs
        activeTab={activeTab}
        tabs={[
          { id: "jobs", label: "Live Jobs & Map", icon: Truck, badge: jobs.length },
          { id: "bookings", label: "Site Visit Bookings", icon: Calendar, badge: bookings.length },
          { id: "surveys", label: "Survey Assignment", icon: CalendarCheck2, badge: surveys.length },
        ]}
      />

      {activeTab === "bookings" ? (
        <BookingsClient initialBookings={bookings} />
      ) : activeTab === "surveys" ? (
        <SurveyManagerClient
          initialSurveys={surveys}
          availableInstallers={surveyInstallers}
        />
      ) : (
        <DispatchClient
          jobs={jobs}
          hubs={hubs}
          installers={installers}
          bookings={bookings}
          surveys={surveys}
        />
      )}
    </div>
  );
}
