"use client";

import { useActionState, useEffect, useRef } from "react";
import { createCategoryAction, deleteCategoryAction, updateCategoryAction, type AdminActionState } from "./products/actions";
import styles from "./products/admin.module.css";

const initial: AdminActionState = { message: "", success: false };
type Parent = { id: string; name: string; depth: number; parentId: string | null; isActive: boolean; discountPercent: number; description: string; isCore: boolean; showOnHome: boolean; imageUrl: string | null; iconKey: string };

function CategorySettings({ category }: { category: Parent }) {
  const [state, action, pending] = useActionState(updateCategoryAction, initial);
  const [deleteState, deleteAction, deleting] = useActionState(deleteCategoryAction, initial);
  return <div className={styles.categorySettingsRow}><form action={action} className={styles.categorySettings}>
    <input type="hidden" name="category_id" value={category.id}/>
    <label>Nombre<input name="name" defaultValue={category.name} required minLength={2} maxLength={80}/></label>
    <label>Descripción<input name="description" defaultValue={category.description} maxLength={300}/></label>
    <label>Imagen<input type="file" name="image_file" accept="image/jpeg,image/png,image/webp"/><small>{category.imageUrl ? "Sube otra imagen para reemplazar la actual." : "JPG, PNG o WebP · máximo 4 MB"}</small></label>
    {category.depth === 0 && <label>Ícono<select name="icon_key" defaultValue={category.iconKey}><option value="diamond">Diamante · joyería</option><option value="shirt">Camisa · moda</option><option value="gift">Regalo</option><option value="balloons">Globos · eventos</option><option value="book">Libro · papelería</option><option value="craft">Manualidades</option><option value="generic">Círculo · general</option></select></label>}
    <label className={styles.inlineCategoryCheck}><input type="checkbox" name="is_active" defaultChecked={category.isActive}/>{category.isActive ? "Visible / activa" : "Próximamente"}</label>
    {category.depth === 0 && <label className={styles.inlineCategoryCheck}><input type="checkbox" name="show_on_home" defaultChecked={category.showOnHome}/>Mostrar en inicio</label>}
    <button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar"}</button>
    {state.message && <small className={state.success ? styles.success : styles.error} role="status">{state.message}</small>}
  </form><form action={deleteAction} className={styles.categoryDeleteForm} onSubmit={(event) => { if (!window.confirm(`¿Eliminar “${category.name}”? Debe estar vacía; elimina primero sus productos o subcategorías.`)) event.preventDefault(); }}><input type="hidden" name="category_id" value={category.id}/><button type="submit" disabled={deleting}>{deleting ? "Eliminando…" : "Eliminar"}</button>{deleteState.message && <small role="status">{deleteState.message}</small>}</form></div>;
}

function CategoryCreationForm({ parents, subcategory = false }: { parents: Parent[]; subcategory?: boolean }) {
  const [state, action, pending] = useActionState(createCategoryAction, initial);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.success) form.current?.reset(); }, [state]);
  const roots = parents.filter((parent) => parent.depth === 0);
  return <form ref={form} action={action} className={`${styles.createForm} ${styles.categoryCreateForm}`}>
    {subcategory ? <label>Categoría principal<select name="parent_id" required defaultValue=""><option value="" disabled>Elige a qué categoría pertenece</option>{roots.map((parent) => <option key={parent.id} value={parent.id}>{parent.name}</option>)}</select></label> : <input type="hidden" name="parent_id" value=""/>}
    <label>Nombre<input name="name" minLength={2} maxLength={80} required placeholder={subcategory ? "Ej. Cuadernos cuadriculados" : "Ej. Papelería"} /></label>
    <label>Disponibilidad<select name="availability" defaultValue={subcategory ? "active" : "coming_soon"}><option value="coming_soon">Próximamente</option><option value="active">Disponible</option></select></label>
    {!subcategory && <label>Ícono de la categoría<select name="icon_key" defaultValue="generic"><option value="diamond">Diamante · joyería</option><option value="shirt">Camisa · moda</option><option value="gift">Regalo</option><option value="balloons">Globo · eventos</option><option value="book">Libro · papelería</option><option value="craft">Manualidades</option><option value="generic">General</option></select></label>}
    <label>Imagen<input type="file" name="image_file" accept="image/jpeg,image/png,image/webp"/><small>Opcional · JPG, PNG o WebP · máximo 4 MB.</small></label>
    {!subcategory && <label className={styles.inlineCategoryCheck}><input type="checkbox" name="show_on_home"/>Mostrar en inicio</label>}
    <label className={styles.wide}>Descripción<input name="description" maxLength={300} placeholder="Descripción breve para organizar el catálogo" /></label>
    <div className={styles.formFooter}><button className={styles.primary} disabled={pending}>{pending ? "Guardando…" : subcategory ? "Crear subcategoría" : "Crear categoría principal"}</button>{state.message && <p className={state.success ? styles.success : styles.error} role="status">{state.message}</p>}</div>
  </form>;
}

export function CategoryManager({ parents }: { parents: Parent[] }) {
  const roots = parents.filter((category) => category.depth === 0);
  const subcategories = parents.filter((category) => category.depth > 0);
  return <div className={styles.categoryManager}>
    <div className={styles.categoryCreationGrid}>
      <section className={styles.categoryCreationCard}><h3>Categoría principal</h3><p>Define una sección como Papelería o Decoración.</p><CategoryCreationForm parents={parents}/></section>
      <section className={styles.categoryCreationCard}><h3>Subcategoría</h3><p>Organiza los productos dentro de una categoría principal.</p><CategoryCreationForm parents={parents} subcategory/></section>
    </div>
    <section className={styles.categoryEditSection}><h3 className={styles.categorySubheading}>Categorías principales</h3><p className={styles.categoryHint}>Cambia nombre, ícono, imagen, disponibilidad o presencia en inicio. Para borrar una, primero debe estar vacía.</p><div className={styles.categorySettingsList}>{roots.map((category) => <CategorySettings key={category.id} category={category}/>)}</div></section>
    <section className={styles.categoryEditSection}><h3 className={styles.categorySubheading}>Subcategorías</h3><p className={styles.categoryHint}>Administra cada subcategoría aquí, separada de la categoría que la contiene.</p>{subcategories.length ? <div className={styles.categorySettingsList}>{subcategories.map((category) => <CategorySettings key={category.id} category={category}/>)}</div> : <p className={styles.categoryEmpty}>Todavía no hay subcategorías.</p>}</section>
  </div>;
}
