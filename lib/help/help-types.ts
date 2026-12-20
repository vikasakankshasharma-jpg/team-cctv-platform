export type HelpRole =
  | "customer"
  | "promoter"
  | "salesperson"
  | "installer"
  | "logistics"
  | "accountant"
  | "operations"
  | "staff";

export type HelpIconKey =
  | "video"
  | "wifi"
  | "sun"
  | "plus-circle"
  | "shield"
  | "camera"
  | "hard-drive"
  | "indian-rupee"
  | "file-text"
  | "phone"
  | "map-pin"
  | "truck"
  | "scan"
  | "key"
  | "alert"
  | "users"
  | "tag"
  | "settings"
  | "check"
  | "wrench"
  | "clock"
  | "link"
  | "package"
  | "database"
  | "percent"
  | "refresh"
  | "message";

export type SlideVisualItem = {
  icon: HelpIconKey;
  titleKey?: string;
  title: string;
  hintKey?: string;
  hint: string;
  tone?: "blue" | "emerald" | "amber" | "slate" | "indigo" | "crimson";
};

export type QuickGuideSlide = {
  id: string;
  badgeKey?: string;
  badge?: string;
  titleKey?: string;
  title: string;
  subtitleKey?: string;
  subtitle?: string;
  layout: "grid-2x2" | "steps" | "checklist";
  items: SlideVisualItem[];
  tipKey?: string;
  tip?: string;
};

export type ButtonHelpItem = {
  id: string;
  labelKey?: string;
  label: string;
  icon?: HelpIconKey;
  whatItDoesKey?: string;
  whatItDoes: string;
  nextStepKey?: string;
  nextStep: string;
  warningKey?: string;
  warning?: string;
  /** Optional CSS selector to gently pulse when user clicks "Show me ->" */
  tourTarget?: string;
};

export type DemoVideoSpec = {
  labelKey?: string;
  label: string;
  durationSec: number;
  /** Optional local or remote MP4/WebM or YouTube embed URL; loaded strictly on tap (0 initial bytes). */
  url?: string;
  posterUrl?: string;
  comingSoonNote?: string;
};

export type PageHelpGuide = {
  pageId: string;
  routePatterns: string[];
  roles: HelpRole[];
  titleKey?: string;
  title: string;
  subtitleKey?: string;
  subtitle?: string;
  demoVideo?: DemoVideoSpec;
  slides: QuickGuideSlide[];
  actions: ButtonHelpItem[];
};
