import type { Metadata } from "next";
import Link from "next/link";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AuthForm } from "./AuthForm";
import styles from "./auth.module.css";

export const metadata: Metadata = { title: "Mi cuenta · Entre Líneas" };
export const instant = false;

export default async function AuthPage() {
  const configured = Boolean(getSupabaseConfig());
  const supabase = configured ? await createSupabaseServerClient() : null;
  const { data: { user } } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  return <main className={styles.shell}>
    <Link className={styles.back} href="/">← Volver a la tienda</Link>
    <section className={styles.card}>
      <p className={styles.eyebrow}>TU ESPACIO ENTRE LÍNEAS</p>
      {!user && <><h1>Qué bueno verte.</h1><p className={styles.intro}>Inicia sesión o crea tu cuenta para disfrutar la tienda.</p></>}
      <AuthForm configured={configured}/>
    </section>
  </main>;
}
