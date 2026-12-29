"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useShopState } from "@/features/shop/ShopStateProvider";
import { deliveryLabel, quoteWhatsAppUrl } from "./quote";
import type { CatalogProduct } from "./data";
import styles from "./product-detail.module.css";

const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export function ProductDetail({ product, gallery, backCategory }: { product: CatalogProduct; gallery: string[]; backCategory: string | null }) {
  const shop = useShopState();
  const [designId, setDesignId] = useState(product.designs.find((design) => product.unlimitedStock || design.stock > 0)?.id ?? product.designs[0]?.id ?? "");
  const design = product.designs.find((item) => item.id === designId);
  const images = [...new Set([design?.imageUrl, product.imageUrl, ...gallery, ...product.designs.map((item) => item.imageUrl)].filter((url): url is string => Boolean(url)))];
  const [imageIndex, setImageIndex] = useState(0);
  const [message, setMessage] = useState("");
  const available = design ? design.stock : product.stock;
  const originalPrice = design?.price ?? product.originalPrice;
  const price = Math.round(originalPrice * (1 - product.discountPercent / 100));
  const backHref = backCategory ? `/catalogo/${encodeURIComponent(backCategory)}` : "/#categorias";

  async function addToCart() {
    const client = createSupabaseBrowserClient();
    const { data: { user } } = client ? await client.auth.getUser() : { data: { user: null } };
    if (!user) { setMessage("Inicia sesión para agregar este producto al carrito."); return; }
    shop.addToCart(product, design?.id);
    setMessage("Producto agregado al carrito.");
  }

  function selectDesign(id: string) {
    setDesignId(id);
    setImageIndex(0);
    setMessage("");
  }

  return <main className={styles.page}>
    <Link className={styles.back} href={backHref}>← Volver al catálogo</Link>
    <div className={styles.layout}>
      <section className={styles.gallery} aria-label="Fotos del producto">
        <div className={styles.mainImage}>
          {images.length ? <Image src={images[imageIndex] ?? images[0]} alt={`${product.name} · foto ${imageIndex + 1}`} fill sizes="(max-width: 760px) 100vw, 50vw" unoptimized priority/> : <span>ENTRE LÍNEAS</span>}
        </div>
        {images.length > 1 && <><div className={styles.galleryControls}>
          <button type="button" onClick={() => setImageIndex((index) => (index + images.length - 1) % images.length)} aria-label="Foto anterior">←</button>
          <span>{imageIndex + 1} de {images.length}</span>
          <button type="button" onClick={() => setImageIndex((index) => (index + 1) % images.length)} aria-label="Foto siguiente">→</button>
        </div><div className={styles.thumbnails}>{images.map((url, index) => <button type="button" key={url} aria-label={`Ver foto ${index + 1}`} aria-pressed={index === imageIndex} onClick={() => setImageIndex(index)}><Image src={url} alt="" fill sizes="64px" unoptimized/></button>)}</div></>}
      </section>
      <section className={styles.info}>
        <p className={styles.eyebrow}>{product.categoryName}</p><h1>{product.name}</h1>
        {!product.quoteRequired && product.discountPercent > 0 && <p className={styles.original}><del>{money.format(originalPrice)}</del> · {product.discountPercent}% de descuento</p>}
        <p className={styles.price}>{product.quoteRequired ? "Precio a cotizar" : money.format(price)}</p>
        {product.description && <div><h2>Descripción</h2><p>{product.description}</p></div>}
        {product.variantLabel && <p>Presentación · {product.variantLabel}</p>}
        {product.designs.length > 0 && <label className={styles.design}>Variante o diseño<select value={designId} onChange={(event) => selectDesign(event.target.value)}>{product.designs.map((item) => <option key={item.id} value={item.id} disabled={!product.unlimitedStock && item.stock < 1}>{item.name}{product.unlimitedStock ? " · Al pedido" : item.stock < 1 ? " · Agotado" : ` · ${item.stock} disponibles`}</option>)}</select></label>}
        <p>{!product.deliveryAvailable ? "No disponible por el momento" : product.quoteRequired ? "Cotiza tu diseño por WhatsApp" : !product.unlimitedStock && available < 1 ? "Producto agotado" : deliveryLabel(product.leadBusinessDays)}</p>
        <div className={styles.actions}>{!product.deliveryAvailable ? <button type="button" disabled>No disponible</button> : product.quoteRequired ? <a className={styles.quoteButton} href={quoteWhatsAppUrl(product.name)} target="_blank" rel="noreferrer">Contactar a WhatsApp</a> : <button type="button" disabled={!product.unlimitedStock && available < 1} onClick={() => void addToCart()}>Agregar al carrito</button>}<button type="button" className={styles.favorite} onClick={() => shop.toggleFavorite(product)}>{shop.isFavorite(product.id) ? "♥ Guardado" : "♡ Favorito"}</button></div>
        {message && <p role="status">{message} {message.startsWith("Inicia") ? <Link href="/auth">Iniciar sesión</Link> : <Link className={styles.cartLink} href="/carrito">Ver mi carrito →</Link>}</p>}
        <Link className={styles.back} href={backHref}>Seguir explorando</Link>
      </section>
    </div>
  </main>;
}
