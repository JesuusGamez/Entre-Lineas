import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { getSupabaseConfig } from "@/lib/supabase/config";

export type CatalogProduct = {
  id: string;
  name: string;
  description: string;
  variantLabel: string;
  price: number;
  currency: string;
  stock: number;
  categoryName: string;
  categorySlug: string;
  imageUrl: string | null;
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
    .select("id,name,description,variant_label,price,currency,stock,image_path,categories!inner(name,slug,is_active)")
    .eq("status", "active")
    .eq("categories.is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) throw new Error(`No se pudo cargar el catálogo: ${error.message}`);

  return (data ?? []).map((row) => {
    const category = row.categories as unknown as { name: string; slug: string };
    const imagePath = row.image_path as string | null;
    const imageUrl = imagePath
      ? supabase.storage.from("product-images").getPublicUrl(imagePath).data.publicUrl
      : null;
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      variantLabel: row.variant_label ?? "",
      price: Number(row.price),
      currency: row.currency,
      stock: row.stock,
      categoryName: category.name,
      categorySlug: category.slug,
      imageUrl,
    };
  });
}
