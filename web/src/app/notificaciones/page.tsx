import type { Metadata } from "next";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { markNotificationReadAction } from "@/features/shop/notification-actions";
import { UserNotificationLiveRefresh } from "@/features/shop/UserNotificationLiveRefresh";
import styles from "@/features/shop/shop.module.css";

export const metadata: Metadata = { title: "Notificaciones · Entre Líneas" };
export const instant = false;

export default async function NotificationsPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } = { user: null } } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  if (!user || !supabase) return <main className={styles.page}><Link className={styles.back} href="/">← Volver a la tienda</Link><p className={styles.eyebrow}>ENTRE LÍNEAS · AVISOS</p><h1>Notificaciones</h1><section className={styles.empty}><span aria-hidden="true">✳</span><h2>Inicia sesión para ver tus avisos.</h2><p>Los cambios de tus pedidos aparecerán aquí.</p><Link className={styles.primary} href="/auth">Iniciar sesión</Link></section></main>;
  const { data: notifications } = await supabase.from("order_notifications").select("id,order_id,title,message,created_at,read_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100);
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return <main className={styles.page}>
    <UserNotificationLiveRefresh userId={user.id}/>
    <Link className={styles.back} href={profile?.role === "admin" ? "/admin" : "/"}>← {profile?.role === "admin" ? "Volver al panel" : "Volver a la tienda"}</Link>
    <p className={styles.eyebrow}>ENTRE LÍNEAS · AVISOS</p><h1>Notificaciones</h1>
    {(notifications ?? []).length === 0 ? <section className={styles.empty}><span aria-hidden="true">✳</span><h2>No tienes notificaciones todavía.</h2><p>Te avisaremos aquí cuando haya cambios en tus pedidos.</p></section> : <div className={styles.notificationsList}>{(notifications ?? []).map((notice) => <article className={`${styles.notification} ${notice.read_at ? "" : styles.unread}`} key={notice.id}>
      <div><strong>{notice.title}</strong><p>{notice.message}</p><small>{new Date(notice.created_at).toLocaleString("es-CO")}{notice.order_id ? ` · Pedido ${notice.order_id.slice(0, 8)}` : ""}</small></div>
      {!notice.read_at && <form action={markNotificationReadAction}><input type="hidden" name="id" value={notice.id}/><button type="submit">Marcar leído</button></form>}
    </article>)}</div>}
  </main>;
}
