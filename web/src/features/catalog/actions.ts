"use server";

import { getCatalogCategories, getCatalogProducts } from "./data";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { getSupabaseConfig } from "@/lib/supabase/config";

export async function loadPublicCatalog() {
  try {
    const [products, categories] = await Promise.all([getCatalogProducts(), getCatalogCategories()]);
    if (!products) return { configured: false, products: [], categories: [] };
    return { configured: true, products, categories };
  } catch {
    return { configured: false, products: [], categories: [] };
  }
}

export type HomeCategory = { slug: string; name: string; is_active: boolean; image_url: string | null; icon_key: string };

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
  const { data } = await supabase.from("categories").select("slug,name,is_active,image_path,icon_key").is("parent_id", null).eq("show_on_home", true).order("sort_order").order("name");
  return (data ?? []).map((row) => ({ slug: row.slug, name: row.name, is_active: row.is_active, image_url: row.image_path ? supabase.storage.from("product-images").getPublicUrl(row.image_path).data.publicUrl : null, icon_key: row.icon_key ?? "generic" }));
}

export type MenuCategory = { slug: string; name: string };
export async function loadAvailableCategories(): Promise<MenuCategory[]> {
  const config = getSupabaseConfig();
  if (!config) return [];
  return getCachedAvailableCategories(config.url, config.publishableKey);
}
async function getCachedAvailableCategories(url: string, key: string): Promise<MenuCategory[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("home-categories");
  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
  const { data } = await supabase.from("categories").select("slug,name").is("parent_id", null).eq("is_active", true).order("sort_order").order("name");
  return data ?? [];
}

export type HomeSlide = { id: string; title: string; image_url: string; sort_order: number };
export async function loadHomeSlides(): Promise<HomeSlide[]> {
  const config = getSupabaseConfig();
  if (!config) return [];
  return getCachedHomeSlides(config.url, config.publishableKey);
}
async function getCachedHomeSlides(url: string, key: string): Promise<HomeSlide[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("home-slides");
  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
  const { data } = await supabase.from("home_slides").select("id,title,image_url,sort_order").eq("is_active", true).order("sort_order").order("created_at");
  return data ?? [];
}
