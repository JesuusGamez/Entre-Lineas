import { StoreHeader } from "@/features/shop/StoreHeader";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getCatalogProducts } from "@/features/catalog/data";
import { getProductGallery } from "@/features/catalog/gallery";
import { ProductDetail } from "@/features/catalog/ProductDetail";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ categoria?: string }> };

async function ProductContent({ params, searchParams }: Props) {
  const { id } = await params;
  const { categoria } = await searchParams;
  const products = await getCatalogProducts();
  const product = products?.find((item) => item.id === id);
  if (!product) notFound();
  const gallery = await getProductGallery(id);
  const backCategory = categoria && categoria === product.rootCategorySlug ? categoria : product.rootCategorySlug;
  return <ProductDetail product={product} gallery={gallery.map((photo) => photo.url)} backCategory={backCategory} />;
}

export default function ProductPage(props: Props) {
  return <><StoreHeader/><Suspense fallback={<p>Cargando producto…</p>}><ProductContent {...props}/></Suspense></>;
}
