"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { loadPublicCatalog } from "./actions";
import { deliveryLabel, quoteWhatsAppUrl } from "./quote";
import type { CatalogCategory, CatalogProduct } from "./data";
import { useShopState } from "@/features/shop/ShopStateProvider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { FaEnvelope, FaInstagram, FaWhatsapp } from "react-icons/fa";
import styles from "./papeleria.module.css";

const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export function PapeleriaPage({ onBack, backHref, initialSearchQuery = "", initialCategorySlug = "", initialOnlyOffers = false, categoryTitle = "Papelería" }: { onBack?: () => void; backHref?: string; initialSearchQuery?: string; initialCategorySlug?: string; initialOnlyOffers?: boolean; categoryTitle?: string }) {
  const shop = useShopState();
  const [filter, setFilter] = useState("Todo");
  const [secondaryFilter, setSecondaryFilter] = useState("");
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [sortOrder, setSortOrder] = useState<"name" | "price-asc" | "price-desc">("name");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [query, setQuery] = useState(initialSearchQuery);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "setup" | "error">("loading");
  const [authPrompt, setAuthPrompt] = useState("");
  const [addedName, setAddedName] = useState("");
  const [pageState, setPageState] = useState({ key: "", page: 1 });
  const [selectedDesigns, setSelectedDesigns] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    loadPublicCatalog().then((result) => {
      if (!active) return;
      if (!result.configured) setState("setup");
      else {
        setProducts(result.products);
        setCategories(result.categories);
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
    setAddedName(product.name);
  }

  const visibleProducts = useMemo(() => products.filter((product) => {
    const matchesRootCategory = !initialCategorySlug || product.rootCategorySlug === initialCategorySlug || product.categorySlug === initialCategorySlug;
    const matchesCategory = (!secondaryFilter || product.secondaryCategorySlug === secondaryFilter) && (filter === "Todo" || product.subcategorySlug === filter);
    const matchesMin = !minPrice || product.price >= Number(minPrice);
    const matchesMax = !maxPrice || product.price <= Number(maxPrice);
    const normalizedQuery = query.trim().toLocaleLowerCase("es");
    const matchesQuery = !normalizedQuery || [product.name, product.variantLabel, product.description, product.categoryName]
      .some((value) => value.toLocaleLowerCase("es").includes(normalizedQuery));
    return matchesRootCategory && matchesCategory && matchesQuery && matchesMin && matchesMax && (!initialOnlyOffers || product.discountPercent > 0);
  }).sort((a, b) => sortOrder === "price-asc" ? a.price - b.price || a.name.localeCompare(b.name, "es") : sortOrder === "price-desc" ? b.price - a.price || a.name.localeCompare(b.name, "es") : a.name.localeCompare(b.name, "es")), [filter, secondaryFilter, initialCategorySlug, initialOnlyOffers, products, query, minPrice, maxPrice, sortOrder]);
  const pageKey = JSON.stringify([filter, secondaryFilter, sortOrder, minPrice, maxPrice, query, initialCategorySlug, initialOnlyOffers]);
  const pageCount = Math.max(1, Math.ceil(visibleProducts.length / 48));
  const currentPage = pageState.key === pageKey ? Math.min(pageState.page, pageCount) : 1;
  const pageProducts = visibleProducts.slice((currentPage - 1) * 48, currentPage * 48);
  const root = categories.find((category) => category.slug === initialCategorySlug && !category.parent_id);
  const secondaryCategories = categories.filter((category) => root && category.parent_id === root.id);
  const selectedSecondary = secondaryCategories.find((category) => category.slug === secondaryFilter);
  const subcategories = categories.filter((category) => selectedSecondary ? category.parent_id === selectedSecondary.id : secondaryCategories.some((parent) => parent.id === category.parent_id));

  return (
    <main className={styles.page}>
      {backHref ? <Link className={styles.back} href={backHref}><span aria-hidden="true">←</span> Volver al inicio</Link> : <button className={styles.back} type="button" onClick={onBack}><span aria-hidden="true">←</span> Volver al inicio</button>}
      <div className={styles.catalogHeading}>
        <div>
          <h1>{categoryTitle}</h1>
          <p className={styles.intro}>{categoryTitle === "Papelería" ? "Ideas, organización y pequeños detalles para acompañar tus días." : "Explora los productos disponibles en esta categoría."}</p>
        </div>
        {initialCategorySlug === "decoracion-y-eventos" && <a className={styles.decorContact} href="https://wa.me/573022164230?text=Hola%2C%20me%20interesan%20sus%20servicios%20de%20decoraci%C3%B3n." target="_blank" rel="noreferrer">
          <FaWhatsapp aria-hidden="true"/><span><strong>¿Necesitas un servicio de decoración?</strong><small>Contáctanos por WhatsApp →</small></span>
        </a>}
      </div>
      <form className={styles.catalogSearch} role="search" onSubmit={(event) => event.preventDefault()}><input aria-label="Buscar productos" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Busca el producto que desees…" />{query && <button type="button" onClick={() => setQuery("")}>Limpiar</button>}</form>
      {secondaryCategories.length > 0 && <div className={styles.filterLevels}>
        <div><div className={styles.filters} role="group" aria-label="Filtrar por colección"><button className={!secondaryFilter ? styles.activeFilter : ""} type="button" onClick={() => { setSecondaryFilter(""); setFilter("Todo"); }}>Todas</button>{secondaryCategories.map((category) => <button className={secondaryFilter === category.slug ? styles.activeFilter : ""} key={category.id} type="button" onClick={() => { setSecondaryFilter(category.slug); setFilter("Todo"); }}>{category.name}</button>)}</div></div>
      </div>}
      {subcategories.length > 0 && <div className={styles.filterLevels}><div className={styles.filters} role="group" aria-label="Filtrar por tipo">{[{ slug: "Todo", name: "Todas" }, ...subcategories].map((category) => <button className={filter === category.slug ? styles.activeFilter : ""} key={category.slug} type="button" onClick={() => setFilter(category.slug)}>{category.name}</button>)}</div></div>}
      <div className={styles.priceFilters} aria-label="Filtrar por precio">
        <label>Ordenar por<select aria-label="Ordenar productos" value={sortOrder} onChange={(event) => setSortOrder(event.target.value as "name" | "price-asc" | "price-desc")}><option value="name">Nombre (A–Z)</option><option value="price-asc">Precio: menor a mayor</option><option value="price-desc">Precio: mayor a menor</option></select></label>
        <span>Precio (COP)</span>
        <label>Desde<input aria-label="Precio mínimo" type="number" min="0" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} placeholder="0" /></label>
        <label>Hasta<input aria-label="Precio máximo" type="number" min="0" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} placeholder="Sin límite" /></label>
        {(minPrice || maxPrice) && <button type="button" onClick={() => { setMinPrice(""); setMaxPrice(""); }}>Limpiar precio</button>}
      </div>
      {addedName && <div className={styles.cartNotice} role="status"><span>Agregaste {addedName} al carrito.</span><Link href="/carrito">Ver mi carrito →</Link><button type="button" aria-label="Cerrar aviso" onClick={() => setAddedName("")}>×</button></div>}
      {authPrompt && <p className={styles.authPrompt} role="alert">{authPrompt} <a href="/auth">Iniciar sesión</a></p>}

      {state === "loading" ? <p className={styles.message}>Cargando catálogo…</p> : null}
      {state === "setup" ? <section className={styles.empty}><span aria-hidden="true">✳</span><h2>La tienda está preparando su catálogo.</h2><p>En cuanto conectemos la base de datos, aquí aparecerán los productos disponibles.</p></section> : null}
      {state === "error" ? <section className={styles.empty}><h2>No pudimos cargar el catálogo.</h2><p>Vuelve a intentarlo en unos minutos.</p></section> : null}
      {state === "ready" && visibleProducts.length === 0 ? <section className={styles.empty}><span aria-hidden="true">✳</span><h2>{initialOnlyOffers && !query && !minPrice && !maxPrice ? "No tenemos ofertas por el momento." : query || filter !== "Todo" || minPrice || maxPrice ? "No encontramos resultados." : "Estamos preparando algo bonito."}</h2><p>{initialOnlyOffers && !query && !minPrice && !maxPrice ? "Vuelve pronto para descubrir nuevos productos con descuento." : query || filter !== "Todo" || minPrice || maxPrice ? "Prueba otra búsqueda o ajusta los filtros." : "Pronto encontrarás aquí nuevos productos de Entre Líneas."}</p></section> : null}
      {state === "ready" && visibleProducts.length > 0 ? <div className={styles.products}>{pageProducts.map((product) => { const selectedId = selectedDesigns[product.id] ?? product.designs.find((design) => product.unlimitedStock || design.stock > 0)?.id ?? product.designs[0]?.id; const design = product.designs.find((item) => item.id === selectedId); const available = design ? design.stock : product.designs.length ? 0 : product.stock; const imageUrl = design?.imageUrl ?? product.imageUrl; const originalPrice = design?.price ?? product.originalPrice; const price = Math.round(originalPrice * (1 - product.discountPercent / 100)); return <article className={`${styles.product} ${!product.deliveryAvailable || (!product.unlimitedStock && available < 1) ? styles.outOfStock : ""}`} key={product.id}>
        <Link className={styles.art} href={`/productos/${product.id}${initialCategorySlug ? `?categoria=${encodeURIComponent(initialCategorySlug)}` : ""}`}>{(!product.deliveryAvailable || (!product.unlimitedStock && available < 1)) && <span className={styles.stockBadge}>{!product.deliveryAvailable ? "NO DISPONIBLE" : "AGOTADO"}</span>}{imageUrl ? <Image src={imageUrl} alt={product.name} fill sizes="(max-width: 660px) 50vw, 25vw" unoptimized /> : <span>ENTRE LÍNEAS</span>}</Link>
        <div className={styles.productInfo}><small>{product.categoryName}</small><h2><Link href={`/productos/${product.id}${initialCategorySlug ? `?categoria=${encodeURIComponent(initialCategorySlug)}` : ""}`}>{product.name}</Link></h2>{product.designs.length > 0 ? <label className={styles.designPicker}>Diseño<select value={selectedId} onChange={(event) => setSelectedDesigns((current) => ({ ...current, [product.id]: event.target.value }))}>{product.designs.map((item) => <option key={item.id} value={item.id} disabled={!product.unlimitedStock && item.stock < 1}>{item.name}{product.unlimitedStock ? " · Al pedido" : item.stock < 1 ? " · Agotado" : ` · ${item.stock} disponibles`}</option>)}</select></label> : product.variantLabel && <p className={styles.variant}>{product.variantLabel}</p>}{product.description && <p>{product.description}</p>}<p>{!product.deliveryAvailable ? "No disponible por el momento" : product.quoteRequired ? "Precio según diseño" : deliveryLabel(product.leadBusinessDays)}</p>{product.quoteRequired ? <strong>Precio a cotizar</strong> : product.discountPercent > 0 ? <div className={styles.salePrice}><del>{money.format(originalPrice)}</del><strong>{money.format(price)}</strong><span>{product.discountPercent}% menos</span></div> : <strong>{money.format(price)}</strong>}<div className={styles.productActions}>{!product.deliveryAvailable ? <button type="button" className={styles.addToCart} disabled>No disponible</button> : product.quoteRequired ? <a className={styles.addToCart} href={quoteWhatsAppUrl(product.name)} target="_blank" rel="noreferrer">Contactar a WhatsApp</a> : <button type="button" className={styles.addToCart} disabled={!product.unlimitedStock && available < 1} onClick={() => void addProduct(product, design?.id)}>{product.unlimitedStock || available > 0 ? "Agregar al carrito" : "No disponible"}</button>}<button type="button" className={styles.favoriteButton} aria-label={shop.isFavorite(product.id) ? `Quitar ${product.name} de favoritos` : `Agregar ${product.name} a favoritos`} aria-pressed={shop.isFavorite(product.id)} onClick={() => shop.toggleFavorite(product)}>{shop.isFavorite(product.id) ? "♥" : "♡"}</button></div></div>
      </article>; })}</div> : null}
      {state === "ready" && pageCount > 1 && <nav className={styles.pagination} aria-label="Páginas del catálogo">
        <button type="button" disabled={currentPage === 1} onClick={() => setPageState({ key: pageKey, page: currentPage - 1 })}>Anterior</button>
        <span>Página {currentPage} de {pageCount} · {visibleProducts.length} productos</span>
        <button type="button" disabled={currentPage === pageCount} onClick={() => setPageState({ key: pageKey, page: currentPage + 1 })}>Siguiente</button>
      </nav>}
      <section className={styles.contact} id="contacto-catalogo" aria-labelledby="papeleria-contacto">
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
