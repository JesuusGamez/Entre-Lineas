import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { CategoryManager } from "./CategoryManager";
import { DiscountManager } from "./DiscountManager";
import { AdminDashboardTabs } from "./AdminDashboardTabs";
import { UserManager, type AdminUser } from "./users/UserManager";
import { createDeliveryZoneAction, updateDeliveryZoneAction } from "@/features/shop/admin-actions";
import { AdminOrderLiveRefresh } from "@/features/shop/AdminOrderLiveRefresh";
import { OrderReviewForm, OrderStatusForm } from "./OrderActions";
import { EconomyDashboard } from "./EconomyDashboard";
import { HomeSlideManager } from "./HomeSlideManager";
import styles from "./products/admin.module.css";

export const metadata: Metadata = { title: "Panel de administración · Entre Líneas" };
export const instant = false;

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ range?: string; tab?: string }> }) {
  if (!getSupabaseConfig()) redirect("/auth");
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/auth");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") redirect("/");
  const params = await searchParams;
  const selectedTab = params.tab ?? "";
  const selectedRange = ["day", "week", "month"].includes(params.range ?? "") ? params.range! : "all";
  const now = new Date();
  const bogotaDate = new Intl.DateTimeFormat("en-US", { timeZone: "America/Bogota", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now);
  const part = (type: string) => Number(bogotaDate.find((value) => value.type === type)?.value);
  const since = new Date(now);
  if (selectedRange === "day") since.setTime(Date.UTC(part("year"), part("month") - 1, part("day"), 5));
  if (selectedRange === "week") since.setDate(since.getDate() - 7);
  if (selectedRange === "month") since.setMonth(since.getMonth() - 1);

  let orderQuery = supabase.from("orders").select("id,customer_name,customer_phone,delivery_address,delivery_zone_name,payment_method,payment_status,status,total,created_at").order("created_at", { ascending: false }).limit(300);
  if (selectedRange !== "all") orderQuery = orderQuery.gte("created_at", since.toISOString());
  const [{ count: productCount }, { count: categoryCount }, usersResult, { data: categoryRows }, { data: zoneRows }, { data: orderRows }, { data: adminNotices }, { data: discountProducts }, { data: paidOrders }, { data: physicalSales }, { data: slideRows }] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase.from("categories").select("id", { count: "exact", head: true }),
    supabase.rpc("admin_list_users"),
    supabase.from("categories").select("id,name,parent_id,is_active,discount_percent,description,is_core,show_on_home,image_path,icon_key").order("sort_order").order("name"),
    supabase.from("delivery_zones").select("id,name,fee,is_active").order("name"),
    orderQuery,
    supabase.from("order_notifications").select("id,title,message,created_at").eq("user_id", user.id).is("read_at", null).order("created_at", { ascending: false }).limit(5),
    supabase.from("products").select("id,name,variant_label,price,discount_percent,stock,unlimited_stock").order("name"),
    (() => { let query = supabase.from("orders").select("id,total,created_at").eq("payment_status", "paid").order("created_at", { ascending: false }).limit(1000); if (selectedRange !== "all") query = query.gte("created_at", since.toISOString()); return query; })(),
    (() => { let query = supabase.from("store_sales").select("id,total,created_at").order("created_at", { ascending: false }).limit(1000); if (selectedRange !== "all") query = query.gte("created_at", since.toISOString()); return query; })(),
    supabase.from("home_slides").select("id,title,image_url,sort_order").order("sort_order").order("created_at"),
  ]);
  const { data: orderItems } = await supabase.from("order_items").select("order_id,product_name,variant_label,quantity,customization_data,reference_path").in("order_id", (orderRows ?? []).map((item) => item.id));
  const { data: productDesignRows } = await supabase.from("product_variants").select("id,product_id,name,stock").eq("is_active", true).order("sort_order").order("name");
  const referenceUrls = new Map<string, string>();
  for (const item of orderItems ?? []) {
    if (!item.reference_path) continue;
    const { data } = await supabase.storage.from("order-references").createSignedUrl(item.reference_path, 60 * 60);
    if (data?.signedUrl) referenceUrls.set(item.reference_path, data.signedUrl);
  }
  const { data: paidOrderItems } = (paidOrders ?? []).length ? await supabase.from("order_items").select("order_id,category_name,line_total").in("order_id", (paidOrders ?? []).map((item) => item.id)) : { data: [] };
  const { data: physicalItems } = (physicalSales ?? []).length ? await supabase.from("store_sale_items").select("sale_id,category_name,line_total").in("sale_id", (physicalSales ?? []).map((item) => item.id)) : { data: [] };
  const totalUsers = Array.isArray(usersResult.data) ? usersResult.data.length : 0;
  const adminUsers = (Array.isArray(usersResult.data) ? usersResult.data : []) as AdminUser[];
  const categories = categoryRows ?? [];
  const depthFor = (id: string, parentId: string | null) => parentId ? (categories.find((item) => item.id === parentId)?.parent_id ? 2 : 1) : 0;
  const parents = categories.map((item) => ({ id: item.id, name: item.name, parentId: item.parent_id, parentName: item.parent_id ? categories.find((parent) => parent.id === item.parent_id)?.name ?? null : null, depth: depthFor(item.id, item.parent_id), isActive: item.is_active, discountPercent: Number(item.discount_percent ?? 0), description: item.description ?? "", isCore: Boolean(item.is_core), showOnHome: Boolean(item.show_on_home), imageUrl: item.image_path ? supabase.storage.from("product-images").getPublicUrl(item.image_path).data.publicUrl : null, iconKey: item.icon_key ?? "generic" }));
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const categoryLabel = (category: (typeof categories)[number]) => {
    const path = [category.name];
    let parentId = category.parent_id;
    while (parentId) {
      const parent = categoryById.get(parentId);
      if (!parent) break;
      path.push(parent.name);
      parentId = parent.parent_id;
    }
    return path.reverse().join(" · ");
  };
  const homeSlides = (slideRows ?? []).map((slide) => ({ id: slide.id, title: slide.title, image_url: slide.image_url, sort_order: slide.sort_order }));
  const revenueByCategory = new Map<string, number>();
  for (const item of [...(paidOrderItems ?? []), ...(physicalItems ?? [])]) revenueByCategory.set(item.category_name || "Sin categoría", (revenueByCategory.get(item.category_name || "Sin categoría") ?? 0) + Number(item.line_total));
  const revenueCategories = [...revenueByCategory].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
  const discountTargets = [
    ...categories.map((item) => ({ id: item.id, name: categoryLabel(item), type: "category" as const, discount: Number(item.discount_percent ?? 0) })),
    ...(discountProducts ?? []).map((item) => ({ id: item.id, name: `${item.name}${item.variant_label ? ` · ${item.variant_label}` : ""}`, type: "product" as const, price: Number(item.price), discount: Number(item.discount_percent ?? 0) })),
  ];
  const productDesigns = new Map<string, { id: string; name: string; stock: number }[]>();
  for (const design of productDesignRows ?? []) productDesigns.set(design.product_id, [...(productDesigns.get(design.product_id) ?? []), { id: design.id, name: design.name, stock: design.stock }]);

  return <main className={styles.shell}>
    <AdminOrderLiveRefresh userId={user.id}/>
    <header className={styles.header}><Link href="/">← Volver a la tienda</Link><span>ENTRE LÍNEAS · ADMINISTRACIÓN</span></header>
    <div className={styles.heading}><div><p className={styles.eyebrow}>CENTRO DE CONTROL</p><h1>Panel de administración</h1><p>Gestiona el catálogo, organiza sus secciones y controla quién tiene acceso.</p></div><div className={styles.headingActions}><span className={styles.adminBadge}>Administrador</span><Link className={styles.createProductLink} href="/admin/products#crear-producto">＋ Crear producto</Link></div></div>
    <section className={styles.stats} aria-label="Resumen de la tienda">
      <article><span>Productos</span><strong>{productCount ?? 0}</strong><Link href="/admin/products">Administrar productos →</Link></article>
      <article><span>Categorías</span><strong>{categoryCount ?? 0}</strong><a href="#categorias">Organizar catálogo →</a></article>
      <article><span>Personas registradas</span><strong>{totalUsers}</strong><Link href="/admin/users">Gestionar accesos →</Link></article>
    </section>
    {(adminNotices ?? []).length > 0 && <section className={styles.panel}><div className={styles.panelHeading}><h2>Avisos nuevos</h2><Link className={styles.textLink} href="/notificaciones">Ver notificaciones →</Link></div>{adminNotices?.map((notice) => <p className={styles.helper} key={notice.id}><strong>{notice.title}:</strong> {notice.message}</p>)}</section>}
    <AdminDashboardTabs initialTab={selectedTab} sections={[
      { id: "inicio", label: "Inicio", content: <section className={styles.panel}><div className={styles.panelHeading}><h2>Portada y carrusel</h2><p>Controla las fotos, textos y orden de las diapositivas de inicio.</p></div><HomeSlideManager slides={homeSlides}/></section> },
      { id: "catalogo", label: "Catálogo", content: <section id="categorias" className={styles.panel}><div className={styles.panelHeading}><h2>Categorías y subcategorías</h2><p>Ordena productos por familia y formato.</p></div><p className={styles.helper}>Todas las categorías empiezan disponibles. Puedes pausarlas desde aquí para mostrar “Próximamente”. Edita sus imágenes desde cada fila. Para un producto con varios diseños, registra las opciones y existencias en un solo producto; cada diseño se agota por separado.</p><CategoryManager parents={parents}/><div className={styles.catalogTabActions}><Link className={styles.createProductLink} href="/admin/products">Administrar productos →</Link></div></section> },
      { id: "descuentos", label: "Descuentos", content: <section className={styles.panel}><div className={styles.panelHeading}><h2>Descuentos rápidos</h2><p>Selecciona un producto o categoría y define el porcentaje.</p></div><DiscountManager targets={discountTargets}/></section> },
      { id: "economia", label: "Economía", content: <section className={styles.panel}><div className={styles.catalogTabActions}><Link className={styles.textLink} href="/admin/fundacion#economia-fundacion">Economía de la fundación →</Link></div><EconomyDashboard range={selectedRange} onlineTotal={(paidOrders ?? []).reduce((sum, order) => sum + Number(order.total), 0)} onlineCount={(paidOrders ?? []).length} physicalTotal={(physicalSales ?? []).reduce((sum, sale) => sum + Number(sale.total), 0)} physicalCount={(physicalSales ?? []).length} categories={revenueCategories} products={(discountProducts ?? []).map((product) => ({ id: product.id, name: product.name, variant_label: product.variant_label, price: Number(product.price), stock: Number(product.stock), unlimitedStock: Boolean(product.unlimited_stock), designs: productDesigns.get(product.id) ?? [] }))}/></section> },
      { id: "fundacion", label: "Fundación", content: <section className={styles.panel}><div className={styles.panelHeading}><h2>Fundación Entre Líneas</h2><p>Gestiona la sección social y sus fondos de forma independiente.</p></div><Link className={styles.createProductLink} href="/admin/fundacion">Administrar fundación →</Link></section> },
      { id: "usuarios", label: "Usuarios", content: <section className={styles.panel}><div className={styles.panelHeading}><h2>Usuarios y permisos</h2><p>{totalUsers} cuentas registradas</p></div><p className={styles.helper}>Busca las cuentas registradas, asigna permisos de administrador o suspende el acceso.</p><UserManager users={adminUsers}/></section> },
      { id: "entregas", label: "Entregas", content: <section className={styles.panel}>
      <div className={styles.panelHeading}><h2>Tarifas de domicilio</h2></div>
      <p className={styles.helper}>Crea una zona con su valor. El cliente escogerá la zona durante la compra y la tarifa quedará guardada en el pedido.</p>
      <form action={createDeliveryZoneAction} className={styles.zoneForm}><label>Zona o barrio<input name="name" required minLength={2} maxLength={100} placeholder="Ej. Centro" /></label><label>Domicilio (COP)<input name="fee" type="number" min="0" step="1" required placeholder="5000" /></label><button type="submit">＋ Agregar zona</button></form>
      {(zoneRows ?? []).map((zone) => <form action={updateDeliveryZoneAction} className={styles.zoneForm} key={zone.id}><input type="hidden" name="id" value={zone.id} /><label>Zona<input name="name" defaultValue={zone.name} required minLength={2} maxLength={100} /></label><label>Domicilio (COP)<input name="fee" type="number" min="0" step="1" defaultValue={zone.fee} required /></label><label className={styles.inlineCheck}><input type="checkbox" name="is_active" defaultChecked={zone.is_active} /> Activa</label><button type="submit">Guardar</button></form>)}
      </section> },
      { id: "pedidos", label: "Pedidos", content: <section className={styles.panel}>
      <div className={styles.panelHeading}><h2>Historial de pedidos</h2><span>{(orderRows ?? []).length} pedidos</span></div>
      <p className={styles.helper}>Los pagos por Bre-B quedan pendientes de verificación. Márcalos como pagados solo cuando confirmes que el dinero llegó.</p>
      <nav className={styles.orderFilters} aria-label="Filtrar historial"><Link aria-current={selectedRange === "day" ? "page" : undefined} href="/admin?range=day&tab=pedidos#pedidos">Hoy</Link><Link aria-current={selectedRange === "week" ? "page" : undefined} href="/admin?range=week&tab=pedidos#pedidos">Últimos 7 días</Link><Link aria-current={selectedRange === "month" ? "page" : undefined} href="/admin?range=month&tab=pedidos#pedidos">Último mes</Link><Link aria-current={selectedRange === "all" ? "page" : undefined} href="/admin?tab=pedidos#pedidos">Todo</Link></nav>
      <div id="pedidos" />
      {(orderRows ?? []).length === 0 ? <p className={styles.helper}>Todavía no hay pedidos.</p> : <div className={styles.orderList}>{(orderRows ?? []).map((order) => <article className={styles.orderCard} key={order.id}>
        <div><strong>Pedido {order.id.slice(0, 8)}</strong><p>{order.customer_name} · {order.customer_phone}</p><p>{order.delivery_address}, {order.delivery_zone_name}</p><div className={styles.orderCustomizations}>{(orderItems ?? []).filter((item) => item.order_id === order.id).map((item) => <section key={`${order.id}-${item.product_name}`}><strong>{item.product_name}{item.variant_label ? ` (${item.variant_label})` : ""} × {item.quantity}</strong>{Object.entries((item.customization_data && typeof item.customization_data === "object") ? item.customization_data as Record<string, unknown> : {}).map(([label, value]) => <p key={label}>{label}: {String(value)}</p>)}{item.reference_path && referenceUrls.get(item.reference_path) && <a href={referenceUrls.get(item.reference_path)} target="_blank" rel="noreferrer">Ver imagen o referencia adjunta ↗</a>}</section>)}</div><strong className={styles.orderAmount}>{Number(order.total).toLocaleString("es-CO")} COP</strong><small>{order.payment_method === "breb_transfer" ? "Bre-B" : "Contraentrega"} · {order.payment_status === "pending_verification" ? "Pago por verificar" : order.payment_status === "paid" ? "Pagado" : order.payment_status === "rejected" ? "Rechazado" : "Pendiente de pago"} · {new Date(order.created_at).toLocaleString("es-CO")}</small></div>
        {order.status === "cancelled" ? <p className={styles.helper}>Compra cancelada</p> : order.status === "pending" ? <OrderReviewForm id={order.id} paymentMethod={order.payment_method} paymentStatus={order.payment_status}/> : <OrderStatusForm id={order.id} status={order.status}/>}
      </article>)}</div>}
      </section> },
    ]}/>
  </main>;
}
