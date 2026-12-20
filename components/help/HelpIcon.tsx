"use client";

import {
  Video,
  Wifi,
  Sun,
  PlusCircle,
  ShieldCheck,
  Camera,
  HardDrive,
  IndianRupee,
  FileText,
  Phone,
  MapPin,
  Truck,
  ScanLine,
  KeyRound,
  AlertTriangle,
  Users,
  Tag,
  Settings,
  CheckCircle2,
  Wrench,
  Clock,
  Link2,
  Package,
  Database,
  Percent,
  RefreshCw,
  MessageCircle,
} from "lucide-react";
import type { HelpIconKey } from "@/lib/help/help-types";

export function HelpIcon({
  name,
  className = "w-4 h-4",
}: {
  name?: HelpIconKey;
  className?: string;
}) {
  switch (name) {
    case "video":
      return <Video className={className} />;
    case "wifi":
      return <Wifi className={className} />;
    case "sun":
      return <Sun className={className} />;
    case "plus-circle":
      return <PlusCircle className={className} />;
    case "shield":
      return <ShieldCheck className={className} />;
    case "camera":
      return <Camera className={className} />;
    case "hard-drive":
      return <HardDrive className={className} />;
    case "indian-rupee":
      return <IndianRupee className={className} />;
    case "file-text":
      return <FileText className={className} />;
    case "phone":
      return <Phone className={className} />;
    case "map-pin":
      return <MapPin className={className} />;
    case "truck":
      return <Truck className={className} />;
    case "scan":
      return <ScanLine className={className} />;
    case "key":
      return <KeyRound className={className} />;
    case "alert":
      return <AlertTriangle className={className} />;
    case "users":
      return <Users className={className} />;
    case "tag":
      return <Tag className={className} />;
    case "settings":
      return <Settings className={className} />;
    case "check":
      return <CheckCircle2 className={className} />;
    case "wrench":
      return <Wrench className={className} />;
    case "clock":
      return <Clock className={className} />;
    case "link":
      return <Link2 className={className} />;
    case "package":
      return <Package className={className} />;
    case "database":
      return <Database className={className} />;
    case "percent":
      return <Percent className={className} />;
    case "refresh":
      return <RefreshCw className={className} />;
    case "message":
      return <MessageCircle className={className} />;
    default:
      return <CheckCircle2 className={className} />;
  }
}

export const HELP_TONE_CLASSES: Record<
  "blue" | "emerald" | "amber" | "slate" | "indigo" | "crimson",
  string
> = {
  blue: "bg-[#EFF6FF] text-[#0057D9] dark:bg-blue-950/60 dark:text-blue-300",
  emerald: "bg-[#ECFDF5] text-[#0F7B4D] dark:bg-emerald-950/60 dark:text-emerald-300",
  amber: "bg-[#FFFBEB] text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300",
  slate: "bg-[#F1F3F6] text-slate-700 dark:bg-zinc-800 dark:text-zinc-200",
  indigo: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  crimson: "bg-[#FEF2F2] text-[#B91C1C] dark:bg-red-950/60 dark:text-red-300",
};
