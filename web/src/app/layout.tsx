import { Suspense } from "react";
import { MocaJourney } from "@/features/moca/MocaJourney";
import type { Metadata } from "next";
import "./globals.css";
import { NotificationSoundListener } from "@/features/shop/NotificationSound";
import { ShopStateProvider } from "@/features/shop/ShopStateProvider";

export const metadata: Metadata = {
  title: "Entre Líneas · Concept Store",
  description: "Muy pronto, un espacio para tus ideas y detalles favoritos.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body><ShopStateProvider><NotificationSoundListener/><Suspense fallback={null}><MocaJourney/></Suspense>{children}</ShopStateProvider></body>
    </html>
  );
}
