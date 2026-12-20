"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { MessageCircle } from "lucide-react";
import type { InboxConversationItem } from "@/lib/whatsapp/inbox-service";
import { BusinessWhatsAppWebView } from "./BusinessWhatsAppWebView";
import { extractErrorMessage } from "@/lib/utils";

interface SalespersonWhatsAppHubProps {
  initialConversations: InboxConversationItem[];
  initialLiveConfigured: boolean;
  salespersonName: string;
}

export function SalespersonWhatsAppHub({
  initialConversations,
  initialLiveConfigured,
  salespersonName,
}: SalespersonWhatsAppHubProps) {
  const [conversations, setConversations] = useState<InboxConversationItem[]>(initialConversations);
  const [liveConfigured, setLiveConfigured] = useState(initialLiveConfigured);
  const [loading, setLoading] = useState(false);

  const refreshInbox = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/salesperson/whatsapp", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(extractErrorMessage(data));
        return;
      }
      setConversations(Array.isArray(data.conversations) ? data.conversations : []);
      setLiveConfigured(Boolean(data.liveDeliveryConfigured));
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshLite = useCallback(async (): Promise<InboxConversationItem[] | void> => {
    try {
      const res = await fetch("/api/salesperson/whatsapp?lite=1", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data.conversations) ? (data.conversations as InboxConversationItem[]) : [];
      setConversations(list);
      setLiveConfigured(Boolean(data.liveDeliveryConfigured));
      return list;
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    setConversations(initialConversations);
    setLiveConfigured(initialLiveConfigured);
  }, [initialConversations, initialLiveConfigured]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-black text-zinc-900 dark:text-white flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[#00a884]/15 text-[#008069] dark:text-[#25d366] flex items-center justify-center">
              <MessageCircle className="w-5 h-5" />
            </span>
            WhatsApp Business Web — {salespersonName}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Sirf aapke assigned aur broadcasted leads ki live WhatsApp chats — Pause Bot karke direct reply karein
          </p>
        </div>
        <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-white/5 border border-zinc-200 dark:border-white/10 text-xs font-bold text-emerald-700 dark:text-emerald-400 self-start">
          Active Leads: {conversations.length}
        </span>
      </div>

      <BusinessWhatsAppWebView
        apiBasePath="/api/salesperson/whatsapp"
        mode="salesperson"
        conversations={conversations}
        liveDeliveryConfigured={liveConfigured}
        loading={loading}
        onRefreshInbox={refreshInbox}
        onRefreshLite={refreshLite}
      />
    </div>
  );
}
