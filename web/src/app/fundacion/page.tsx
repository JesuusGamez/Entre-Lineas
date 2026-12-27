import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FaHandsHelping, FaHeart, FaWhatsapp } from "react-icons/fa";
import { StoreHeader } from "@/features/shop/StoreHeader";
import { getFoundationPublic } from "@/features/foundation/data";
import { FoundationPaymentDetails } from "@/features/foundation/FoundationPaymentDetails";
import { FoundationDonationForm } from "@/features/foundation/FoundationDonationForm";
import styles from "@/features/foundation/foundation.module.css";

export const metadata: Metadata = { title: "Fundación Entre Líneas", description: "Conoce las iniciativas sociales y aportes de Fundación Entre Líneas." };
const money = (value: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(value));
function Media({ url, type, title }: { url: string | null; type: string | null; title: string }) {
  if (!url) return null;
  return type === "video" ? <video className={styles.media} src={url} controls preload="metadata"/> : <img className={styles.media} src={url} alt={title} loading="lazy"/>;
}
async function FoundationContent() {
  const data = await getFoundationPublic();
  if (!data) return <section className={styles.panel}><h1>Fundación no disponible</h1><p>Esta sección está temporalmente desactivada.</p><Link href="/">Volver a la tienda</Link></section>;
  return <>
    <section className={styles.hero}><div><p className={styles.eyebrow}>INICIATIVA SOCIAL</p><h1>Fundación Entre Líneas</h1><p>Un espacio para compartir nuestras obras sociales, sumar voluntades y mostrar cómo se utilizan los aportes.</p><div className={styles.links}><a href="#donar"><FaHeart/> Donar</a><a href="https://wa.me/573022164230?text=Hola%2C%20me%20interesa%20ser%20voluntario%20de%20Fundaci%C3%B3n%20Entre%20L%C3%ADneas" target="_blank" rel="noreferrer"><FaWhatsapp/> Ser voluntario</a></div></div><FaHandsHelping className={styles.heroIcon}/></section>
    <section className={styles.panel}><p className={styles.eyebrow}>NUESTRO IMPACTO</p><h2>Obras y novedades</h2>
      {data.posts.length ? <div className={styles.grid}>{data.posts.map(post => <article className={styles.card} key={post.id}>{post.media_items?.length ? <div className={styles.gallery}>{post.media_items.map(item => <Media key={item.url} url={item.url} type={item.type} title={post.title}/>)}</div> : <Media url={post.media_url} type={post.media_type} title={post.title}/>}<div><h3>{post.title}</h3><p>{post.body}</p><small>{new Date(post.created_at).toLocaleDateString("es-CO")}</small></div></article>)}</div> : <p>Pronto compartiremos aquí las actividades de la fundación.</p>}
    </section>
    <section className={styles.panel} id="donar"><p className={styles.eyebrow}>APORTES</p><h2>Donar a la fundación</h2>
      <div className={styles.donationLayout}>
        <div className={styles.donationFormColumn}>
          <p>Registra tu aporte después de enviarlo. El equipo verificará su recepción.</p>
          <FoundationDonationForm/>
          <a className={styles.contact} href="https://wa.me/573022164230?text=Hola%2C%20quiero%20donar%20a%20la%20fundaci%C3%B3n" target="_blank" rel="noreferrer"><FaWhatsapp/> Consultar por WhatsApp</a>
        </div>
        <div>
          <FoundationPaymentDetails/>
          {data.settings.donation_instructions && <p className={styles.pre}>{data.settings.donation_instructions}</p>}
        </div>
      </div>
    </section>
    <section className={styles.panel}><p className={styles.eyebrow}>TRANSPARENCIA</p><h2>Recaudo y uso de fondos</h2>
      <div className={styles.stats}><div><span>Recaudado confirmado</span><strong>{money(data.summary.raised)}</strong></div><div><span>Gastos registrados</span><strong>{money(data.summary.spent)}</strong></div><div><span>Saldo registrado</span><strong>{money(data.summary.raised - data.summary.spent)}</strong></div></div>
      <h3>Personas que donaron</h3><p>Solo se muestran los aportes con autorización para publicar el nombre.</p>
      {data.summary.donations.length ? <ul className={styles.list}>{data.summary.donations.map((donation, index) => <li key={index}><span>{donation.donor_name}</span><strong>{money(donation.amount)}</strong></li>)}</ul> : <p>Aún no hay donaciones públicas confirmadas.</p>}
      <h3>Uso de los aportes</h3>
      {data.expenses.length ? <div className={styles.grid}>{data.expenses.map(expense => <article className={styles.card} key={expense.id}><Media url={expense.evidence_url} type={expense.evidence_type} title={expense.title}/><div><h3>{expense.title}</h3><p>{expense.description}</p><strong>{money(expense.amount)}</strong></div></article>)}</div> : <p>Aún no se han registrado gastos.</p>}
    </section>
  </>;
}
export default function FoundationPage() {
  return <main className={styles.shell}><StoreHeader/><Link className={styles.back} href="/">← Volver a la tienda</Link><Suspense fallback={<p>Cargando fundación…</p>}><FoundationContent/></Suspense></main>;
}
