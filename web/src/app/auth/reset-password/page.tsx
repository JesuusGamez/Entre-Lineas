import type { Metadata } from "next";
import Link from "next/link";
import styles from "../auth.module.css";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const metadata: Metadata = { title: "Actualizar contraseña · Entre Líneas" };
export const instant = false;

export default function ResetPasswordPage() {
  return <main className={styles.shell}>
    <Link className={styles.back} href="/auth">← Volver a mi cuenta</Link>
    <section className={styles.card}>
      <p className={styles.eyebrow}>RECUPERACIÓN SEGURA</p>
      <h1>Elige una contraseña nueva.</h1>
      <p className={styles.intro}>Usa al menos 8 caracteres y confírmala para guardar el cambio.</p>
      <ResetPasswordForm />
    </section>
  </main>;
}
