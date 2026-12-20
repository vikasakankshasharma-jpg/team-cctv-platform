"use client";

import { useState } from "react";
import { MapPin } from "lucide-react";
import { TranslatedText } from "@/components/shared/TranslatedText";
import { TrackBookingModal } from "@/components/customer/TrackBookingModal";

export function TrackBookingButton() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Track Booking"
        className="flex items-center justify-center gap-1.5 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-600 hover:text-blue-600 hover:bg-blue-50 dark:text-zinc-300 dark:hover:text-blue-400 dark:hover:bg-blue-950/50 transition-all shrink-0"
      >
        <MapPin className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
        <span className="hidden sm:inline font-bold whitespace-nowrap">
          <TranslatedText tKey="track_booking" defaultText="Track" />
        </span>
      </button>

      <TrackBookingModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
