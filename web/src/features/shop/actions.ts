"use server";

import { updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type DeliveryZone = { id: string; name: string; fee: number };
export type CheckoutResult = { success: true; orderId: string; total: number; paymentMethod: "cash_on_delivery" | "breb_transfer" } | { success: false; message: string; signInRequired?: boolean };

export async function loadDeliveryZones(): Promise<DeliveryZone[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase.from("delivery_zones").select("id,name,fee").eq("is_active", true).order("name");
  return (data ?? []).map((zone) => ({ id: zone.id, name: zone.name, fee: Number(zone.fee) }));
}

export async function submitStoreOrder(input: {
  lines: { productId: string; variantId?: string | null; quantity: number; customizationData?: Record<string, string>; referencePath?: string }[];
  zoneId: string;
  customerName: string;
  customerPhone: string;
  address: string;
  paymentMethod: "cash_on_delivery" | "breb_transfer";
}): Promise<CheckoutResult> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { success: false, message: "La tienda aún no está conectada a Supabase." };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, signInRequired: true, message: "Inicia sesión para confirmar tu pedido." };
  if (!input || !Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > 20) return { success: false, message: "El carrito no es válido." };
  if (!input.zoneId || !["cash_on_delivery", "breb_transfer"].includes(input.paymentMethod)) return { success: false, message: "Selecciona una zona y una forma de pago." };
  const lines = input.lines.map((line) => ({ product_id: line.productId, variant_id: line.variantId ?? null, quantity: Math.floor(Number(line.quantity)), customization_data: line.customizationData ?? {}, reference_path: line.referencePath ?? "" }));
  if (lines.some((line) => !/^[0-9a-f-]{36}$/i.test(line.product_id) || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 50)) return { success: false, message: "Hay una cantidad o producto inválido en el carrito." };
  if (new Set(lines.map((line) => `${line.product_id}:${line.variant_id ?? "standard"}`)).size !== lines.length || lines.some((line) => (line.variant_id && !/^[0-9a-f-]{36}$/i.test(line.variant_id)) || Object.values(line.customization_data).some((value) => typeof value !== "string" || value.length > 200) || (line.reference_path && (!line.reference_path.startsWith(`${user.id}/`) || line.reference_path.length > 120)))) return { success: false, message: "Los datos de personalización no son válidos." };
  const { data: products, error: productsError } = await supabase.from("products").select("id,quote_required,customization_enabled,delivery_available").in("id", lines.map((line) => line.product_id));
  if (productsError || !products || products.length !== new Set(lines.map((line) => line.product_id)).size) return { success: false, message: "Uno de los productos ya no está disponible." };
  if (products.some((product) => product.delivery_available === false)) return { success: false, message: "Uno de los productos no está disponible por el momento. Quítalo del carrito para continuar." };
  if (products.some((product) => product.quote_required || product.customization_enabled)) return { success: false, message: "Un producto requiere cotización por WhatsApp. Quítalo del carrito para continuar." };
  const { data, error } = await supabase.rpc("place_store_order", {
    p_lines: lines,
    p_zone_id: input.zoneId,
    p_customer_name: input.customerName,
    p_customer_phone: input.customerPhone,
    p_delivery_address: input.address,
    p_payment_method: input.paymentMethod,
  });
  if (error || typeof data !== "string") {
    const detail = error?.message ?? "";
    const message = detail.includes("insufficient_stock") ? "Uno de los productos ya no tiene la cantidad solicitada. Actualiza el carrito e inténtalo otra vez."
      : detail.includes("product_unavailable") || detail.includes("variant_unavailable") ? "Uno de los productos o diseños ya no está disponible. Actualiza el carrito."
        : detail.includes("insufficient_variant_stock") ? "Ese diseño se acaba de agotar. Elige otro diseño o actualiza el carrito."
          : detail.includes("variant_required") ? "Elige un diseño disponible para este producto."
        : detail.includes("invalid_delivery_zone") ? "La zona de entrega cambió. Elige una zona activa."
        : detail.includes("customization_field_required") ? "Completa todos los datos solicitados para los productos personalizados."
          : detail.includes("customization_image_required") ? "Adjunta la imagen o foto de referencia solicitada."
          : "No pudimos registrar el pedido. Revisa tus datos e inténtalo de nuevo.";
    return { success: false, message };
  }
  updateTag("catalog");
  const { data: order } = await supabase.from("orders").select("total,payment_method").eq("id", data).single();
  return { success: true, orderId: data, total: Number(order?.total ?? 0), paymentMethod: input.paymentMethod };
}

export async function reportTransferAction(orderId: string): Promise<string> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return "No pudimos conectar con la tienda.";
  const { error } = await supabase.rpc("customer_report_transfer", { p_order_id: orderId });
  return error ? "No se pudo enviar el aviso. Revisa que el pedido siga pendiente." : "Avisamos al equipo. Tu transferencia está pendiente de verificación.";
}

export async function cancelOrderAction(orderId: string): Promise<string> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return "No pudimos conectar con la tienda.";
  const { data: currentOrder } = await supabase.from("orders").select("payment_status").eq("id", orderId).maybeSingle();
  if (currentOrder?.payment_status === "pending_verification") return "Tu transferencia está en revisión y el equipo ya recibió el aviso. Escríbenos para pedir la cancelación; no cancelamos automáticamente un pago reportado.";
  const { error } = await supabase.rpc("customer_cancel_order", { p_order_id: orderId });
  return error ? "No se pudo cancelar. Puede que el pedido ya haya sido confirmado." : "El pedido se canceló. No se descontó inventario.";
}

export async function loadOrderProgress(id: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await createSupabaseServerClient();
  if (!db) return null;
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data } = await db.from("orders").select("status").eq("id", id).eq("user_id", user.id).maybeSingle();
  return data?.status ?? null;
}
