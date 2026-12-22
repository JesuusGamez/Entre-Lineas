"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminActionState } from "./products/actions";

async function getAdmin() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return data?.role === "admin" ? supabase : null;
}
function refreshHome() { updateTag("home-slides"); revalidatePath("/"); revalidatePath("/admin"); }
async function uploadSlide(supabase: NonNullable<Awaited<ReturnType<typeof getAdmin>>>, file: File) {
  const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[file.type];
  if (!extension) return { url: "", error: "Usa una foto JPG, PNG o WebP." };
  if (file.size > 5 * 1024 * 1024) return { url: "", error: "La imagen no puede superar los 5 MB." };
  const path = `home-slides/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type });
  if (error) return { url: "", error: "No se pudo subir la imagen del carrusel." };
  return { url: supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl, error: "" };
}

export async function createHomeSlideAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await getAdmin();
  if (!supabase) return { success: false, message: "Inicia sesión como administrador para editar el carrusel." };
  const title = String(formData.get("title") ?? "").trim();
  const order = Number(formData.get("sort_order"));
  const image = formData.get("image_file");
  if (title.length < 2 || title.length > 180 || !Number.isInteger(order) || order < 0 || !(image instanceof File) || image.size < 1) return { success: false, message: "Escribe un texto, orden y elige una imagen." };
  const uploaded = await uploadSlide(supabase, image);
  if (uploaded.error) return { success: false, message: uploaded.error };
  const { error } = await supabase.from("home_slides").insert({ title, sort_order: order, image_url: uploaded.url, is_active: formData.get("is_active") === "on" });
  if (error) return { success: false, message: "No se pudo guardar la diapositiva." };
  refreshHome();
  return { success: true, message: "Imagen añadida al carrusel." };
}

export async function updateHomeSlideAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await getAdmin();
  if (!supabase) return { success: false, message: "Inicia sesión como administrador." };
  const id = String(formData.get("slide_id") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const order = Number(formData.get("sort_order"));
  if (!id || title.length < 2 || title.length > 180 || !Number.isInteger(order) || order < 0) return { success: false, message: "Revisa el texto y el orden de la diapositiva." };
  const updates: { title: string; sort_order: number; is_active: boolean; image_url?: string } = { title, sort_order: order, is_active: formData.get("is_active") === "on" };
  const image = formData.get("image_file");
  if (image instanceof File && image.size > 0) {
    const uploaded = await uploadSlide(supabase, image);
    if (uploaded.error) return { success: false, message: uploaded.error };
    updates.image_url = uploaded.url;
  }
  const { error } = await supabase.from("home_slides").update(updates).eq("id", id);
  if (error) return { success: false, message: "No se pudo actualizar la diapositiva." };
  refreshHome();
  return { success: true, message: "Diapositiva actualizada." };
}

export async function deleteHomeSlideAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await getAdmin();
  if (!supabase) return { success: false, message: "Inicia sesión como administrador." };
  const id = String(formData.get("slide_id") ?? "");
  if (!id) return { success: false, message: "No encontramos esa diapositiva." };
  const { error } = await supabase.from("home_slides").delete().eq("id", id);
  if (error) return { success: false, message: "No se pudo eliminar la diapositiva." };
  refreshHome();
  return { success: true, message: "Diapositiva eliminada." };
}
