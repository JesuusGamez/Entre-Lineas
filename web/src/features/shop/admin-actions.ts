"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function adminClient() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return data?.role === "admin" ? supabase : null;
}

export async function createDeliveryZoneAction(formData: FormData) {
  const supabase = await adminClient();
  if (!supabase) return;
  const name = String(formData.get("name") ?? "").trim();
  const fee = Number(formData.get("fee"));
  if (name.length < 2 || name.length > 100 || !Number.isInteger(fee) || fee < 0) return;
  await supabase.from("delivery_zones").insert({ name, fee, is_active: true });
  revalidatePath("/admin");
  revalidatePath("/carrito");
}

export async function updateDeliveryZoneAction(formData: FormData) {
  const supabase = await adminClient();
  if (!supabase) return;
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const fee = Number(formData.get("fee"));
  if (!id || name.length < 2 || name.length > 100 || !Number.isInteger(fee) || fee < 0) return;
  await supabase.from("delivery_zones").update({ name, fee, is_active: formData.get("is_active") === "on", updated_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/admin");
  revalidatePath("/carrito");
}

export async function updateOrderAction(_state: string, formData: FormData): Promise<string> {
  const supabase = await adminClient();
  if (!supabase) return "Inicia sesión con una cuenta administradora.";
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!id || !["pending", "confirmed", "preparing", "shipped", "delivered"].includes(status)) return "Selecciona un estado válido.";
  const { data: order } = await supabase.from("orders").select("payment_status").eq("id", id).maybeSingle();
  if (!order) return "No encontramos el pedido.";
  const { error } = await supabase.rpc("admin_update_order", { p_order_id: id, p_status: status, p_payment_status: order.payment_status });
  if (error) return error.message.includes("insufficient_stock_at_delivery") ? "No hay inventario suficiente para completar esta entrega." : "No se pudo actualizar el estado del pedido.";
  if (status === "delivered") updateTag("catalog");
  revalidatePath("/admin");
  revalidatePath("/notificaciones");
  return "Estado actualizado; se notificó al cliente.";
}

export async function reviewOrderAction(_state: string, formData: FormData): Promise<string> {
  const supabase = await adminClient();
  if (!supabase) return "Inicia sesión con una cuenta administradora.";
  const id = String(formData.get("id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!id || !["approve", "reject"].includes(decision)) return "Selecciona una decisión válida.";
  const { error } = await supabase.rpc("admin_review_order", { p_order_id: id, p_decision: decision });
  if (error) return error.message.includes("insufficient_stock_at_approval") ? "No hay inventario suficiente para aprobar este pedido." : error.message.includes("transfer_not_reported") ? "El cliente todavía no ha informado el pago." : "No se pudo revisar el pedido. Actualiza el panel e inténtalo otra vez.";
  if (decision === "approve") updateTag("catalog");
  revalidatePath("/admin");
  revalidatePath("/notificaciones");
  return decision === "approve" ? "Pedido aprobado; el cliente fue notificado." : "Pedido rechazado; el cliente fue notificado.";
}
