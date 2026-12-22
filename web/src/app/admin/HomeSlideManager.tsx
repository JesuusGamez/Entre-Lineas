"use client";

import Image from "next/image";
import { useActionState, useEffect, useRef } from "react";
import { createHomeSlideAction, deleteHomeSlideAction, updateHomeSlideAction } from "./home-actions";
import type { HomeSlide } from "@/features/catalog/actions";
import type { AdminActionState } from "./products/actions";
import styles from "./products/admin.module.css";

const initial: AdminActionState = { message: "", success: false };

function SlideEditor({ slide }: { slide: HomeSlide }) {
  const [state, action, pending] = useActionState(updateHomeSlideAction, initial);
  const [deleteState, deleteAction, deleting] = useActionState(deleteHomeSlideAction, initial);
  return <article className={styles.slideAdminRow}>
    <div className={styles.slideAdminThumb}><Image src={slide.image_url} alt="" fill sizes="100px" unoptimized/></div>
    <form action={action} className={styles.categorySettings}>
      <input type="hidden" name="slide_id" value={slide.id}/>
      <label>Texto del carrusel<input name="title" defaultValue={slide.title} required minLength={2} maxLength={180}/></label>
      <label>Orden<input type="number" name="sort_order" min="0" step="1" defaultValue={slide.sort_order} required/></label>
      <label>Nueva imagen<input type="file" name="image_file" accept="image/jpeg,image/png,image/webp"/><small>Opcional · máximo 5 MB.</small></label>
      <label className={styles.inlineCategoryCheck}><input type="checkbox" name="is_active" defaultChecked/>Mostrar en carrusel</label>
      <button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar"}</button>
      {state.message && <small className={state.success ? styles.success : styles.error} role="status">{state.message}</small>}
    </form>
    <form action={deleteAction} className={styles.categoryDeleteForm} onSubmit={(event) => { if (!window.confirm("¿Quitar esta diapositiva del carrusel?")) event.preventDefault(); }}>
      <input type="hidden" name="slide_id" value={slide.id}/><button type="submit" disabled={deleting}>{deleting ? "Quitando…" : "Eliminar"}</button>
      {deleteState.message && <small role="status">{deleteState.message}</small>}
    </form>
  </article>;
}

export function HomeSlideManager({ slides }: { slides: HomeSlide[] }) {
  const [state, action, pending] = useActionState(createHomeSlideAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.success) formRef.current?.reset(); }, [state]);
  return <div className={styles.homeSlideManager}>
    <p className={styles.categoryHint}>Añade fotos, cambia los textos y ajusta su orden. El carrusel rota automáticamente cada 10 segundos; el visitante también puede avanzar con las flechas o los puntos.</p>
    <form ref={formRef} action={action} className={styles.createForm}>
      <label>Texto que aparece sobre la imagen<input name="title" required minLength={2} maxLength={180} placeholder="Ej. Papelería para acompañar tus ideas."/></label>
      <label>Imagen<input type="file" name="image_file" accept="image/jpeg,image/png,image/webp" required/><small>JPG, PNG o WebP · máximo 5 MB.</small></label>
      <label>Orden<input type="number" name="sort_order" min="0" step="1" defaultValue={slides.length} required/></label>
      <label className={styles.inlineCategoryCheck}><input type="checkbox" name="is_active" defaultChecked/>Mostrar de inmediato</label>
      <div className={styles.formFooter}><button className={styles.primary} disabled={pending}>{pending ? "Añadiendo…" : "＋ Añadir al carrusel"}</button>{state.message && <p className={state.success ? styles.success : styles.error} role="status">{state.message}</p>}</div>
    </form>
    <h3 className={styles.categorySubheading}>Diapositivas actuales ({slides.length})</h3>
    <div className={styles.homeSlideList}>{slides.map((slide) => <SlideEditor key={slide.id} slide={slide}/>)}</div>
  </div>;
}
