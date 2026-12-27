"use client";

import { useActionState } from "react";
import { submitFoundationDonation } from "./actions";
import styles from "./foundation.module.css";

export function FoundationDonationForm() {
  const [state, action, pending] = useActionState(submitFoundationDonation, { success: false, message: "" });
  return <form action={action} className={styles.form}>
    <label>Tu nombre<input name="name" required minLength={2} maxLength={100} autoComplete="name"/></label>
    <label>Correo de contacto (opcional)<input name="email" type="email" maxLength={254} autoComplete="email"/></label>
    <label>Valor del aporte en COP<input name="amount" type="number" min="1000" max="100000000" step="1" required placeholder="Ej. 20000"/></label>
    <label>Referencia del comprobante (opcional)<input name="reference" maxLength={120}/></label>
    <label className={styles.check}><input type="checkbox" name="public_name"/> Autorizo mostrar mi nombre y el valor del aporte en la página pública.</label>
    <button disabled={pending}>{pending ? "Registrando…" : "Registrar mi aporte"}</button>
    {state.message && <p role="status">{state.message}</p>}
  </form>;
}
