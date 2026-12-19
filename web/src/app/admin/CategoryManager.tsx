"use client";

import { useActionState, useEffect, useRef } from "react";
import { createCategoryAction, updateCategoryAction, type AdminActionState } from "./products/actions";
import styles from "./products/admin.module.css";

const initial: AdminActionState = { message: "", success: false };
type Parent = { id: string; name: string; depth: number; parentId: string | null; isActive: boolean; discountPercent: number; description: string };

function CategorySettings({ category }: { category: Parent }) {
  const [state, action, pending] = useActionState(updateCategoryAction, initial);
  return <form action={action} className={styles.categorySettings}>
    <input type="hidden" name="category_id" value={category.id}/>
    <label>Nombre<input name="name" defaultValue={category.name} required minLength={2} maxLength={80}/></label>
    <label>Descuento (%)<input name="discount_percent" type="number" min="0" max="100" step="0.01" defaultValue={category.discountPercent}/></label>
    <label>Descripción<input name="description" defaultValue={category.description} maxLength={300}/></label>
    <label className={styles.inlineCategoryCheck}><input type="checkbox" name="is_active" defaultChecked={category.isActive}/>{category.isActive ? "Visible / activa" : "Próximamente"}</label>
    <button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar"}</button>
    {state.message && <small className={state.success ? styles.success : styles.error} role="status">{state.message}</small>}
  </form>;
}

export function CategoryManager({ parents }: { parents: Parent[] }) {
  const [state, action, pending] = useActionState(createCategoryAction, initial);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.success) form.current?.reset(); }, [state]);
  return <div className={styles.categoryManager}>
    <form ref={form} action={action} className={styles.createForm}>
    <label>Nombre<input name="name" minLength={2} maxLength={80} required placeholder="Ej. Cuadernos cuadriculados" /></label>
    <label>Tipo<select name="parent_id" defaultValue=""><option value="">Categoría principal</option>{parents.filter((parent) => parent.depth === 0).map((parent) => <option key={parent.id} value={parent.id}>Subcategoría de {parent.name}</option>)}</select></label>
    <label>Disponibilidad<select name="availability" defaultValue="coming_soon"><option value="coming_soon">Próximamente</option><option value="active">Disponible</option></select></label>
    <label className={styles.wide}>Descripción<input name="description" maxLength={300} placeholder="Descripción breve para organizar el catálogo" /></label>
    <div className={styles.formFooter}><button className={styles.primary} disabled={pending}>{pending ? "Guardando…" : "Crear categoría"}</button>{state.message && <p className={state.success ? styles.success : styles.error} role="status">{state.message}</p>}</div>
    </form>
    <h3 className={styles.categorySubheading}>Categorías, disponibilidad y descuentos</h3>
    <p className={styles.categoryHint}>Una categoría desactivada aparece como “Próximamente”. Los descuentos de producto tienen prioridad; si el producto tiene 0%, hereda primero el descuento de su subcategoría y luego el de la categoría principal.</p>
    <div className={styles.categorySettingsList}>{parents.map((category) => <CategorySettings key={category.id} category={category}/>)}</div>
  </div>;
}
