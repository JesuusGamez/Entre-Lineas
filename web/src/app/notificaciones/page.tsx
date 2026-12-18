import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/features/shop/shop.module.css";

export const metadata: Metadata = { title: "Notificaciones · Entre Líneas" };
export const instant = false;
export default function Page() {
  return <main className={styles.page}>
    <Link className={styles.back} href="/">← Volver a la tienda</Link>
    <p className={styles.eyebrow}>ENTRE LÍNEAS · AVISOS</p>
    <h1>Notificaciones</h1>
    <section className={styles.empty}><span aria-hidden="true">✳</span><h2>No tienes notificaciones nuevas.</h2><p>Te avisaremos aquí cuando haya novedades de tu cuenta o tus pedidos.</p></section>
  </main>;
}
