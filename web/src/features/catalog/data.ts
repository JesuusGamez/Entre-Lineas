import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { getSupabaseConfig } from "@/lib/supabase/config";

export type CatalogProduct = {
  id: string;
  name: string;
  description: string;
  variantLabel: string;
  price: number;
  originalPrice: number;
  discountPercent: number;
  currency: string;
  stock: number;
  categoryName: string;
  categorySlug: string;
  rootCategorySlug: string | null;
  imageUrl: string | null;
  customizationEnabled: boolean;
  customizationFields: string[];
  customizationImageRequired: boolean;
  designs: { id: string; name: string; stock: number; imageUrl: string | null }[];
};

export async function getCatalogProducts(): Promise<CatalogProduct[] | null> {
  const config = getSupabaseConfig();
  if (!config) return null;
  return getCachedCatalogProducts(config.url, config.publishableKey);
}

async function getCachedCatalogProducts(url: string, publishableKey: string): Promise<CatalogProduct[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");

  const supabase = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase
    .from("products")
    .select("id,name,description,variant_label,price,discount_percent,currency,stock,image_path,customization_enabled,customization_fields,customization_image_required,categories!inner(id,name,slug,parent_id,discount_percent,is_active)")
    .eq("status", "active")
    .eq("categories.is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) throw new Error(`No se pudo cargar el catálogo: ${error.message}`);

  const productIds = (data ?? []).map((row) => row.id);
  const { data: variants } = productIds.length ? await supabase.from("product_variants").select("id,product_id,name,stock,image_path,is_active,sort_order").in("product_id", productIds).eq("is_active", true).order("sort_order").order("name") : { data: [] };
  const designsByProduct = new Map<string, { id: string; name: string; stock: number; imageUrl: string | null }[]>();
  for (const variant of variants ?? []) {
    designsByProduct.set(variant.product_id, [...(designsByProduct.get(variant.product_id) ?? []), { id: variant.id, name: variant.name, stock: Number(variant.stock), imageUrl: variant.image_path ? supabase.storage.from("product-images").getPublicUrl(variant.image_path).data.publicUrl : null }]);
  }

  const rootIds = [...new Set((data ?? []).map((row) => (row.categories as unknown as { parent_id: string | null }).parent_id).filter((id): id is string => Boolean(id)))];
  const { data: rootRows } = rootIds.length ? await supabase.from("categories").select("id,slug,discount_percent,is_active").in("id", rootIds) : { data: [] };
  const roots = new Map((rootRows ?? []).map((root) => [root.id, root]));
  const productCategories = new Map((data ?? []).map((row) => [row.id, row.categories as unknown as { parent_id: string | null }]));

  return (data ?? []).map((row) => {
    const category = row.categories as unknown as { id: string; name: string; slug: string; parent_id: string | null; discount_percent: number; is_active: boolean };
    const root = category.parent_id ? roots.get(category.parent_id) : null;
    const discountPercent = Number(row.discount_percent) > 0 ? Number(row.discount_percent) : Number(category.discount_percent) > 0 ? Number(category.discount_percent) : Number(root?.discount_percent ?? 0);
    const originalPrice = Number(row.price);
    const imagePath = row.image_path as string | null;
    const imageUrl = imagePath
      ? supabase.storage.from("product-images").getPublicUrl(imagePath).data.publicUrl
      : null;
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      variantLabel: row.variant_label ?? "",
      price: Math.round(originalPrice * (1 - discountPercent / 100)),
      originalPrice,
      discountPercent,
      currency: row.currency,
      stock: designsByProduct.get(row.id)?.length ? designsByProduct.get(row.id)!.reduce((sum, design) => sum + design.stock, 0) : row.stock,
      categoryName: category.name,
      categorySlug: category.slug,
      rootCategorySlug: category.parent_id ? roots.get(category.parent_id)?.slug ?? null : category.slug,
      imageUrl,
      customizationEnabled: Boolean(row.customization_enabled),
      customizationFields: Array.isArray(row.customization_fields) ? row.customization_fields : [],
      customizationImageRequired: Boolean(row.customization_image_required),
      designs: designsByProduct.get(row.id) ?? [],
    };
  }).filter((product) => {
    const category = productCategories.get(product.id);
    return !category?.parent_id || roots.get(category.parent_id)?.is_active === true;
  });
}
