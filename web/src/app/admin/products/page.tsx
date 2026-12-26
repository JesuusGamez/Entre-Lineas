import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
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
    supabase.from("products").select("id,name,description,variant_label,price,discount_percent,currency,stock,image_path,status,category_id,customization_enabled,customization_fields,customization_image_required,categories(id,name,slug,parent_id)").order("created_at", { ascending: false }),
    supabase.from("categories").select("id,name,parent_id,is_active").order("sort_order").order("name"),
    supabase.from("product_variants").select("product_id,name,stock").order("sort_order").order("name"),
  ]);

  const designs = new Map<string, { name: string; stock: number }[]>();
  for (const row of variantRows ?? []) designs.set(row.product_id, [...(designs.get(row.product_id) ?? []), { name: row.name, stock: row.stock }]);

  const categoryMap = new Map((categories ?? []).map((category) => [category.id, category]));
  const products: AdminProduct[] = (rows ?? []).map((row) => {
    const category = row.categories as unknown as { id: string; name: string; parent_id: string | null } | null;
    const rootCategory = category?.parent_id ? categoryMap.get(category.parent_id) : category;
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
      imagePath,
      imageUrl: imagePath ? supabase.storage.from("product-images").getPublicUrl(imagePath).data.publicUrl : null,
      status: row.status,
      categoryId: row.category_id,
      categoryName: category?.name ?? "Sin categoría",
      rootCategoryId: rootCategory?.id ?? category?.id ?? "",
      rootCategoryName: rootCategory?.name ?? category?.name ?? "Sin categoría",
      customizationEnabled: Boolean(row.customization_enabled),
      customizationFields: Array.isArray(row.customization_fields) ? row.customization_fields : [],
      customizationImageRequired: Boolean(row.customization_image_required),
      designs: designs.get(row.id) ?? [],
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
        .map((subcategory) => ({ id: subcategory.id, name: subcategory.name, isActive: subcategory.is_active })),
    }));

  return <ProductManager products={products} categories={categoryOptions} loadError={Boolean(error)} />;
}
