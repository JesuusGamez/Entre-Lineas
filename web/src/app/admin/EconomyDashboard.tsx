import Link from "next/link";
import { PhysicalSaleForm } from "./PhysicalSaleForm";
import styles from "./products/admin.module.css";

type RevenueCategory = { name: string; total: number };
type Product = { id: string; name: string; variant_label: string | null; price: number; stock: number; unlimitedStock: boolean; designs: { id: string; name: string; stock: number }[] };
const colors = ["#e8bb69", "#d18c58", "#9b7354", "#a7a58a", "#875d71", "#d9d0be", "#6f8979", "#b96e58"];
const money = (amount: number) => `${Math.round(amount).toLocaleString("es-CO")} COP`;

export function EconomyDashboard({ range, onlineTotal, onlineCount, physicalTotal, physicalCount, categories, products }: {
  range: string;
  onlineTotal: number;
  onlineCount: number;
  physicalTotal: number;
  physicalCount: number;
  categories: RevenueCategory[];
  products: Product[];
}) {
  const allTotal = onlineTotal + physicalTotal;
  const categoryTotal = categories.reduce((sum, category) => sum + category.total, 0);
  const stops = categories.reduce<{ parts: string[]; end: number }>((result, category, index) => {
    const next = result.end + (categoryTotal ? category.total / categoryTotal * 100 : 0);
    result.parts.push(`${colors[index % colors.length]} ${result.end}% ${next}%`);
    return { parts: result.parts, end: next };
  }, { parts: [], end: 0 }).parts;
  const chart = stops.length ? `conic-gradient(${stops.join(", ")})` : "conic-gradient(#39342d 0% 100%)";
  return <section id="economia" className={styles.economyDashboard}>
    <header className={styles.economyHeading}><div><h2>Economía de la tienda</h2><p>Ingresos confirmados y ventas físicas registradas desde el inicio del control.</p></div><nav className={styles.orderFilters} aria-label="Filtrar economía"><Link aria-current={range === "day" ? "page" : undefined} href="/admin?range=day&tab=economia#economia">Hoy</Link><Link aria-current={range === "week" ? "page" : undefined} href="/admin?range=week&tab=economia#economia">7 días</Link><Link aria-current={range === "month" ? "page" : undefined} href="/admin?range=month&tab=economia#economia">Mes</Link><Link aria-current={range === "all" ? "page" : undefined} href="/admin?tab=economia#economia">Todo</Link></nav></header>
    <div className={styles.economyCards}><article><span>Ingresos confirmados</span><strong>{money(allTotal)}</strong><small>{onlineCount + physicalCount} ventas en el período</small></article><article><span>Pedidos en línea</span><strong>{money(onlineTotal)}</strong><small>{onlineCount} pedidos pagados o entregados</small></article><article><span>Ventas en físico</span><strong>{money(physicalTotal)}</strong><small>{physicalCount} ventas registradas</small></article></div>
    <div className={styles.economyGrid}><section className={styles.economyChartCard}><h3>Ingresos por categoría</h3><p>Las ventas por internet y en físico se agrupan por categoría.</p><div className={styles.donutLayout}><div className={styles.donut} style={{ background: chart }} role="img" aria-label={`Gráfica circular de ventas por categoría. Total de productos: ${money(categoryTotal)}.`}><span><strong>{money(categoryTotal)}</strong><small>productos</small></span></div><ul className={styles.chartLegend}>{categories.length ? categories.map((category, index) => <li key={category.name}><span style={{ background: colors[index % colors.length] }}/><span>{category.name}</span><strong>{money(category.total)}</strong></li>) : <li>No hay ventas confirmadas en este período.</li>}</ul></div><small className={styles.economyFootnote}>El total confirmado incluye los domicilios cobrados en pedidos en línea; el gráfico por categoría suma solo los productos.</small></section>
    <section className={styles.economySalesCard}><PhysicalSaleForm products={products}/></section></div>
  </section>;
}
