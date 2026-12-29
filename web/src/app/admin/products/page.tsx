import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { getProductGallery } from "@/features/catalog/gallery";
import { ProductManager, type AdminProduct, type ProductCategory } from "./ProductManager";
import styles from "./admin.module.css";

export const metadata: Metadata = { title: "Administrar productos · Entre Líneas" };
export const instant = false;

export default async function AdminProductsPage() {
  if (!getSupabaseConfig()) return <main className={styles.shell}>
    <header className={styles.header}><Link href="/">← Volver a la tienda</Link><span>ENTRE LÍNEAS · ADMINISTRACIÓN</span></header>
    <section className={styles.setupPanel}><p className={styles.eyebrow}>CATÁLOGO</p><h1>Conecta Supabase para iniciar</h1><p>El panel de administración estará disponible cuando conectemos la base de datos del proyecto.</p><Link className={styles.setupLink} href="/auth">Ir a mi cuenta</Link></section>
  </main>;

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/auth");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") return <main className={styles.shell}>
    <header className={styles.header}><Link href="/">← Volver a la tienda</Link><span>ENTRE LÍNEAS · ADMINISTRACIÓN</span></header>
    <section className={styles.setupPanel}><p className={styles.eyebrow}>CATÁLOGO</p><h1>Acceso reservado</h1><p>Esta sección está disponible únicamente para administradores de Entre Líneas.</p><Link className={styles.setupLink} href="/">Volver a la tienda</Link></section>
  </main>;

  const [{ data: rows, error }, { data: categories }, { data: variantRows }] = await Promise.all([
    supabase.from("products").select("id,name,description,variant_label,price,discount_percent,currency,stock,unlimited_stock,quote_required,lead_business_days,delivery_available,image_path,catalog_gallery,status,category_id,customization_enabled,customization_fields,customization_image_required,categories(id,name,slug,parent_id)").order("created_at", { ascending: false }),
    supabase.from("categories").select("id,name,parent_id,is_active").order("sort_order").order("name"),
    supabase.from("product_variants").select("product_id,name,stock,price").order("sort_order").order("name"),
  ]);

  const designs = new Map<string, { name: string; stock: number; price: number | null }[]>();
  for (const row of variantRows ?? []) designs.set(row.product_id, [...(designs.get(row.product_id) ?? []), { name: row.name, stock: row.stock, price: row.price == null ? null : Number(row.price) }]);

  const categoryMap = new Map((categories ?? []).map((category) => [category.id, category]));
  const { data: galleryFolders } = await supabase.storage.from("product-images").list("galleries", { limit: 1000 });
  const folderIds = new Set((galleryFolders ?? []).map((folder) => folder.name));
  const galleries = new Map(await Promise.all((rows ?? []).map(async (row) => {
    const local = (row.catalog_gallery ?? []).map((path: string) => ({ path, url: path }));
    return [row.id, folderIds.has(row.id) ? await getProductGallery(row.id) : local] as const;
  })));
  const products: AdminProduct[] = (rows ?? []).map((row) => {
    const category = row.categories as unknown as { id: string; name: string; parent_id: string | null } | null;
    const immediateParent = category?.parent_id ? categoryMap.get(category.parent_id) : null;
    const rootCategory = immediateParent?.parent_id ? categoryMap.get(immediateParent.parent_id) : immediateParent ?? category;
    const secondaryCategory = !category?.parent_id ? null : immediateParent?.parent_id ? immediateParent : category;
    const rootCategoryName = rootCategory?.name ?? category?.name ?? "Sin categoría";
    const secondaryCategoryName = secondaryCategory?.name ?? null;
    const categoryName = category?.name ?? "Sin categoría";
    const categoryPath = [rootCategoryName, secondaryCategoryName && secondaryCategoryName !== rootCategoryName ? secondaryCategoryName : null, categoryName !== secondaryCategoryName && categoryName !== rootCategoryName ? categoryName : null].filter(Boolean).join(" · ");
    const imagePath = row.image_path as string | null;
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      variantLabel: row.variant_label ?? "",
      price: Number(row.price),
      discountPercent: Number(row.discount_percent ?? 0),
      currency: row.currency,
      stock: row.stock,
      unlimitedStock: Boolean(row.unlimited_stock),
      quoteRequired: Boolean(row.quote_required),
      leadBusinessDays: Number(row.lead_business_days ?? 0),
      deliveryAvailable: row.delivery_available !== false,
      imagePath,
      imageUrl: imagePath ? imagePath.startsWith("/images/") ? imagePath : supabase.storage.from("product-images").getPublicUrl(imagePath).data.publicUrl : null,
      status: row.status,
      categoryId: row.category_id,
      categoryName,
      rootCategoryId: rootCategory?.id ?? category?.id ?? "",
      rootCategoryName,
      secondaryCategoryId: secondaryCategory?.id ?? null,
      secondaryCategoryName,
      categoryPath,
      customizationEnabled: Boolean(row.customization_enabled),
      customizationFields: Array.isArray(row.customization_fields) ? row.customization_fields : [],
      customizationImageRequired: Boolean(row.customization_image_required),
      designs: designs.get(row.id) ?? [],
      gallery: galleries.get(row.id) ?? [],
    };
  });
  const allCategories = categories ?? [];
  const categoryOptions: ProductCategory[] = allCategories
    .filter((row) => !row.parent_id)
    .map((row) => ({
      id: row.id,
      name: row.name,
      isActive: row.is_active,
      subcategories: allCategories
        .filter((subcategory) => subcategory.parent_id === row.id)
        .map((subcategory) => ({
          id: subcategory.id,
          name: subcategory.name,
          isActive: subcategory.is_active,
          subcategories: allCategories.filter((leaf) => leaf.parent_id === subcategory.id).map((leaf) => ({ id: leaf.id, name: leaf.name, isActive: leaf.is_active, subcategories: [] })),
        })),
    }));

  return <ProductManager products={products} categories={categoryOptions} loadError={Boolean(error)} />;
}
