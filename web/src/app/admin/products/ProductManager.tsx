"use client";

import Link from "next/link";
import Image from "next/image";
import { useActionState, useEffect, useRef, useState } from "react";
import { createProductAction, deleteProductAction, updateProductAction, type AdminActionState } from "./actions";
import styles from "./admin.module.css";

export type ProductCategory = { id: string; name: string; isActive?: boolean; subcategories: { id: string; name: string }[] };
export type CategoryParent = { id: string; name: string; depth: number };
export type AdminProduct = {
  id: string; name: string; description: string; price: number; discountPercent: number; currency: string;
  variantLabel: string;
  stock: number; imagePath: string | null; imageUrl: string | null; status: string;
  categoryId: string; categoryName: string;
  customizationEnabled: boolean; customizationFields: string[]; customizationImageRequired: boolean;
  designs: { name: string; stock: number }[];
};
const initialState: AdminActionState = { message: "", success: false };

function ProductEditor({ product, categories }: { product: AdminProduct; categories: ProductCategory[] }) {
  const [state, formAction, pending] = useActionState(updateProductAction, initialState);
  const [deleteState, deleteFormAction, deletePending] = useActionState(deleteProductAction, initialState);
  const initialCategory = categories.find((category) => category.id === product.categoryId || category.subcategories.some((sub) => sub.id === product.categoryId))?.id ?? categories[0]?.id ?? "";
  const [parentId, setParentId] = useState(initialCategory);
  return <div className={styles.productEditor}>
    <details><summary>Editar producto</summary><form action={formAction} className={styles.editProductForm}>
      <input type="hidden" name="product_id" value={product.id}/>
      <label>Nombre<input name="name" defaultValue={product.name} required minLength={2} maxLength={120}/></label>
      <fieldset className={styles.categoryFields}><legend>Clasificación del producto</legend><label>Categoría principal<select name="parent_category_id" value={parentId} onChange={(event) => setParentId(event.target.value)}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label>Subcategoría (opcional)<select key={parentId} name="category_id" defaultValue={categories.find((category) => category.id === parentId)?.subcategories.some((sub) => sub.id === product.categoryId) ? product.categoryId : ""}><option value="">Guardar directamente en {categories.find((category) => category.id === parentId)?.name ?? "la categoría"}</option>{categories.find((category) => category.id === parentId)?.subcategories.map((sub) => <option key={sub.id} value={sub.id}>{sub.name}</option>)}</select></label></fieldset>
      <label>Presentación<input name="variant_label" defaultValue={product.variantLabel} maxLength={100}/></label>
      <label>Precio original (COP)<input type="number" name="price" min="0" step="1" defaultValue={product.price} required/></label>
      <label>Inventario<input type="number" name="stock" min="0" step="1" defaultValue={product.stock} required/></label>
      <label className={styles.fullField}>Diseños e inventario, uno por línea<textarea name="designs" defaultValue={product.designs.map((design) => `${design.name} | ${design.stock}`).join("\n")} rows={4} placeholder="Azul | 5\nFlores | 3"/><small>Opcional. Escribe Diseño | unidades. Si agregas fotos abajo, se asignan en el mismo orden a las primeras líneas.</small></label>
      <label className={styles.fullField}>Fotos de diseños<input type="file" name="design_images" accept="image/jpeg,image/png,image/webp" multiple/><small>Opcional · JPG, PNG o WebP · máximo 4 MB cada una.</small></label>
      <label>Visibilidad<select name="status" defaultValue={product.status}><option value="active">Publicado</option><option value="draft">Borrador</option><option value="archived">Archivado</option></select></label>
      <label className={styles.fullField}>Descripción<textarea name="description" defaultValue={product.description} maxLength={1000} rows={3}/></label>
      <label><input type="checkbox" name="customization_enabled" defaultChecked={product.customizationEnabled}/> Permitir personalización del cliente</label>
      <label className={styles.fullField}>Datos que debe indicar, uno por línea<textarea name="customization_fields" defaultValue={product.customizationFields.join("\n")} maxLength={500} rows={3} placeholder="Talla\nTexto para imprimir"/></label>
      <label className={styles.fullField}><input type="checkbox" name="customization_image_required" defaultChecked={product.customizationImageRequired}/> Solicitar imagen o referencia del cliente</label>
      <label className={styles.fullField}>Cambiar foto<input type="file" name="image_file" accept="image/jpeg,image/png,image/webp"/><small>Opcional · JPG, PNG o WebP · máximo 4 MB</small></label>
      <div className={styles.editButtons}><button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar cambios"}</button>{state.message && <small className={state.success ? styles.success : styles.error} role="status">{state.message}</small>}</div>
    </form></details>
    <form action={deleteFormAction} className={styles.deleteProductForm} onSubmit={(event) => { if (!window.confirm(`¿Eliminar por completo “${product.name}”? Los datos históricos de pedidos se conservarán.`)) event.preventDefault(); }}><input type="hidden" name="product_id" value={product.id}/><button type="submit" disabled={deletePending}>{deletePending ? "Eliminando…" : "Eliminar definitivamente"}</button>{deleteState.message && <small className={deleteState.success ? styles.success : styles.error} role="status">{deleteState.message}</small>}</form>
  </div>;
}

export function ProductManager({ products, categories, loadError }: { products: AdminProduct[]; categories: ProductCategory[]; loadError: boolean }) {
  const [state, formAction, pending] = useActionState(createProductAction, initialState);
  const [selectedCategoryId, setSelectedCategoryId] = useState(categories[0]?.id ?? "");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  return <main className={styles.shell}>
    <header className={styles.header}><Link href="/">← Volver a la tienda</Link><span>ENTRE LÍNEAS · ADMINISTRACIÓN</span><Link href="/admin">Panel de administración</Link></header>
    <div className={styles.heading}><div><p className={styles.eyebrow}>CATÁLOGO</p><h1>Administrar papelería</h1><p>Agrega productos, ajusta precios y controla qué aparece en la tienda.</p></div><span className={styles.adminBadge}>Administrador</span></div>

    <section className={styles.panel} id="crear-producto">
      <div className={styles.panelHeading}><h2>Agregar producto</h2><p>Los cambios se reflejan en el catálogo después de guardar.</p></div>
      {categories.length === 0 ? <p className={styles.error}>No encontramos categorías con subcategorías activas. Crea una subcategoría en el panel antes de registrar el producto.</p> : <form ref={formRef} action={formAction} className={styles.createForm}>
        <div className={styles.formSection}><h3>1. Datos del producto</h3><p>Empieza por el nombre y la categoría donde aparecerá en la tienda.</p><div className={styles.formGrid}>
        <label>Nombre del producto<input name="name" required minLength={2} maxLength={120} placeholder="Ej. Cuaderno"/></label>
        <label>Categoría principal<select name="parent_category_id" required value={selectedCategoryId} onChange={(event) => setSelectedCategoryId(event.target.value)}><option value="" disabled>Selecciona una categoría</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        </div></div>
        <div className={styles.formSection}><h3>2. Subcategoría</h3><p>Es opcional. Si todavía no existe una subcategoría, el producto se guardará directamente en la categoría principal.</p><label>Subcategoría<select key={selectedCategoryId} name="category_id" defaultValue=""><option value="">Sin subcategoría · {categories.find((category) => category.id === selectedCategoryId)?.name ?? "categoría principal"}</option>{(categories.find((category) => category.id === selectedCategoryId)?.subcategories ?? []).map((subcategory) => <option key={subcategory.id} value={subcategory.id}>{subcategory.name}</option>)}</select></label></div>
        <label>Precio (COP)<input type="number" name="price" required min="0" step="100" placeholder="35000"/></label>
        <label>Unidades disponibles<input type="number" name="stock" required min="0" step="1" defaultValue="0"/></label>
        <label>Presentación o variante<input name="variant_label" maxLength={100} placeholder="Ej. Cuadriculado · 100 hojas"/><small>Opcional. Cada presentación usa su propio precio y stock.</small></label>
        <label className={styles.wide}>Diseños e inventario, uno por línea<textarea name="designs" rows={4} placeholder="Azul | 5\nFlores | 3"/><small>Opcional. El cliente elige entre estos diseños. Cada uno descuenta su propio stock.</small></label>
        <label className={styles.wide}>Fotos de los diseños<input type="file" name="design_images" accept="image/jpeg,image/png,image/webp" multiple/><small>Se asignan en orden a los primeros diseños de la lista. Máximo 4 MB por foto.</small></label>
        <label className={styles.wide}>Descripción<textarea name="description" maxLength={1000} rows={3} placeholder="Describe brevemente el producto"/></label>
        <label className={`${styles.checkLabel} ${styles.wide}`}><input type="checkbox" name="customization_enabled"/><span>Producto personalizable · el cliente podrá indicar detalles y adjuntar su referencia</span></label>
        <label className={styles.wide}>Datos que debe indicar el cliente, uno por línea<textarea name="customization_fields" maxLength={500} rows={3} placeholder="Talla\nIdea o texto que quiere estampar"/><small>Opcional · hasta 8 indicaciones. Ejemplos: talla, color, mensaje o tipo de acabado.</small></label>
        <label className={`${styles.checkLabel} ${styles.wide}`}><input type="checkbox" name="customization_image_required"/><span>Solicitar una imagen o foto de referencia (máximo 5 MB)</span></label>
        <label className={styles.wide}>Foto del producto<input type="file" name="image_file" accept="image/jpeg,image/png,image/webp"/><small>Opcional · JPG, PNG o WebP · máximo 4 MB</small></label>
        <label className={`${styles.checkLabel} ${styles.wide}`}><input type="checkbox" name="is_active" defaultChecked/><span>Publicar al guardar</span></label>
        <div className={styles.formFooter}><button type="submit" className={styles.primary} disabled={pending}>{pending ? "Guardando producto…" : "Agregar producto"}</button>{state.message && <p className={state.success ? styles.success : styles.error} role="status">{state.message}</p>}</div>
      </form>}
    </section>

    <section className={styles.panel}>
      <div className={styles.panelHeading}><h2>Productos</h2><p>{products.length} en el catálogo</p></div>
      {loadError ? <p className={styles.error}>No se pudo cargar el catálogo desde Supabase.</p> : products.length === 0 ? <div className={styles.empty}><span>✳</span><p>Aún no hay productos. Agrega el primero desde el formulario.</p></div> : <div className={styles.productList}>{products.map((product) => <article className={styles.productRow} key={product.id}>
        <div className={styles.thumb}>{product.imageUrl ? <Image src={product.imageUrl} alt="" fill sizes="52px" unoptimized /> : <span>EL</span>}</div>
        <div className={styles.productName}><strong>{product.name}{product.variantLabel ? ` · ${product.variantLabel}` : ""}</strong><small>{product.categoryName} · {product.stock} disponibles</small><span className={product.status === "active" ? styles.published : styles.draft}>{product.status === "active" ? "Publicado" : "Borrador"}</span></div>
        <ProductEditor product={product} categories={categories}/>
      </article>)}</div>}
    </section>
  </main>;
}
