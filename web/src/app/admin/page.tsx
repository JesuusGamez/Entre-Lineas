import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { CategoryManager } from "./CategoryManager";
import { createDeliveryZoneAction, updateDeliveryZoneAction, updateOrderAction } from "@/features/shop/admin-actions";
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

  const [{ count: productCount }, { count: categoryCount }, usersResult, { data: categoryRows }, { data: zoneRows }, { data: orderRows }] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase.from("categories").select("id", { count: "exact", head: true }),
    supabase.rpc("admin_list_users"),
    supabase.from("categories").select("id,name,parent_id").eq("is_active", true).order("sort_order").order("name"),
    supabase.from("delivery_zones").select("id,name,fee,is_active").order("name"),
    supabase.from("orders").select("id,customer_name,customer_phone,delivery_address,delivery_zone_name,payment_method,payment_status,status,total,created_at").order("created_at", { ascending: false }).limit(40),
  ]);
  const { data: orderItems } = await supabase.from("order_items").select("order_id,product_name,variant_label,quantity").in("order_id", (orderRows ?? []).map((item) => item.id));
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
    <section className={styles.panel}>
      <div className={styles.panelHeading}><h2>Tarifas de domicilio</h2></div>
      <p className={styles.helper}>Crea una zona con su valor. El cliente escogerá la zona durante la compra y la tarifa quedará guardada en el pedido.</p>
      <form action={createDeliveryZoneAction} className={styles.zoneForm}><label>Zona o barrio<input name="name" required minLength={2} maxLength={100} placeholder="Ej. Centro" /></label><label>Domicilio (COP)<input name="fee" type="number" min="0" step="1" required placeholder="5000" /></label><button type="submit">＋ Agregar zona</button></form>
      {(zoneRows ?? []).map((zone) => <form action={updateDeliveryZoneAction} className={styles.zoneForm} key={zone.id}><input type="hidden" name="id" value={zone.id} /><label>Zona<input name="name" defaultValue={zone.name} required minLength={2} maxLength={100} /></label><label>Domicilio (COP)<input name="fee" type="number" min="0" step="1" defaultValue={zone.fee} required /></label><label className={styles.inlineCheck}><input type="checkbox" name="is_active" defaultChecked={zone.is_active} /> Activa</label><button type="submit">Guardar</button></form>)}
    </section>
    <section className={styles.panel}>
      <div className={styles.panelHeading}><h2>Pedidos recientes</h2></div>
      <p className={styles.helper}>Los pagos por Bre-B quedan pendientes de verificación. Márcalos como pagados solo cuando confirmes que el dinero llegó.</p>
      {(orderRows ?? []).length === 0 ? <p className={styles.helper}>Todavía no hay pedidos.</p> : <div className={styles.orderList}>{(orderRows ?? []).map((order) => <article className={styles.orderCard} key={order.id}>
        <div><strong>Pedido {order.id.slice(0, 8)}</strong><p>{order.customer_name} · {order.customer_phone}</p><p>{order.delivery_address}, {order.delivery_zone_name}</p><p>{(orderItems ?? []).filter((item) => item.order_id === order.id).map((item) => `${item.product_name}${item.variant_label ? ` (${item.variant_label})` : ""} × ${item.quantity}`).join(" · ")}</p><small>{order.payment_method === "breb_transfer" ? "Transferencia Bre-B" : "Contraentrega"} · ${Number(order.total).toLocaleString("es-CO")} COP · {new Date(order.created_at).toLocaleString("es-CO")}</small></div>
        <form action={updateOrderAction} className={styles.orderStatus}><input type="hidden" name="id" value={order.id} /><label>Pedido<select name="status" defaultValue={order.status}><option value="pending">Pendiente</option><option value="confirmed">Confirmado</option><option value="preparing">Preparando</option><option value="shipped">Enviado</option><option value="delivered">Entregado</option></select></label><label>Pago<select name="payment_status" defaultValue={order.payment_status}><option value="pending">Pendiente</option><option value="pending_verification">Por verificar</option><option value="paid">Pagado</option><option value="rejected">Rechazado</option><option value="refunded">Reembolsado</option></select></label><button type="submit">Actualizar</button></form>
      </article>)}</div>}
    </section>
  </main>;
}
