"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const preferenceKey = "entre-lineas:notification-sound";
let audio: AudioContext | null = null;

function enabled() {
  try { return window.localStorage.getItem(preferenceKey) === "on"; }
  catch { return false; }
}

async function playChime() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") await audio.resume();
    if (audio.state !== "running") return;
    const start = audio.currentTime;
    for (const [offset, frequency] of [[0, 660], [0.13, 880]]) {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start + offset);
      gain.gain.linearRampToValueAtTime(0.09, start + offset + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, start + offset + 0.24);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(start + offset);
      oscillator.stop(start + offset + 0.25);
    }
  } catch {
    // Some browsers require a user gesture before playing audio.
  }
}

export function NotificationSoundListener() {
  useEffect(() => {
    const client = createSupabaseBrowserClient();
    if (!client) return;
    let alive = true;
    let currentUser = "";
    let channel: ReturnType<typeof client.channel> | undefined;
    const subscribe = (userId: string) => {
      if (!alive || currentUser === userId) return;
      if (channel) void client.removeChannel(channel);
      currentUser = userId;
      channel = undefined;
      if (userId) {
        channel = client.channel("notification-sound-" + userId)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "order_notifications", filter: "user_id=eq." + userId }, () => {
            if (enabled()) void playChime();
          }).subscribe();
      }
    };
    void client.auth.getUser().then(({ data }) => subscribe(data.user?.id ?? ""));
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => subscribe(session?.user.id ?? ""));
    const unlock = () => {
      if (enabled() && audio?.state !== "running") {
        try {
          audio ??= new AudioContext();
          void audio.resume().catch(() => {});
        } catch {}
      }
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      alive = false;
      subscription.unsubscribe();
      if (channel) void client.removeChannel(channel);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  return null;
}

export function NotificationSoundToggle() {
  const on = useSyncExternalStore(subscribePreference, enabled, () => false);
  function toggle() {
    const next = !on;
    try { window.localStorage.setItem(preferenceKey, next ? "on" : "off"); } catch {}
    window.dispatchEvent(new Event("entre-lineas:sound-preference"));
    if (next) void playChime();
  }
  return <section aria-label="Sonido de notificaciones" style={{ margin: "16px 0", padding: "12px 16px", border: "1px solid #55462f", borderRadius: 12, color: "#f2d9a6" }}>
    <button type="button" onClick={toggle} aria-pressed={on} style={{ color: "inherit", background: "#282116", border: "1px solid #80643b", borderRadius: 20, padding: "8px 14px", cursor: "pointer" }}>
      Sonido de notificaciones · {on ? "Activado" : "Desactivado"}
    </button>
    {on && <button type="button" onClick={() => void playChime()} style={{ marginLeft: 10, color: "inherit", background: "transparent", border: 0, cursor: "pointer" }}>Probar sonido</button>}
  </section>;
}

function subscribePreference(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener("entre-lineas:sound-preference", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("entre-lineas:sound-preference", listener);
  };
}
