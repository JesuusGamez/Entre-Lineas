"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useActionState, useMemo, useRef, useState } from "react";
import { createProductAction, deleteProductAction, updateProductAction, type AdminActionState } from "./actions";
import { DeliveryTime } from "./DeliveryTime";
import { StockMode } from "./StockMode";
import { takeGalleryFiles, uploadGalleryFiles } from "./gallery-upload";
import styles from "./admin.module.css";

export type ProductCategory = { id: string; name: string; isActive: boolean; subcategories: ProductCategory[] };
export type CategoryParent = { id: string; name: string; depth: number };
export type AdminProduct = {
  id: string; name: string; description: string; price: number; discountPercent: number; currency: string;
  variantLabel: string;
  stock: number; unlimitedStock: boolean; quoteRequired: boolean; leadBusinessDays: number; deliveryAvailable: boolean; imagePath: string | null; imageUrl: string | null; status: string;
  categoryId: string; categoryName: string; rootCategoryId: string; rootCategoryName: string; secondaryCategoryId: string | null; secondaryCategoryName: string | null; categoryPath: string;
  customizationEnabled: boolean; customizationFields: string[]; customizationImageRequired: boolean;
  designs: { name: string; stock: number; price?: number | null }[];
  gallery: { path: string; url: string }[];
};
function leafOptions(root?: ProductCategory, secondary?: ProductCategory) {
  if (secondary) return secondary.subcategories.map((leaf) => ({ id: leaf.id, name: leaf.name, isActive: leaf.isActive }));
  return (root?.subcategories ?? []).filter((child) => child.isActive).flatMap((child) =>
    child.subcategories.length ? child.subcategories.map((leaf) => ({ id: leaf.id, name: leaf.name + " · " + child.name, isActive: leaf.isActive })) : [{ id: child.id, name: child.name, isActive: child.isActive }]);
}
const initialState: AdminActionState = { message: "", success: false };

function ProductEditor({ product, categories }: { product: AdminProduct; categories: ProductCategory[] }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(async (previous: AdminActionState, formData: FormData) => {
    const gallery = takeGalleryFiles(formData);
    if (gallery.error) return { success: false, message: gallery.error };
    const result = await updateProductAction(previous, formData);
    if (result.success) {
      const error = await uploadGalleryFiles(product.id, gallery.files);
      router.refresh();
      if (error) return { success: false, message: error };
    }
    return result;
  }, initialState);
  const [deleteState, deleteFormAction, deletePending] = useActionState(deleteProductAction, initialState);
  const [parentId, setParentId] = useState(product.rootCategoryId || categories[0]?.id || "");
  const [secondaryId, setSecondaryId] = useState(product.secondaryCategoryId ?? "");
  const [subcategoryId, setSubcategoryId] = useState(product.secondaryCategoryId && product.secondaryCategoryId !== product.categoryId ? product.categoryId : "");
  const [hasVariants, setHasVariants] = useState(product.designs.length > 0);
  const [unlimited, setUnlimited] = useState(product.unlimitedStock);
  const [customizable, setCustomizable] = useState(product.customizationEnabled);
  const [quote, setQuote] = useState(product.quoteRequired);
  const selectedRoot = categories.find((category) => category.id === parentId);
  const selectedSecondary = selectedRoot?.subcategories.find((category) => category.id === secondaryId);
  return <div className={styles.productEditor}>
    <details><summary>Editar producto</summary><form action={formAction} className={styles.editProductForm}>
      <input type="hidden" name="product_id" value={product.id}/>
      <label>Nombre<input name="name" defaultValue={product.name} required minLength={2} maxLength={120}/></label>
      <fieldset className={styles.categoryFields}><legend>Clasificación del producto</legend><label>Categoría principal<select name="parent_category_id" value={parentId} onChange={(event) => { setParentId(event.target.value); setSecondaryId(""); setSubcategoryId(""); }}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}{category.isActive ? "" : " · Próximamente"}</option>)}</select></label>
      <label>Categoría secundaria (opcional)<select name="secondary_category_id" value={secondaryId} onChange={(event) => { setSecondaryId(event.target.value); setSubcategoryId(""); }}><option value="">Guardar directamente en {selectedRoot?.name ?? "la categoría principal"}</option>{selectedRoot?.subcategories.map((category) => <option key={category.id} value={category.id}>{category.name}{category.isActive ? "" : " · Próximamente"}</option>)}</select></label>
      <label>Subcategoría (opcional)<select name="category_id" value={subcategoryId} disabled={!selectedRoot} onChange={(event) => setSubcategoryId(event.target.value)}><option value="">{selectedSecondary ? `Guardar en ${selectedSecondary.name}` : "Sin subcategoría"}</option>{leafOptions(selectedRoot, selectedSecondary).map((category) => <option key={category.id} value={category.id}>{category.name}{category.isActive ? "" : " · Próximamente"}</option>)}</select></label></fieldset>
      <label>Presentación<input name="variant_label" defaultValue={product.variantLabel} maxLength={100}/></label>
      <label className={styles.checkLabel}><input type="checkbox" name="quote_required" checked={quote || customizable} disabled={customizable} onChange={(event) => setQuote(event.target.checked)}/> Precio a cotizar por WhatsApp</label>
      {quote || customizable ? <input type="hidden" name="price" value="0"/> : <label>Precio original (COP)<input type="number" name="price" min="0" step="1" defaultValue={product.price} required/></label>}
      <DeliveryTime initialDays={product.leadBusinessDays} initiallyAvailable={product.deliveryAvailable}/>
      <StockMode unlimited={unlimited} onChange={setUnlimited}/>
      {hasVariants || unlimited ? <input type="hidden" name="stock" value={product.stock}/> : <label>Inventario<input type="number" name="stock" min="0" step="1" defaultValue={product.stock} required/></label>}
      <fieldset className={`${styles.choiceFieldset} ${styles.fullField}`}><legend>¿Tiene variantes o diseños?</legend><label><input type="radio" name="has_variants" value="yes" checked={hasVariants} onChange={() => setHasVariants(true)}/> Sí</label><label><input type="radio" name="has_variants" value="no" checked={!hasVariants} onChange={() => setHasVariants(false)}/> No</label></fieldset>
      {hasVariants && <><label className={styles.fullField}>Variantes e inventario, una por línea<textarea name="designs" defaultValue={product.designs.map((design) => `${design.name} | ${design.stock}${design.price == null ? "" : ` | ${design.price}`}`).join("\n")} rows={4} placeholder="Dorado | 5\nPlateado | 3"/><small>{unlimited ? "Escribe un nombre por línea o Variante | unidades para conservar cantidades futuras." : "Escribe Variante | unidades. Puedes añadir un precio propio: Variante | unidades | precio. Si lo omites, se usa el precio del producto."}</small></label>
      <label className={styles.fullField}>Fotos de variantes<input type="file" name="design_images" accept="image/jpeg,image/png,image/webp" multiple/><small>Opcional · JPG, PNG o WebP · máximo 4 MB cada una.</small></label></>}
      <label>Visibilidad<select name="status" defaultValue={product.status}><option value="active">Publicado</option><option value="draft">Borrador</option><option value="archived">Archivado</option></select></label>
      <label className={styles.fullField}>Descripción<textarea name="description" defaultValue={product.description} maxLength={1000} rows={3}/></label>
      <fieldset className={`${styles.choiceFieldset} ${styles.fullField}`}><legend>¿Es personalizable?</legend><label><input type="radio" name="customization_enabled" value="yes" checked={customizable} onChange={() => setCustomizable(true)}/> Sí</label><label><input type="radio" name="customization_enabled" value="no" checked={!customizable} onChange={() => setCustomizable(false)}/> No</label></fieldset>
      {customizable && <p className={styles.fullField}>El cliente contactará por WhatsApp para compartir su idea y recibir una cotización.</p>}
      <label className={styles.fullField}>Cambiar foto<input type="file" name="image_file" accept="image/jpeg,image/png,image/webp"/><small>Opcional · JPG, PNG o WebP · máximo 4 MB</small></label>
      <label className={styles.fullField}>Añadir fotos a la galería<input type="file" name="gallery_images" accept="image/jpeg,image/png,image/webp" multiple/><small>Hasta 12 fotos adicionales por operación.</small></label>
      {product.gallery.map((photo) => <label className={`${styles.checkLabel} ${styles.fullField}`} key={photo.path}><input type="checkbox" name="remove_gallery" value={photo.path}/> Quitar foto de la galería <Image src={photo.url} alt="Foto de galería" width={44} height={44} unoptimized/></label>)}
      <div className={styles.editButtons}><button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar cambios"}</button>{state.message && <small className={state.success ? styles.success : styles.error} role="status">{state.message}</small>}</div>
    </form></details>
    <form action={deleteFormAction} className={styles.deleteProductForm} onSubmit={(event) => { if (!window.confirm(`¿Eliminar por completo “${product.name}”? Los datos históricos de pedidos se conservarán.`)) event.preventDefault(); }}><input type="hidden" name="product_id" value={product.id}/><button type="submit" disabled={deletePending}>{deletePending ? "Eliminando…" : "Eliminar definitivamente"}</button>{deleteState.message && <small className={deleteState.success ? styles.success : styles.error} role="status">{deleteState.message}</small>}</form>
  </div>;
}

export function ProductManager({ products, categories, loadError }: { products: AdminProduct[]; categories: ProductCategory[]; loadError: boolean }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const activeCategories = categories.filter((category) => category.isActive);
  const [selectedCategoryId, setSelectedCategoryId] = useState(activeCategories[0]?.id ?? "");
  const [customizable, setCustomizable] = useState(false);
  const [quote, setQuote] = useState(false);
  const [hasVariants, setHasVariants] = useState(false);
  const [unlimited, setUnlimited] = useState(true);
  const [state, formAction, pending] = useActionState(async (previousState: AdminActionState, formData: FormData) => {
    const gallery = takeGalleryFiles(formData);
    if (gallery.error) return { success: false, message: gallery.error };
    const nextState = await createProductAction(previousState, formData);
    if (nextState.success) {
      const error = nextState.productId ? await uploadGalleryFiles(nextState.productId, gallery.files) : "";
      formRef.current?.reset();
      setCustomizable(false);
      setQuote(false);
      setHasVariants(false);
      setUnlimited(true);
      router.refresh();
      if (error) return { success: false, message: error };
    }
    return nextState;
  }, initialState);
  const [search, setSearch] = useState("");
  const [rootFilter, setRootFilter] = useState("");
  const [secondaryFilter, setSecondaryFilter] = useState("");
  const [subcategoryFilter, setSubcategoryFilter] = useState("");
  const [selectedSecondaryId, setSelectedSecondaryId] = useState("");
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState("");
  const filteredProducts = useMemo(() => products.filter((product) => {
    const normalized = search.trim().toLocaleLowerCase("es");
    const matchesSearch = !normalized || [product.name, product.variantLabel, product.categoryName, product.rootCategoryName, product.secondaryCategoryName ?? "", product.categoryPath].some((value) => value.toLocaleLowerCase("es").includes(normalized));
    return matchesSearch && (!rootFilter || product.rootCategoryId === rootFilter) && (!secondaryFilter || product.secondaryCategoryId === secondaryFilter) && (!subcategoryFilter || product.categoryId === subcategoryFilter);
  }), [products, rootFilter, secondaryFilter, search, subcategoryFilter]);
  const groupedProducts = useMemo(() => {
    const groups = new Map<string, { label: string; products: AdminProduct[] }>();
    for (const product of filteredProducts) {
      const label = product.categoryPath;
      const group = groups.get(label) ?? { label, products: [] };
      group.products.push(product);
      groups.set(label, group);
    }
    return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, "es"));
  }, [filteredProducts]);
  const selectedRoot = categories.find((category) => category.id === rootFilter);
  const selectedFilterSecondary = selectedRoot?.subcategories.find((category) => category.id === secondaryFilter);
  const selectedCreateRoot = activeCategories.find((category) => category.id === selectedCategoryId);
  const selectedCreateSecondary = selectedCreateRoot?.subcategories.find((category) => category.id === selectedSecondaryId);

  return <main className={styles.shell}>
    <header className={styles.header}><Link href="/">← Volver a la tienda</Link><span>ENTRE LÍNEAS · ADMINISTRACIÓN</span><Link href="/admin">Panel de administración</Link></header>
      <div className={styles.heading}><div><p className={styles.eyebrow}>CATÁLOGO</p><h1>Administrar productos</h1><p>Agrega, busca y organiza productos por categoría y subcategoría.</p></div><span className={styles.adminBadge}>Administrador</span></div>

    <section className={styles.panel} id="crear-producto">
      <div className={styles.panelHeading}><h2>Agregar producto</h2><p>Los cambios se reflejan en el catálogo después de guardar.</p></div>
      {activeCategories.length === 0 ? <p className={styles.error}>No hay categorías activas para agregar productos. Activa una categoría desde el panel de administración.</p> : <form ref={formRef} action={formAction} className={styles.createForm}>
        <div className={styles.formSection}><h3>1. Datos del producto</h3><p>Empieza por el nombre y la categoría donde aparecerá en la tienda.</p><div className={styles.formGrid}>
        <label>Nombre del producto<input name="name" required minLength={2} maxLength={120} placeholder="Ej. Cuaderno"/></label>
        <label>Categoría principal<select name="parent_category_id" required value={selectedCategoryId} onChange={(event) => { setSelectedCategoryId(event.target.value); setSelectedSecondaryId(""); setSelectedSubcategoryId(""); }}><option value="" disabled>Selecciona una categoría</option>{activeCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        </div></div>
        <div className={styles.formSection}><h3>2. Organización del catálogo</h3><p>La categoría secundaria es opcional. Puedes elegir una subcategoría directamente.</p><div className={styles.formGrid}><label>Categoría secundaria<select name="secondary_category_id" value={selectedSecondaryId} onChange={(event) => { setSelectedSecondaryId(event.target.value); setSelectedSubcategoryId(""); }}><option value="">Sin categoría secundaria</option>{selectedCreateRoot?.subcategories.filter((category) => category.isActive).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>Subcategoría<select name="category_id" value={selectedSubcategoryId} onChange={(event) => setSelectedSubcategoryId(event.target.value)} disabled={!selectedCreateRoot}><option value="">{selectedCreateSecondary ? `Sin subcategoría · ${selectedCreateSecondary.name}` : "Sin subcategoría"}</option>{leafOptions(selectedCreateRoot, selectedCreateSecondary).filter((category) => category.isActive).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label></div></div>
        <label className={styles.checkLabel}><input type="checkbox" name="quote_required" checked={quote || customizable} disabled={customizable} onChange={(event) => setQuote(event.target.checked)}/> Precio a cotizar por WhatsApp</label>
        {quote || customizable ? <input type="hidden" name="price" value="0"/> : <label>Precio (COP)<input type="number" name="price" required min="0" step="1" placeholder="35000"/></label>}
        <DeliveryTime/>
        <StockMode unlimited={unlimited} onChange={setUnlimited}/>
        {hasVariants || unlimited ? <input type="hidden" name="stock" value="0"/> : <label>Unidades disponibles<input type="number" name="stock" required min="0" step="1" defaultValue="0"/></label>}
        <label>Presentación o variante<input name="variant_label" maxLength={100} placeholder="Ej. Cuadriculado · 100 hojas"/><small>Opcional. Cada presentación usa su propio precio y stock.</small></label>
        <fieldset className={`${styles.choiceFieldset} ${styles.wide}`}><legend>¿Tiene variantes o diseños?</legend><label><input type="radio" name="has_variants" value="yes" checked={hasVariants} onChange={() => setHasVariants(true)}/> Sí</label><label><input type="radio" name="has_variants" value="no" checked={!hasVariants} onChange={() => setHasVariants(false)}/> No</label></fieldset>
        {hasVariants && <><label className={styles.wide}>Variantes e inventario, una por línea<textarea name="designs" rows={4} placeholder="Dorado | 5\nPlateado | 3"/><small>Escribe Variante | unidades | precio opcional.</small></label>
        <label className={styles.wide}>Fotos de las variantes<input type="file" name="design_images" accept="image/jpeg,image/png,image/webp" multiple/><small>Se asignan en orden a las primeras variantes de la lista. Máximo 4 MB por foto.</small></label></>}
        <label className={styles.wide}>Descripción<textarea name="description" maxLength={1000} rows={3} placeholder="Describe brevemente el producto"/></label>
        <fieldset className={`${styles.choiceFieldset} ${styles.wide}`}><legend>¿El producto es personalizable?</legend><label><input type="radio" name="customization_enabled" value="yes" checked={customizable} onChange={() => setCustomizable(true)}/> Sí</label><label><input type="radio" name="customization_enabled" value="no" checked={!customizable} onChange={() => setCustomizable(false)}/> No</label></fieldset>
        {customizable && <p className={styles.wide}>El cliente contactará por WhatsApp para compartir su idea y recibir una cotización.</p>}
        <label className={styles.wide}>Foto del producto<input type="file" name="image_file" accept="image/jpeg,image/png,image/webp"/><small>Opcional · JPG, PNG o WebP · máximo 4 MB</small></label>
        <label className={styles.wide}>Fotos adicionales para la galería<input type="file" name="gallery_images" accept="image/jpeg,image/png,image/webp" multiple/><small>Opcional · hasta 12 fotos JPG, PNG o WebP de máximo 4 MB cada una.</small></label>
        <label className={`${styles.checkLabel} ${styles.wide}`}><input type="checkbox" name="is_active" defaultChecked/><span>Publicar al guardar</span></label>
        <div className={styles.formFooter}><button type="submit" className={styles.primary} disabled={pending}>{pending ? "Guardando producto…" : "Agregar producto"}</button>{state.message && <p className={state.success ? styles.success : styles.error} role="status">{state.message}</p>}</div>
      </form>}
    </section>

    <section className={styles.panel}>
      <div className={styles.panelHeading}><h2>Productos</h2><p>{products.length} en el catálogo</p></div>
      {loadError ? <p className={styles.error}>No se pudo cargar el catálogo desde Supabase.</p> : products.length === 0 ? <div className={styles.empty}><span>✳</span><p>Aún no hay productos. Agrega el primero desde el formulario.</p></div> : <>
      <div className={styles.productFilters}><label>Buscar<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre o categoría"/></label><label>Categoría principal<select value={rootFilter} onChange={(event) => { setRootFilter(event.target.value); setSecondaryFilter(""); setSubcategoryFilter(""); }}><option value="">Todas las categorías</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>Categoría secundaria<select value={secondaryFilter} onChange={(event) => { setSecondaryFilter(event.target.value); setSubcategoryFilter(""); }} disabled={!selectedRoot}><option value="">Todas las categorías secundarias</option>{selectedRoot?.subcategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>Subcategoría<select value={subcategoryFilter} onChange={(event) => setSubcategoryFilter(event.target.value)} disabled={!selectedRoot}><option value="">Todas las subcategorías</option>{leafOptions(selectedRoot, selectedFilterSecondary).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><span>{filteredProducts.length} de {products.length} productos</span></div>
      {groupedProducts.length ? groupedProducts.map((group) => <section className={styles.productGroup} key={group.label}><h3>{group.label}<small>{group.products.length}</small></h3><div className={styles.productList}>{group.products.map((product) => <article className={styles.productRow} key={product.id}>
        <div className={styles.thumb}>{product.imageUrl ? <Image src={product.imageUrl} alt="" fill sizes="52px" unoptimized /> : <span>EL</span>}</div>
        <div className={styles.productName}><strong>{product.name}{product.variantLabel ? ` · ${product.variantLabel}` : ""}</strong><small>{product.categoryPath} · {product.unlimitedStock ? "Al pedido" : `${product.stock} disponibles` }</small><span className={product.status === "active" ? styles.published : styles.draft}>{product.status === "active" ? "Publicado" : "Borrador"}</span></div>
        <ProductEditor product={product} categories={categories}/>
      </article>)}</div></section>) : <div className={styles.empty}><span>⌕</span><p>No encontramos productos con esos filtros.</p></div>}</>}
    </section>
  </main>;
}
