"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function NotificationBell({ className }: { className?: string }) {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let alive = true;
    const refresh = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive || !user) { if (alive) setUnread(0); return; }
      const { count } = await supabase.from("order_notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("read_at", null);
      if (alive) setUnread(count ?? 0);
      if (!channel) {
        channel = supabase.channel(`notification-badge-${user.id}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "order_notifications", filter: `user_id=eq.${user.id}` }, () => { void refresh(); })
          .subscribe();
      }
    };
    void refresh();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => { void refresh(); });
    return () => { alive = false; subscription.unsubscribe(); if (channel) void supabase.removeChannel(channel); };
  }, []);
  return <Link className={className} aria-label={unread ? `Notificaciones, ${unread} sin leer` : "Notificaciones"} href="/notificaciones">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10ZM10 22h4"/></svg>
    {unread > 0 && <i>{unread > 99 ? "99+" : unread}</i>}
  </Link>;
}
