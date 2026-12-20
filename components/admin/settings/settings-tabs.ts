import {
  Building2,
  BadgePercent,
  Package,
  Clock,
  Receipt,
  MessageSquare,
  Settings2,
  ShieldCheck,
} from "lucide-react";

export const SETTINGS_TABS = [
  { id: "company", label: "Company & Invoicing", icon: Building2, desc: "Branding, Address, GSTIN, Bank Settlement" },
  { id: "pricing", label: "Pricing & Margins", icon: BadgePercent, desc: "GST, Wire, Labor Rates, Component Markups %" },
  { id: "catalog", label: "Catalog & Brands", icon: Package, desc: "Brand Tabs Order, Tiers & Wireless Wi-Fi" },
  { id: "sla", label: "Operations & SLA", icon: Clock, desc: "Operating Hours, Days Off, Emergency Killswitch" },
  { id: "pdf", label: "Quotation & PDF", icon: Receipt, desc: "High-Fidelity PDF Alignment & Validity Rules" },
  { id: "communications", label: "Templates", icon: MessageSquare, desc: "WhatsApp Quotation Message & Alerts" },
  { id: "system", label: "System & AI Keys", icon: Settings2, desc: "Cache TTL, Primary OTP, Gemini AI Keys" },
  { id: "security", label: "Sessions & Security", icon: ShieldCheck, desc: "Active Device Sessions, Inactivity Lock & PWA Setup" },
];
