"use client";

import Link from "next/link";
import Image from "next/image";
import { FormEvent, startTransition, useActionState, useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { createProductAction, updateProductAction, type AdminActionState } from "./actions";
import styles from "./admin.module.css";

export type ProductCategory = { id: string; name: string };
export type CategoryParent = { id: string; name: string; depth: number };
export type AdminProduct = {
  id: string; name: string; description: string; price: number; currency: string;
  variantLabel: string;
  stock: number; imagePath: string | null; imageUrl: string | null; status: string;
  categoryId: string; categoryName: string;
};
const initialState: AdminActionState = { message: "", success: false };

function ProductEditor({ product }: { product: AdminProduct }) {
  const [state, formAction, pending] = useActionState(updateProductAction, initialState);
  return <form action={formAction} className={styles.priceForm}>
    <input type="hidden" name="product_id" value={product.id}/>
    <label className={styles.srOnly} htmlFor={`price-${product.id}`}>Precio de {product.name}</label><input id={`price-${product.id}`} type="number" name="price" min="0" step="100" defaultValue={product.price} required aria-label={`Precio de ${product.name} en pesos colombianos`}/>
    <label className={styles.srOnly} htmlFor={`stock-${product.id}`}>Inventario de {product.name}</label><input id={`stock-${product.id}`} type="number" name="stock" min="0" step="1" defaultValue={product.stock} required aria-label={`Unidades de ${product.name}`}/>
    <select name="status" defaultValue={product.status} aria-label={`Estado de ${product.name}`}><option value="active">Publicado</option><option value="draft">Borrador</option><option value="archived">Archivado</option></select>
    <button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar"}</button>
    {state.message && <small className={state.success ? styles.success : styles.error}>{state.message}</small>}
  </form>;
}

export function ProductManager({ products, categories, loadError }: { products: AdminProduct[]; categories: ProductCategory[]; loadError: boolean }) {
  const [state, formAction, pending] = useActionState(createProductAction, initialState);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError("");
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const formData = new FormData(form);
    const file = formData.get("image_file");
    let imagePath = "";

    if (file instanceof File && file.size > 0) {
      if (file.size > 5 * 1024 * 1024) { setUploadError("La imagen no puede pesar más de 5 MB."); return; }
      const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
      const extension = extensions[file.type];
      if (!extension) { setUploadError("Usa una imagen JPG, PNG o WebP."); return; }
      const supabase = createSupabaseBrowserClient();
      if (!supabase) { setUploadError("La conexión con Supabase no está configurada."); return; }
      setUploading(true);
      const path = `${crypto.randomUUID()}.${extension}`;
      const { error } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type, upsert: false });
      setUploading(false);
      if (error) { setUploadError("No se pudo subir la foto. Revisa tu sesión e inténtalo de nuevo."); return; }
      imagePath = path;
    }

    formData.delete("image_file");
    formData.set("image_path", imagePath);
    startTransition(() => formAction(formData));
  }

  return <main className={styles.shell}>
    <header className={styles.header}><Link href="/admin">← Panel de administración</Link><span>ENTRE LÍNEAS · ADMINISTRACIÓN</span></header>
    <div className={styles.heading}><div><p className={styles.eyebrow}>CATÁLOGO</p><h1>Administrar papelería</h1><p>Agrega productos, ajusta precios y controla qué aparece en la tienda.</p></div><span className={styles.adminBadge}>Administrador</span></div>

    <section className={styles.panel} id="crear-producto">
      <div className={styles.panelHeading}><h2>Agregar producto</h2><p>Los cambios se reflejan en el catálogo después de guardar.</p></div>
      {categories.length === 0 ? <p className={styles.error}>No encontramos secciones. La migración inicial de la base de datos debe estar aplicada.</p> : <form ref={formRef} className={styles.createForm} onSubmit={handleCreate}>
        <label>Nombre del producto<input name="name" required minLength={2} maxLength={120} placeholder="Ej. Cuaderno"/></label>
        <label>Sección<select name="category_id" required defaultValue=""><option value="" disabled>Selecciona una sección</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        <label>Precio (COP)<input type="number" name="price" required min="0" step="100" placeholder="35000"/></label>
        <label>Unidades disponibles<input type="number" name="stock" required min="0" step="1" defaultValue="0"/></label>
        <label>Presentación o variante<input name="variant_label" maxLength={100} placeholder="Ej. Cuadriculado · 100 hojas"/><small>Opcional. Cada presentación usa su propio precio y stock.</small></label>
        <details className={`${styles.wide} ${styles.optionalDetails}`}><summary>Agregar descripción y foto (opcional)</summary><div className={styles.optionalFields}><label>Descripción<textarea name="description" maxLength={1000} rows={3} placeholder="Describe brevemente el producto"/></label><label>Foto del producto<input type="file" name="image_file" accept="image/jpeg,image/png,image/webp"/><small>JPG, PNG o WebP · máximo 5 MB</small></label></div></details>
        <label className={`${styles.checkLabel} ${styles.wide}`}><input type="checkbox" name="is_active" defaultChecked/><span>Publicar al guardar</span></label>
        <div className={styles.formFooter}><button type="submit" className={styles.primary} disabled={pending || uploading}>{uploading ? "Subiendo imagen…" : pending ? "Guardando…" : "Agregar producto"}</button>{(state.message || uploadError) && <p className={state.success && !uploadError ? styles.success : styles.error} role="status">{uploadError || state.message}</p>}</div>
      </form>}
    </section>

    <section className={styles.panel}>
      <div className={styles.panelHeading}><h2>Productos</h2><p>{products.length} en el catálogo</p></div>
      {loadError ? <p className={styles.error}>No se pudo cargar el catálogo desde Supabase.</p> : products.length === 0 ? <div className={styles.empty}><span>✳</span><p>Aún no hay productos. Agrega el primero desde el formulario.</p></div> : <div className={styles.productList}>{products.map((product) => <article className={styles.productRow} key={product.id}>
        <div className={styles.thumb}>{product.imageUrl ? <Image src={product.imageUrl} alt="" fill sizes="52px" unoptimized /> : <span>EL</span>}</div>
        <div className={styles.productName}><strong>{product.name}{product.variantLabel ? ` · ${product.variantLabel}` : ""}</strong><small>{product.categoryName} · {product.stock} disponibles</small><span className={product.status === "active" ? styles.published : styles.draft}>{product.status === "active" ? "Publicado" : "Borrador"}</span></div>
        <ProductEditor product={product}/>
      </article>)}</div>}
    </section>
  </main>;
}
