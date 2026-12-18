"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import styles from "../auth.module.css";

export function ResetPasswordForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirmation = String(form.get("confirmation") ?? "");
    if (password !== confirmation) { setError("Las contraseñas no coinciden."); setBusy(false); return; }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setError("No se pudo conectar con la tienda."); setBusy(false); return; }
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) { setError("El enlace venció o no es válido. Solicita uno nuevo e inténtalo otra vez."); setBusy(false); return; }
    setSaved(true); setBusy(false);
  }

  return saved ? <div className={styles.profile}>
    <p className={styles.success} role="status">Tu contraseña fue actualizada.</p>
    <Link className={styles.primary} href="/auth">Ir a mi cuenta</Link>
  </div> : <form className={styles.form} onSubmit={submit}>
    <label>Nueva contraseña<input type="password" name="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
    <label>Repite tu contraseña<input type="password" name="confirmation" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <button className={styles.primary} type="submit" disabled={busy}>{busy ? "Guardando…" : "Actualizar contraseña"}</button>
  </form>;
}
