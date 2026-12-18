"use server";

import { getCatalogProducts } from "./data";

export async function loadPublicCatalog() {
  try {
    const products = await getCatalogProducts();
    if (!products) return { configured: false, products: [] };
    return { configured: true, products };
  } catch {
    return { configured: false, products: [] };
  }
}
