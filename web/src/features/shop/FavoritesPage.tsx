"use client";

import Link from "next/link";
import Image from "next/image";
import { quoteWhatsAppUrl } from "@/features/catalog/quote";
import { useShopState } from "./ShopStateProvider";
import styles from "./shop.module.css";

const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export function FavoritesPage() {
  const { favorites, removeFavorite, addToCart } = useShopState();
  return <main className={styles.page}>
    <Link className={styles.back} href="/#categorias">← Seguir explorando</Link>
    <p className={styles.eyebrow}>ENTRE LÍNEAS · GUARDADOS</p>
    <h1>Tus favoritos</h1>
    {favorites.length === 0 ? <section className={styles.empty}><span aria-hidden="true">♡</span><h2>Aún no tienes favoritos.</h2><p>Guarda los productos que te gusten para encontrarlos fácilmente.</p><Link className={styles.primary} href="/#categorias">Explorar la tienda</Link></section> : <div className={styles.favorites}>{favorites.map((product) => <article className={styles.favorite} key={product.id}>
      <Link className={styles.image} href={`/productos/${product.id}`}>{product.imageUrl ? <Image src={product.imageUrl} alt={product.name} fill sizes="100px" unoptimized /> : <span>ENTRE LÍNEAS</span>}</Link>
      <div className={styles.favoriteInfo}><small>{product.categoryName}</small><h2><Link href={`/productos/${product.id}`}>{product.name}</Link></h2><strong>{product.quoteRequired || product.customizationEnabled ? "Precio a cotizar" : money.format(product.price)}</strong></div>
      <div className={styles.favoriteActions}>{product.deliveryAvailable === false ? <span>No disponible</span> : product.quoteRequired || product.customizationEnabled ? <a className={styles.primary} href={quoteWhatsAppUrl(product.name)} target="_blank" rel="noreferrer">Contactar a WhatsApp</a> : <Link className={styles.primary} href={`/productos/${product.id}`}>Ver producto</Link>}<button className={styles.remove} type="button" onClick={() => removeFavorite(product.id)}>Quitar de favoritos</button></div>
    </article>)}</div>}
  </main>;
}
