"use client";

import { useActionState, useState } from "react";
import { registerPhysicalSaleAction } from "./economy-actions";
import type { AdminActionState } from "./products/actions";
import styles from "./products/admin.module.css";

type SaleProduct = { id: string; name: string; variant_label: string | null; price: number; stock: number; unlimitedStock: boolean; designs: { id: string; name: string; stock: number }[] };
const initial: AdminActionState = { message: "", success: false };
const currency = (amount: number) => `${Math.round(amount).toLocaleString("es-CO")} COP`;

export function PhysicalSaleForm({ products }: { products: SaleProduct[] }) {
  const [state, action, pending] = useActionState(registerPhysicalSaleAction, initial);
  const [lines, setLines] = useState([{ productId: "", designId: "", quantity: 1 }]);
  const payload = lines.filter((line) => line.productId && line.quantity > 0 && (!products.find((product) => product.id === line.productId)?.designs.length || line.designId)).map((line) => ({ product_id: line.productId, variant_id: line.designId || null, quantity: line.quantity }));
  const addLine = () => setLines((previous) => [...previous, { productId: "", designId: "", quantity: 1 }]);
  const updateLine = (index: number, key: "productId" | "designId" | "quantity", value: string) => setLines((previous) => previous.map((line, lineIndex) => lineIndex === index ? { ...line, [key]: key === "quantity" ? Math.max(1, Number(value) || 1) : value, ...(key === "productId" ? { designId: "" } : {}) } : line));
  return <form action={action} className={styles.physicalSaleForm}>
    <input type="hidden" name="lines" value={JSON.stringify(payload)}/>
    <div className={styles.physicalSaleIntro}><div><h3>Registrar venta en físico</h3><p>El precio se calcula desde el catálogo. El stock limitado baja al guardar.</p></div><label>Pago<select name="payment_method" defaultValue="physical"><option value="physical">Venta en tienda</option><option value="cash">Efectivo</option><option value="transfer">Transferencia</option><option value="other">Otro</option></select></label></div>
    {lines.map((line, index) => <div className={styles.physicalSaleLine} key={index}>
      <label>Producto<select value={line.productId} onChange={(event) => updateLine(index, "productId", event.target.value)} required><option value="">Selecciona un producto</option>{products.map((product) => <option key={product.id} value={product.id} disabled={!product.unlimitedStock && product.stock < 1}>{product.name}{product.variant_label ? ` · ${product.variant_label}` : ""} · {product.unlimitedStock ? "Al pedido" : `Stock ${product.stock}`} · {currency(product.price)}</option>)}</select></label>
      {products.find((product) => product.id === line.productId)?.designs.length ? <label>Diseño<select value={line.designId} onChange={(event) => updateLine(index, "designId", event.target.value)} required><option value="">Selecciona diseño</option>{products.find((product) => product.id === line.productId)?.designs.map((design) => <option key={design.id} value={design.id} disabled={!products.find((product) => product.id === line.productId)?.unlimitedStock && design.stock < 1}>{design.name} · {products.find((product) => product.id === line.productId)?.unlimitedStock ? "Al pedido" : design.stock < 1 ? "Agotado" : `Stock ${design.stock}`}</option>)}</select></label> : null}
      <label>Cantidad<input type="number" min="1" max={products.find((product) => product.id === line.productId)?.unlimitedStock ? 100 : products.find((product) => product.id === line.productId)?.designs.find((design) => design.id === line.designId)?.stock ?? products.find((product) => product.id === line.productId)?.stock ?? 100} value={line.quantity} onChange={(event) => updateLine(index, "quantity", event.target.value)} required/></label>
      {lines.length > 1 && <button type="button" className={styles.removeSaleLine} onClick={() => setLines((previous) => previous.filter((_, lineIndex) => lineIndex !== index))}>Quitar</button>}
    </div>)}
    <div className={styles.physicalSaleActions}><button type="button" onClick={addLine} disabled={lines.length >= 30}>＋ Añadir otro producto</button><button className={styles.primary} type="submit" disabled={pending || !payload.length}>{pending ? "Guardando venta…" : "Registrar venta"}</button>{state.message && <p className={state.success ? styles.success : styles.error} role="status">{state.message}</p>}</div>
    <small>Las unidades reservadas en pedidos pendientes no se pueden vender aquí. Cancela o resuelve esos pedidos antes.</small>
  </form>;
}
