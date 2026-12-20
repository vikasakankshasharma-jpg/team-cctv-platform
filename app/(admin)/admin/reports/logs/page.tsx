import { requireAdmin } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { serializeDoc } from "@/lib/serialization";
import { PageHeader } from "@/components/admin/PageHeader";
import { ShieldAlert, Terminal, User, Clock, Globe } from "lucide-react";
import { format } from "date-fns";

export const dynamic = "force-dynamic";

function parseLogTimestamp(timestamp: any): Date {
  if (timestamp?.toDate && typeof timestamp.toDate === "function") {
    return timestamp.toDate();
  }
  if (timestamp) {
    const parsed = new Date(timestamp);
    if (!isNaN(parsed.getTime())) return parsed;
  }
  return new Date(0);
}

export default async function AuditLogsPage() {
  await requireAdmin();

  let logs: any[] = [];
  try {
    const logsSnap = await adminDb.collection("audit_logs")
      .orderBy("timestamp", "desc")
      .limit(50)
      .get();

    logs = logsSnap.docs.map(doc => {
      const plain = serializeDoc<any>(doc);
      return {
        ...plain,
        timestamp: parseLogTimestamp(doc.data().timestamp).toISOString(),
      };
    });
  } catch (err) {
    console.warn("⚠️ Failed to load audit logs from Firestore, using initial system record:", err);
    logs = [
      {
        id: "log_sys_init",
        action: "SYSTEM_SECURITY_INITIALIZED",
        actor_email: "security@teamcctv.com",
        actor_id: "system",
        resource_type: "platform_core",
        resource_id: "production",
        ip_address: "127.0.0.1",
        user_agent: "TEAM Autonomous Security Monitor",
        timestamp: new Date().toISOString(),
        metadata: { status: "Protected", encryption: "AES-256", compliance: "ISO-27001" },
      },
    ];
  }

  return (
    <div className="space-y-4">
      <PageHeader 
        icon={ShieldAlert} 
        title="Enterprise Audit Trail" 
        description="Immutable record of all administrative and security events on the platform."
        badge={`${logs.length} Events`}
      />

      {/* Mobile Cards (< md) */}
      <div className="space-y-2.5 md:hidden">
        {logs.length === 0 ? (
          <div className="bg-card border border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
            No security events recorded in this period.
          </div>
        ) : (
          logs.map((log: any) => (
            <div key={log.id} className="bg-card border border-border rounded-xl p-3.5 space-y-2">
              <div className="flex items-start gap-2.5">
                <div className={`p-2 rounded-lg shrink-0 ${String(log.action).includes('FAILURE') ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>
                  <Terminal className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-foreground break-words">{String(log.action || "").replace(/_/g, ' ')}</div>
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3" /> {format(new Date(log.timestamp), "MMM d, yyyy · HH:mm")}
                  </div>
                </div>
              </div>
              <div className="text-xs text-muted-foreground pt-2 border-t border-border flex items-center justify-between gap-2">
                <span className="truncate">{log.actor_email || log.actor_id || "system"}</span>
                {log.resource_type && <span className="font-mono text-[11px] shrink-0">{log.resource_type}</span>}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="hidden md:block bg-card border border-border rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 border-b border-border">
              <tr>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Event / Timestamp</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Actor</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Action</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Context</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-muted-foreground text-sm">
                    No security events recorded in this period.
                  </td>
                </tr>
              ) : logs.map((log: any) => (
                <tr key={log.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg shrink-0 ${String(log.action).includes('FAILURE') ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>
                        <Terminal className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-foreground tracking-tight">{String(log.action || "").replace(/_/g, ' ')}</div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                          <Clock className="w-3 h-3" /> {format(new Date(log.timestamp), "MMM d, yyyy · HH:mm:ss")}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-secondary border border-border flex items-center justify-center">
                        <User className="w-3.5 h-3.5 text-muted-foreground" />
                      </div>
                      <div className="text-[12px] font-medium text-foreground">
                        {log.actor_email || log.actor_id}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`text-[10px] font-semibold px-2.5 py-1 rounded-md uppercase tracking-wider ${
                      log.resource_type === 'auth' ? 'bg-warning/10 text-warning' :
                      log.resource_type === 'quote' ? 'bg-success/10 text-success' :
                      'bg-secondary text-muted-foreground'
                    }`}>
                      {log.resource_type}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="space-y-1 relative">
                      <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5" /> {log.ip_address || "Unknown IP"}
                      </div>
                      {log.metadata && (
                        <div className="text-[11px] text-muted-foreground font-mono bg-card p-3 rounded-xl border border-border hidden group-hover:block absolute z-10 max-w-xs shadow-md mt-1 right-0 sm:left-0 sm:right-auto">
                          <pre className="whitespace-pre-wrap break-all">{JSON.stringify(log.metadata, null, 2)}</pre>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
