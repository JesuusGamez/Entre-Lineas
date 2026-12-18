import type { Metadata } from "next";
import { CartPage } from "@/features/shop/CartPage";

export const metadata: Metadata = { title: "Tu carrito · Entre Líneas" };
export const instant = false;
export default function Page() { return <CartPage />; }
