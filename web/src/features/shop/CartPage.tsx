"use client";

import Link from "next/link";
import Image from "next/image";
import { useShopState } from "./ShopStateProvider";
import styles from "./shop.module.css";

const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export function CartPage() {
  const { cart, setQuantity, removeFromCart } = useShopState();
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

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
      <section className={styles.summary}><p><span>Subtotal</span><strong>{money.format(total)}</strong></p><small>El carrito conserva tu selección en este navegador. El pago y la confirmación del pedido se habilitarán cuando definamos los métodos de pago y entrega.</small><Link className={styles.back} href="/#categorias">Seguir comprando</Link></section>
    </>}
  </main>;
}
