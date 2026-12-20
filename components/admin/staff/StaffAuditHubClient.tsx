"use client";

import { useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { UserCog, ShieldAlert, History, Cpu, Terminal, Clock } from "lucide-react";
import { HubTabs } from "@/components/admin/navigation/HubTabs";
import { StaffManagementClient } from "@/components/admin/StaffManagementClient";
import { AuditLogClient } from "@/components/admin/AuditLogClient";
import { Badge } from "@/components/ui/badge";

interface StaffAuditHubClientProps {
  auditLogs: any[];
  priceLogs: any[];
  aiLedger: any[];
  defaultTab?: string;
}

export function StaffAuditHubClient({
  auditLogs,
  priceLogs,
  aiLedger,
  defaultTab = "staff",
}: StaffAuditHubClientProps) {
  const searchParams = useSearchParams();
  const activeTab = searchParams?.get("tab") || defaultTab;

  const totalAiCost = aiLedger.reduce(
    (sum, row) => sum + Number(row.estimated_cost_inr || 0),
    0
  );
  const totalTokens = aiLedger.reduce(
    (sum, row) => sum + Number(row.total_tokens || row.tokens || 0),
    0
  );

  return (
    <div>
      <HubTabs
        activeTab={activeTab}
        tabs={[
          { id: "staff", label: "Staff & Permissions", icon: UserCog },
          { id: "audit", label: "System Audit Logs", icon: ShieldAlert, badge: auditLogs.length || undefined },
          { id: "price-log", label: "Price Change History", icon: History, badge: priceLogs.length || undefined },
          { id: "ai-usage", label: "AI Usage Ledger", icon: Cpu, badge: aiLedger.length || undefined },
        ]}
      />

      {activeTab === "audit" ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          {auditLogs.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--muted)]">No audit events logged yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="bg-[var(--surface2)]/70 border-b border-[var(--border)] text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    <th className="py-2.5 px-4">Event</th>
                    <th className="py-2.5 px-3">Actor</th>
                    <th className="py-2.5 px-3">Resource</th>
                    <th className="py-2.5 px-4 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[var(--surface2)]/40">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                          <Terminal className="w-3.5 h-3.5 text-[#0057D9] shrink-0" />
                          <span>{String(log.action || "").replace(/_/g, " ")}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[var(--muted)]">{log.actor_email || log.actor_id || "system"}</td>
                      <td className="py-2.5 px-3 font-mono text-xs text-[var(--muted)]">
                        {log.resource_type || "—"} {log.resource_id ? `#${String(log.resource_id).slice(0, 8)}` : ""}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-[var(--muted)] whitespace-nowrap">
                        <Clock className="w-3 h-3 inline mr-1 opacity-60" />
                        {log.timestamp ? format(new Date(log.timestamp), "dd MMM, HH:mm") : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : activeTab === "price-log" ? (
        <AuditLogClient initialLogs={priceLogs} />
      ) : activeTab === "ai-usage" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Logged Invocations</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text)] mt-1">{aiLedger.length}</div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Total Tokens</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0057D9] dark:text-blue-400 mt-1">
                {totalTokens.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 col-span-2 lg:col-span-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Estimated Cost (INR)</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                ₹{totalAiCost.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            {aiLedger.length === 0 ? (
              <div className="p-10 text-center text-sm text-[var(--muted)]">
                No AI Gateway ledger records yet. Every LLM invocation automatically logs here per Rule 7.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12.5px]">
                  <thead>
                    <tr className="bg-[var(--surface2)]/70 border-b border-[var(--border)] text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                      <th className="py-2.5 px-4">Purpose / Model</th>
                      <th className="py-2.5 px-3">Caller Role</th>
                      <th className="py-2.5 px-3 text-right">Tokens</th>
                      <th className="py-2.5 px-3 text-right">Cost (₹)</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-4 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {aiLedger.map((row) => (
                      <tr key={row.id} className="hover:bg-[var(--surface2)]/40">
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-[var(--text)]">{row.purpose || "ai_gateway"}</div>
                          <div className="text-[11px] font-mono text-[var(--muted)]">{row.model || "—"}</div>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[var(--muted)] capitalize">{row.caller_role || "system"}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{Number(row.total_tokens || row.tokens || 0).toLocaleString("en-IN")}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">₹{Number(row.estimated_cost_inr || 0).toFixed(3)}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant="outline" className="text-[10.5px]">{row.status || "OK"}</Badge>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs text-[var(--muted)] whitespace-nowrap">
                          {row.created_at ? format(new Date(row.created_at), "dd MMM, HH:mm") : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <StaffManagementClient />
      )}
    </div>
  );
}
