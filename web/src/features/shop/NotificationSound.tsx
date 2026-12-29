"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const preferenceKey = "entre-lineas:notification-sound";
let audio: AudioContext | null = null;

function enabled() {
  try { return window.localStorage.getItem(preferenceKey) !== "off"; }
  catch { return true; }
}

function unlockAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume().catch(() => {});
  } catch {}
}

function playChime() {
  if (!enabled() || !audio || audio.state !== "running") return;
  const start = audio.currentTime;
  // A soft three-note bell with a short harmonic tail.
  for (const [offset, frequency] of [[0, 659.25], [0.12, 783.99], [0.25, 1046.5]]) {
    for (const [harmonic, volume] of [[1, 0.075], [2, 0.018]]) {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency * harmonic;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(volume, start + offset + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.36);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(start + offset);
      oscillator.stop(start + offset + 0.38);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    }
  }
}

export function NotificationSoundListener() {
  useEffect(() => {
    const client = createSupabaseBrowserClient();
    if (!client) return;
    let alive = true;
    let currentUser = "";
    let channel: ReturnType<typeof client.channel> | undefined;
    let seen = new Set<string>();
    let initialized = false;
    let generation = 0;

    function receive(id: string) {
      if (!id || seen.has(id)) return;
      seen.add(id);
      if (initialized) playChime();
    }

    async function refresh(userId: string, version: number) {
      const { data, error } = await client!.from("order_notifications").select("id").eq("user_id", userId).order("created_at", { ascending: false }).limit(100);
      if (!alive || version !== generation || error || !data) return;
      if (!initialized) {
        for (const row of data) seen.add(row.id);
        initialized = true;
      } else {
        for (const row of [...data].reverse()) receive(row.id);
      }
    }

    function subscribe(userId: string) {
      if (!alive || currentUser === userId) return;
      if (channel) void client!.removeChannel(channel);
      currentUser = userId;
      channel = undefined;
      seen = new Set();
      initialized = false;
      const version = ++generation;
      if (!userId) return;
      void refresh(userId, version);
      channel = client!.channel("notification-sound-" + userId)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "order_notifications", filter: "user_id=eq." + userId }, (payload) => {
          if (alive && version === generation) receive(String(payload.new.id ?? ""));
        }).subscribe();
    }

    void client.auth.getUser().then(({ data }) => subscribe(data.user?.id ?? ""));
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      const id = session?.user.id ?? "";
      window.setTimeout(() => subscribe(id), 0);
    });
    const poll = () => { if (currentUser && !document.hidden) void refresh(currentUser, generation); };
    const unlock = () => { if (enabled()) unlockAudio(); };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    window.addEventListener("focus", poll);
    document.addEventListener("visibilitychange", poll);
    const timer = window.setInterval(poll, 15000);
    return () => {
      alive = false;
      window.clearInterval(timer);
      subscription.unsubscribe();
      if (channel) void client.removeChannel(channel);
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("focus", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, []);
  return null;
}

export function NotificationSoundToggle() {
  const on = useSyncExternalStore(subscribePreference, enabled, () => true);
  async function testSound() {
    unlockAudio();
    if (audio?.state === "suspended") await audio.resume().catch(() => {});
    playChime();
  }
  function toggle() {
    const next = !on;
    try { window.localStorage.setItem(preferenceKey, next ? "on" : "off"); } catch {}
    window.dispatchEvent(new Event("entre-lineas:sound-preference"));
    if (next) void testSound();
  }
  return <section aria-label="Sonido de notificaciones" style={{ margin: "16px 0", padding: "12px 16px", border: "1px solid #55462f", borderRadius: 12, color: "#f2d9a6" }}>
    <button type="button" onClick={toggle} aria-pressed={on} style={{ color: "inherit", background: "#282116", border: "1px solid #80643b", borderRadius: 20, padding: "8px 14px", cursor: "pointer" }}>
      Sonido de notificaciones · {on ? "Activado" : "Desactivado"}
    </button>
    {on && <button type="button" onClick={() => void testSound()} style={{ marginLeft: 10, color: "inherit", background: "transparent", border: 0, cursor: "pointer" }}>Probar sonido</button>}
    <p style={{ margin: "8px 0 0", fontSize: 12 }}>Pulsa «Probar sonido» para habilitar el audio en este navegador.</p>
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
