import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { UserManager, type AdminUser } from "./UserManager";
import styles from "../products/admin.module.css";

export const metadata: Metadata = { title: "Usuarios y permisos · Entre Líneas" };
export const instant = false;

export default async function AdminUsersPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/auth");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") redirect("/");
  const { data, error } = await supabase.rpc("admin_list_users");
  const users = (data ?? []) as AdminUser[];

  return <main className={styles.shell}>
    <header className={styles.header}><Link href="/admin">← Panel de administración</Link><span>ENTRE LÍNEAS · ADMINISTRACIÓN</span></header>
    <div className={styles.heading}><div><p className={styles.eyebrow}>CUENTAS Y PERMISOS</p><h1>Usuarios registrados</h1><p>Busca cuentas y asigna acceso de administrador cuando corresponda.</p></div></div>
    <section className={styles.panel}><div className={styles.panelHeading}><h2>Personas registradas</h2><p>{users.length} cuentas</p></div>
      {error ? <p className={styles.error}>No se pudo consultar la lista de usuarios. Verifica la migración del panel administrativo.</p> : <><p className={styles.helper}>Solo los administradores pueden ver los correos y cambiar permisos. Conserva al menos una cuenta administradora.</p><UserManager users={users}/></>}
    </section>
  </main>;
}
