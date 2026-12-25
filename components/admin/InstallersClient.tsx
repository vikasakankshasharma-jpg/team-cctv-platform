"use client";

import { useState, useMemo } from "react";
import type {
  FieldTerritoryConfig,
  FieldWorkingHours,
  Installer,
  InstallerApplication,
  InstallerTeamType,
} from "@/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Search, 
  ShieldAlert, 
  ShieldCheck, 
  Banknote, 
  Loader2, 
  X, 
  CheckCircle2, 
  Plus, 
  Copy, 
  Check, 
  ExternalLink, 
  UserPlus, 
  Users, 
  MapPin, 
  Wrench, 
  AlertTriangle, 
  Building2, 
  Phone, 
  Briefcase,
  FileCheck2,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  CreditCard
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/PageHeader";
import { 
  createInstaller, 
  updateInstaller, 
  toggleInstallerActive, 
  updateInstallerKyc, 
  approveInstallerApplication, 
  rejectInstallerApplication 
} from "@/app/actions/installers";
import { FieldTerritoryEditor } from "@/components/admin/team/FieldTerritoryEditor";
import {
  DEFAULT_WORKING_HOURS,
  DEFAULT_FREE_RADIUS_KM,
  DEFAULT_MAX_RADIUS_KM,
  DEFAULT_TRAVEL_RATE_PER_KM,
  TEAM_TYPE_SHORT_LABEL,
  normalizeInstallerTeamType,
} from "@/lib/geo/field-dispatch";

interface InstallersClientProps {
  initialInstallers?: Installer[];
  initialApplications?: InstallerApplication[];
  data?: Installer[]; // backward compatibility
}

const COMMON_SKILLS = [
  "cctv_installation",
  "ip_cameras",
  "analog_hd",
  "biometrics_access",
  "solar_cctv",
  "amc_maintenance",
  "structured_cabling"
];

export function InstallersClient({ 
  initialInstallers, 
  initialApplications = [], 
  data 
}: InstallersClientProps) {
  const [installers, setInstallers] = useState<Installer[]>(initialInstallers || data || []);
  const [applications, setApplications] = useState<InstallerApplication[]>(initialApplications);
  const [activeTab, setActiveTab] = useState<"network" | "applications">("network");
  
  // Search & Filter State
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "pending_kyc" | "unverified_bank">("all");
  const [teamFilter, setTeamFilter] = useState<"all" | InstallerTeamType>("all");
  const [copiedLink, setCopiedLink] = useState(false);

  // Bank Verification State
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);
  const [selectedInstaller, setSelectedInstaller] = useState<Installer | null>(null);
  const [bankAccount, setBankAccount] = useState("");
  const [bankIfsc, setBankIfsc] = useState("");
  const [nameAtBank, setNameAtBank] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);

  // Manual Payout State
  const [isPayoutModalOpen, setIsPayoutModalOpen] = useState(false);
  const [utrNumber, setUtrNumber] = useState("");
  const [isProcessingPayout, setIsProcessingPayout] = useState(false);

  // Add Installer State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [showBankDetails, setShowBankDetails] = useState(false);
  const [newInstallerForm, setNewInstallerForm] = useState({
    name: "",
    mobile_number: "",
    email: "",
    team_type: "owned" as InstallerTeamType,
    alliance_partner_name: "",
    team_size: 1,
    daily_capacity: null as number | null,
    acceptance_sla_minutes: null as number | null,
    availability_status: "available" as "available" | "busy" | "on_leave",
    working_hours: { ...DEFAULT_WORKING_HOURS } as FieldWorkingHours,
    territory: {
      free_radius_km: DEFAULT_FREE_RADIUS_KM,
      max_radius_km: DEFAULT_MAX_RADIUS_KM,
      operating_radius_km: DEFAULT_MAX_RADIUS_KM,
      travel_rate_per_km: DEFAULT_TRAVEL_RATE_PER_KM,
    } as FieldTerritoryConfig,
    entity_type: "individual" as "individual" | "firm",
    company_name: "",
    years_experience: "",
    city: "",
    alternate_phone: "",
    aadhaar_number: "",
    serviceable_pincodes_raw: "",
    pan_number: "",
    gst_number: "",
    skills: ["cctv_installation", "analog_hd", "ip_cameras"] as string[],
    kyc_status: "pending" as "pending" | "verified",
    bank_account: "",
    bank_ifsc: "",
    bank_verified_name: "",
  });

  // Edit Installer State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingInstaller, setEditingInstaller] = useState<Installer | null>(null);
  const [editTeamType, setEditTeamType] = useState<InstallerTeamType>("freelancer");
  const [editAllianceName, setEditAllianceName] = useState("");
  const [editTeamSize, setEditTeamSize] = useState(1);
  const [editDailyCapacity, setEditDailyCapacity] = useState<number | null>(null);
  const [editAcceptanceSla, setEditAcceptanceSla] = useState<number | null>(null);
  const [editAvailability, setEditAvailability] = useState<"available" | "busy" | "on_leave">("available");
  const [editWorkingHours, setEditWorkingHours] = useState<FieldWorkingHours>({ ...DEFAULT_WORKING_HOURS });
  const [editTerritory, setEditTerritory] = useState<FieldTerritoryConfig>({});
  const [editPincodesRaw, setEditPincodesRaw] = useState("");
  const [editSkills, setEditSkills] = useState<string[]>([]);
  const [isUpdating, setIsUpdating] = useState(false);

  // Applications Processing State
  const [processingAppId, setProcessingAppId] = useState<string | null>(null);

  // Summary Metrics
  const activeCount = useMemo(() => installers.filter(i => i.is_active).length, [installers]);
  const inactiveCount = installers.length - activeCount;
  const pendingKycCount = useMemo(() => installers.filter(i => i.kyc_status === "pending").length, [installers]);
  const unverifiedBankCount = useMemo(() => installers.filter(i => !i.bank_account_verified).length, [installers]);
  const pendingApplicationsCount = useMemo(() => applications.filter(a => a.status === "pending").length, [applications]);
  const totalWalletHold = useMemo(() => installers.reduce((sum, i) => sum + (i.wallet_balance || 0), 0), [installers]);
  const teamCounts = useMemo(() => {
    const counts = { owned: 0, alliance: 0, freelancer: 0 };
    installers.forEach((i) => {
      counts[normalizeInstallerTeamType(i)] += 1;
    });
    return counts;
  }, [installers]);
  const totalPinnedCount = useMemo(
    () => installers.filter((i) => Boolean(i.territory?.base_coordinates?.lat)).length,
    [installers]
  );
  const totalUniquePincodes = useMemo(() => {
    const pins = new Set<string>();
    installers.forEach(i => {
      const list = i.territory?.allowed_pincodes || i.serviceable_pincodes || [];
      list.forEach(p => pins.add(p));
    });
    return pins.size;
  }, [installers]);

  // Filtered Installers
  const filteredInstallers = useMemo(() => {
    return installers.filter(i => {
      const q = search.trim().toLowerCase();
      const matchesSearch = !q || 
        i.name.toLowerCase().includes(q) || 
        i.mobile_number.includes(q) ||
        (i.alliance_partner_name || "").toLowerCase().includes(q) ||
        (i.serviceable_pincodes || []).some(pin => pin.includes(q)) ||
        (i.territory?.allowed_pincodes || []).some(pin => pin.includes(q));

      if (!matchesSearch) return false;
      if (teamFilter !== "all" && normalizeInstallerTeamType(i) !== teamFilter) return false;

      if (statusFilter === "active") return i.is_active;
      if (statusFilter === "inactive") return !i.is_active;
      if (statusFilter === "pending_kyc") return i.kyc_status === "pending";
      if (statusFilter === "unverified_bank") return !i.bank_account_verified;
      return true;
    });
  }, [installers, search, statusFilter, teamFilter]);

  // Copy registration link
  const handleCopyInviteLink = () => {
    const url = typeof window !== "undefined" 
      ? `${window.location.origin}/for-installers` 
      : "https://cctvquotation.com/for-installers";
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    toast.success("Technician application link copied to clipboard!");
    setTimeout(() => setCopiedLink(false), 3000);
  };

  // Open Edit Modal
  const handleOpenEdit = (installer: Installer) => {
    setEditingInstaller(installer);
    const pins = installer.territory?.allowed_pincodes || installer.serviceable_pincodes || [];
    const tt = normalizeInstallerTeamType(installer);
    setEditTeamType(tt);
    setEditAllianceName(installer.alliance_partner_name || installer.company_name || "");
    setEditTeamSize(Math.max(1, Number(installer.team_size || 1)));
    setEditDailyCapacity(
      installer.daily_capacity && Number(installer.daily_capacity) > 0
        ? Math.round(Number(installer.daily_capacity))
        : null
    );
    setEditAcceptanceSla(
      installer.acceptance_sla_minutes && Number(installer.acceptance_sla_minutes) >= 5
        ? Math.round(Number(installer.acceptance_sla_minutes))
        : null
    );
    setEditAvailability(installer.availability_status || "available");
    setEditWorkingHours({ ...DEFAULT_WORKING_HOURS, ...(installer.working_hours || {}) });
    setEditTerritory({
      free_radius_km: DEFAULT_FREE_RADIUS_KM,
      max_radius_km: DEFAULT_MAX_RADIUS_KM,
      operating_radius_km: DEFAULT_MAX_RADIUS_KM,
      travel_rate_per_km: DEFAULT_TRAVEL_RATE_PER_KM,
      ...(installer.territory || {}),
    });
    setEditPincodesRaw(pins.join(", "));
    setEditSkills(installer.skills || ["cctv_installation"]);
    setIsEditModalOpen(true);
  };

  // Save Edit Modal
  const handleSaveEdit = async () => {
    if (!editingInstaller?.id) return;
    setIsUpdating(true);
    try {
      const pins = Array.from(
        new Set(
          editPincodesRaw
            .split(/[\s,]+/)
            .map(p => p.trim())
            .filter(p => /^\d{6}$/.test(p))
        )
      );

      const hasPin = Boolean(editTerritory.base_coordinates?.lat);
      if (pins.length === 0 && !hasPin) {
        toast.error("Pin a base location on the map OR enter at least one valid 6-digit pincode.");
        setIsUpdating(false);
        return;
      }

      const nextTerritory: FieldTerritoryConfig = {
        ...editTerritory,
        allowed_pincodes: pins,
        coverage_type: hasPin && pins.length > 0 ? "hybrid" : hasPin ? "radius" : "pincodes",
      };

      const res = await updateInstaller(editingInstaller.id, {
        team_type: editTeamType,
        alliance_partner_name: editTeamType === "alliance" ? editAllianceName.trim() || null : null,
        team_size: editTeamSize,
        daily_capacity: editDailyCapacity,
        acceptance_sla_minutes: editAcceptanceSla,
        availability_status: editAvailability,
        working_hours: editWorkingHours as any,
        territory: nextTerritory as any,
        serviceable_pincodes: pins,
        skills: editSkills,
      });

      if (!res.success) {
        toast.error(res.error || "Failed to update installer");
        return;
      }

      setInstallers(prev => prev.map(i => {
        if (i.id === editingInstaller.id) {
          return {
            ...i,
            team_type: editTeamType,
            alliance_partner_name: editTeamType === "alliance" ? editAllianceName.trim() || undefined : undefined,
            team_size: editTeamSize,
            daily_capacity: editDailyCapacity,
            acceptance_sla_minutes: editAcceptanceSla ?? undefined,
            availability_status: editAvailability,
            working_hours: editWorkingHours,
            territory: nextTerritory,
            serviceable_pincodes: pins,
            skills: editSkills,
          };
        }
        return i;
      }));

      toast.success("Service team profile updated successfully!");
      setIsEditModalOpen(false);
    } catch (err: any) {
      toast.error(err.message || "Failed to update installer");
    } finally {
      setIsUpdating(false);
    }
  };

  // Toggle active status
  const handleToggleActive = async (installer: Installer) => {
    if (!installer.id) return;
    const newStatus = !installer.is_active;
    try {
      const res = await toggleInstallerActive(installer.id, newStatus);
      if (!res.success) {
        toast.error(res.error || "Failed to update status");
        return;
      }
      setInstallers(prev => prev.map(i => i.id === installer.id ? { ...i, is_active: newStatus } : i));
      toast.success(`${installer.name} marked as ${newStatus ? "Active" : "Inactive"}`);
    } catch (err: any) {
      toast.error("Failed to update status");
    }
  };

  // Update KYC status
  const handleUpdateKyc = async (installer: Installer, status: "pending" | "verified" | "suspended") => {
    if (!installer.id) return;
    try {
      const res = await updateInstallerKyc(installer.id, status);
      if (!res.success) {
        toast.error(res.error || "Failed to update KYC status");
        return;
      }
      setInstallers(prev => prev.map(i => i.id === installer.id ? { ...i, kyc_status: status } : i));
      toast.success(`KYC status updated to: ${status}`);
    } catch (err: any) {
      toast.error("Failed to update KYC status");
    }
  };

  // Create new installer
  const handleCreateInstaller = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInstallerForm.name.trim() || !newInstallerForm.mobile_number.trim()) {
      toast.error("Name and 10-digit mobile number are required.");
      return;
    }

    if (newInstallerForm.entity_type === "firm" && !newInstallerForm.company_name.trim()) {
      toast.error("Please enter Company / Firm Name for registered agencies.");
      return;
    }

    const pins = Array.from(new Set(
      newInstallerForm.serviceable_pincodes_raw
        .split(/[\s,]+/)
        .map(p => p.trim())
        .filter(p => /^\d{6}$/.test(p))
    ));

    const hasPin = Boolean(newInstallerForm.territory.base_coordinates?.lat);
    if (pins.length === 0 && !hasPin) {
      toast.error("Pin a base location on the map OR enter at least one valid 6-digit pincode.");
      return;
    }

    const finalTerritory: FieldTerritoryConfig = {
      ...newInstallerForm.territory,
      allowed_pincodes: pins,
      coverage_type: hasPin && pins.length > 0 ? "hybrid" : hasPin ? "radius" : "pincodes",
    };

    setIsCreating(true);
    try {
      const res = await createInstaller({
        name: newInstallerForm.name.trim(),
        mobile_number: newInstallerForm.mobile_number.trim(),
        email: newInstallerForm.email.trim() || null,
        team_type: newInstallerForm.team_type,
        alliance_partner_name: newInstallerForm.team_type === "alliance" ? newInstallerForm.alliance_partner_name.trim() || null : null,
        team_size: newInstallerForm.team_size,
        daily_capacity: newInstallerForm.daily_capacity,
        acceptance_sla_minutes: newInstallerForm.acceptance_sla_minutes,
        availability_status: newInstallerForm.availability_status,
        working_hours: newInstallerForm.working_hours as any,
        territory: finalTerritory as any,
        entity_type: newInstallerForm.entity_type,
        company_name: newInstallerForm.company_name.trim() || null,
        years_experience: newInstallerForm.years_experience ? Number(newInstallerForm.years_experience) : null,
        city: newInstallerForm.city.trim() || null,
        alternate_phone: newInstallerForm.alternate_phone.trim() || null,
        aadhaar_number: newInstallerForm.aadhaar_number.trim() || null,
        serviceable_pincodes: pins,
        skills: newInstallerForm.skills,
        pan_number: newInstallerForm.pan_number.trim().toUpperCase() || undefined,
        gst_number: newInstallerForm.gst_number.trim().toUpperCase() || null,
        bank_account: newInstallerForm.bank_account.trim() || null,
        bank_ifsc: newInstallerForm.bank_ifsc.trim().toUpperCase() || null,
        bank_verified_name: newInstallerForm.bank_verified_name.trim() || newInstallerForm.name.trim(),
        kyc_status: newInstallerForm.kyc_status,
      });

      if (!res.success) {
        toast.error(res.error || "Failed to add installer");
        return;
      }

      toast.success("Service team member successfully added!");
      const hasBank = Boolean(newInstallerForm.bank_account && newInstallerForm.bank_ifsc);
      const newInst: Installer = {
        id: res.id || Math.random().toString(36).substring(7),
        name: newInstallerForm.name.trim(),
        mobile_number: newInstallerForm.mobile_number.trim(),
        email: newInstallerForm.email.trim() || undefined,
        team_type: newInstallerForm.team_type,
        alliance_partner_name: newInstallerForm.team_type === "alliance" ? newInstallerForm.alliance_partner_name.trim() || undefined : undefined,
        team_size: newInstallerForm.team_size,
        daily_capacity: newInstallerForm.daily_capacity,
        acceptance_sla_minutes: newInstallerForm.acceptance_sla_minutes ?? undefined,
        availability_status: newInstallerForm.availability_status,
        working_hours: newInstallerForm.working_hours,
        territory: finalTerritory,
        entity_type: newInstallerForm.entity_type,
        company_name: newInstallerForm.company_name.trim() || undefined,
        years_experience: newInstallerForm.years_experience ? Number(newInstallerForm.years_experience) : undefined,
        city: newInstallerForm.city.trim() || undefined,
        alternate_phone: newInstallerForm.alternate_phone.trim() || undefined,
        aadhaar_number: newInstallerForm.aadhaar_number.trim() || undefined,
        serviceable_pincodes: pins,
        skills: newInstallerForm.skills,
        kyc_status: newInstallerForm.kyc_status,
        bank_account: newInstallerForm.bank_account.trim() || undefined,
        bank_ifsc: newInstallerForm.bank_ifsc.trim().toUpperCase() || undefined,
        bank_account_verified: hasBank,
        bank_verified_name: hasBank ? (newInstallerForm.bank_verified_name.trim() || newInstallerForm.name.trim()) : undefined,
        is_active: true,
        sla_score: 100,
        avg_rating: 5.0,
        jobs_completed: 0,
        sla_breaches: 0,
        wallet_balance: 0,
      };
      setInstallers(prev => [newInst, ...prev]);
      setIsAddModalOpen(false);
      setShowBankDetails(false);
      setNewInstallerForm({
        name: "",
        mobile_number: "",
        email: "",
        team_type: "owned",
        alliance_partner_name: "",
        team_size: 1,
        daily_capacity: null,
        acceptance_sla_minutes: null,
        availability_status: "available",
        working_hours: { ...DEFAULT_WORKING_HOURS },
        territory: {
          free_radius_km: DEFAULT_FREE_RADIUS_KM,
          max_radius_km: DEFAULT_MAX_RADIUS_KM,
          operating_radius_km: DEFAULT_MAX_RADIUS_KM,
          travel_rate_per_km: DEFAULT_TRAVEL_RATE_PER_KM,
        },
        entity_type: "individual",
        company_name: "",
        years_experience: "",
        city: "",
        alternate_phone: "",
        aadhaar_number: "",
        serviceable_pincodes_raw: "",
        pan_number: "",
        gst_number: "",
        skills: ["cctv_installation", "analog_hd", "ip_cameras"],
        kyc_status: "pending",
        bank_account: "",
        bank_ifsc: "",
        bank_verified_name: "",
      });
    } catch (err: any) {
      toast.error(err.message || "Failed to add installer");
    } finally {
      setIsCreating(false);
    }
  };

  // Inbound Application Approve
  const handleApproveApplication = async (app: InstallerApplication) => {
    if (!app.id) return;
    setProcessingAppId(app.id);
    try {
      const res = await approveInstallerApplication(app.id);
      if (!res.success) {
        toast.error(res.error || "Failed to approve application");
        return;
      }

      toast.success(`Approved ${app.name} into verified network!`);
      // Update applications list
      setApplications(prev => prev.map(a => a.id === app.id ? { ...a, status: "approved" } : a));
      // Add to installers list
      const newInst: Installer = {
        id: res.installerId || app.id,
        name: app.name,
        mobile_number: app.mobile_number,
        serviceable_pincodes: app.primary_pincode ? [app.primary_pincode] : [],
        skills: ["cctv_installation", "wiring", "mounting"],
        entity_type: app.gstin ? "firm" : "individual",
        kyc_status: "pending",
        is_active: true,
        sla_score: 100,
        avg_rating: 5.0,
        jobs_completed: 0,
        sla_breaches: 0,
        wallet_balance: 0,
      };
      setInstallers(prev => [newInst, ...prev]);
    } catch (err: any) {
      toast.error(err.message || "Failed to approve application");
    } finally {
      setProcessingAppId(null);
    }
  };

  // Inbound Application Reject
  const handleRejectApplication = async (app: InstallerApplication) => {
    if (!app.id) return;
    if (!confirm(`Are you sure you want to reject the application from ${app.name}?`)) return;
    setProcessingAppId(app.id);
    try {
      const res = await rejectInstallerApplication(app.id);
      if (!res.success) {
        toast.error(res.error || "Failed to reject application");
        return;
      }
      toast.success(`Application from ${app.name} rejected.`);
      setApplications(prev => prev.map(a => a.id === app.id ? { ...a, status: "rejected" } : a));
    } catch (err: any) {
      toast.error(err.message || "Failed to reject application");
    } finally {
      setProcessingAppId(null);
    }
  };

  // Bank verify handlers
  const handleOpenVerify = (installer: Installer) => {
    setSelectedInstaller(installer);
    setBankAccount(installer.bank_account || "");
    setBankIfsc(installer.bank_ifsc || "");
    setNameAtBank(installer.bank_verified_name || installer.name);
    setIsVerifyModalOpen(true);
  };

  const handleVerifyBank = async () => {
    if (!selectedInstaller || !bankAccount || !bankIfsc || !nameAtBank) {
      toast.error("Please fill all required fields");
      return;
    }

    setIsVerifying(true);
    try {
      const res = await fetch("/api/admin/installers/verify-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          installerId: selectedInstaller.id,
          bank_account: bankAccount,
          ifsc: bankIfsc,
          name_at_bank: nameAtBank
        })
      });

      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      toast.success("Bank details manually verified!");
      setInstallers(prev => prev.map(i => {
        if (i.id === selectedInstaller.id) {
          return {
            ...i,
            bank_account: bankAccount,
            bank_ifsc: bankIfsc,
            bank_account_verified: true,
            bank_verified_name: data.verifiedName
          };
        }
        return i;
      }));
      setIsVerifyModalOpen(false);
    } catch (error: any) {
      toast.error(error.message || "Failed to verify bank account");
    } finally {
      setIsVerifying(false);
    }
  };

  // Manual Payout handlers
  const handleOpenPayout = (installer: Installer) => {
    setSelectedInstaller(installer);
    setUtrNumber("");
    setIsPayoutModalOpen(true);
  };

  const handleManualPayout = async () => {
    if (!selectedInstaller) return;
    if (!utrNumber.trim()) {
      toast.error("Please enter the UTR / Reference number to log this payment.");
      return;
    }

    const amount = selectedInstaller.wallet_balance || 0;
    setIsProcessingPayout(true);
    try {
      const res = await fetch("/api/admin/payouts/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          installerId: selectedInstaller.id,
          amount: amount,
          utr_number: utrNumber
        })
      });

      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      toast.success("Manual Payout logged successfully!");
      setInstallers(prev => prev.map(i => {
        if (i.id === selectedInstaller.id) {
          return { ...i, wallet_balance: 0 };
        }
        return i;
      }));
      setIsPayoutModalOpen(false);
    } catch (error: any) {
      toast.error(error.message || "Failed to log payout");
    } finally {
      setIsProcessingPayout(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header with Integrated Actions */}
      <PageHeader
        icon={ShieldCheck}
        title="Service & Installer Network"
        description="Manage 3-tier field teams (Our Owned, Tied-up / Alliance Dealers, and Freelancers) with pinned base locations, 2-ring travel zones, and daytime working hours."
        badge={`${activeCount} Active`}
        action={
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyInviteLink}
              className="gap-2 text-xs font-semibold border-border hover:bg-muted"
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              {copiedLink ? "Link Copied!" : "Copy Onboarding Link"}
            </Button>
            
            <a 
              href="/for-installers" 
              target="_blank" 
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground font-medium px-2 py-1 rounded-md transition-colors"
            >
              <span>Public Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <Button
              size="sm"
              onClick={() => setIsAddModalOpen(true)}
              className="gap-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20"
            >
              <Plus className="w-4 h-4" />
              Onboard Installer
            </Button>
          </div>
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {/* Total Installers */}
        <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Technicians</span>
            <Users className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-foreground">{installers.length}</div>
          <div className="text-[11px] text-muted-foreground">
            <span className="text-emerald-600 font-semibold">{teamCounts.owned} Own</span> •{" "}
            <span className="text-blue-600 font-semibold">{teamCounts.alliance} Alliance</span> •{" "}
            <span className="text-amber-600 font-semibold">{teamCounts.freelancer} Free</span>
          </div>
        </div>

        {/* Coverage */}
        <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Coverage</span>
            <MapPin className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-foreground">{totalPinnedCount} Pinned</div>
          <div className="text-[11px] text-muted-foreground">+ {totalUniquePincodes} explicit PINs</div>
        </div>

        {/* Pending Verifications */}
        <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Verifications</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-foreground">{pendingKycCount + unverifiedBankCount}</div>
          <div className="text-[11px] text-muted-foreground">
            {pendingKycCount} KYC • {unverifiedBankCount} Bank pending
          </div>
        </div>

        {/* Field Cash / COD */}
        <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Field Cash</span>
            <Banknote className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-foreground">₹{totalWalletHold.toLocaleString()}</div>
          <div className="text-[11px] text-muted-foreground">Total COD cash held</div>
        </div>

        {/* Inbound Applications */}
        <div 
          onClick={() => setActiveTab("applications")}
          className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1 cursor-pointer hover:border-primary/50 transition-colors"
        >
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">Applications</span>
            <FileCheck2 className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="flex items-center gap-2">
            <div className="text-2xl font-bold text-foreground">{pendingApplicationsCount}</div>
            {pendingApplicationsCount > 0 && (
              <Badge variant="secondary" className="bg-amber-500/10 text-amber-500 text-[10px] font-bold">New</Badge>
            )}
          </div>
          <div className="text-[11px] text-indigo-500 font-medium">Click to review leads →</div>
        </div>
      </div>

      {/* Main Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <button
          onClick={() => setActiveTab("network")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm transition-all ${
            activeTab === "network"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground hover:bg-muted"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Verified Fleet ({installers.length})
        </button>
        <button
          onClick={() => setActiveTab("applications")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm transition-all ${
            activeTab === "applications"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground hover:bg-muted"
          }`}
        >
          <UserPlus className="w-4 h-4" />
          Inbound Applications
          {pendingApplicationsCount > 0 && (
            <span className="ml-1 bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
              {pendingApplicationsCount}
            </span>
          )}
        </button>
      </div>

      {/* Tab 1: Verified Network Fleet */}
      {activeTab === "network" && (
        <div className="space-y-4">
          {/* Search & Filters Bar */}
          <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center bg-card p-4 rounded-xl border border-border shadow-sm">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, phone, or pincode..."
                className="pl-9 bg-background border-border"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-muted p-0.5 border border-border text-[11px] font-semibold">
                {([
                  { id: "all", label: `All (${installers.length})` },
                  { id: "owned", label: `Owned (${teamCounts.owned})` },
                  { id: "alliance", label: `Alliance (${teamCounts.alliance})` },
                  { id: "freelancer", label: `Freelance (${teamCounts.freelancer})` },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTeamFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      teamFilter === tab.id
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <SlidersHorizontal className="w-4 h-4 text-muted-foreground" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                aria-label="Filter installers by status"
                className="text-xs bg-background border border-border rounded-lg px-3 py-2 text-foreground font-medium focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="all">All Statuses ({installers.length})</option>
                <option value="active">Active Only ({activeCount})</option>
                <option value="inactive">Inactive Only ({inactiveCount})</option>
                <option value="pending_kyc">Pending KYC ({pendingKycCount})</option>
                <option value="unverified_bank">Unverified Bank ({unverifiedBankCount})</option>
              </select>
            </div>
          </div>

          {/* Table Container */}
          <div className="rounded-xl border border-border overflow-hidden bg-card shadow-sm">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow className="border-border">
                  <TableHead className="font-semibold text-xs">Installer Info</TableHead>
                  <TableHead className="font-semibold text-xs">Coverage</TableHead>
                  <TableHead className="font-semibold text-xs">Performance</TableHead>
                  <TableHead className="font-semibold text-xs">Wallet / Cash</TableHead>
                  <TableHead className="font-semibold text-xs">Status & Bank</TableHead>
                  <TableHead className="font-semibold text-xs text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInstallers.length === 0 ? (
                  <TableRow className="border-border">
                    <TableCell colSpan={6} className="text-center py-16">
                      <div className="max-w-md mx-auto space-y-4">
                        <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                          <Wrench className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                          <h3 className="text-base font-semibold text-foreground">
                            {installers.length === 0 ? "No Verified Installers Yet" : "No Matching Technicians"}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {installers.length === 0
                              ? "You haven't onboarded any technicians yet. Onboard independent contractors or review inbound technician applications to start dispatching jobs."
                              : "No technicians match your current search query or status filter. Try clearing the filters."}
                          </p>
                        </div>
                        <div className="flex flex-wrap justify-center gap-3 pt-2">
                          <Button 
                            size="sm" 
                            onClick={() => setIsAddModalOpen(true)}
                            className="text-xs font-semibold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Onboard First Technician
                          </Button>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={handleCopyInviteLink}
                            className="text-xs font-semibold gap-1.5"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Copy Application Link
                          </Button>
                          {pendingApplicationsCount > 0 && (
                            <Button 
                              variant="secondary" 
                              size="sm" 
                              onClick={() => setActiveTab("applications")}
                              className="text-xs font-semibold gap-1.5"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              Review Applications ({pendingApplicationsCount})
                            </Button>
                          )}
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredInstallers.map((installer) => {
                    const pincodes = installer.territory?.allowed_pincodes || installer.serviceable_pincodes || [];
                    const teamType = normalizeInstallerTeamType(installer);
                    const teamBadgeClass =
                      teamType === "owned"
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        : teamType === "alliance"
                        ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30"
                        : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30";
                    const hasBasePin = Boolean(installer.territory?.base_coordinates?.lat);
                    const freeR = installer.territory?.free_radius_km ?? DEFAULT_FREE_RADIUS_KM;
                    const maxR = installer.territory?.max_radius_km ?? installer.territory?.operating_radius_km ?? DEFAULT_MAX_RADIUS_KM;
                    const whStart = installer.working_hours?.start_time || DEFAULT_WORKING_HOURS.start_time;
                    const whEnd = installer.working_hours?.end_time || DEFAULT_WORKING_HOURS.end_time;
                    return (
                      <TableRow key={installer.id} className="border-border hover:bg-muted/40 transition-colors">
                        {/* Installer Info */}
                        <TableCell>
                          <div className="flex items-start gap-3">
                            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0 uppercase">
                              {installer.name.slice(0, 2)}
                            </div>
                            <div>
                              <div className="font-semibold text-sm text-foreground flex flex-wrap items-center gap-1.5">
                                {installer.name}
                                <Badge variant="outline" className={`text-[10px] py-0 font-bold ${teamBadgeClass}`}>
                                  {TEAM_TYPE_SHORT_LABEL[teamType]}
                                  {teamType === "alliance" && (installer.team_size || 1) > 1 ? ` ×${installer.team_size}` : ""}
                                </Badge>
                              </div>
                              {teamType === "alliance" && installer.alliance_partner_name && (
                                <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                  Partner: {installer.alliance_partner_name}
                                </div>
                              )}
                              <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                                <Phone className="w-3 h-3" />
                                {installer.mobile_number}
                              </div>
                              {installer.email && (
                                <div className="text-[11px] text-muted-foreground">{installer.email}</div>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        {/* Coverage */}
                        <TableCell>
                          <div className="space-y-1">
                            {hasBasePin && (
                              <Badge variant="outline" className="text-[10px] font-mono border-emerald-500/30 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10">
                                📍 {freeR}/{maxR} km ring
                              </Badge>
                            )}
                            <div className="flex flex-wrap gap-1 max-w-[220px]">
                              {pincodes.slice(0, 3).map((pin: string) => (
                                <Badge key={pin} variant="secondary" className="text-[10px] bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20 font-mono">
                                  {pin}
                                </Badge>
                              ))}
                              {pincodes.length > 3 && (
                                <Badge variant="outline" className="text-[10px] text-muted-foreground font-mono">
                                  +{pincodes.length - 3} more
                                </Badge>
                              )}
                              {!hasBasePin && pincodes.length === 0 && (
                                <span className="text-xs text-amber-500 italic">No pin or PINs set</span>
                              )}
                            </div>
                            <div className="text-[10px] text-muted-foreground font-mono">
                              {whStart}–{whEnd} IST{installer.working_hours?.accepts_after_hours ? " · OT opt-in" : ""}
                              {" · "}
                              {installer.daily_capacity ? `Cap ${installer.daily_capacity}` : "Auto cap"}
                              {installer.acceptance_sla_minutes ? ` · SLA ${installer.acceptance_sla_minutes}m` : ""}
                            </div>
                          </div>
                        </TableCell>

                        {/* Performance */}
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <span className="text-xs text-muted-foreground">
                              SLA Score:{" "}
                              <span className={`font-semibold ${(installer.sla_score ?? 0) >= 90 ? "text-emerald-500" : "text-amber-500"}`}>
                                {installer.sla_score ?? 100}/100
                              </span>
                            </span>
                            <span className="text-xs text-muted-foreground">
                              Jobs: <span className="font-medium text-foreground">{installer.jobs_completed ?? 0}</span>
                            </span>
                          </div>
                        </TableCell>

                        {/* Wallet / Cash */}
                        <TableCell>
                          <div className={`font-mono text-sm font-semibold ${(installer.wallet_balance ?? 0) < 0 ? "text-rose-500" : (installer.wallet_balance ?? 0) > 0 ? "text-emerald-500" : "text-muted-foreground"}`}>
                            ₹ {(installer.wallet_balance ?? 0).toLocaleString()}
                          </div>
                          <div className="text-[10px] text-muted-foreground">Cash in hand</div>
                        </TableCell>

                        {/* Status & Bank */}
                        <TableCell>
                          <div className="flex flex-col gap-1.5 items-start">
                            {/* Active Toggle Pill */}
                            <button
                              onClick={() => handleToggleActive(installer)}
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-all ${
                                installer.is_active
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20"
                                  : "bg-zinc-500/10 text-zinc-500 border-zinc-500/30 hover:bg-zinc-500/20"
                              }`}
                            >
                              {installer.is_active ? "● Active on Field" : "○ Inactive"}
                            </button>

                            {/* KYC Status Dropdown / Badge */}
                            <div className="flex items-center gap-1">
                              <select
                                value={installer.kyc_status || "pending"}
                                onChange={(e) => handleUpdateKyc(installer, e.target.value as any)}
                                aria-label={`KYC status for ${installer.name}`}
                                className={`text-[10px] font-semibold rounded px-1.5 py-0.5 border cursor-pointer ${
                                  installer.kyc_status === "verified"
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                    : installer.kyc_status === "suspended"
                                    ? "bg-rose-500/10 text-rose-500 border-rose-500/30"
                                    : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                                }`}
                              >
                                <option value="pending">KYC Pending</option>
                                <option value="verified">KYC Verified</option>
                                <option value="suspended">Suspended</option>
                              </select>
                            </div>

                            {/* Bank Status */}
                            {installer.bank_account_verified ? (
                              <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-600 dark:text-emerald-400 gap-1 py-0">
                                <Banknote className="w-2.5 h-2.5" /> Bank Verified
                              </Badge>
                            ) : (
                              <Badge 
                                variant="outline" 
                                className="text-[10px] border-rose-500/30 text-rose-500 gap-1 py-0 cursor-pointer hover:bg-rose-500/10" 
                                onClick={() => handleOpenVerify(installer)}
                              >
                                Verify Bank
                              </Badge>
                            )}
                          </div>
                        </TableCell>

                        {/* Actions */}
                        <TableCell className="text-right">
                          <div className="flex justify-end items-center gap-2">
                            {installer.bank_account_verified && (installer.wallet_balance ?? 0) > 0 && (
                              <Button 
                                variant="default" 
                                size="sm" 
                                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium" 
                                onClick={() => handleOpenPayout(installer)}
                              >
                                <Banknote className="w-3 h-3 mr-1"/>
                                Pay ₹{installer.wallet_balance}
                              </Button>
                            )}
                            <Button 
                              variant="outline" 
                              size="sm" 
                              className="h-7 text-xs" 
                              onClick={() => handleOpenEdit(installer)}
                            >
                              Edit Profile
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="h-7 text-xs" 
                              onClick={() => handleOpenVerify(installer)}
                            >
                              Bank
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Tab 2: Inbound Applications */}
      {activeTab === "applications" && (
        <div className="space-y-4">
          <div className="bg-card p-4 rounded-xl border border-border shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-foreground">Inbound Technician Applications</h3>
              <p className="text-xs text-muted-foreground">
                Technicians who registered via <span className="font-mono text-primary">/for-installers</span>. Review and approve them to add them to your active fleet.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyInviteLink}
              className="gap-2 text-xs font-semibold"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Recruitment URL
            </Button>
          </div>

          <div className="rounded-xl border border-border overflow-hidden bg-card shadow-sm">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow className="border-border">
                  <TableHead className="font-semibold text-xs">Applicant Name</TableHead>
                  <TableHead className="font-semibold text-xs">Contact & Entity</TableHead>
                  <TableHead className="font-semibold text-xs">Primary Pincode</TableHead>
                  <TableHead className="font-semibold text-xs">Experience & GSTIN</TableHead>
                  <TableHead className="font-semibold text-xs">Date Applied</TableHead>
                  <TableHead className="font-semibold text-xs">Status</TableHead>
                  <TableHead className="font-semibold text-xs text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {applications.length === 0 ? (
                  <TableRow className="border-border">
                    <TableCell colSpan={7} className="text-center py-16">
                      <div className="max-w-md mx-auto space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mx-auto">
                          <FileCheck2 className="w-6 h-6" />
                        </div>
                        <h4 className="text-base font-semibold text-foreground">No Inbound Applications</h4>
                        <p className="text-xs text-muted-foreground">
                          No independent technicians have submitted registration requests yet. Share the recruitment link on WhatsApp groups or distributor counters.
                        </p>
                        <Button 
                          size="sm" 
                          onClick={handleCopyInviteLink}
                          className="text-xs font-semibold gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Copy Registration Link
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  applications.map((app) => (
                    <TableRow key={app.id} className="border-border hover:bg-muted/40">
                      <TableCell>
                        <div className="font-semibold text-sm text-foreground">{app.name}</div>
                        {app.company_name && (
                          <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                            <Building2 className="w-3 h-3" /> {app.company_name}
                          </div>
                        )}
                      </TableCell>

                      <TableCell>
                        <div className="text-xs text-foreground font-mono">{app.mobile_number}</div>
                      </TableCell>

                      <TableCell>
                        <Badge variant="secondary" className="font-mono text-xs bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20">
                          {app.primary_pincode}
                        </Badge>
                      </TableCell>

                      <TableCell>
                        <div className="text-xs text-foreground">{app.years_experience} yrs exp</div>
                        {app.gstin && (
                          <div className="text-[10px] text-muted-foreground font-mono mt-0.5">GST: {app.gstin}</div>
                        )}
                      </TableCell>

                      <TableCell>
                        <div className="text-xs text-muted-foreground">
                          {app.created_at ? new Date(app.created_at as any).toLocaleDateString() : "Recent"}
                        </div>
                      </TableCell>

                      <TableCell>
                        {app.status === "approved" ? (
                          <Badge variant="outline" className="border-emerald-500/30 text-emerald-500 text-[10px]">Approved</Badge>
                        ) : app.status === "rejected" ? (
                          <Badge variant="outline" className="border-rose-500/30 text-rose-500 text-[10px]">Rejected</Badge>
                        ) : (
                          <Badge variant="outline" className="border-amber-500/30 text-amber-500 text-[10px]">Pending Review</Badge>
                        )}
                      </TableCell>

                      <TableCell className="text-right">
                        {app.status === "pending" ? (
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              disabled={processingAppId === app.id}
                              onClick={() => handleApproveApplication(app)}
                              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1"
                            >
                              {processingAppId === app.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Check className="w-3 h-3" />
                              )}
                              Approve
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={processingAppId === app.id}
                              onClick={() => handleRejectApplication(app)}
                              className="h-7 text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-500/10"
                            >
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground italic capitalize">{app.status}</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Modal 1: Onboard New Installer */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-2xl w-full p-6 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-foreground">Onboard Technician</h3>
                  <p className="text-xs text-muted-foreground">Add an independent installer to your verified network</p>
                </div>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateInstaller} className="space-y-4">
              {/* Section 1: Basic & Identity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">Full Name *</label>
                  <Input
                    required
                    placeholder="e.g. Ramesh Sharma"
                    value={newInstallerForm.name}
                    onChange={(e) => setNewInstallerForm(prev => ({ ...prev, name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">Primary Mobile (10 digits) *</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                      +91
                    </span>
                    <Input
                      required
                      maxLength={10}
                      placeholder="9876543210"
                      className="pl-11 font-mono"
                      value={newInstallerForm.mobile_number}
                      onChange={(e) => setNewInstallerForm(prev => ({ ...prev, mobile_number: e.target.value.replace(/\D/g, "") }))}
                    />
                  </div>
                </div>
              </div>

              {/* 3-Tier Service Team Type */}
              <div className="space-y-2.5 p-3 rounded-xl border border-border bg-muted/25">
                <label className="text-xs font-bold text-foreground block">Service Team Type *</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {([
                    { id: "owned", title: "1. Our Owned Team", sub: "In-house staff · Priority #1", active: "border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200" },
                    { id: "alliance", title: "2. Tied-up / Alliance", sub: "Dealer w/ crew · Priority #2", active: "border-blue-500 bg-blue-500/10 text-blue-800 dark:text-blue-200" },
                    { id: "freelancer", title: "3. Freelancer", sub: "Independent tech · Overflow", active: "border-amber-500 bg-amber-500/10 text-amber-800 dark:text-amber-200" },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setNewInstallerForm((prev) => ({
                          ...prev,
                          team_type: opt.id,
                          entity_type: opt.id === "alliance" ? "firm" : prev.entity_type,
                        }))
                      }
                      className={`text-left p-2.5 rounded-lg border transition-all cursor-pointer ${
                        newInstallerForm.team_type === opt.id
                          ? `${opt.active} ring-1 ring-current`
                          : "bg-background border-border hover:border-primary/40"
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.title}</div>
                      <div className="text-[10px] opacity-80 mt-0.5">{opt.sub}</div>
                    </button>
                  ))}
                </div>

                {newInstallerForm.team_type === "alliance" && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-semibold text-foreground mb-1 block">
                        Alliance Dealer / Partner Firm Name
                      </label>
                      <Input
                        placeholder="e.g. Shree Balaji CCTV Dealers"
                        value={newInstallerForm.alliance_partner_name}
                        onChange={(e) => setNewInstallerForm((prev) => ({ ...prev, alliance_partner_name: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-foreground mb-1 block">
                        Installer Crew Size
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={50}
                        value={newInstallerForm.team_size}
                        onChange={(e) => {
                          const sz = Math.max(1, Number(e.target.value) || 1);
                          setNewInstallerForm((prev) => ({ ...prev, team_size: sz }));
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Entity Type (Tax TDS) & Conditional Firm Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">Tax Entity (Sec 194C TDS)</label>
                  <select
                    value={newInstallerForm.entity_type}
                    onChange={(e) => setNewInstallerForm(prev => ({ ...prev, entity_type: e.target.value as any }))}
                    className="w-full text-xs bg-background border border-border rounded-lg px-3 py-2 text-foreground font-medium focus:outline-none focus:ring-1 focus:ring-primary h-9"
                  >
                    <option value="individual">Individual (1% TDS w/ PAN)</option>
                    <option value="firm">Registered Firm / Agency (2% TDS)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">Alternate Phone (Optional)</label>
                  <Input
                    maxLength={10}
                    placeholder="e.g. 9829012345"
                    value={newInstallerForm.alternate_phone}
                    onChange={(e) => setNewInstallerForm(prev => ({ ...prev, alternate_phone: e.target.value.replace(/\D/g, "") }))}
                  />
                </div>
              </div>

              {/* Conditional Firm Name */}
              {newInstallerForm.entity_type === "firm" && (
                <div className="p-3 rounded-lg border border-primary/20 bg-primary/5 space-y-1 animate-in fade-in duration-200">
                  <label className="text-xs font-semibold text-foreground mb-1 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-primary" />
                    Company / Firm Name *
                  </label>
                  <Input
                    required
                    placeholder="e.g. Apex Security Solutions Pvt Ltd"
                    value={newInstallerForm.company_name}
                    onChange={(e) => setNewInstallerForm(prev => ({ ...prev, company_name: e.target.value }))}
                  />
                </div>
              )}

              {/* Email & Experience & City */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="text-xs font-semibold text-foreground mb-1 block">Base City (Optional)</label>
                  <Input
                    placeholder="e.g. Jaipur"
                    value={newInstallerForm.city}
                    onChange={(e) => setNewInstallerForm(prev => ({ ...prev, city: e.target.value }))}
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="text-xs font-semibold text-foreground mb-1 block">Experience (Years)</label>
                  <Input
                    type="number"
                    min={0}
                    max={50}
                    placeholder="e.g. 4"
                    value={newInstallerForm.years_experience}
                    onChange={(e) => setNewInstallerForm(prev => ({ ...prev, years_experience: e.target.value }))}
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="text-xs font-semibold text-foreground mb-1 block">Email (Optional)</label>
                  <Input
                    type="email"
                    placeholder="ramesh@gmail.com"
                    value={newInstallerForm.email}
                    onChange={(e) => setNewInstallerForm(prev => ({ ...prev, email: e.target.value }))}
                  />
                </div>
              </div>

              {/* Unified Base Pin + 2-Ring Radius + Daytime Hours + Optional PINs */}
              <FieldTerritoryEditor
                mode="installer"
                pinColor={
                  newInstallerForm.team_type === "owned"
                    ? "#0F7B4D"
                    : newInstallerForm.team_type === "alliance"
                    ? "#0057D9"
                    : "#B45309"
                }
                territory={newInstallerForm.territory}
                onTerritoryChange={(t) => setNewInstallerForm((prev) => ({ ...prev, territory: t }))}
                workingHours={newInstallerForm.working_hours}
                onWorkingHoursChange={(wh) => setNewInstallerForm((prev) => ({ ...prev, working_hours: wh }))}
                dailyCapacity={newInstallerForm.daily_capacity}
                onDailyCapacityChange={(c) => setNewInstallerForm((prev) => ({ ...prev, daily_capacity: c }))}
                acceptanceSlaMinutes={newInstallerForm.acceptance_sla_minutes}
                onAcceptanceSlaMinutesChange={(m) => setNewInstallerForm((prev) => ({ ...prev, acceptance_sla_minutes: m }))}
                availabilityStatus={newInstallerForm.availability_status}
                onAvailabilityStatusChange={(st) => setNewInstallerForm((prev) => ({ ...prev, availability_status: st }))}
                selectedPincodes={
                  Array.from(
                    new Set(
                      newInstallerForm.serviceable_pincodes_raw
                        .split(/[\s,]+/)
                        .map((p) => p.trim())
                        .filter((p) => /^\d{6}$/.test(p))
                    )
                  )
                }
                onSelectedPincodesChange={(pincodes) =>
                  setNewInstallerForm((prev) => ({ ...prev, serviceable_pincodes_raw: pincodes.join(", ") }))
                }
              />

              {/* KYC & Identity Numbers */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">PAN Number</label>
                  <Input
                    placeholder="ABCDE1234F"
                    maxLength={10}
                    className="font-mono uppercase"
                    value={newInstallerForm.pan_number}
                    onChange={(e) => setNewInstallerForm(prev => ({ ...prev, pan_number: e.target.value.toUpperCase() }))}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">GSTIN (Optional)</label>
                  <Input
                    placeholder="08ABCDE1234F1Z5"
                    maxLength={15}
                    className="font-mono uppercase"
                    value={newInstallerForm.gst_number}
                    onChange={(e) => setNewInstallerForm(prev => ({ ...prev, gst_number: e.target.value.toUpperCase() }))}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">Aadhaar (Optional)</label>
                  <Input
                    placeholder="12-digit Aadhaar"
                    maxLength={12}
                    className="font-mono"
                    value={newInstallerForm.aadhaar_number}
                    onChange={(e) => setNewInstallerForm(prev => ({ ...prev, aadhaar_number: e.target.value.replace(/\D/g, "") }))}
                  />
                </div>
              </div>

              {/* Initial KYC Status */}
              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">Initial KYC Status</label>
                <select
                  value={newInstallerForm.kyc_status}
                  onChange={(e) => setNewInstallerForm(prev => ({ ...prev, kyc_status: e.target.value as any }))}
                  className="w-full text-xs bg-background border border-border rounded-lg px-3 py-2 text-foreground font-medium focus:outline-none focus:ring-1 focus:ring-primary h-9"
                >
                  <option value="pending">Pending KYC Review (Standard)</option>
                  <option value="verified">Verified Immediately (Admin Vouched)</option>
                </select>
              </div>

              {/* High-Contrast Skills Chips */}
              <div>
                <label className="text-xs font-semibold text-foreground mb-1.5 block">Skills & Capabilities</label>
                <div className="flex flex-wrap gap-1.5">
                  {COMMON_SKILLS.map((skill) => {
                    const isSelected = newInstallerForm.skills.includes(skill);
                    return (
                      <button
                        type="button"
                        key={skill}
                        onClick={() => {
                          setNewInstallerForm(prev => ({
                            ...prev,
                            skills: isSelected
                              ? prev.skills.filter(s => s !== skill)
                              : [...prev.skills, skill]
                          }));
                        }}
                        className={`text-xs font-medium px-3 py-1 rounded-lg border transition-all ${
                          isSelected
                            ? "bg-blue-600 text-white border-blue-600 shadow-sm font-semibold"
                            : "bg-background text-foreground border-border hover:border-primary/50 hover:bg-muted/50"
                        }`}
                      >
                        {skill.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase())}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Collapsible Direct Bank Payout Setup */}
              <div className="border border-border rounded-xl p-3 bg-muted/20 space-y-3">
                <button
                  type="button"
                  onClick={() => setShowBankDetails(!showBankDetails)}
                  className="flex items-center justify-between w-full text-xs font-semibold text-foreground hover:text-primary transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Banknote className="w-4 h-4 text-emerald-500" />
                    Direct Bank Details for Payouts (Optional)
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-primary">
                    {showBankDetails ? "Hide" : "+ Add Bank Account"}
                    {showBankDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </span>
                </button>

                {showBankDetails && (
                  <div className="space-y-3 pt-2 border-t border-border animate-in fade-in duration-200">
                    <p className="text-[11px] text-muted-foreground">
                      Entering valid bank details now will automatically mark this technician as <b>Bank Verified</b> for payouts.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium text-foreground mb-1 block">Account Holder Name</label>
                        <Input
                          placeholder="e.g. Ramesh Sharma"
                          value={newInstallerForm.bank_verified_name}
                          onChange={(e) => setNewInstallerForm(prev => ({ ...prev, bank_verified_name: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-foreground mb-1 block">Account Number</label>
                        <Input
                          placeholder="e.g. 026291800001191"
                          className="font-mono"
                          value={newInstallerForm.bank_account}
                          onChange={(e) => setNewInstallerForm(prev => ({ ...prev, bank_account: e.target.value }))}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-foreground mb-1 block">IFSC Code</label>
                      <Input
                        placeholder="e.g. SBIN0001234"
                        className="font-mono uppercase"
                        maxLength={11}
                        value={newInstallerForm.bank_ifsc}
                        onChange={(e) => setNewInstallerForm(prev => ({ ...prev, bank_ifsc: e.target.value.toUpperCase() }))}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Form Footer */}
              <div className="flex justify-end gap-3 pt-3 border-t border-border">
                <Button type="button" variant="ghost" onClick={() => setIsAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={isCreating} 
                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 font-semibold shadow-sm"
                >
                  {isCreating && <Loader2 className="w-4 h-4 animate-spin" />}
                  Confirm Onboard
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Edit Profile & Territory */}
      {isEditModalOpen && editingInstaller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-2xl w-full p-6 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-border">
              <h3 className="text-base font-semibold text-foreground">
                Edit {editingInstaller.name}
              </h3>
              <button onClick={() => setIsEditModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* 3-Tier Team Type */}
              <div className="space-y-2 p-3 rounded-xl border border-border bg-muted/25">
                <label className="text-xs font-bold text-foreground block">Service Team Type</label>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: "owned", label: "Our Owned" },
                    { id: "alliance", label: "Alliance / Dealer" },
                    { id: "freelancer", label: "Freelancer" },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEditTeamType(opt.id)}
                      className={`py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        editTeamType === opt.id
                          ? opt.id === "owned"
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : opt.id === "alliance"
                            ? "bg-[#0057D9] text-white border-[#0057D9]"
                            : "bg-amber-600 text-white border-amber-600"
                          : "bg-background border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {(editTeamType === "alliance" || editTeamType === "owned") && (
                  <div className="grid grid-cols-3 gap-2 pt-1 items-end">
                    {editTeamType === "alliance" ? (
                      <div className="col-span-2">
                        <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-1">
                          Alliance / Dealer Firm Name
                        </label>
                        <Input
                          className="h-8 text-xs bg-background"
                          placeholder="Dealer / Alliance Firm Name"
                          value={editAllianceName}
                          onChange={(e) => setEditAllianceName(e.target.value)}
                        />
                      </div>
                    ) : (
                      <div className="col-span-2 text-[11px] text-muted-foreground pb-1.5">
                        In-house owned installation team (highest dispatch priority).
                      </div>
                    )}
                    <div>
                      <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-1">
                        Crew Size
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={50}
                        className="h-8 text-xs font-mono bg-background"
                        placeholder="1"
                        value={editTeamSize}
                        onChange={(e) => setEditTeamSize(Math.max(1, Number(e.target.value) || 1))}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Unified Base Pin + 2-Ring Radius + Daytime Hours + Optional PINs */}
              <FieldTerritoryEditor
                mode="installer"
                teamSize={editTeamSize}
                pinColor={editTeamType === "owned" ? "#0F7B4D" : editTeamType === "alliance" ? "#0057D9" : "#B45309"}
                territory={editTerritory}
                onTerritoryChange={setEditTerritory}
                workingHours={editWorkingHours}
                onWorkingHoursChange={setEditWorkingHours}
                dailyCapacity={editDailyCapacity}
                onDailyCapacityChange={setEditDailyCapacity}
                acceptanceSlaMinutes={editAcceptanceSla}
                onAcceptanceSlaMinutesChange={setEditAcceptanceSla}
                availabilityStatus={editAvailability}
                onAvailabilityStatusChange={setEditAvailability}
                selectedPincodes={
                  Array.from(
                    new Set(
                      editPincodesRaw
                        .split(/[\s,]+/)
                        .map((p) => p.trim())
                        .filter((p) => /^\d{6}$/.test(p))
                    )
                  )
                }
                onSelectedPincodesChange={(pincodes) => setEditPincodesRaw(pincodes.join(", "))}
              />

              <div>
                <label className="text-xs font-medium text-foreground mb-1.5 block">Skills</label>
                <div className="flex flex-wrap gap-1.5">
                  {COMMON_SKILLS.map((skill) => {
                    const isSelected = editSkills.includes(skill);
                    return (
                      <button
                        type="button"
                        key={skill}
                        onClick={() => {
                          setEditSkills(prev =>
                            isSelected ? prev.filter(s => s !== skill) : [...prev, skill]
                          );
                        }}
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-md border transition-all ${
                          isSelected
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-muted text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        {skill.replace("_", " ")}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border">
                <Button variant="ghost" onClick={() => setIsEditModalOpen(false)} disabled={isUpdating}>
                  Cancel
                </Button>
                <Button onClick={handleSaveEdit} disabled={isUpdating} className="gap-2">
                  {isUpdating && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Changes
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Manual Verify Bank Details */}
      {isVerifyModalOpen && selectedInstaller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-border">
              <h3 className="text-base font-semibold flex items-center gap-2 text-foreground">
                <ShieldCheck className="w-5 h-5 text-primary" />
                Manual Bank Verification
              </h3>
              <button onClick={() => setIsVerifyModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <p className="text-xs text-muted-foreground mb-4">
              Enter <b>{selectedInstaller.name}</b>'s bank details. Ensure you have verified these details offline (e.g. passbook or cancelled cheque).
            </p>

            <div className="space-y-3 mb-6">
              <div>
                <label className="text-xs font-medium text-foreground mb-1 block">Account Holder Name</label>
                <Input 
                  value={nameAtBank}
                  onChange={(e) => setNameAtBank(e.target.value)}
                  placeholder="e.g. Ramesh Kumar"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground mb-1 block">Account Number</label>
                <Input 
                  value={bankAccount}
                  onChange={(e) => setBankAccount(e.target.value)}
                  placeholder="e.g. 026291800001191"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground mb-1 block">IFSC Code</label>
                <Input 
                  value={bankIfsc}
                  onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                  placeholder="e.g. SBIN0001234"
                />
              </div>
            </div>

            <div className="flex gap-3 justify-end">
              <Button variant="ghost" onClick={() => setIsVerifyModalOpen(false)} disabled={isVerifying}>
                Cancel
              </Button>
              <Button onClick={handleVerifyBank} disabled={isVerifying} className="gap-2 bg-primary">
                {isVerifying && <Loader2 className="w-4 h-4 animate-spin" />}
                Approve Bank Details
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 4: Manual Payout */}
      {isPayoutModalOpen && selectedInstaller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-border">
              <h3 className="text-base font-semibold flex items-center gap-2 text-foreground">
                <Banknote className="w-5 h-5 text-emerald-500" />
                Log Manual Payout
              </h3>
              <button onClick={() => setIsPayoutModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="bg-emerald-500/10 border border-emerald-500/20 p-3.5 rounded-lg mb-4">
              <p className="text-xs font-semibold mb-2 text-emerald-600 dark:text-emerald-400">
                Transfer ₹{selectedInstaller.wallet_balance?.toLocaleString()} to:
              </p>
              <div className="text-xs font-mono space-y-1 text-foreground">
                <div>Name: {selectedInstaller.bank_verified_name || selectedInstaller.name}</div>
                <div>A/C: {selectedInstaller.bank_account}</div>
                <div>IFSC: {selectedInstaller.bank_ifsc}</div>
              </div>
            </div>

            <p className="text-xs text-muted-foreground mb-4">
              Transfer funds via NEFT/IMPS/UPI from your banking app, then enter the UTR / Reference number below to clear their balance.
            </p>

            <div className="space-y-4 mb-6">
              <div>
                <label className="text-xs font-medium text-foreground mb-1 block">UTR / Reference Number</label>
                <Input 
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  placeholder="e.g. UTR1234567890"
                />
              </div>
            </div>

            <div className="flex gap-3 justify-end">
              <Button variant="ghost" onClick={() => setIsPayoutModalOpen(false)} disabled={isProcessingPayout}>
                Cancel
              </Button>
              <Button onClick={handleManualPayout} disabled={isProcessingPayout} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
                {isProcessingPayout ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                Confirm Payment Logged
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
