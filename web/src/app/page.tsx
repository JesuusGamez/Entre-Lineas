"use client";

import { CategoryIcon } from "@/features/catalog/CategoryIcon";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { PapeleriaPage } from "@/features/catalog/PapeleriaPage";
import { loadActiveHomeCategories, loadAvailableCategories, loadHomeSlides, type HomeCategory, type HomeSlide, type MenuCategory } from "@/features/catalog/actions";
import { useShopState } from "@/features/shop/ShopStateProvider";
import { NotificationBell } from "@/features/shop/NotificationBell";
import { loadFoundationEnabled } from "@/features/foundation/actions";
import { FaHandsHelping, FaBarcode, FaCopy, FaCreditCard, FaEnvelope, FaGift, FaHeadset, FaHome, FaImage, FaInfoCircle, FaInstagram, FaMagic, FaPrint, FaShapes, FaShieldAlt, FaStar, FaTag, FaTruck, FaWhatsapp } from "react-icons/fa";
import type { IconType } from "react-icons";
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


const serviceIcons = [FaPrint, FaCopy, FaBarcode, FaImage, FaMagic];
function ServiceIcon({ kind }: { kind: number }) { const Icon = serviceIcons[kind] ?? FaPrint; return <Icon aria-hidden="true"/>; }

const benefitIcons = [FaTruck, FaCreditCard, FaShieldAlt, FaHeadset];
function BenefitIcon({ kind }: { kind: number }) { const Icon = benefitIcons[kind] ?? FaShieldAlt; return <Icon aria-hidden="true"/>; }

const navigationIcons: Record<string, IconType> = { home: FaHome, grid: FaShapes, tag: FaTag, star: FaStar, info: FaInfoCircle };
function LineIcon({ kind }: { kind: string }) { const Icon = navigationIcons[kind] ?? FaGift; return <Icon aria-hidden="true"/>; }

function SocialIcon({ kind }: { kind: "email" | "instagram" | "whatsapp" }) {
  const Icon = kind === "email" ? FaEnvelope : kind === "instagram" ? FaInstagram : FaWhatsapp;
  return <Icon aria-hidden="true"/>;
}

export default function Home() {
  const router = useRouter();
  const [activeSlide, setActiveSlide] = useState(0);
  const [showPaper, setShowPaper] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [categoryNotice, setCategoryNotice] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [activeHomeCategories, setActiveHomeCategories] = useState<HomeCategory[] | null>(null);
  const [availableCategories, setAvailableCategories] = useState<MenuCategory[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [foundationEnabled, setFoundationEnabled] = useState(false);
  const [slidesState, setSlidesState] = useState<HomeSlide[]>(slides.map((slide, index) => ({ id: `fallback-${index}`, title: slide.title, image_url: slide.image, sort_order: index })));
  const [offersOnly, setOffersOnly] = useState(false);
  const [selectedCategoryName, setSelectedCategoryName] = useState("Papelería");
  const { cartCount, favorites } = useShopState();
  useEffect(() => {
    const timer = window.setInterval(() => setActiveSlide((slide) => (slide + 1) % Math.max(1, slidesState.length)), 10000);
    return () => window.clearInterval(timer);
  }, [slidesState.length]);
  useEffect(() => {
    loadFoundationEnabled().then(setFoundationEnabled).catch(() => setFoundationEnabled(false));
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
          {menuOpen && <div className={styles.categoryDropdown} role="menu"><strong>Explora categorías</strong>{availableCategories.map((category) => <button role="menuitem" type="button" key={category.slug} onClick={() => { setMenuOpen(false); router.push(`/catalogo/${encodeURIComponent(category.slug)}`); }}>{category.name}<span>→</span></button>)}{availableCategories.length === 0 && <small>Cargando categorías disponibles…</small>}</div>}
        </div>
        <a href="#servicios" onClick={(event) => { if (showPaper) { event.preventDefault(); setShowPaper(false); } }}><LineIcon kind="tag"/><span>Servicios</span></a>
        <a className={offersOnly ? styles.selected : ""} href="#ofertas" onClick={(event) => { event.preventDefault(); setSelectedCategory(""); setSelectedCategoryName("Ofertas"); setActiveSearch(""); setOffersOnly(true); setMenuOpen(false); setShowPaper(true); }}><LineIcon kind="star"/><span>Ofertas</span></a>
        {foundationEnabled && <Link href="/fundacion"><FaHandsHelping aria-hidden="true"/><span>Fundación</span></Link>}
        <a href="#nosotros" onClick={(event) => { if (showPaper) { event.preventDefault(); setShowPaper(false); window.setTimeout(() => { window.location.hash = "#nosotros"; }, 0); } }}><LineIcon kind="info"/><span>Sobre nosotros</span></a>
      </nav>

      {categoryNotice && <div className={styles.categoryNotice} role="status">{categoryNotice}<button type="button" aria-label="Cerrar aviso" onClick={() => setCategoryNotice("")}>×</button></div>}
      {showPaper ? <PapeleriaPage initialSearchQuery={activeSearch} initialCategorySlug={selectedCategory} initialOnlyOffers={offersOnly} categoryTitle={selectedCategoryName} onBack={() => { setShowPaper(false); setSelectedCategory(""); setActiveSearch(""); setOffersOnly(false); setMenuOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }} /> : <>
      <section className={styles.hero} id="inicio" aria-label="Destacados">
        {slidesState.map((slide, index) => <div key={slide.id} className={`${styles.slide} ${slide.image_url === "/images/moca/moca-banner.webp" ? styles.mocaSlide : ""} ${index === activeSlide ? styles.active : ""}`} style={{ backgroundImage: `linear-gradient(90deg,#100f0d 0%,#100f0de8 39%,#100f0d18 75%),url('${slide.image_url}')` }} aria-hidden={index !== activeSlide} />)}
        <div className={styles.heroArc} />
        <div className={styles.heroCopy}><Image src="/images/aje-mark.png" alt="" width={135} height={84} className={styles.heroMark}/><h1>ENTRE LÍNEAS</h1><p className={styles.concept}>CONCEPT STORE</p><p className={styles.heroDesc}>{slidesState[activeSlide]?.title}</p><a className={styles.goldButton} href="#categorias">Explorar categorías <span>›</span></a></div>
        <button className={`${styles.arrow} ${styles.prev}`} type="button" aria-label="Imagen anterior" onClick={() => changeSlide(-1)}>‹</button><button className={`${styles.arrow} ${styles.next}`} type="button" aria-label="Imagen siguiente" onClick={() => changeSlide(1)}>›</button>
        <div className={styles.dots}>{slidesState.map((slide, index) => <button type="button" key={slide.id} aria-label={`Mostrar imagen ${index + 1}`} aria-current={activeSlide === index} className={activeSlide === index ? styles.dotActive : ""} onClick={() => setActiveSlide(index)} />)}</div>
      </section>

      <section className={styles.section} id="categorias"><div className={styles.sectionHead}><h2>Explora nuestras categorías</h2><a href="#categorias">Ver todas <span>→</span></a></div>
        <div className={styles.categories}>{(activeHomeCategories ?? categories.map((category) => ({ slug: category.slug, name: category.label, is_active: !category.soon, image_url: null, icon_key: category.slug === "papeleria" ? "book" : "generic" }))).map((category) => { const isSoon = !category.is_active; const fallbackImage = categories.find((known) => known.slug === category.slug)?.image ?? "category-stationery-clean.jpg"; const image = category.image_url ? `url('${category.image_url}')` : `url('/images/${fallbackImage}')`; return <a className={styles.category} key={category.slug} href={`/catalogo/${encodeURIComponent(category.slug)}`} onClick={(event) => { if (isSoon) { event.preventDefault(); setCategoryNotice(`${category.name} estará disponible próximamente.`); return; } setCategoryNotice(""); }} style={{ backgroundImage: `linear-gradient(0deg,#090807 0%,#090807b8 26%,transparent 82%),${image}` }}>
          <span className={styles.categoryIcon}><CategoryIcon kind={category.icon_key} /></span><span className={styles.categoryCopy}>{isSoon && <small>Próximamente</small>}<strong>{category.name}</strong></span><span className={styles.chevron} aria-hidden="true">›</span>
        </a>; })}</div>
      </section>
      {foundationEnabled && <section className={styles.foundationFeature} aria-label="Fundación Entre Líneas"><div className={styles.foundationSymbol}><FaHandsHelping aria-hidden="true"/></div><div><p>INICIATIVA SOCIAL</p><h2>Fundación Entre Líneas</h2><span>Conoce nuestras obras sociales, aporta o participa como voluntario.</span></div><Link href="/fundacion">Conocer la fundación <b>→</b></Link></section>}
      <section className={`${styles.section} ${styles.serviceSection}`} id="servicios"><div className={styles.sectionHead}><h2>Nuestros servicios</h2><a href="#servicios">Ver todos los servicios <span>→</span></a></div><div className={styles.services}>{services.map((service, index) => <article className={styles.service} key={service}><ServiceIcon kind={index}/><strong>{service}</strong></article>)}</div></section>
      <section className={styles.promise} aria-label="Beneficios">{["Envíos locales", "Pagos seguros", "Compra confiable", "Atención personalizada"].map((benefit, index) => <span key={benefit}><BenefitIcon kind={index}/>{benefit}</span>)}</section>
      <footer className={styles.footer} id="nosotros">
        <div><strong>ENTRE LÍNEAS · CONCEPT STORE</strong><p>Un espacio para encontrar cosas bonitas.</p></div>
        <div className={styles.contactLinks} id="contacto" aria-label="Formas de contacto">
          <a aria-label="Enviar correo a Entre Líneas" href="mailto:entrelineasaj@gmail.com"><SocialIcon kind="email"/><span>entrelineasaj@gmail.com</span></a>
          <a aria-label="Instagram de Entre Líneas" href="https://instagram.com/entrelineasaj" target="_blank" rel="noreferrer"><SocialIcon kind="instagram"/><span>@entrelineasaj</span></a>
          <a aria-label="WhatsApp Jesús Gámez" href="https://wa.me/573022164230" target="_blank" rel="noreferrer"><SocialIcon kind="whatsapp"/><span>302 216 4230</span></a>
          <a aria-label="WhatsApp Alison Matute" href="https://wa.me/573045901788" target="_blank" rel="noreferrer"><SocialIcon kind="whatsapp"/><span>304 590 1788</span></a>
        </div>
        <span>© 2026 Entre Líneas</span>
      </footer>
      <div id="proximamente"/>
      </>}
    </main>
  );
}
