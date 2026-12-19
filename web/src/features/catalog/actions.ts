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

export async function loadActiveHomeCategories(): Promise<string[]> {
  const config = getSupabaseConfig();
  if (!config) return [];
  return getCachedActiveHomeCategories(config.url, config.publishableKey);
}

async function getCachedActiveHomeCategories(url: string, key: string): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("home-categories");
  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
  const { data } = await supabase.from("categories").select("slug").is("parent_id", null).eq("is_active", true);
  return (data ?? []).map((row) => row.slug);
}
