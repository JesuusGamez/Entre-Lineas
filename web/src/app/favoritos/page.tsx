import type { Metadata } from "next";
import { FavoritesPage } from "@/features/shop/FavoritesPage";

export const metadata: Metadata = { title: "Tus favoritos · Entre Líneas" };
export const instant = false;
export default function Page() { return <FavoritesPage />; }
