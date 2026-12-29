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
  unlimitedStock?: boolean;
  quoteRequired: boolean;
  leadBusinessDays: number;
  deliveryAvailable: boolean;
  categoryName: string;
  categorySlug: string;
  rootCategorySlug: string | null;
  secondaryCategorySlug?: string | null;
  secondaryCategoryName?: string | null;
  subcategorySlug?: string | null;
  subcategoryName?: string | null;
  imageUrl: string | null;
  customizationEnabled: boolean;
  customizationFields: string[];
  customizationImageRequired: boolean;
  designs: { id: string; name: string; stock: number; price: number | null; imageUrl: string | null }[];
};

export type CatalogCategory = { id: string; name: string; slug: string; parent_id: string | null };

export async function getCatalogCategories(): Promise<CatalogCategory[]> {
  const config = getSupabaseConfig();
  if (!config) return [];
  return getCachedCatalogCategories(config.url, config.publishableKey);
}

async function getCachedCatalogCategories(url: string, key: string): Promise<CatalogCategory[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.from("categories").select("id,name,slug,parent_id").eq("is_active", true).order("sort_order").order("name");
  if (error) throw new Error("No se pudieron cargar las categorías.");
  return data ?? [];
}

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
    .select("id,name,description,variant_label,price,discount_percent,currency,stock,unlimited_stock,quote_required,lead_business_days,delivery_available,image_path,customization_enabled,customization_fields,customization_image_required,categories!inner(id,name,slug,parent_id,discount_percent,is_active)")
    .eq("status", "active")
    .eq("categories.is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) throw new Error(`No se pudo cargar el catálogo: ${error.message}`);

  const { data: variants, error: variantError } = await supabase.from("product_variants").select("id,product_id,name,stock,price,image_path,is_active,sort_order").eq("is_active", true).order("sort_order").order("name");
  if (variantError) throw new Error("No se pudieron cargar las variantes del catálogo.");
  const designsByProduct = new Map<string, { id: string; name: string; stock: number; price: number | null; imageUrl: string | null }[]>();
  for (const variant of variants ?? []) {
    designsByProduct.set(variant.product_id, [...(designsByProduct.get(variant.product_id) ?? []), { id: variant.id, name: variant.name, stock: Number(variant.stock), price: variant.price == null ? null : Number(variant.price), imageUrl: variant.image_path ? supabase.storage.from("product-images").getPublicUrl(variant.image_path).data.publicUrl : null }]);
  }

  const { data: categoryRows, error: categoryError } = await supabase.from("categories").select("id,name,slug,parent_id,discount_percent,is_active");
  if (categoryError) throw new Error(`No se pudo cargar la organización del catálogo: ${categoryError.message}`);
  const categoryMap = new Map((categoryRows ?? []).map((category) => [category.id, category]));
  const productCategories = new Map((data ?? []).map((row) => [row.id, row.categories as unknown as { id: string; parent_id: string | null; is_active: boolean }]));

  return (data ?? []).map((row) => {
    const category = row.categories as unknown as { id: string; name: string; slug: string; parent_id: string | null; discount_percent: number; is_active: boolean };
    const secondary = category.parent_id ? categoryMap.get(category.parent_id) : null;
    const root = secondary?.parent_id ? categoryMap.get(secondary.parent_id) : secondary ?? category;
    const discountPercent = Number(row.discount_percent) > 0 ? Number(row.discount_percent) : [category.discount_percent, secondary?.discount_percent, root?.discount_percent].map(Number).find((discount) => discount > 0) ?? 0;
    const originalPrice = Number(row.price);
    const imagePath = row.image_path as string | null;
    const imageUrl = imagePath
      ? imagePath.startsWith("/images/") ? imagePath : supabase.storage.from("product-images").getPublicUrl(imagePath).data.publicUrl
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
      unlimitedStock: Boolean(row.unlimited_stock),
      quoteRequired: Boolean(row.quote_required || row.customization_enabled),
      leadBusinessDays: Number(row.lead_business_days ?? 0),
      deliveryAvailable: row.delivery_available !== false,
      categoryName: category.name,
      categorySlug: category.slug,
      rootCategorySlug: root?.slug ?? category.slug,
      secondaryCategorySlug: category.parent_id ? (secondary?.parent_id ? secondary.slug : category.slug) : null,
      secondaryCategoryName: category.parent_id ? (secondary?.parent_id ? secondary.name : category.name) : null,
      subcategorySlug: secondary?.parent_id ? category.slug : null,
      subcategoryName: secondary?.parent_id ? category.name : null,
      imageUrl,
      customizationEnabled: Boolean(row.customization_enabled),
      customizationFields: Array.isArray(row.customization_fields) ? row.customization_fields : [],
      customizationImageRequired: Boolean(row.customization_image_required),
      designs: designsByProduct.get(row.id) ?? [],
    };
  }).filter((product) => {
    const category = productCategories.get(product.id);
    if (!category) return false;
    const secondary = category.parent_id ? categoryMap.get(category.parent_id) : null;
    const root = secondary?.parent_id ? categoryMap.get(secondary.parent_id) : secondary;
    return category.is_active && (!secondary || secondary.is_active) && (!secondary?.parent_id || Boolean(root?.is_active));
  });
}
