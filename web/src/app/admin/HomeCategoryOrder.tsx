"use client";

import { useActionState, useState } from "react";
import { reorderHomeCategoriesAction, type AdminActionState } from "./products/actions";
import styles from "./products/admin.module.css";

type Category = { id: string; name: string; showOnHome: boolean };

export function HomeCategoryOrder({ categories }: { categories: Category[] }) {
  const [order, setOrder] = useState(categories.map((item) => item.id));
  const [state, action, pending] = useActionState(reorderHomeCategoriesAction, { message: "", success: false } as AdminActionState);
  function move(index: number, step: number) {
    setOrder((current) => {
      const next = [...current];
      [next[index], next[index + step]] = [next[index + step], next[index]];
      return next;
    });
  }
  return <section className={styles.categoryEditSection}>
    <h3 className={styles.categorySubheading}>Orden en el inicio</h3>
    <p className={styles.categoryHint}>Mueve las categorías con las flechas y guarda el orden. Solo aparecen las marcadas para el inicio.</p>
    <form action={action}>
      <input type="hidden" name="category_order" value={JSON.stringify(order)}/>
      <ol className={styles.homeOrderList}>{order.map((id, index) => {
        const category = categories.find((item) => item.id === id);
        if (!category) return null;
        return <li key={id}><span>{index + 1}. {category.name} {!category.showOnHome && <small>· Oculta del inicio</small>}</span>
          <div><button type="button" disabled={index === 0 || pending} onClick={() => move(index, -1)} aria-label={"Subir " + category.name}>↑</button>
          <button type="button" disabled={index === order.length - 1 || pending} onClick={() => move(index, 1)} aria-label={"Bajar " + category.name}>↓</button></div></li>;
      })}</ol>
      <button className={styles.primary} disabled={pending || !order.length}>{pending ? "Guardando…" : "Guardar orden"}</button>
      {state.message && <p className={state.success ? styles.success : styles.error} role="status">{state.message}</p>}
    </form>
  </section>;
}
