"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { PapeleriaPage } from "@/features/catalog/PapeleriaPage";
import { loadActiveHomeCategories, loadAvailableCategories, loadHomeSlides, type HomeCategory, type HomeSlide, type MenuCategory } from "@/features/catalog/actions";
import { useShopState } from "@/features/shop/ShopStateProvider";
import { NotificationBell } from "@/features/shop/NotificationBell";
import styles from "./page.module.css";

const slides = [
  { image: "/images/hero-scene.jpg", title: "Productos, detalles y servicios en un solo lugar." },
  { image: "/images/hero-2.jpg", title: "Papelería bonita para tus ideas de cada día." },
  { image: "/images/hero-3.jpg", title: "Detalles especiales, elegidos para ti." },
];
const categories = [
  { label: "Joyería y accesorios", slug: "joyeria-y-accesorios", image: "category-jewelry-clean.jpg", soon: false },
  { label: "Moda y vestuario", slug: "moda-y-vestuario", image: "category-fashion-clean.jpg", soon: false },
  { label: "Detalles y regalos", slug: "detalles-y-regalos", image: "category-gifts-clean.jpg", soon: false },
  { label: "Decoración y eventos", slug: "decoracion-y-eventos", image: "category-decor-clean.jpg", soon: false },
  { label: "Papelería", slug: "papeleria", image: "category-stationery-clean.jpg", soon: false },
  { label: "Manualidades y creatividad", slug: "manualidades-y-creatividad", image: "category-crafts-clean.jpg", soon: false },
];
const services = ["Impresión", "Fotocopias", "Escaneo", "Impresión de imágenes y fotografías", "Stickers personalizados"];

function CategoryIcon({ kind }: { kind: string }) {
  const p = kind === "diamond" ? <><path d="M3 9 9 3h8l5 6-10 12L3 9Z"/><path d="m3 9 9 1 10-1M9 3l3 7 5-7m-5 7v12"/></>
    : kind === "shirt" ? <><path d="m8 5 4-2 4 2 5 5-3 4-3-2v10H9V12l-3 2-3-4 5-5Z"/><path d="m8 5 2 6h6l2-6"/></>
      : kind === "gift" ? <><path d="M4 10h16v11H4zM3 7h18v4H3zM12 7v14"/><path d="M12 7H8c-5 0-4-6 0-6 3 0 4 6 4 6Zm0 0h4c5 0 4-6 0-6-3 0-4 6-4 6Z"/></>
        : kind === "balloons" ? <><circle cx="8" cy="10" r="6"/><circle cx="17" cy="8" r="6"/><path d="m7 16-2 5 3 1m10-8 2 5-3 1M12 20v3m-4 0h8"/></>
          : kind === "book" ? <><path d="M4 4h14v18H4zM8 2h13v18M7 9h8M7 13h8M7 17h6"/></>
            : kind === "craft" ? <><path d="m3 21 1-4L17 4l4 4L8 21H3Z"/><path d="m14 7 4 4M3 3v5m-2-2h5M19 15v6m-3-3h6"/></>
              : <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>;
  return <svg viewBox="0 0 24 24" aria-hidden="true">{p}</svg>;
}

function ServiceIcon({ kind }: { kind: number }) {
  const p = [
    <><path d="M7 8V3h10v5M5 17H3V9h18v8h-2M6 14h12v7H6zM5 12h1m12 0h1"/></>,
    <><path d="M7 6h11v16H4V9h3zM10 3h11v16M8 12h7m-7 3h7m-7 3h5"/></>,
    <><path d="M3 17h18l-2 4H5l-2-4Zm3-2L16 3l4 3-10 12m-5-1 3-3m10-8 2 2"/></>,
    <><rect x="2" y="4" width="20" height="16" rx="1"/><circle cx="8" cy="9" r="2"/><path d="m3 18 6-6 4 3 4-5 4 6"/></>,
    <><path d="M12 2 4 6v6c0 6 4 9 8 11 4-2 8-5 8-11V6l-8-4Z"/><path d="m12 7 1.5 3 3.5.5-2.5 2.5 1 3L12 14l-3.5 2 1-3L7 10.5l3.5-.5L12 7Z"/></>,
  ][kind];
  return <svg viewBox="0 0 24 24" aria-hidden="true">{p}</svg>;
}

function BenefitIcon({ kind }: { kind: number }) {
  const paths = [
    <><path d="M2 7h13v11H2zM15 11h4l3 4v3h-7z"/><circle cx="6" cy="20" r="2"/><circle cx="18" cy="20" r="2"/></>,
    <><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 9h20M6 15h5"/></>,
    <><path d="m12 2 9 4v6c0 6-4 9-9 11-5-2-9-5-9-11V6l9-4Z"/><path d="m8 12 3 3 5-6"/></>,
    <><path d="M4 13v-2a8 8 0 0 1 16 0v2M4 12H2v6h4v-6H4Zm16 0h2v6h-4v-6h2Zm-1 8c-1 2-3 3-6 3h-2"/></>,
  ][kind];
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths}</svg>;
}

function LineIcon({ kind }: { kind: string }) {
  const common = { viewBox: "0 0 24 24", "aria-hidden": true as const };
  if (kind === "home") return <svg {...common}><path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7" /></svg>;
  if (kind === "grid") return <svg {...common}><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>;
  if (kind === "tag") return <svg {...common}><path d="m20 13-7 7L3 10V4h6l11 9Z"/><circle cx="7.5" cy="7.5" r="1"/></svg>;
  if (kind === "star") return <svg {...common}><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z"/></svg>;
  if (kind === "gift") return <svg {...common}><path d="M12 21V9m0 0c-7 0-8-5-8-5s6-1 8 5Zm0 0c0-7 6-8 8-8s-1 8-8 8Zm-8 3h16M5 13v8m14-8v8"/></svg>;
  return <svg {...common}><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></svg>;
}

export default function Home() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [showPaper, setShowPaper] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [categoryNotice, setCategoryNotice] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [activeHomeCategories, setActiveHomeCategories] = useState<HomeCategory[] | null>(null);
  const [availableCategories, setAvailableCategories] = useState<MenuCategory[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [slidesState, setSlidesState] = useState<HomeSlide[]>(slides.map((slide, index) => ({ id: `fallback-${index}`, title: slide.title, image_url: slide.image, sort_order: index })));
  const [offersOnly, setOffersOnly] = useState(false);
  const [selectedCategoryName, setSelectedCategoryName] = useState("Papelería");
  const { cartCount, favorites } = useShopState();
  useEffect(() => {
    const timer = window.setInterval(() => setActiveSlide((slide) => (slide + 1) % Math.max(1, slidesState.length)), 10000);
    return () => window.clearInterval(timer);
  }, [slidesState.length]);
  useEffect(() => {
    loadActiveHomeCategories().then(setActiveHomeCategories);
    loadAvailableCategories().then(setAvailableCategories);
    loadHomeSlides().then((items) => { if (items.length) { setSlidesState(items); setActiveSlide(0); } });
  }, []);
  const changeSlide = (step: number) => setActiveSlide((slide) => (slide + step + slidesState.length) % slidesState.length);
  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActiveSearch(searchQuery.trim());
    setSelectedCategory("");
    setOffersOnly(false);
    setSelectedCategoryName("Resultados de búsqueda");
    setMenuOpen(false);
    setShowPaper(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <main className={styles.shell}>
      <div className={styles.announcement}>DETALLES QUE INSPIRAN · ENVÍOS LOCALES · ATENCIÓN CERCANA</div>
      <header className={styles.top}>
        <a className={styles.brand} href="#inicio" aria-label="Entre Líneas, inicio" onClick={() => setShowPaper(false)}>
          <Image src="/images/aje-mark.png" alt="AJE" width={54} height={54} priority />
          <span><strong>ENTRE LÍNEAS</strong><small>CONCEPT STORE</small></span>
        </a>
        <form className={styles.search} role="search" onSubmit={submitSearch}><button type="submit" aria-label="Buscar">⌕</button><input aria-label="Buscar" placeholder="Buscar productos, servicios o categorías…" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} /></form>
        <div className={styles.actions} aria-label="Accesos"><NotificationBell className={styles.iconLink}/><Link className={styles.iconLink} aria-label="Favoritos" href="/favoritos"><svg viewBox="0 0 24 24"><path d="M12 21 4 13C-1 7 7 1 12 7c5-6 13 0 8 6l-8 8Z"/></svg>{favorites.length > 0 && <i>{favorites.length}</i>}</Link><Link className={styles.iconLink} aria-label="Carrito" href="/carrito"><svg viewBox="0 0 24 24"><path d="M2 3h3l3 14h12l3-10H6M10 21h.1M19 21h.1"/></svg><i>{cartCount}</i></Link><Link className={styles.actionLink} aria-label="Mi cuenta" href="/auth"><svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="4"/><path d="M3 22v-3a7 7 0 0 1 7-7h4a7 7 0 0 1 7 7v3Z"/></svg></Link></div>
      </header>
      <nav className={styles.nav} aria-label="Navegación principal">
        <a className={!showPaper ? styles.selected : ""} href="#inicio" onClick={(event) => { if (showPaper) { event.preventDefault(); setShowPaper(false); setOffersOnly(false); setSelectedCategory(""); } }}><LineIcon kind="home"/><span>Inicio</span></a>
        <div className={styles.navMenu}>
          <button className={showPaper && !offersOnly && selectedCategory ? styles.navCategorySelected : ""} type="button" aria-expanded={menuOpen} aria-haspopup="true" onClick={() => setMenuOpen((open) => !open)}><LineIcon kind="grid"/><span>Categorías⌄</span></button>
          {menuOpen && <div className={styles.categoryDropdown} role="menu"><strong>Explora categorías</strong>{availableCategories.map((category) => <button role="menuitem" type="button" key={category.slug} onClick={() => { setSelectedCategory(category.slug); setSelectedCategoryName(category.name); setActiveSearch(""); setOffersOnly(false); setShowPaper(true); setMenuOpen(false); }}>{category.name}<span>→</span></button>)}{availableCategories.length === 0 && <small>Cargando categorías disponibles…</small>}</div>}
        </div>
        <a href="#servicios" onClick={(event) => { if (showPaper) { event.preventDefault(); setShowPaper(false); } }}><LineIcon kind="tag"/><span>Servicios</span></a>
        <a className={offersOnly ? styles.selected : ""} href="#ofertas" onClick={(event) => { event.preventDefault(); setSelectedCategory(""); setSelectedCategoryName("Ofertas"); setActiveSearch(""); setOffersOnly(true); setMenuOpen(false); setShowPaper(true); }}><LineIcon kind="star"/><span>Ofertas</span></a>
        <a href="#nosotros" onClick={(event) => { if (showPaper) { event.preventDefault(); setShowPaper(false); window.setTimeout(() => { window.location.hash = "#nosotros"; }, 0); } }}><LineIcon kind="info"/><span>Sobre nosotros</span></a>
      </nav>

      {categoryNotice && <div className={styles.categoryNotice} role="status">{categoryNotice}<button type="button" aria-label="Cerrar aviso" onClick={() => setCategoryNotice("")}>×</button></div>}
      {showPaper ? <PapeleriaPage initialSearchQuery={activeSearch} initialCategorySlug={selectedCategory} initialOnlyOffers={offersOnly} categoryTitle={selectedCategoryName} onBack={() => { setShowPaper(false); setSelectedCategory(""); setActiveSearch(""); setOffersOnly(false); setMenuOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }} /> : <>
      <section className={styles.hero} id="inicio" aria-label="Destacados">
        {slidesState.map((slide, index) => <div key={slide.id} className={`${styles.slide} ${index === activeSlide ? styles.active : ""}`} style={{ backgroundImage: `linear-gradient(90deg,#100f0d 0%,#100f0de8 39%,#100f0d18 75%),url('${slide.image_url}')` }} aria-hidden={index !== activeSlide} />)}
        <div className={styles.heroArc} />
        <div className={styles.heroCopy}><Image src="/images/aje-mark.png" alt="" width={135} height={84} className={styles.heroMark}/><h1>ENTRE LÍNEAS</h1><p className={styles.concept}>CONCEPT STORE</p><p className={styles.heroDesc}>{slidesState[activeSlide]?.title}</p><a className={styles.goldButton} href="#categorias">Explorar categorías <span>›</span></a></div>
        <button className={`${styles.arrow} ${styles.prev}`} type="button" aria-label="Imagen anterior" onClick={() => changeSlide(-1)}>‹</button><button className={`${styles.arrow} ${styles.next}`} type="button" aria-label="Imagen siguiente" onClick={() => changeSlide(1)}>›</button>
        <div className={styles.dots}>{slidesState.map((slide, index) => <button type="button" key={slide.id} aria-label={`Mostrar imagen ${index + 1}`} aria-current={activeSlide === index} className={activeSlide === index ? styles.dotActive : ""} onClick={() => setActiveSlide(index)} />)}</div>
      </section>

      <section className={styles.section} id="categorias"><div className={styles.sectionHead}><h2>Explora nuestras categorías</h2><a href="#categorias">Ver todas <span>→</span></a></div>
        <div className={styles.categories}>{(activeHomeCategories ?? categories.map((category) => ({ slug: category.slug, name: category.label, is_active: !category.soon, image_url: null, icon_key: category.slug === "papeleria" ? "book" : "generic" }))).map((category) => { const isSoon = !category.is_active; const fallbackImage = categories.find((known) => known.slug === category.slug)?.image ?? "category-stationery-clean.jpg"; const image = category.image_url ? `url('${category.image_url}')` : `url('/images/${fallbackImage}')`; return <a className={styles.category} key={category.slug} href="#categorias" onClick={(event) => { event.preventDefault(); if (isSoon) { setCategoryNotice(`${category.name} estará disponible próximamente.`); return; } setCategoryNotice(""); setSelectedCategory(category.slug); setSelectedCategoryName(category.name); setOffersOnly(false); setActiveSearch(""); setShowPaper(true); window.scrollTo({ top: 0, behavior: "smooth" }); }} style={{ backgroundImage: `linear-gradient(0deg,#090807 0%,#090807b8 26%,transparent 82%),${image}` }}>
          <span className={styles.categoryIcon}><CategoryIcon kind={category.icon_key} /></span><span className={styles.categoryCopy}>{isSoon && <small>Próximamente</small>}<strong>{category.name}</strong></span><span className={styles.chevron} aria-hidden="true">›</span>
        </a>; })}</div>
      </section>
      <section className={`${styles.section} ${styles.serviceSection}`} id="servicios"><div className={styles.sectionHead}><h2>Nuestros servicios</h2><a href="#servicios">Ver todos los servicios <span>→</span></a></div><div className={styles.services}>{services.map((service, index) => <article className={styles.service} key={service}><ServiceIcon kind={index}/><strong>{service}</strong></article>)}</div></section>
      <section className={styles.promise} aria-label="Beneficios">{["Envíos locales", "Pagos seguros", "Compra confiable", "Atención personalizada"].map((benefit, index) => <span key={benefit}><BenefitIcon kind={index}/>{benefit}</span>)}</section>
      <footer className={styles.footer} id="nosotros">
        <div><strong>ENTRE LÍNEAS · CONCEPT STORE</strong><p>Un espacio para encontrar cosas bonitas.</p></div>
        <div className={styles.contactLinks} id="contacto" aria-label="Formas de contacto">
          <a aria-label="Enviar correo a Entre Líneas" href="mailto:entrelineasaj@gmail.com"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 6l9 7 9-7"/></svg><span>entrelineasaj@gmail.com</span></a>
          <a aria-label="Instagram de Entre Líneas" href="https://instagram.com/entrelineasaj" target="_blank" rel="noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/></svg><span>@entrelineasaj</span></a>
          <a aria-label="WhatsApp Jesús Gámez" href="https://wa.me/573022164230" target="_blank" rel="noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.3-4.1A8 8 0 1 1 20 11.5Z"/><path d="M9 8c.5 3 2 4.5 5 5l1-1 2 1c-.4 2-1.5 2-2.5 2-3.5-.5-6.5-3.5-7-7 0-1 .5-2 2-2.5l1 2Z"/></svg><span>302 216 4230</span></a>
          <a aria-label="WhatsApp Alison Matute" href="https://wa.me/573045901788" target="_blank" rel="noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.3-4.1A8 8 0 1 1 20 11.5Z"/><path d="M9 8c.5 3 2 4.5 5 5l1-1 2 1c-.4 2-1.5 2-2.5 2-3.5-.5-6.5-3.5-7-7 0-1 .5-2 2-2.5l1 2Z"/></svg><span>304 590 1788</span></a>
        </div>
        <span>© 2026 Entre Líneas</span>
      </footer>
      <div id="proximamente"/>
      </>}
    </main>
  );
}
