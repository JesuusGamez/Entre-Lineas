"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { AccountProfile } from "./AccountProfile";
import styles from "./auth.module.css";

type UserInfo = { id: string; email?: string };
type Mode = "login" | "signup" | "recover";

export function AuthForm({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [user, setUser] = useState<UserInfo | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!configured) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    let mounted = true;
    supabase.auth.getUser().then(async ({ data }) => {
      if (!mounted || !data.user) return;
      setUser({ id: data.user.id, email: data.user.email });
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
      if (mounted) setIsAdmin(profile?.role === "admin");
    });
    return () => { mounted = false; };
  }, [configured]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");
    const fullName = String(form.get("full_name") ?? "").trim();
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setBusy(false); setError("No se pudo conectar con la tienda. Inténtalo de nuevo más tarde."); return; }

    if (mode === "recover") {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset-password`,
      });
      if (resetError) { setError("No se pudo enviar el enlace. Revisa el correo e inténtalo de nuevo."); setBusy(false); return; }
      setMessage("Si hay una cuenta con ese correo, recibirás un enlace para cambiar la contraseña.");
      setBusy(false);
      return;
    }

    if (mode === "login") {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) { setError("No pudimos iniciar sesión. Revisa el correo y la contraseña."); setBusy(false); return; }
      router.replace("/"); router.refresh();
      return;
    }

    const { data, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (authError) { setError("No se pudo crear la cuenta. Verifica los datos o prueba con otro correo."); setBusy(false); return; }
    if (data.session) { router.replace("/"); router.refresh(); return; }
    setMessage("Te enviamos un enlace para confirmar tu correo y activar la cuenta.");
    setBusy(false);
  }

  async function signOut() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null); setIsAdmin(false); router.refresh();
  }

  const changeMode = (next: Mode) => { setMode(next); setError(""); setMessage(""); };

  if (!configured) return <div className={styles.setup}>
    <strong>No se pudo conectar con la tienda.</strong>
    <p>Inténtalo de nuevo más tarde.</p>
  </div>;

  if (user) return <AccountProfile user={user} isAdmin={isAdmin} onSignOut={signOut} />;

  return <>
    {mode !== "recover" ? <div className={styles.tabs} role="tablist" aria-label="Acceso a la cuenta">
      <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? styles.activeTab : ""} onClick={() => changeMode("login")}>Iniciar sesión</button>
      <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? styles.activeTab : ""} onClick={() => changeMode("signup")}>Crear cuenta</button>
    </div> : <div className={styles.recoveryIntro}><h2>Recupera tu acceso</h2><p>Te enviaremos un enlace para crear una contraseña nueva.</p></div>}
    <form className={styles.form} onSubmit={submit}>
      {mode === "signup" && <label>Nombre completo<input name="full_name" autoComplete="name" required minLength={2} maxLength={120} /></label>}
      <label>Correo electrónico<input type="email" name="email" autoComplete="email" required maxLength={254} /></label>
      {mode !== "recover" && <label>{mode === "signup" ? "Elige una contraseña" : "Contraseña"}<input type="password" name="password" autoComplete={mode === "login" ? "current-password" : "off"} required minLength={8} maxLength={128} /></label>}
      <button className={styles.primary} type="submit" disabled={busy}>{busy ? "Un momento…" : mode === "recover" ? "Enviar enlace" : mode === "login" ? "Iniciar sesión" : "Crear cuenta"}</button>
    </form>
    {mode === "login" && <button className={styles.forgot} type="button" onClick={() => changeMode("recover")}>¿Olvidaste tu contraseña?</button>}
    {mode === "recover" && <button className={styles.forgot} type="button" onClick={() => changeMode("login")}>Volver a iniciar sesión</button>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    {message && <p className={styles.success} role="status">{message}</p>}
  </>;
}
