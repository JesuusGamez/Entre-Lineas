"use client";

import Image from "next/image";
import Link from "next/link";
import { useShopState } from "./ShopStateProvider";
import { NotificationBell } from "./NotificationBell";
import styles from "./store-header.module.css";

export function StoreHeader() {
  const { cartCount, favorites } = useShopState();
  return <header className={styles.header}>
    <Link className={styles.brand} href="/" aria-label="Entre Líneas, inicio">
      <Image src="/images/aje-mark.png" alt="" width={54} height={54}/>
      <span><strong>ENTRE LÍNEAS</strong><small>CONCEPT STORE</small></span>
    </Link>
    <nav className={styles.actions} aria-label="Accesos de la tienda">
      <NotificationBell className={styles.icon}/>
      <Link className={styles.icon} href="/favoritos" aria-label="Favoritos">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 4 13C-1 7 7 1 12 7c5-6 13 0 8 6l-8 8Z"/></svg>
        {favorites.length > 0 && <i>{favorites.length}</i>}
      </Link>
      <Link className={styles.icon} href="/carrito" aria-label="Carrito">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 3h3l3 14h12l3-10H6M10 21h.1M19 21h.1"/></svg><i>{cartCount}</i>
      </Link>
      <Link className={styles.icon} href="/auth" aria-label="Mi cuenta">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M3 22v-3a7 7 0 0 1 7-7h4a7 7 0 0 1 7 7v3Z"/></svg>
      </Link>
    </nav>
  </header>;
}
