"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminActionState } from "./products/actions";

export async function registerPhysicalSaleAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { success: false, message: "No se pudo conectar con la tienda." };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, message: "Inicia sesión con una cuenta administradora." };
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") return { success: false, message: "Esta acción es solo para administradores." };
  let lines: unknown;
  try { lines = JSON.parse(String(formData.get("lines") ?? "[]")); } catch { return { success: false, message: "Revisa los productos seleccionados." }; }
  if (!Array.isArray(lines) || !lines.length || lines.length > 30) return { success: false, message: "Agrega al menos un producto." };
  const paymentMethod = String(formData.get("payment_method") ?? "physical");
  if (!["physical", "cash", "transfer", "other"].includes(paymentMethod)) return { success: false, message: "Selecciona un medio de pago válido." };
  const { error } = await supabase.rpc("admin_register_physical_sale", { p_lines: lines, p_payment_method: paymentMethod });
  if (error) {
    if (error.message.includes("insufficient_stock")) return { success: false, message: "El stock disponible no alcanza; recuerda que los pedidos pendientes reservan unidades." };
    if (error.message.includes("product_not_found")) return { success: false, message: "Uno de los productos ya no existe. Actualiza y vuelve a intentar." };
    return { success: false, message: "No se pudo registrar la venta física." };
  }
  updateTag("catalog"); revalidatePath("/"); revalidatePath("/admin");
  return { success: true, message: "Venta física registrada y stock actualizado." };
}
