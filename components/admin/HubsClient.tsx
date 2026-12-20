"use client";

import { useState } from "react";
import type { Hub } from "@/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PlusCircle, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

export function HubsClient({ data }: { data: Hub[] }) {
  const [hubs, setHubs] = useState(data);
  const [search, setSearch] = useState("");

  const filtered = hubs.filter(h => 
    h.name.toLowerCase().includes(search.toLowerCase()) || 
    h.manager_name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="Search hubs or managers..." 
            className="pl-9 bg-background border-border"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button className="w-full sm:w-auto gap-2">
          <PlusCircle className="w-4 h-4" />
          Onboard New Hub
        </Button>
      </div>

      {/* Mobile Cards (< md) */}
      <div className="space-y-2.5 md:hidden">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            No City Hubs found.
          </div>
        ) : (
          filtered.map((hub) => (
            <div key={hub.id} className="rounded-xl border border-border bg-card p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm text-foreground">{hub.name}</div>
                  <div className="text-xs text-muted-foreground">{hub.manager_name} • {hub.mobile_number}</div>
                </div>
                <Badge variant="outline" className={hub.is_active ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300" : "border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300"}>
                  {hub.is_active ? "Active" : "Inactive"}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-1 pt-2 border-t border-border">
                {hub.pincode_coverage?.slice(0, 4).map(pin => (
                  <Badge key={pin} variant="secondary" className="text-[10px] font-mono">{pin}</Badge>
                ))}
                {(hub.pincode_coverage?.length || 0) > 4 && (
                  <Badge variant="outline" className="text-[10px]">+{hub.pincode_coverage.length - 4}</Badge>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="hidden md:block rounded-xl border border-border overflow-hidden bg-card shadow-xs">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow className="border-border hover:bg-transparent">
              <TableHead>Hub Name</TableHead>
              <TableHead>Manager</TableHead>
              <TableHead>Pincode Coverage</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow className="border-border">
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  No City Hubs found.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((hub) => (
                <TableRow key={hub.id} className="border-border hover:bg-muted/30">
                  <TableCell className="font-semibold text-foreground">{hub.name}</TableCell>
                  <TableCell>
                    <div className="text-sm font-medium text-foreground">{hub.manager_name}</div>
                    <div className="text-xs text-muted-foreground">{hub.mobile_number}</div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {hub.pincode_coverage?.slice(0, 3).map(pin => (
                        <Badge key={pin} variant="secondary" className="text-[10px] font-mono bg-primary/10 text-primary border border-primary/20">{pin}</Badge>
                      ))}
                      {(hub.pincode_coverage?.length || 0) > 3 && (
                        <Badge variant="outline" className="text-[10px]">+{hub.pincode_coverage.length - 3}</Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={hub.is_active ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300" : "border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300"}>
                      {hub.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" className="h-8 text-xs">Manage</Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
