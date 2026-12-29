"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useShopState } from "./ShopStateProvider";
import { cancelOrderAction, loadDeliveryZones, loadOrderProgress, reportTransferAction, submitStoreOrder, type DeliveryZone } from "./actions";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { MocaPurchaseCelebration } from "@/features/moca/MocaPurchaseCelebration";
import { OrderStatusMessage } from "./OrderStatusMessage";
import { DeliveryZonePicker } from "./DeliveryZonePicker";
import styles from "./shop.module.css";

const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export function CartPage() {
  const { cart, setQuantity, removeFromCart, clearCart } = useShopState();
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [selectedZone, setSelectedZone] = useState<DeliveryZone | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"cash_on_delivery" | "breb_transfer">("cash_on_delivery");
  const [message, setMessage] = useState("");
  const [order, setOrder] = useState<{ id: string; total: number; paymentMethod: "cash_on_delivery" | "breb_transfer"; status: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [orderMessage, setOrderMessage] = useState("");
  const [transferReported, setTransferReported] = useState(false);
  const [cancelledMessage, setCancelledMessage] = useState("");
  const [authStatus, setAuthStatus] = useState<"loading" | "signed-in" | "signed-out">("loading");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [address, setAddress] = useState("");
  const [customizationData, setCustomizationData] = useState<Record<string, Record<string, string>>>({});
  const [referenceFiles, setReferenceFiles] = useState<Record<string, File | null>>({});
  useEffect(() => {
    loadDeliveryZones().then(setZones);
    let alive = true;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { void Promise.resolve().then(() => { if (alive) setAuthStatus("signed-out"); }); return () => { alive = false; }; }
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!alive) return;
      if (!user) { setAuthStatus("signed-out"); return; }
      const { data: profile } = await supabase.from("profiles").select("full_name,phone,address").eq("id", user.id).maybeSingle();
      if (!alive) return;
      setCustomerName(profile?.full_name || user.user_metadata?.full_name || "");
      setCustomerPhone(profile?.phone || "");
      setAddress(profile?.address || "");
      setAuthStatus("signed-in");
    });
    return () => { alive = false; };
  }, []);
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const orderId = order?.id;
  const orderStatus = order?.status;
  useEffect(() => {
    if (!orderId || orderStatus === "delivered" || orderStatus === "cancelled") return;
    let active = true;
    const timer = window.setInterval(() => {
      void loadOrderProgress(orderId).then(status => {
        if (active && status) setOrder(current => current?.id === orderId && current.status !== status ? { ...current, status } : current);
      }).catch(() => {});
    }, 20000);
    return () => { active = false; window.clearInterval(timer); };
  }, [orderId, orderStatus]);

  async function placeOrder(formData: FormData) {
    setBusy(true);
    setMessage("");
    const supabase = createSupabaseBrowserClient();
    const { data: { user } } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
    if (!supabase || !user) { setBusy(false); setMessage("Inicia sesión para confirmar tu pedido."); return; }
    const referencePaths: Record<string, string> = {};
    for (const item of cart) {
      const file = referenceFiles[item.cartKey];
      if (!file) continue;
      const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
      const extension = extensions[file.type];
      if (!extension || file.size > 5 * 1024 * 1024) { setBusy(false); setMessage("Cada referencia debe ser JPG, PNG o WebP y pesar máximo 5 MB."); return; }
      const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
      const { error } = await supabase.storage.from("order-references").upload(path, file, { contentType: file.type, upsert: false });
      if (error) { setBusy(false); setMessage("No se pudo subir una imagen de referencia. Vuelve a intentarlo."); return; }
      referencePaths[item.cartKey] = path;
    }
    const result = await submitStoreOrder({
      lines: cart.map((item) => ({ productId: item.id, variantId: item.selectedDesignId, quantity: item.quantity, customizationData: item.customizationEnabled ? (customizationData[item.cartKey] ?? {}) : {}, referencePath: referencePaths[item.cartKey] ?? "" })),
      zoneId: String(formData.get("zoneId") ?? ""),
      customerName: String(formData.get("customerName") ?? ""),
      customerPhone: String(formData.get("customerPhone") ?? ""),
      address: String(formData.get("address") ?? ""),
      paymentMethod,
    });
    if (!result.success) {
      const paths = Object.values(referencePaths);
      if (paths.length) await supabase.storage.from("order-references").remove(paths);
    }
    setBusy(false);
    if (!result.success) { setMessage(result.message); return; }
    setOrder({ id: result.orderId, total: result.total, paymentMethod: result.paymentMethod, status: "pending" });
    setOrderMessage(""); setTransferReported(false);
    clearCart();
  }

  async function reportTransfer() {
    if (!order) return;
    setBusy(true); const result = await reportTransferAction(order.id); setOrderMessage(result); setTransferReported(result.startsWith("Avisamos")); setBusy(false);
  }
  async function cancelOrder() {
    if (!order) return;
    setBusy(true); const result = await cancelOrderAction(order.id); setBusy(false);
    if (result.startsWith("El pedido se canceló")) { setCancelledMessage(result); setOrder(null); }
    else setOrderMessage(result);
  }

  return <main className={styles.page}>
    <Link className={styles.back} href="/#categorias">← Seguir comprando</Link>
    <p className={styles.eyebrow}>ENTRE LÍNEAS · TU SELECCIÓN</p>
    <h1>Tu carrito</h1>
    {cart.length === 0 && !order ? cancelledMessage ? <section className={styles.empty}><span aria-hidden="true">✓</span><h2>Estado del pedido</h2><p>{cancelledMessage}</p><Link className={styles.primary} href="/#categorias">Volver a la tienda</Link></section> : <section className={styles.empty}><span aria-hidden="true">♧</span><h2>Tu carrito está vacío.</h2><p>Cuando agregues productos de papelería, aparecerán aquí.</p><Link className={styles.primary} href="/#categorias">Explorar la tienda</Link></section> : <>
      <div className={styles.items}>{cart.map((item) => <article className={styles.item} key={item.cartKey}>
        <div className={styles.image}>{item.imageUrl ? <Image src={item.imageUrl} alt="" fill sizes="90px" unoptimized /> : <span>ENTRE LÍNEAS</span>}</div>
        <div className={styles.itemInfo}><small>{item.categoryName}</small><h2>{item.name}</h2><strong>{money.format(item.price)}</strong></div>
        {item.variantLabel && <small>{item.variantLabel}</small>}<label className={styles.quantity}>Cantidad<input aria-label={`Cantidad de ${item.name}`} type="number" min="1" max={item.unlimitedStock ? 50 : item.stock} value={item.quantity} onChange={(event) => setQuantity(item.cartKey, Number(event.target.value))} /></label>
        <strong className={styles.subtotal}>{money.format(item.price * item.quantity)}</strong>
        <button className={styles.remove} type="button" onClick={() => removeFromCart(item.cartKey)} aria-label={`Quitar ${item.name} del carrito`}>Quitar</button>
        {item.customizationEnabled && <section className={styles.customizationBox}><h3>Personaliza este producto</h3><p>Indica los detalles para que preparemos tu pedido tal como lo necesitas.</p>{item.customizationFields.map((field) => <label key={field}>{field}<input maxLength={200} required value={customizationData[item.cartKey]?.[field] ?? ""} onChange={(event) => setCustomizationData((current) => ({ ...current, [item.cartKey]: { ...current[item.cartKey], [field]: event.target.value } }))}/></label>)}<label>Imagen o foto de referencia{item.customizationImageRequired && <span> · requerida</span>}<input type="file" accept="image/jpeg,image/png,image/webp" required={item.customizationImageRequired} onChange={(event) => setReferenceFiles((current) => ({ ...current, [item.cartKey]: event.target.files?.[0] ?? null }))}/><small>JPG, PNG o WebP · máximo 5 MB.</small></label></section>}
      </article>)}</div>
      {order ? <section className={styles.checkoutBox} aria-live="polite"><MocaPurchaseCelebration key={order.id}/><h3 role="status">¡Gracias por tu compra!</h3><p className={styles.eyebrow}>ESTADO DEL PEDIDO</p><h2>Pedido {order.id.slice(0, 8)}</h2><OrderStatusMessage status={order.status}/><p>Total: <strong>{money.format(order.total)}</strong></p>{order.status !== "pending" ? null : order.paymentMethod === "breb_transfer" ? <><p>Escanea el QR para transferir el total exacto. </p><div className={styles.paymentQrCard}><Image className={styles.paymentQrImage} src="/images/payments/breb-jesus-gamez.png" alt="QR de Bre-B para Jesús Gamez, llave @3022164230" width={380} height={580} priority/><div className={styles.paymentQrCopy}><strong>Paga con QR Bre-B</strong><p>Escanéalo desde tu aplicación bancaria o billetera compatible.</p><small>Destino: Jesús Gámez · Llave @3022164230</small></div></div><p className={styles.paymentNote}>También puedes enviar el dinero a cualquiera de estas llaves Bre-B.</p><div className={styles.paymentKeyList}>{["302 216 4230", "@3022164230", "300 908 5228", "@3009085228", "@NAK019", "@JQM354"].map((key) => <div className={styles.paymentKey} key={key}><strong>{key}</strong></div>)}</div><p className={styles.paymentNote}>Antes de confirmar el envío, revisa que el titular o receptor indicado por tu banco sea Jesús Gámez o Alison Matute.</p>{orderMessage && <p role="status">{orderMessage}</p>}<button className={styles.primary} type="button" onClick={reportTransfer} disabled={busy || transferReported}>{transferReported ? "Pago reportado" : busy ? "Enviando aviso…" : "Ya realicé el pago"}</button></> : null}{order.status === "pending" && <button className={styles.cancelOrder} type="button" onClick={cancelOrder} disabled={busy}>Cancelar la compra</button>}<p className={styles.checkoutNote}>El equipo revisará tu pedido. Consulta las actualizaciones en Notificaciones.</p><Link href="/notificaciones">Ver mis notificaciones →</Link></section> : <form className={styles.checkoutLayout} action={placeOrder}>
        <div className={styles.checkoutBox}>
        <p className={styles.eyebrow}>ENTREGA Y PAGO</p><h2>Completa tu pedido</h2>
        {authStatus === "signed-out" && <p className={styles.checkoutError} role="alert">Debes iniciar sesión para realizar una compra. <Link href="/auth">Iniciar sesión</Link></p>}
        {authStatus === "signed-in" && <p className={styles.checkoutNote}>Precargamos tus datos del perfil. Puedes editarlos para este pedido si es un regalo o se enviará a otra persona.</p>}
        <label>Nombre completo<input name="customerName" value={customerName} onChange={(event) => setCustomerName(event.target.value)} required minLength={2} maxLength={120} autoComplete="name" disabled={authStatus !== "signed-in"} /></label>
        <label>Teléfono de contacto<input name="customerPhone" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} required minLength={7} maxLength={30} autoComplete="tel" disabled={authStatus !== "signed-in"} /></label>
        <label>Dirección de entrega<input name="address" value={address} onChange={(event) => setAddress(event.target.value)} required minLength={5} maxLength={500} autoComplete="street-address" disabled={authStatus !== "signed-in"} /></label>
        <DeliveryZonePicker zones={zones} onSelectionChange={setSelectedZone}/>
        <fieldset><legend>Forma de pago</legend><label><input type="radio" name="payment" checked={paymentMethod === "cash_on_delivery"} onChange={() => setPaymentMethod("cash_on_delivery")} /> Contraentrega</label><label><input type="radio" name="payment" checked={paymentMethod === "breb_transfer"} onChange={() => setPaymentMethod("breb_transfer")} /> Transferencia manual por Bre-B</label></fieldset>
        {paymentMethod === "breb_transfer" ? <p className={styles.checkoutNote}>La transferencia queda pendiente de verificación. Te mostraremos las llaves Bre-B al registrar el pedido. PSE todavía no está disponible.</p> : <p className={styles.checkoutNote}>El domicilio se suma según la zona seleccionada y se paga al recibir.</p>}
        {message && <p className={styles.checkoutError} role="alert">{message}{message.includes("Inicia sesión") ? <> <Link href="/auth">Iniciar sesión</Link></> : null}</p>}
        </div>
        <aside className={styles.checkoutSummary} aria-live="polite">
          <p className={styles.eyebrow}>RESUMEN</p><h2>Resumen del pedido</h2>
          <div><span>Subtotal de productos</span><strong>{money.format(total)}</strong></div>
          <div><span>Domicilio{selectedZone ? ` · ${selectedZone.name}` : ""}</span><strong>{selectedZone ? Number(selectedZone.fee) === 0 ? "Gratis" : money.format(selectedZone.fee) : "Elige una zona"}</strong></div>
          <div className={styles.checkoutGrandTotal}><span>Total</span><strong>{selectedZone ? money.format(total + Number(selectedZone.fee)) : "Por calcular"}</strong></div>
          {!selectedZone && <small>Selecciona tu zona para ver el total con domicilio.</small>}
        </aside>
        <button className={`${styles.primary} ${styles.checkoutSubmit}`} type="submit" disabled={busy || !zones.length || authStatus !== "signed-in"}>{authStatus === "loading" ? "Cargando tus datos…" : busy ? "Registrando pedido…" : "Confirmar pedido"}</button>
      </form>}
    </>}
  </main>;
}
