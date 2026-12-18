"use client";

import { useActionState, useEffect, useRef } from "react";
import { createCategoryAction, type AdminActionState } from "./products/actions";
import styles from "./products/admin.module.css";

const initial: AdminActionState = { message: "", success: false };
type Parent = { id: string; name: string; depth: number };

export function CategoryManager({ parents }: { parents: Parent[] }) {
  const [state, action, pending] = useActionState(createCategoryAction, initial);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.success) form.current?.reset(); }, [state]);
  return <form ref={form} action={action} className={styles.createForm}>
    <label>Nombre<input name="name" minLength={2} maxLength={80} required placeholder="Ej. Cuadernos cuadriculados" /></label>
    <label>Dentro de<select name="parent_id" defaultValue="" required><option value="" disabled>Elige categoría</option>{parents.map((parent) => <option key={parent.id} value={parent.id}>{"— ".repeat(parent.depth)}{parent.name}</option>)}</select></label>
    <label className={styles.wide}>Descripción<input name="description" maxLength={300} placeholder="Descripción breve para organizar el catálogo" /></label>
    <div className={styles.formFooter}><button className={styles.primary} disabled={pending}>{pending ? "Guardando…" : "Crear categoría"}</button>{state.message && <p className={state.success ? styles.success : styles.error} role="status">{state.message}</p>}</div>
  </form>;
}
