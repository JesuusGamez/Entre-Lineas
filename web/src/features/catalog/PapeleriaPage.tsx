"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { loadPublicCatalog } from "./actions";
import type { CatalogProduct } from "./data";
import { useShopState } from "@/features/shop/ShopStateProvider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { FaEnvelope, FaInstagram, FaWhatsapp } from "react-icons/fa";
import styles from "./papeleria.module.css";

const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export function PapeleriaPage({ onBack, initialSearchQuery = "", initialCategorySlug = "", initialOnlyOffers = false, categoryTitle = "Papelería" }: { onBack: () => void; initialSearchQuery?: string; initialCategorySlug?: string; initialOnlyOffers?: boolean; categoryTitle?: string }) {
  const shop = useShopState();
  const [filter, setFilter] = useState("Todo");
  const [sortOrder, setSortOrder] = useState<"name" | "price-asc" | "price-desc">("name");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [query, setQuery] = useState(initialSearchQuery);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "setup" | "error">("loading");
  const [authPrompt, setAuthPrompt] = useState("");
  const [selectedDesigns, setSelectedDesigns] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    loadPublicCatalog().then((result) => {
      if (!active) return;
      if (!result.configured) setState("setup");
      else {
        setProducts(result.products);
        setState("ready");
      }
    }).catch(() => {
      if (active) setState("error");
    });
    return () => { active = false; };
  }, []);

  async function addProduct(product: CatalogProduct, designId?: string) {
    const supabase = createSupabaseBrowserClient();
    const { data: { user } } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
    if (!user) {
      setAuthPrompt("Inicia sesión para agregar productos al carrito y hacer tu compra.");
      return;
    }
    setAuthPrompt("");
    shop.addToCart(product, designId);
  }

  const visibleProducts = useMemo(() => products.filter((product) => {
    const matchesRootCategory = !initialCategorySlug || product.rootCategorySlug === initialCategorySlug || product.categorySlug === initialCategorySlug;
    const matchesCategory = filter === "Todo" || product.categoryName === filter;
    const matchesMin = !minPrice || product.price >= Number(minPrice);
    const matchesMax = !maxPrice || product.price <= Number(maxPrice);
    const normalizedQuery = query.trim().toLocaleLowerCase("es");
    const matchesQuery = !normalizedQuery || [product.name, product.variantLabel, product.description, product.categoryName]
      .some((value) => value.toLocaleLowerCase("es").includes(normalizedQuery));
    return matchesRootCategory && matchesCategory && matchesQuery && matchesMin && matchesMax && (!initialOnlyOffers || product.discountPercent > 0);
  }).sort((a, b) => sortOrder === "price-asc" ? a.price - b.price || a.name.localeCompare(b.name, "es") : sortOrder === "price-desc" ? b.price - a.price || a.name.localeCompare(b.name, "es") : a.name.localeCompare(b.name, "es")), [filter, initialCategorySlug, initialOnlyOffers, products, query, minPrice, maxPrice, sortOrder]);
  const categoryProducts = useMemo(() => products.filter((product) => !initialCategorySlug || product.rootCategorySlug === initialCategorySlug || product.categorySlug === initialCategorySlug), [initialCategorySlug, products]);
  const sections = ["Todo", ...Array.from(new Set(categoryProducts.map((product) => product.categoryName))).sort((a, b) => a.localeCompare(b, "es"))];

  return (
    <main className={styles.page}>
      <button className={styles.back} type="button" onClick={onBack}>← Volver al inicio</button>
      <p className={styles.eyebrow}>ENTRE LÍNEAS · CONCEPT STORE</p>
      <h1>{categoryTitle}</h1>
      <p className={styles.intro}>{categoryTitle === "Papelería" ? "Ideas, organización y pequeños detalles para acompañar tus días." : "Explora los productos disponibles en esta categoría."}</p>
      <form className={styles.catalogSearch} role="search" onSubmit={(event) => event.preventDefault()}><input aria-label="Buscar en papelería" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar cuadernos, agendas, escritura…" />{query && <button type="button" onClick={() => setQuery("")}>Limpiar</button>}</form>
      <div className={styles.filters} aria-label="Secciones de papelería">
        {sections.map((section) => <button className={filter === section ? styles.activeFilter : ""} key={section} type="button" onClick={() => setFilter(section)}>{section}</button>)}
      </div>
      <div className={styles.priceFilters} aria-label="Filtrar por precio">
        <label>Ordenar por<select aria-label="Ordenar productos" value={sortOrder} onChange={(event) => setSortOrder(event.target.value as "name" | "price-asc" | "price-desc")}><option value="name">Nombre (A–Z)</option><option value="price-asc">Precio: menor a mayor</option><option value="price-desc">Precio: mayor a menor</option></select></label>
        <span>Precio (COP)</span>
        <label>Desde<input aria-label="Precio mínimo" type="number" min="0" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} placeholder="0" /></label>
        <label>Hasta<input aria-label="Precio máximo" type="number" min="0" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} placeholder="Sin límite" /></label>
        {(minPrice || maxPrice) && <button type="button" onClick={() => { setMinPrice(""); setMaxPrice(""); }}>Limpiar precio</button>}
      </div>
      {authPrompt && <p className={styles.authPrompt} role="alert">{authPrompt} <a href="/auth">Iniciar sesión</a></p>}

      {state === "loading" ? <p className={styles.message}>Cargando papelería…</p> : null}
      {state === "setup" ? <section className={styles.empty}><span aria-hidden="true">✳</span><h2>La tienda está preparando su catálogo.</h2><p>En cuanto conectemos la base de datos, aquí aparecerán los productos disponibles.</p></section> : null}
      {state === "error" ? <section className={styles.empty}><h2>No pudimos cargar el catálogo.</h2><p>Vuelve a intentarlo en unos minutos.</p></section> : null}
      {state === "ready" && visibleProducts.length === 0 ? <section className={styles.empty}><span aria-hidden="true">✳</span><h2>{initialOnlyOffers && !query && !minPrice && !maxPrice ? "No tenemos ofertas por el momento." : query || filter !== "Todo" || minPrice || maxPrice ? "No encontramos resultados." : "Estamos preparando algo bonito."}</h2><p>{initialOnlyOffers && !query && !minPrice && !maxPrice ? "Vuelve pronto para descubrir nuevos productos con descuento." : query || filter !== "Todo" || minPrice || maxPrice ? "Prueba otra búsqueda o ajusta los filtros." : "Pronto encontrarás aquí la colección de papelería de Entre Líneas."}</p></section> : null}
      {state === "ready" && visibleProducts.length > 0 ? <div className={styles.products}>{visibleProducts.map((product) => { const selectedId = selectedDesigns[product.id] ?? product.designs.find((design) => design.stock > 0)?.id ?? product.designs[0]?.id; const design = product.designs.find((item) => item.id === selectedId); const available = design ? design.stock : product.designs.length ? 0 : product.stock; const imageUrl = design?.imageUrl ?? product.imageUrl; return <article className={`${styles.product} ${available < 1 ? styles.outOfStock : ""}`} key={product.id}>
        <div className={styles.art}>{available < 1 && <span className={styles.stockBadge}>AGOTADO</span>}{imageUrl ? <Image src={imageUrl} alt={product.name} fill sizes="(max-width: 660px) 50vw, 25vw" unoptimized /> : <span>ENTRE LÍNEAS</span>}</div>
        <div className={styles.productInfo}><small>{product.categoryName}</small><h2>{product.name}</h2>{product.designs.length > 0 ? <label className={styles.designPicker}>Diseño<select value={selectedId} onChange={(event) => setSelectedDesigns((current) => ({ ...current, [product.id]: event.target.value }))}>{product.designs.map((item) => <option key={item.id} value={item.id} disabled={item.stock < 1}>{item.name}{item.stock < 1 ? " · Agotado" : ` · ${item.stock} disponibles`}</option>)}</select></label> : product.variantLabel && <p className={styles.variant}>{product.variantLabel}</p>}{product.description && <p>{product.description}</p>}{product.discountPercent > 0 ? <div className={styles.salePrice}><del>{money.format(product.originalPrice)}</del><strong>{money.format(product.price)}</strong><span>{product.discountPercent}% menos</span></div> : <strong>{money.format(product.price)}</strong>}<div className={styles.productActions}><button type="button" className={styles.addToCart} disabled={available < 1} onClick={() => void addProduct(product, design?.id)}>{available > 0 ? "Agregar al carrito" : "No disponible"}</button><button type="button" className={styles.favoriteButton} aria-label={shop.isFavorite(product.id) ? `Quitar ${product.name} de favoritos` : `Agregar ${product.name} a favoritos`} aria-pressed={shop.isFavorite(product.id)} onClick={() => shop.toggleFavorite(product)}>{shop.isFavorite(product.id) ? "♥" : "♡"}</button></div></div>
      </article>; })}</div> : null}
      <section className={styles.contact} aria-labelledby="papeleria-contacto">
        <p className={styles.eyebrow}>¿NECESITAS AYUDA?</p>
        <h2 id="papeleria-contacto">Estamos para ayudarte</h2>
        <div>
          <a href="mailto:entrelineasaj@gmail.com"><FaEnvelope aria-hidden="true"/><span>entrelineasaj@gmail.com</span></a>
          <a href="https://instagram.com/entrelineasaj" target="_blank" rel="noreferrer"><FaInstagram aria-hidden="true"/><span>@entrelineasaj</span></a>
          <a href="https://wa.me/573022164230" target="_blank" rel="noreferrer"><FaWhatsapp aria-hidden="true"/><span>302 216 4230</span></a>
          <a href="https://wa.me/573045901788" target="_blank" rel="noreferrer"><FaWhatsapp aria-hidden="true"/><span>304 590 1788</span></a>
        </div>
      </section>
    </main>
  );
}
