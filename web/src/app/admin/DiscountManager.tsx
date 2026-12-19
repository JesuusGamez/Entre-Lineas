"use client";

import { useActionState, useMemo, useState } from "react";
import { applyDiscountAction, type AdminActionState } from "./products/actions";
import styles from "./products/admin.module.css";

type Target = { id: string; name: string; type: "product" | "category"; price?: number; discount: number };
const initial: AdminActionState = { message: "", success: false };
const cop = (value: number) => `${Math.round(value).toLocaleString("es-CO")} COP`;

export function DiscountManager({ targets }: { targets: Target[] }) {
  const [state, action, pending] = useActionState(applyDiscountAction, initial);
  const [targetId, setTargetId] = useState("");
  const [percent, setPercent] = useState("10");
  const selected = useMemo(() => targets.find((target) => `${target.type}:${target.id}` === targetId), [targets, targetId]);
  const newPrice = selected?.price === undefined ? null : selected.price * (1 - (Number(percent) || 0) / 100);
  return <form action={action} className={styles.discountForm}>
    <label>Aplicar a<select name="target" required value={targetId} onChange={(event) => { const value = event.target.value; setTargetId(value); const target = targets.find((item) => `${item.type}:${item.id}` === value); if (target) setPercent(String(target.discount > 0 ? target.discount : 10)); }}><option value="">Selecciona un producto o categoría</option><optgroup label="Productos">{targets.filter((target) => target.type === "product").map((target) => <option key={target.id} value={`product:${target.id}`}>{target.name} · {cop(target.price ?? 0)} · {target.discount}% actual</option>)}</optgroup><optgroup label="Categorías y subcategorías">{targets.filter((target) => target.type === "category").map((target) => <option key={target.id} value={`category:${target.id}`}>{target.name} · {target.discount}% actual</option>)}</optgroup></select></label>
    <label>Descuento (%)<input name="percent" type="number" min="0" max="100" step="1" required value={percent} onChange={(event) => setPercent(event.target.value)}/></label>
    {selected?.price !== undefined && <p className={styles.discountPreview}>{Number(percent) > 0 ? <>Precio anterior <del>{cop(selected.price)}</del> · precio con descuento <strong>{cop(newPrice ?? selected.price)}</strong></> : <>Este producto no tendrá descuento directo{selected.discount > 0 ? ` (ahora ${selected.discount}%)` : ""}.</>}</p>}
    {selected?.type === "category" && <p className={styles.discountPreview}>El porcentaje se aplicará a los productos de esta categoría y sus subcategorías.</p>}
    <input type="hidden" name="target_type" value={selected?.type ?? ""}/><input type="hidden" name="target_id" value={selected?.id ?? ""}/>
    <div className={styles.formFooter}><button className={styles.primary} type="submit" disabled={pending || !selected}>{pending ? "Aplicando…" : Number(percent) > 0 ? "Aplicar descuento" : "Quitar descuento"}</button>{state.message && <p className={state.success ? styles.success : styles.error} role="status">{state.message}</p>}</div>
  </form>;
}
