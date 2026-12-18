"use server";

import { revalidatePath } from "next/cache";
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

export async function updateOrderAction(formData: FormData) {
  const supabase = await adminClient();
  if (!supabase) return;
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const paymentStatus = String(formData.get("payment_status") ?? "");
  if (!id || !["pending", "confirmed", "preparing", "shipped", "delivered"].includes(status)
      || !["pending", "pending_verification", "paid", "rejected", "refunded"].includes(paymentStatus)) return;
  await supabase.from("orders").update({ status, payment_status: paymentStatus, updated_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/admin");
}
