import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { CategoryManager } from "./CategoryManager";
import styles from "./products/admin.module.css";

export const metadata: Metadata = { title: "Panel de administración · Entre Líneas" };
export const instant = false;

export default async function AdminDashboard() {
  if (!getSupabaseConfig()) redirect("/auth");
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/auth");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") redirect("/");

  const [{ count: productCount }, { count: categoryCount }, usersResult, { data: categoryRows }] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase.from("categories").select("id", { count: "exact", head: true }),
    supabase.rpc("admin_list_users"),
    supabase.from("categories").select("id,name,parent_id").eq("is_active", true).order("sort_order").order("name"),
  ]);
  const totalUsers = Array.isArray(usersResult.data) ? usersResult.data.length : 0;
  const categories = categoryRows ?? [];
  const depthFor = (id: string, parentId: string | null) => parentId ? (categories.find((item) => item.id === parentId)?.parent_id ? 2 : 1) : 0;
  const parents = categories.map((item) => ({ id: item.id, name: item.name, depth: depthFor(item.id, item.parent_id) })).filter((item) => item.depth === 0);

  return <main className={styles.shell}>
    <header className={styles.header}><Link href="/">← Volver a la tienda</Link><span>ENTRE LÍNEAS · ADMINISTRACIÓN</span></header>
    <div className={styles.heading}><div><p className={styles.eyebrow}>CENTRO DE CONTROL</p><h1>Panel de administración</h1><p>Gestiona el catálogo, organiza sus secciones y controla quién tiene acceso.</p></div><div className={styles.headingActions}><span className={styles.adminBadge}>Administrador</span><Link className={styles.createProductLink} href="/admin/products#crear-producto">＋ Crear producto</Link></div></div>
    <section className={styles.stats} aria-label="Resumen de la tienda">
      <article><span>Productos</span><strong>{productCount ?? 0}</strong><Link href="/admin/products">Administrar productos →</Link></article>
      <article><span>Categorías</span><strong>{categoryCount ?? 0}</strong><a href="#categorias">Organizar catálogo →</a></article>
      <article><span>Personas registradas</span><strong>{totalUsers}</strong><Link href="/admin/users">Gestionar accesos →</Link></article>
    </section>
    <section id="categorias" className={styles.panel}><div className={styles.panelHeading}><h2>Categorías y subcategorías</h2><p>Ordena productos por familia y formato.</p></div><p className={styles.helper}>Ejemplo: Papelería → Cuadernos → Rayados. Para diferenciar “50 hojas” y “100 hojas”, regístralos como productos separados con su variante, precio e inventario.</p><CategoryManager parents={parents}/></section>
    <section className={styles.panel}><div className={styles.panelHeading}><h2>Usuarios y permisos</h2><Link className={styles.textLink} href="/admin/users">Ver usuarios →</Link></div><p className={styles.helper}>Busca cuentas y asigna permisos de administrador cuando corresponda.</p></section>
  </main>;
}
