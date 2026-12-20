import type { ChangeEvent, Dispatch, SetStateAction } from "react";
import type { AppSettings } from "@/types";

export interface SettingsTabProps {
  formData: AppSettings;
  setFormData: Dispatch<SetStateAction<AppSettings>>;
  handleChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
  handleSlaChange: (e: ChangeEvent<HTMLInputElement>) => void;
  handleSitePrepChange: (e: ChangeEvent<HTMLInputElement>) => void;
  toggleDayOff: (dayIndex: number) => void;
  days: string[];
  apiKeysText: string;
  setApiKeysText: Dispatch<SetStateAction<string>>;
  affordablePincodesText: string;
  setAffordablePincodesText: Dispatch<SetStateAction<string>>;
  brandTabsText: string;
  setBrandTabsText: Dispatch<SetStateAction<string>>;
}
