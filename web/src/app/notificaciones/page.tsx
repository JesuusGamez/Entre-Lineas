import type { Metadata } from "next";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { markNotificationReadAction } from "@/features/shop/notification-actions";
import { UserNotificationLiveRefresh } from "@/features/shop/UserNotificationLiveRefresh";
import { UserOrderActions } from "@/features/shop/UserOrderActions";
import styles from "@/features/shop/shop.module.css";

export const metadata: Metadata = { title: "Notificaciones · Entre Líneas" };
export const instant = false;

export default async function NotificationsPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } = { user: null } } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  if (!user || !supabase) return <main className={styles.page}><Link className={styles.back} href="/">← Volver a la tienda</Link><p className={styles.eyebrow}>ENTRE LÍNEAS · AVISOS</p><h1>Notificaciones</h1><section className={styles.empty}><span aria-hidden="true">✳</span><h2>Inicia sesión para ver tus avisos.</h2><p>Los cambios de tus pedidos aparecerán aquí.</p><Link className={styles.primary} href="/auth">Iniciar sesión</Link></section></main>;
  const [{ data: notifications }, { data: profile }, { data: orders }] = await Promise.all([
    supabase.from("order_notifications").select("id,order_id,title,message,created_at,read_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    supabase.from("orders").select("id,total,status,payment_method,payment_status,delivery_zone_name,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(30),
  ]);
  const orderIds = (orders ?? []).map((order) => order.id);
  const { data: orderItems } = orderIds.length ? await supabase.from("order_items").select("order_id,product_name,variant_label,quantity,line_total").in("order_id", orderIds) : { data: [] };
  return <main className={styles.page}>
    <UserNotificationLiveRefresh userId={user.id}/>
    <Link className={styles.back} href={profile?.role === "admin" ? "/admin" : "/"}>← {profile?.role === "admin" ? "Volver al panel" : "Volver a la tienda"}</Link>
    <p className={styles.eyebrow}>ENTRE LÍNEAS · AVISOS</p><h1>Notificaciones</h1>
    <section className={styles.userOrders} aria-labelledby="mis-pedidos"><h2 id="mis-pedidos">Mis pedidos</h2>{(orders ?? []).length === 0 ? <p>Aún no has hecho pedidos.</p> : (orders ?? []).map((order) => <article className={styles.userOrder} key={order.id}>
      <div className={styles.userOrderHeading}><strong>Pedido {order.id.slice(0, 8)}</strong><span>{order.status === "cancelled" ? "Cancelado" : order.status === "delivered" ? "Entregado" : order.status === "shipped" ? "En camino" : order.status === "preparing" ? "Preparando" : order.status === "confirmed" ? "Confirmado" : "Pendiente"}</span></div>
      <p>{(orderItems ?? []).filter((item) => item.order_id === order.id).map((item) => `${item.product_name}${item.variant_label ? ` (${item.variant_label})` : ""} × ${item.quantity}`).join(" · ")}</p>
      <p>{order.delivery_zone_name} · {order.payment_method === "breb_transfer" ? "Transferencia Bre-B" : "Contraentrega"} · {Number(order.total).toLocaleString("es-CO")} COP</p>
      <small>{new Date(order.created_at).toLocaleString("es-CO")}</small>
      {order.payment_status === "rejected" && <p className={styles.paymentNote}>No pudimos confirmar el pago. Si ya enviaste el dinero, comunícate con nosotros para revisar y coordinar la devolución.</p>}
      <UserOrderActions orderId={order.id} paymentMethod={order.payment_method} paymentStatus={order.payment_status} status={order.status}/>
    </article>)}</section>
    {(notifications ?? []).length === 0 ? <section className={styles.empty}><span aria-hidden="true">✳</span><h2>No tienes notificaciones todavía.</h2><p>Te avisaremos aquí cuando haya cambios en tus pedidos.</p></section> : <div className={styles.notificationsList}>{(notifications ?? []).map((notice) => <article className={`${styles.notification} ${notice.read_at ? "" : styles.unread}`} key={notice.id}>
      <div><strong>{notice.title}</strong><p>{notice.message}</p><small>{new Date(notice.created_at).toLocaleString("es-CO")}{notice.order_id ? ` · Pedido ${notice.order_id.slice(0, 8)}` : ""}</small></div>
      {!notice.read_at && <form action={markNotificationReadAction}><input type="hidden" name="id" value={notice.id}/><button type="submit">Marcar leído</button></form>}
    </article>)}</div>}
  </main>;
}
