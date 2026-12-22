"use server";

import { getCatalogProducts } from "./data";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { getSupabaseConfig } from "@/lib/supabase/config";

export async function loadPublicCatalog() {
  try {
    const products = await getCatalogProducts();
    if (!products) return { configured: false, products: [] };
    return { configured: true, products };
  } catch {
    return { configured: false, products: [] };
  }
}

export type HomeCategory = { slug: string; name: string; is_active: boolean; image_url: string | null };

export async function loadActiveHomeCategories(): Promise<HomeCategory[]> {
  const config = getSupabaseConfig();
  if (!config) return [];
  return getCachedActiveHomeCategories(config.url, config.publishableKey);
}

async function getCachedActiveHomeCategories(url: string, key: string): Promise<HomeCategory[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("home-categories");
  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
  const { data } = await supabase.from("categories").select("slug,name,is_active,image_path").is("parent_id", null).eq("show_on_home", true).order("sort_order").order("name");
  return (data ?? []).map((row) => ({ slug: row.slug, name: row.name, is_active: row.is_active, image_url: row.image_path ? supabase.storage.from("product-images").getPublicUrl(row.image_path).data.publicUrl : null }));
}
