"use client";

import { useMemo, useState } from "react";
import { Calendar, MapPin, Phone, CheckCircle2, Clock, Map as MapIcon, Search, Filter } from "lucide-react";
import { PageHeader } from "./PageHeader";

import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatAddressSafe, formatPincodeSafe } from "@/lib/utils";
import { DemoBadge, DemoFilterToggle } from "@/components/admin/shared/DemoBadge";
import { isDemoRecord, matchesDemoFilter, type DemoDataFilter } from "@/lib/demo/demo-flags";

interface BookingsClientProps {
  initialBookings: any[];
}

export function BookingsClient({ initialBookings }: BookingsClientProps) {
  const [bookings] = useState(initialBookings);
  const [search, setSearch] = useState("");
  const [selectedState, setSelectedState] = useState("all");
  const [selectedDistrict, setSelectedDistrict] = useState("all");
  const [selectedCity, setSelectedCity] = useState("all");
  const [demoFilter, setDemoFilter] = useState<DemoDataFilter>("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const demoCounts = useMemo(() => {
    let demo = 0;
    for (const b of bookings) if (isDemoRecord(b)) demo++;
    return { all: bookings.length, real: bookings.length - demo, demo };
  }, [bookings]);

  const stateOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of bookings) {
      const s = String(b.geo_state_name || "").trim();
      if (s) counts.set(s, (counts.get(s) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [bookings]);

  const districtOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of bookings) {
      if (selectedState !== "all" && String(b.geo_state_name || "").trim() !== selectedState) continue;
      const d = String(b.geo_district || b.geo_city || "").trim();
      if (d) counts.set(d, (counts.get(d) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [bookings, selectedState]);

  const cityOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of bookings) {
      if (selectedState !== "all" && String(b.geo_state_name || "").trim() !== selectedState) continue;
      if (selectedDistrict !== "all" && String(b.geo_district || b.geo_city || "").trim() !== selectedDistrict) continue;
      const c = String(b.geo_city || "").trim();
      if (c) counts.set(c, (counts.get(c) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [bookings, selectedState, selectedDistrict]);

  const filtered = bookings.filter((b) => {
    if (!matchesDemoFilter(b, demoFilter)) return false;
    if (selectedState !== "all" && String(b.geo_state_name || "").trim() !== selectedState) return false;
    if (selectedDistrict !== "all" && String(b.geo_district || b.geo_city || "").trim() !== selectedDistrict) return false;
    if (selectedCity !== "all" && String(b.geo_city || "").trim() !== selectedCity) return false;
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      (b.customer_name || "").toLowerCase().includes(q) ||
      (b.mobile_number || "").toLowerCase().includes(q) ||
      (formatPincodeSafe(b.pincode) || formatPincodeSafe(b.address)).toLowerCase().includes(q) ||
      String(b.geo_state_name || "").toLowerCase().includes(q) ||
      String(b.geo_district || "").toLowerCase().includes(q) ||
      String(b.geo_city || "").toLowerCase().includes(q) ||
      formatAddressSafe(b.address).toLowerCase().includes(q);
    if (!matchSearch) return false;
    if (statusFilter === "coverage_review") {
      return b.status === "coverage_review_pending" || b.coverage_status === "out_of_coverage";
    }
    if (statusFilter === "awaiting_pay") {
      return b.status === "awaiting_visit_payment" || b.visit_payment_status === "pending_payment";
    }
    if (statusFilter === "paid_or_scheduled") {
      return b.visit_payment_status === "paid" || b.status === "pending" || b.status === "confirmed";
    }
    return true;
  });

  const pending = bookings.filter((b) => !b.completed_at).length;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      
      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search name, mobile, PIN, district, city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-10 w-full bg-background border-border shadow-sm text-sm"
            />
          </div>
          {stateOptions.length > 0 && (
            <select
              aria-label="Filter visits by State"
              value={selectedState}
              onChange={(e) => {
                setSelectedState(e.target.value);
                setSelectedDistrict("all");
                setSelectedCity("all");
              }}
              className="h-10 px-2.5 rounded-lg border border-border bg-background text-xs font-medium text-foreground outline-none cursor-pointer max-w-[155px]"
            >
              <option value="all">All States</option>
              {stateOptions.map(([st, cnt]) => (
                <option key={st} value={st}>{st} ({cnt})</option>
              ))}
            </select>
          )}
          {districtOptions.length > 0 && (
            <select
              aria-label="Filter visits by District"
              value={selectedDistrict}
              onChange={(e) => {
                setSelectedDistrict(e.target.value);
                setSelectedCity("all");
              }}
              className="h-10 px-2.5 rounded-lg border border-border bg-background text-xs font-medium text-foreground outline-none cursor-pointer max-w-[160px]"
            >
              <option value="all">All Districts</option>
              {districtOptions.map(([dist, cnt]) => (
                <option key={dist} value={dist}>{dist} ({cnt})</option>
              ))}
            </select>
          )}
          {cityOptions.length > 0 && (
            <select
              aria-label="Filter visits by City"
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="h-10 px-2.5 rounded-lg border border-border bg-background text-xs font-medium text-foreground outline-none cursor-pointer max-w-[160px]"
            >
              <option value="all">All Cities</option>
              {cityOptions.map(([city, cnt]) => (
                <option key={city} value={city}>{city} ({cnt})</option>
              ))}
            </select>
          )}
          {demoCounts.demo > 0 && (
            <DemoFilterToggle value={demoFilter} onChange={setDemoFilter} counts={demoCounts} />
          )}
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full sm:w-auto">
          {[
            { id: "all", label: "All Visits" },
            { id: "coverage_review", label: "Out-of-Coverage" },
            { id: "awaiting_pay", label: "Unpaid Quote" },
            { id: "paid_or_scheduled", label: "Scheduled / Paid" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-muted-foreground border-border hover:bg-muted"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total Bookings", value: bookings.length },
          { label: "Pending", value: pending },
          { label: "Via Referral", value: bookings.filter(b => b.promoter_name).length },
          { label: "Direct / Organic", value: bookings.filter(b => !b.promoter_name).length },
        ].map((s) => (
          <Card key={s.label} className="p-4 bg-card border-border shadow-sm flex flex-col justify-center">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">{s.label}</p>
            <p className="text-2xl font-bold text-foreground">{s.value}</p>
          </Card>
        ))}
      </div>

      {/* Table */}
      <Card className="shadow-sm border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="font-semibold text-xs tracking-wider">Scheduled Visit</TableHead>
                <TableHead className="font-semibold text-xs tracking-wider">Customer</TableHead>
                <TableHead className="font-semibold text-xs tracking-wider">Address & Notes</TableHead>
                <TableHead className="font-semibold text-xs tracking-wider">Source / Referral</TableHead>
                <TableHead className="font-semibold text-xs tracking-wider text-center">Status</TableHead>
                <TableHead className="font-semibold text-xs tracking-wider text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center">
                    <div className="flex flex-col items-center justify-center text-muted-foreground">
                      <Calendar className="w-8 h-8 mb-4 opacity-50" />
                      <p className="text-sm font-medium">No site visits found</p>
                      <p className="text-xs">Try adjusting your search.</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((booking) => {
                  const visitDate = booking.preferred_date || booking.site_visit_date || booking.created_at;
                  const timeSlot = booking.time_slot || "10:00 AM - 01:00 PM";
                  const rawAddress = booking.address;
                  const fullAddressStr = formatAddressSafe(rawAddress, "Address provided during confirmation");
                  const pincode = formatPincodeSafe(rawAddress);

                  return (
                    <TableRow key={booking.id} className="group/row hover:bg-muted/30 transition-colors">
                      
                      {/* Scheduled Visit */}
                      <TableCell className="align-top py-4">
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                            <Calendar className="w-4 h-4" />
                          </div>
                          <div className="flex flex-col">
                            <span className="text-sm font-bold text-foreground">
                              {visitDate ? new Date(visitDate).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" }) : "Date TBD"}
                            </span>
                            <span className="text-xs font-semibold text-purple-700 dark:text-purple-400 mt-0.5">
                              ⏰ {timeSlot}
                            </span>
                            <span className="text-[10px] text-muted-foreground mt-0.5">
                              Booked: {new Date(booking.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true })} IST
                            </span>
                          </div>
                        </div>
                      </TableCell>

                      {/* Customer */}
                      <TableCell className="align-top py-4">
                        <div className="flex flex-col gap-1">
                          <span className="font-bold text-foreground text-sm tracking-tight inline-flex items-center gap-1.5 flex-wrap">
                            {booking.customer_name}
                            <DemoBadge record={booking} />
                          </span>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                            <Phone className="w-3 h-3 text-zinc-400" />
                            <span>{booking.customer_mobile || booking.mobile_number}</span>
                          </div>
                          {booking.customer_mobile && (
                            <a
                              href={`https://wa.me/91${booking.customer_mobile.replace(/\D/g, "")}?text=${encodeURIComponent(`Hi ${booking.customer_name}, this is regarding your Free Site Survey booking with TEAM CCTV scheduled for ${visitDate}.`)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold hover:underline flex items-center gap-1 mt-0.5"
                            >
                              💬 WhatsApp
                            </a>
                          )}
                        </div>
                      </TableCell>

                      {/* Address & Notes */}
                      <TableCell className="align-top py-4 max-w-xs">
                        <div className="flex flex-col gap-1.5 text-xs">
                          <div className="flex items-start gap-1.5 text-foreground font-medium">
                            <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                            <span className="line-clamp-2">{fullAddressStr}</span>
                          </div>
                          {pincode && (
                            <span className="text-[11px] text-muted-foreground font-semibold">PIN: {pincode}</span>
                          )}
                          {booking.special_notes && (
                            <div className="p-1.5 bg-muted/60 rounded text-[11px] text-muted-foreground italic border">
                              Note: "{booking.special_notes}"
                            </div>
                          )}
                        </div>
                      </TableCell>

                      {/* Source / Referral */}
                      <TableCell className="align-top py-4">
                        {booking.promoter_name ? (
                          <div className="flex flex-col gap-1">
                            <Badge variant="outline" className="w-fit text-[10px] uppercase border-warning/50 text-warning bg-warning/10 font-bold">
                              {booking.promoter_name}
                            </Badge>
                            {booking.promoter_business && (
                              <span className="text-xs text-muted-foreground font-medium truncate max-w-[140px]">
                                {booking.promoter_business}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-muted-foreground">🌐 Direct Website</span>
                        )}
                      </TableCell>

                      {/* Status */}
                      <TableCell className="align-top py-4 text-center">
                        <div className="flex flex-col items-center gap-1">
                          {booking.status === "coverage_review_pending" || booking.coverage_status === "out_of_coverage" ? (
                            <Badge variant="secondary" className="bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 font-bold gap-1.5 h-6">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse" />
                              Coverage Review Pending
                            </Badge>
                          ) : booking.visit_payment_status === "pending_payment" || booking.status === "awaiting_visit_payment" ? (
                            <Badge variant="secondary" className="bg-blue-100 text-blue-900 border-blue-300 font-bold h-6">
                              Custom Visit Quoted: ₹{Number(booking.visit_charge || 0).toLocaleString("en-IN")}
                            </Badge>
                          ) : booking.visit_payment_status === "paid" ? (
                            <Badge variant="secondary" className="bg-emerald-100 text-emerald-900 border-emerald-300 font-bold h-6">
                              Visit Paid: ₹{Number(booking.visit_amount_paid || booking.visit_charge || 0).toLocaleString("en-IN")}
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 font-bold gap-1.5 h-6">
                              <span className="w-1.5 h-1.5 rounded-full bg-purple-600 animate-pulse" />
                              Site Visit Booked
                            </Badge>
                          )}
                          {(Number(booking.installer_visit_payout || 0) > 0 || Number(booking.remote_install_travel_surcharge || 0) > 0) && (
                            <span className="text-[10px] text-muted-foreground font-semibold">
                              Tech: ₹{Number(booking.installer_visit_payout || 0)} | Setup Travel: ₹{Number(booking.remote_install_travel_surcharge || 0)}
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {/* Actions */}
                      <TableCell className="align-top py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {booking.lead_id && (
                            <a
                              href={`/admin/leads/${booking.lead_id}`}
                              className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg border border-border text-xs font-bold hover:bg-muted transition-colors"
                            >
                              {booking.status === "coverage_review_pending" ? "Consult & Quote" : "Lead Details"}
                            </a>
                          )}
                          <a
                            href="/admin/dispatch"
                            className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-primary text-primary-foreground text-xs font-bold shadow-sm hover:bg-primary/90 transition-colors"
                          >
                            Dispatch
                          </a>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
