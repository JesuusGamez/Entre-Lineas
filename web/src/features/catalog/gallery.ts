import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";

export async function getProductGallery(productId: string): Promise<{ path: string; url: string }[]> {
  const config = getSupabaseConfig();
  if (!config || !/^[0-9a-f-]{36}$/i.test(productId)) return [];
  const client = createClient(config.url, config.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const folder = `galleries/${productId}`;
  const { data: product } = await client.from("products").select("catalog_gallery").eq("id", productId).maybeSingle();
  const local = (product?.catalog_gallery ?? []).filter((path: string) => path.startsWith("/images/kintsugi/")).map((path: string) => ({ path, url: path }));
  const { data } = await client.storage.from("product-images").list(folder, { limit: 100, sortBy: { column: "name", order: "asc" } });
  return [...local, ...(data ?? []).filter((file) => file.id && /\.(jpg|png|webp)$/i.test(file.name)).map((file) => {
    const path = `${folder}/${file.name}`;
    return { path, url: client.storage.from("product-images").getPublicUrl(path).data.publicUrl };
  })];
}
