"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useShopState } from "./ShopStateProvider";
import { loadDeliveryZones, submitStoreOrder, type DeliveryZone } from "./actions";
import styles from "./shop.module.css";

const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export function CartPage() {
  const { cart, setQuantity, removeFromCart, clearCart } = useShopState();
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"cash_on_delivery" | "breb_transfer">("cash_on_delivery");
  const [message, setMessage] = useState("");
  const [order, setOrder] = useState<{ id: string; total: number; paymentMethod: "cash_on_delivery" | "breb_transfer" } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadDeliveryZones().then(setZones); }, []);
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  async function placeOrder(formData: FormData) {
    setBusy(true);
    setMessage("");
    const result = await submitStoreOrder({
      lines: cart.map((item) => ({ productId: item.id, quantity: item.quantity })),
      zoneId: String(formData.get("zoneId") ?? ""),
      customerName: String(formData.get("customerName") ?? ""),
      customerPhone: String(formData.get("customerPhone") ?? ""),
      address: String(formData.get("address") ?? ""),
      paymentMethod,
    });
    setBusy(false);
    if (!result.success) { setMessage(result.message); return; }
    setOrder({ id: result.orderId, total: result.total, paymentMethod: result.paymentMethod });
    clearCart();
  }

  return <main className={styles.page}>
    <Link className={styles.back} href="/#categorias">← Seguir comprando</Link>
    <p className={styles.eyebrow}>ENTRE LÍNEAS · TU SELECCIÓN</p>
    <h1>Tu carrito</h1>
    {cart.length === 0 ? <section className={styles.empty}><span aria-hidden="true">♧</span><h2>Tu carrito está vacío.</h2><p>Cuando agregues productos de papelería, aparecerán aquí.</p><Link className={styles.primary} href="/#categorias">Explorar la tienda</Link></section> : <>
      <div className={styles.items}>{cart.map((item) => <article className={styles.item} key={item.id}>
        <div className={styles.image}>{item.imageUrl ? <Image src={item.imageUrl} alt="" fill sizes="90px" unoptimized /> : <span>ENTRE LÍNEAS</span>}</div>
        <div className={styles.itemInfo}><small>{item.categoryName}</small><h2>{item.name}</h2><strong>{money.format(item.price)}</strong></div>
        <label className={styles.quantity}>Cantidad<input aria-label={`Cantidad de ${item.name}`} type="number" min="1" max={item.stock} value={item.quantity} onChange={(event) => setQuantity(item.id, Number(event.target.value))} /></label>
        <strong className={styles.subtotal}>{money.format(item.price * item.quantity)}</strong>
        <button className={styles.remove} type="button" onClick={() => removeFromCart(item.id)} aria-label={`Quitar ${item.name} del carrito`}>Quitar</button>
      </article>)}</div>
      <section className={styles.summary}><p><span>Subtotal estimado</span><strong>{money.format(total)}</strong></p><small>El precio final y el inventario se vuelven a validar al confirmar.</small></section>
      {order ? <section className={styles.checkoutBox} aria-live="polite"><p className={styles.eyebrow}>PEDIDO REGISTRADO</p><h2>Gracias por tu compra</h2><p>Número de pedido: <strong>{order.id}</strong></p><p>Total confirmado: <strong>{money.format(order.total)}</strong></p>{order.paymentMethod === "breb_transfer" ? <><p>Transfiere por Bre-B a una de estas llaves (teléfono) y espera confirmación del pago:</p><div className={styles.paymentKey}><strong>302 216 4230</strong><span>Jesús Gámez</span></div><div className={styles.paymentKey}><strong>304 590 1788</strong><span>Alison Matute</span></div></> : <p>El pago es contraentrega. Te contactaremos para confirmar el envío.</p>}<div className={styles.orderContact}><a href={`mailto:entrelineasaj@gmail.com?subject=${encodeURIComponent(`Pedido ${order.id}`)}&body=${encodeURIComponent(`Hola, comparto mi pedido ${order.id} por ${money.format(order.total)}.`)}`}>Avisar por correo</a><a href={`https://wa.me/573022164230?text=${encodeURIComponent(`Hola, acabo de hacer el pedido ${order.id} por ${money.format(order.total)}.`)}`} target="_blank" rel="noreferrer">Avisar a Jesús por WhatsApp</a><a href={`https://wa.me/573045901788?text=${encodeURIComponent(`Hola, acabo de hacer el pedido ${order.id} por ${money.format(order.total)}.`)}`} target="_blank" rel="noreferrer">Avisar a Alison por WhatsApp</a></div></section> : <form className={styles.checkoutBox} action={placeOrder}>
        <p className={styles.eyebrow}>ENTREGA Y PAGO</p><h2>Completa tu pedido</h2>
        <label>Nombre completo<input name="customerName" required minLength={2} maxLength={120} autoComplete="name" /></label>
        <label>Teléfono de contacto<input name="customerPhone" required minLength={7} maxLength={30} autoComplete="tel" /></label>
        <label>Dirección de entrega<input name="address" required minLength={5} maxLength={500} autoComplete="street-address" /></label>
        <label>Zona de entrega<select name="zoneId" required defaultValue=""><option value="" disabled>{zones.length ? "Selecciona tu zona" : "Zonas aún no configuradas"}</option>{zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name} · {money.format(zone.fee)}</option>)}</select></label>
        <fieldset><legend>Forma de pago</legend><label><input type="radio" name="payment" checked={paymentMethod === "cash_on_delivery"} onChange={() => setPaymentMethod("cash_on_delivery")} /> Contraentrega</label><label><input type="radio" name="payment" checked={paymentMethod === "breb_transfer"} onChange={() => setPaymentMethod("breb_transfer")} /> Transferencia manual por Bre-B</label></fieldset>
        {paymentMethod === "breb_transfer" ? <p className={styles.checkoutNote}>La transferencia queda pendiente de verificación. Te mostraremos las llaves Bre-B al registrar el pedido. PSE todavía no está disponible.</p> : <p className={styles.checkoutNote}>El domicilio se suma según la zona seleccionada y se paga al recibir.</p>}
        {message && <p className={styles.checkoutError} role="alert">{message}{message.includes("Inicia sesión") ? <> <Link href="/auth">Iniciar sesión</Link></> : null}</p>}
        <button className={styles.primary} type="submit" disabled={busy || !zones.length}>{busy ? "Registrando pedido…" : "Confirmar pedido"}</button>
      </form>}
    </>}
  </main>;
}
