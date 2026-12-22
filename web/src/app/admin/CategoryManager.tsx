"use client";

import { useActionState, useEffect, useRef } from "react";
import { createCategoryAction, deleteCategoryAction, updateCategoryAction, type AdminActionState } from "./products/actions";
import styles from "./products/admin.module.css";

const initial: AdminActionState = { message: "", success: false };
type Parent = { id: string; name: string; depth: number; parentId: string | null; isActive: boolean; discountPercent: number; description: string; isCore: boolean; showOnHome: boolean };

function CategorySettings({ category }: { category: Parent }) {
  const [state, action, pending] = useActionState(updateCategoryAction, initial);
  const [deleteState, deleteAction, deleting] = useActionState(deleteCategoryAction, initial);
  return <div className={styles.categorySettingsRow}><form action={action} className={styles.categorySettings}>
    <input type="hidden" name="category_id" value={category.id}/>
    <label>Nombre<input name="name" defaultValue={category.name} required minLength={2} maxLength={80}/></label>
    <label>Descripción<input name="description" defaultValue={category.description} maxLength={300}/></label>
    <label className={styles.inlineCategoryCheck}><input type="checkbox" name="is_active" defaultChecked={category.isActive}/>{category.isActive ? "Visible / activa" : "Próximamente"}</label>
    {category.depth === 0 && <label className={styles.inlineCategoryCheck}><input type="checkbox" name="show_on_home" defaultChecked={category.showOnHome}/>Mostrar en inicio</label>}
    <button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar"}</button>
    {state.message && <small className={state.success ? styles.success : styles.error} role="status">{state.message}</small>}
  </form>{!category.isCore && <form action={deleteAction} className={styles.categoryDeleteForm} onSubmit={(event) => { if (!window.confirm(`¿Eliminar la categoría “${category.name}”?`)) event.preventDefault(); }}><input type="hidden" name="category_id" value={category.id}/><button type="submit" disabled={deleting}>{deleting ? "Eliminando…" : "Eliminar"}</button>{deleteState.message && <small role="status">{deleteState.message}</small>}</form>}</div>;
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
    <label className={styles.inlineCategoryCheck}><input type="checkbox" name="show_on_home"/>Mostrar en inicio</label>
    <label className={styles.wide}>Descripción<input name="description" maxLength={300} placeholder="Descripción breve para organizar el catálogo" /></label>
    <div className={styles.formFooter}><button className={styles.primary} disabled={pending}>{pending ? "Guardando…" : "Crear categoría"}</button>{state.message && <p className={state.success ? styles.success : styles.error} role="status">{state.message}</p>}</div>
    </form>
    <h3 className={styles.categorySubheading}>Categorías, inicio y disponibilidad</h3>
    <p className={styles.categoryHint}>Activa “Mostrar en inicio” en las categorías principales que quieres destacar. Las seis categorías originales están protegidas. Una categoría solo se puede eliminar si no tiene productos ni subcategorías.</p>
    <div className={styles.categorySettingsList}>{parents.map((category) => <CategorySettings key={category.id} category={category}/>)}</div>
  </div>;
}
