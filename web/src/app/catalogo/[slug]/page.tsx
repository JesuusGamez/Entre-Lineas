import { StoreHeader } from "@/features/shop/StoreHeader";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getCatalogCategories } from "@/features/catalog/data";
import { PapeleriaPage } from "@/features/catalog/PapeleriaPage";

async function CategoryContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const categories = await getCatalogCategories();
  const category = categories.find((item) => item.slug === slug && !item.parent_id);
  if (!category) notFound();
  return <PapeleriaPage backHref="/" initialCategorySlug={category.slug} categoryTitle={category.name}/>;
}

export default function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  return <><StoreHeader/><Suspense fallback={<p>Cargando categoría…</p>}><CategoryContent params={params}/></Suspense></>;
}
