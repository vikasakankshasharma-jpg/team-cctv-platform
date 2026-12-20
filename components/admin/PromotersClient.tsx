"use client";

import { useState } from "react";
import { BadgeDollarSign, Plus, UserX, Settings2, Phone, QrCode, Copy, Download, ExternalLink, Check } from "lucide-react";
import type { Promoter } from "@/types";
import { PromoterModal } from "./PromoterModal";
import { PreprintedBatchModal } from "./PreprintedBatchModal";
import { PageHeader } from "./PageHeader";
import { createPromoter, updatePromoter, banPromoter } from "@/app/actions/promoters";
import { toast } from "sonner";
import { calculateInactivityAging } from "@/lib/inactivity-tracker";
import { QRCodeSVG } from "qrcode.react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface PromotersClientProps {
  initialPromoters: Promoter[];
  availableLayouts?: { id: string; name: string }[];
}

export function PromotersClient({ initialPromoters, availableLayouts = [] }: PromotersClientProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPromoter, setEditingPromoter] = useState<Promoter | null>(null);
  const [batchModalOpen, setBatchModalOpen] = useState(false);

  // QR Modal State
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [selectedPromoter, setSelectedPromoter] = useState<Promoter | null>(null);
  const [copied, setCopied] = useState(false);

  const WA_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "919982549315";

  const handleCreateNew = () => {
    setEditingPromoter(null);
    setIsModalOpen(true);
  };

  const handleEdit = (promoter: Promoter) => {
    setEditingPromoter(promoter);
    setIsModalOpen(true);
  };

  const handleOpenQR = (promoter: Promoter) => {
    setSelectedPromoter(promoter);
    setCopied(false);
    setQrModalOpen(true);
  };

  const handleBan = async (id: string, name: string) => {
    if (!window.confirm(`Disable ${name}? They will no longer receive new leads.`)) return;
    try {
      await banPromoter(id);
      toast.success(`${name} has been disabled`);
    } catch (error) {
      console.error("Failed to disable promoter:", error);
      toast.error("Failed to disable promoter");
    }
  };

  const handleSave = async (data: any) => {
    if (editingPromoter?.id) {
      await updatePromoter(editingPromoter.id, data);
    } else {
      await createPromoter(data);
    }
    setIsModalOpen(false);
  };

  const activeCount = initialPromoters.filter(p => p.is_active).length;

  const getWaLink = (promoter: Promoter) => {
    const code = encodeURIComponent(promoter.referral_code.toUpperCase().trim());
    if (typeof window !== "undefined") {
      return `${window.location.origin}/wa/${code}`;
    }
    return `https://cctvquotation.com/wa/${code}`;
  };

  const copyLink = (link: string) => {
    navigator.clipboard.writeText(link);
    setCopied(true);
    toast.success("WhatsApp Referral Link copied!");
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadQRCard = () => {
    if (!selectedPromoter) return;
    const svg = document.getElementById("promoter-qr-svg");
    if (!svg) return;

    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();

    // High res canvas
    canvas.width = 600;
    canvas.height = 800;

    img.onload = () => {
      if (!ctx) return;
      // Background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 600, 800);

      // Top Header
      ctx.fillStyle = "#1e3a8a"; // Blue 900
      ctx.fillRect(0, 0, 600, 140);

      // Header Text
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 28px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("TEAM CCTV QUOTATION", 300, 60);

      ctx.fillStyle = "#93c5fd";
      ctx.font = "16px sans-serif";
      ctx.fillText("Instant Automated Quotation on WhatsApp", 300, 95);

      // Partner Info Box
      ctx.fillStyle = "#f8fafc";
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.roundRect(40, 160, 520, 90, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(selectedPromoter.name.toUpperCase(), 300, 195);

      ctx.fillStyle = "#d97706";
      ctx.font = "bold 16px monospace";
      ctx.fillText(`REFERRAL CODE: ${selectedPromoter.referral_code}`, 300, 225);

      // Draw QR in center
      ctx.drawImage(img, 150, 280, 300, 300);

      // Bottom Call to Action
      ctx.fillStyle = "#059669";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText("Scan with Camera / WhatsApp", 300, 630);

      ctx.fillStyle = "#64748b";
      ctx.font = "15px sans-serif";
      ctx.fillText("Get all brand prices & instant quotation in 60s", 300, 665);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "13px sans-serif";
      ctx.fillText("cctvquotation.com | Helpline: +91 97726 99395", 300, 740);

      const pngFile = canvas.toDataURL("image/png");
      const downloadLink = document.createElement("a");
      downloadLink.download = `${selectedPromoter.name.replace(/\s+/g, '_')}_WhatsApp_QR.png`;
      downloadLink.href = pngFile;
      downloadLink.click();
      toast.success("Printable QR card downloaded!");
    };

    img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
  };

  return (
    <>
      <PageHeader
        icon={BadgeDollarSign}
        title="Promoter & Partner Network"
        description="Manage referral partners (commission & flat discount), generate trackable WhatsApp QR codes, and monitor leads."
        badge={`${activeCount} Active`}
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setBatchModalOpen(true)}
              className="inline-flex items-center gap-1.5 bg-card hover:bg-muted text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-800 px-3 py-2 rounded-lg font-semibold text-xs transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" />
              Pre-Printed QR Batches
            </button>
            <a
              href="/admin/promoters/create"
              className="inline-flex items-center gap-1.5 bg-card hover:bg-muted text-foreground border border-border px-3 py-2 rounded-lg font-semibold text-xs transition-colors min-h-[36px] whitespace-nowrap"
            >
              + Onboard B2B Partner
            </a>
            <button
              onClick={handleCreateNew}
              className="inline-flex items-center gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground px-3.5 py-2 rounded-lg font-semibold text-xs transition-colors shadow-xs min-h-[36px] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Partner
            </button>
          </div>
        }
      />

      {/* Mobile Cards (< md) */}
      <div className="space-y-2.5 md:hidden">
        {initialPromoters.length === 0 ? (
          <div className="bg-card border border-border rounded-xl p-8 text-center">
            <BadgeDollarSign className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-foreground font-semibold text-sm">No Partners Yet</p>
            <p className="text-muted-foreground text-xs mt-1">Add your first referral partner to start tracking leads.</p>
          </div>
        ) : (
          initialPromoters.map((agent) => (
            <div key={agent.id} className="bg-card border border-border rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-foreground truncate">{agent.name}</div>
                  {(agent as any).business_name && (
                    <div className="text-xs text-muted-foreground truncate">{(agent as any).business_name}</div>
                  )}
                  {agent.mobile_number && (
                    <div className="text-xs text-muted-foreground font-mono mt-0.5">+91 {agent.mobile_number}</div>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-sm tabular-nums text-foreground">₹{(agent.total_ex_tax_business || 0).toLocaleString('en-IN')}</div>
                  <span className="font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400">{agent.referral_code}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                  agent.is_active
                    ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                    : "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800"
                }`}>
                  {agent.is_active ? "Active" : "Disabled"}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleOpenQR(agent)}
                    className="h-8 px-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <QrCode className="w-3.5 h-3.5" /> QR
                  </button>
                  <button
                    onClick={() => handleEdit(agent)}
                    className="h-8 w-8 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-primary"
                    title="Edit"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="hidden md:block bg-card border border-border rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[11px] tracking-wider font-semibold">
              <tr>
                <th className="px-4 py-3">Partner</th>
                <th className="px-4 py-3 text-center">Referral Code</th>
                <th className="px-4 py-3 text-center">Commission / Discount</th>
                <th className="px-4 py-3 text-right">Total Business</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              {initialPromoters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-14 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-secondary border border-border flex items-center justify-center">
                        <BadgeDollarSign className="w-6 h-6 text-muted-foreground" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-foreground font-bold text-base">No Partners Yet</p>
                        <p className="text-muted-foreground text-xs">Add your first referral agent or shop partner to start tracking leads.</p>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                initialPromoters.map((agent) => (
                  <tr key={agent.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-foreground text-sm leading-snug">{agent.name}</div>
                      {(agent as any).business_name && (
                        <div className="text-xs text-muted-foreground mt-0.5">{(agent as any).business_name}</div>
                      )}
                      {(() => {
                        const lastTouch = (agent as any).last_contacted_at || (agent as any).last_visited_at || (agent as any).created_at;
                        const aging = calculateInactivityAging(lastTouch, (agent as any).visit_frequency_days || 14);
                        return (
                          <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md mt-1 border ${aging.badge_color}`}>
                            {aging.badge_text}
                          </span>
                        );
                      })()}
                      {agent.mobile_number && (
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-mono mt-1.5">
                          <Phone className="w-3 h-3 text-muted-foreground" />
                          +91 {agent.mobile_number}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <span className="bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-2.5 py-1 rounded-lg font-mono font-bold text-xs tracking-wider border border-amber-200 dark:border-amber-800">
                          {agent.referral_code}
                        </span>
                        {agent.is_preprinted && (
                          <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                            Pre-Printed Card
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-center text-xs">
                      {agent.partner_type === "flat" || agent.discount_type === "flat" ? (
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                            Flat ₹{agent.promoter_incentive_value ?? agent.discount_value ?? 500} Partner
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            Client: ₹{agent.discount_value ?? 500} off {agent.min_order_value ? `(Min ₹${agent.min_order_value})` : ""}
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                            {agent.promoter_incentive_value ?? agent.discount_value ?? 3}% Partner
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            Client: {agent.discount_value ?? 3}% Discount
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      <div className="flex flex-col items-end">
                        <span className="font-bold text-foreground text-sm">₹{(agent.total_ex_tax_business || 0).toLocaleString('en-IN')}</span>
                        <span className="text-[11px] text-muted-foreground">Ex-tax business</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      {agent.is_active ? (
                        <span className="inline-flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 rounded-md text-[11px] font-semibold border border-emerald-200 dark:border-emerald-800">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 px-2.5 py-1 rounded-md text-[11px] font-semibold border border-red-200 dark:border-red-800">
                          <UserX className="w-3 h-3" />
                          Disabled
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => handleOpenQR(agent)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 flex items-center gap-1.5 font-semibold text-xs transition-colors"
                          title="Generate WhatsApp QR & Link"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>QR &amp; Link</span>
                        </button>

                        <button
                          onClick={() => handleEdit(agent)}
                          className="w-8 h-8 rounded-lg bg-background border border-border text-muted-foreground hover:text-primary flex items-center justify-center transition-colors"
                          title="Edit partner"
                        >
                          <Settings2 className="w-3.5 h-3.5" />
                        </button>
                        {agent.is_active && (
                          <button
                            onClick={() => agent.id && handleBan(agent.id, agent.name)}
                            className="w-8 h-8 rounded-lg bg-background border border-border text-muted-foreground hover:text-destructive flex items-center justify-center transition-colors"
                            title="Disable partner"
                          >
                            <UserX className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* WHATSAPP QR CODE & LINK DIALOG */}
      <Dialog open={qrModalOpen} onOpenChange={setQrModalOpen}>
        <DialogContent className="sm:max-w-md bg-white dark:bg-zinc-900 rounded-3xl p-6 border border-zinc-200 dark:border-zinc-800">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-zinc-900 dark:text-white flex items-center gap-2">
              <QrCode className="w-6 h-6 text-emerald-600" />
              WhatsApp Lead Generation QR
            </DialogTitle>
            <DialogDescription className="text-sm text-zinc-500">
              When customers scan this QR or click the link, their WhatsApp will open with the partner's referral code pre-filled. The automated quotation engine will immediately attribute the lead and apply eligible discounts!
            </DialogDescription>
          </DialogHeader>

          {selectedPromoter && (
            <div className="space-y-4 py-2">
              {/* Partner Badge */}
              <div className="bg-slate-50 dark:bg-zinc-800/60 p-3 rounded-2xl flex items-center justify-between border border-slate-200 dark:border-zinc-700">
                <div>
                  <p className="font-bold text-sm text-zinc-900 dark:text-white">{selectedPromoter.name}</p>
                  <p className="text-xs text-zinc-500 font-mono">Code: {selectedPromoter.referral_code}</p>
                </div>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-100 dark:bg-emerald-900/60 px-2.5 py-1 rounded-full">
                  Partner QR
                </span>
              </div>

              {/* QR Code Container */}
              <div className="flex justify-center p-4 bg-white rounded-2xl border border-slate-200 shadow-inner">
                <QRCodeSVG
                  id="promoter-qr-svg"
                  value={getWaLink(selectedPromoter)}
                  size={200}
                  level="H"
                  includeMargin={true}
                />
              </div>

              {/* Shareable Link Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Pre-filled WhatsApp Link:</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={getWaLink(selectedPromoter)}
                    className="flex-1 bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs font-mono text-zinc-700 dark:text-zinc-300 outline-none"
                  />
                  <Button
                    onClick={() => copyLink(getWaLink(selectedPromoter))}
                    variant="outline"
                    className="shrink-0 rounded-xl flex items-center gap-1.5 text-xs font-bold"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </Button>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="flex sm:justify-between items-center gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => setQrModalOpen(false)}
              className="rounded-xl text-xs font-semibold"
            >
              Close
            </Button>
            <Button
              onClick={downloadQRCard}
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md shadow-emerald-600/20"
            >
              <Download className="w-4 h-4" />
              Download Printable Poster Card
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PromoterModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        promoter={editingPromoter}
        onSave={handleSave}
        availableLayouts={availableLayouts}
      />
      <PreprintedBatchModal
        isOpen={batchModalOpen}
        onClose={() => setBatchModalOpen(false)}
        onBatchCreated={() => {}}
      />
    </>
  );
}
