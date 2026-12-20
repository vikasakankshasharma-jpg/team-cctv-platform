"use client";

import { useEffect, useState } from "react";
import { Command } from "cmdk";
import {
  Search,
  Users,
  Building2,
  Package,
  Settings,
  ArrowRight,
  Zap,
  Loader2,
  IndianRupee,
  Truck,
  Database,
  Wallet,
  TrendingUp,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useOmniSearchStore } from "@/store/omni-search";
import { useTranslation } from "@/hooks/useTranslation";
import { ALL_ADMIN_NAV_ITEMS } from "@/lib/admin/admin-nav-config";

export function OmniSearch() {
  const { isOpen: open, setIsOpen: setOpen } = useOmniSearchStore();
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{
    leads: any[];
    products: any[];
    franchises: any[];
  }>({ leads: [], products: [], franchises: [] });
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { setTheme } = useTheme();

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(!open);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [open, setOpen]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults({ leads: [], products: [], franchises: [] });
      return;
    }

    const handler = setTimeout(async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(query.trim())}`);
        const json = await res.json();
        if (json.success && json.data) {
          setResults({
            leads: json.data.leads || [],
            products: json.data.products || [],
            franchises: json.data.franchises || [],
          });
        }
      } catch (err) {
        console.error("OmniSearch Fetch Error:", err);
      } finally {
        setIsLoading(false);
      }
    }, 260);

    return () => clearTimeout(handler);
  }, [query]);

  const runCommand = (command: () => void) => {
    setOpen(false);
    setQuery("");
    command();
  };

  const qLower = query.trim().toLowerCase();
  const matchedHubs = qLower
    ? ALL_ADMIN_NAV_ITEMS.filter(
        (item) =>
          item.defaultName.toLowerCase().includes(qLower) ||
          item.href.toLowerCase().includes(qLower)
      ).slice(0, 6)
    : [];

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label={t("omni_dialog_label", "Global Admin Command Palette")}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 sm:px-6"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={() => setOpen(false)}
      />

      <div className="relative w-full max-w-2xl bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-center border-b border-[var(--border)] px-4 h-14">
          <Search className="w-4 h-4 text-[var(--muted)] mr-3 shrink-0" />
          <Command.Input
            autoFocus
            value={query}
            placeholder={t("omni_search_ph", "Search leads, phone, SKU, hub, or jump to any page...")}
            onValueChange={setQuery}
            className="flex-1 bg-transparent border-none outline-none text-sm text-[var(--text)] font-medium placeholder:text-[var(--dim)]"
          />
          {isLoading && <Loader2 className="w-4 h-4 text-[#0057D9] animate-spin ml-2 shrink-0" />}
          <kbd className="ml-3 hidden sm:inline-flex px-2 py-0.5 bg-[var(--surface2)] border border-[var(--border)] rounded text-[10px] font-mono font-semibold text-[var(--muted)]">
            ESC
          </kbd>
        </div>

        <Command.List className="max-h-[60vh] overflow-y-auto p-2 space-y-2">
          <Command.Empty className="py-10 text-center">
            <Zap className="w-6 h-6 text-[var(--dim)] mx-auto mb-2" />
            <p className="text-xs font-medium text-[var(--muted)]">
              No results found for &ldquo;{query}&rdquo;
            </p>
          </Command.Empty>

          {query.trim().length === 0 && (
            <Command.Group
              heading="Quick Actions"
              className="text-[10.5px] font-semibold text-[var(--muted)] uppercase tracking-wider px-2 py-1"
            >
              <Item icon={Users} label="Open Leads & Deals Pipeline" subtext="/admin/leads" onSelect={() => runCommand(() => router.push("/admin/leads"))} />
              <Item icon={Truck} label="Site Visits & Live Dispatch" subtext="/admin/dispatch" onSelect={() => runCommand(() => router.push("/admin/dispatch"))} />
              <Item icon={Package} label="Catalog Hub & Bulk Import" subtext="/admin/products?tab=bulk" onSelect={() => runCommand(() => router.push("/admin/products?tab=bulk"))} />
              <Item icon={Database} label="Stock Levels & Purchase Orders" subtext="/admin/inventory" onSelect={() => runCommand(() => router.push("/admin/inventory"))} />
              <Item icon={IndianRupee} label="Pricing & Rules Studio" subtext="/admin/pricing" onSelect={() => runCommand(() => router.push("/admin/pricing"))} />
              <Item icon={Wallet} label="Finance & Payouts Queue" subtext="/admin/finance" onSelect={() => runCommand(() => router.push("/admin/finance"))} />
              <Item icon={TrendingUp} label="Analytics & Profitability" subtext="/admin/analytics?tab=profitability" onSelect={() => runCommand(() => router.push("/admin/analytics?tab=profitability"))} />
              <Item icon={Building2} label="Territories & City Hubs" subtext="/admin/territories" onSelect={() => runCommand(() => router.push("/admin/territories"))} />
              <Item icon={Settings} label="Global Settings" subtext="/admin/settings" onSelect={() => runCommand(() => router.push("/admin/settings"))} />
            </Command.Group>
          )}

          {matchedHubs.length > 0 && (
            <Command.Group
              heading="Admin Hubs"
              className="text-[10.5px] font-semibold text-[var(--muted)] uppercase tracking-wider px-2 py-1"
            >
              {matchedHubs.map((hub) => (
                <Item
                  key={hub.id}
                  icon={hub.icon}
                  label={hub.defaultName}
                  subtext={hub.href}
                  onSelect={() => runCommand(() => router.push(hub.href))}
                />
              ))}
            </Command.Group>
          )}

          {results.leads.length > 0 && (
            <Command.Group
              heading="Leads"
              className="text-[10.5px] font-semibold text-[var(--muted)] uppercase tracking-wider px-2 py-1"
            >
              {results.leads.map((lead) => {
                const locStr = [lead.resolved_city, lead.resolved_pincode].filter(Boolean).join(" • ");
                const parts = [lead.mobile_number, locStr, lead.property_type].filter(Boolean);
                return (
                  <Item
                    key={lead.id}
                    icon={Users}
                    label={lead.customer_name}
                    subtext={parts.join(" · ")}
                    onSelect={() => runCommand(() => router.push(`/admin/leads/${lead.id}`))}
                  />
                );
              })}
            </Command.Group>
          )}

          {results.products.length > 0 && (
            <Command.Group
              heading="Catalog Products"
              className="text-[10.5px] font-semibold text-[var(--muted)] uppercase tracking-wider px-2 py-1"
            >
              {results.products.map((p) => (
                <Item
                  key={p.id}
                  icon={Package}
                  label={p.display_name}
                  subtext={[p.brand, p.sku, p.unit_price ? `₹${p.unit_price.toLocaleString("en-IN")}` : ""]
                    .filter(Boolean)
                    .join(" · ")}
                  onSelect={() => runCommand(() => router.push(`/admin/products?edit=${encodeURIComponent(p.id)}`))}
                />
              ))}
            </Command.Group>
          )}

          {results.franchises.length > 0 && (
            <Command.Group
              heading="City Hubs"
              className="text-[10.5px] font-semibold text-[var(--muted)] uppercase tracking-wider px-2 py-1"
            >
              {results.franchises.map((h) => (
                <Item
                  key={h.id}
                  icon={Building2}
                  label={h.name}
                  subtext={[h.city_name, h.manager_name].filter(Boolean).join(" · ")}
                  onSelect={() => runCommand(() => router.push("/admin/territories?tab=hubs"))}
                />
              ))}
            </Command.Group>
          )}

          {(qLower.includes("theme") || qLower.includes("dark") || qLower.includes("light")) && (
            <Command.Group
              heading="Appearance"
              className="text-[10.5px] font-semibold text-[var(--muted)] uppercase tracking-wider px-2 py-1"
            >
              <Item icon={Zap} label="Switch to Dark Mode" onSelect={() => runCommand(() => setTheme("dark"))} />
              <Item icon={Zap} label="Switch to Light Mode" onSelect={() => runCommand(() => setTheme("light"))} />
            </Command.Group>
          )}
        </Command.List>

        <div className="border-t border-[var(--border)] px-4 py-2.5 bg-[var(--surface2)]/60 flex items-center justify-between text-[10.5px] text-[var(--muted)]">
          <div className="flex items-center gap-3">
            <span><kbd className="px-1.5 py-0.5 bg-[var(--surface)] border border-[var(--border)] rounded font-mono">↵</kbd> Open</span>
            <span><kbd className="px-1.5 py-0.5 bg-[var(--surface)] border border-[var(--border)] rounded font-mono">↑↓</kbd> Navigate</span>
          </div>
          <span className="font-mono text-[10px]">18 Hubs · Live Search</span>
        </div>
      </div>
    </Command.Dialog>
  );
}

function Item({
  icon: Icon,
  label,
  subtext,
  onSelect,
}: {
  icon: any;
  label: string;
  subtext?: string;
  onSelect: () => void;
}) {
  return (
    <Command.Item
      onSelect={onSelect}
      className="flex items-center justify-between px-3 py-2.5 rounded-lg cursor-pointer aria-selected:bg-[var(--surface2)] group transition-colors"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-[var(--surface2)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)] group-aria-selected:text-[#0057D9] group-aria-selected:border-[#0057D9]/30 shrink-0">
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-[var(--text)] truncate">{label}</div>
          {subtext && (
            <div className="text-[11px] text-[var(--muted)] font-mono truncate">{subtext}</div>
          )}
        </div>
      </div>
      <ArrowRight className="w-3.5 h-3.5 text-[#0057D9] opacity-0 group-aria-selected:opacity-100 shrink-0 ml-2" />
    </Command.Item>
  );
}
