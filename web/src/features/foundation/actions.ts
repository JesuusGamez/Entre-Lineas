"use server";

import { revalidatePath } from "next/cache";
import { getFoundationEnabled } from "./data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function loadFoundationEnabled() { return getFoundationEnabled(); }

export type FoundationResult = { success: boolean; message: string };
const fail = (message: string): FoundationResult => ({ success: false, message });
const done = (message: string): FoundationResult => ({ success: true, message });
const field = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

async function admin() {
  const db = await createSupabaseServerClient();
  if (!db) return null;
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return data?.role === "admin" ? db : null;
}
function refresh() {
  revalidatePath("/");
  revalidatePath("/fundacion");
  revalidatePath("/admin");
}
function media(form: FormData) {
  const url = field(form, "media_url");
  const type = field(form, "media_type");
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return { url: null, type: null, valid: true };
  const valid = Boolean(base && url.startsWith(base + "/storage/v1/object/public/foundation-media/") && (type === "image" || type === "video"));
  return { url, type: type === "video" ? "video" : "image", valid };
}

export async function saveFoundationSettings(_: FoundationResult, form: FormData) {
  const db = await admin();
  if (!db) return fail("Inicia sesión como administrador.");
  const instructions = field(form, "instructions");
  if (instructions.length > 2000) return fail("Las instrucciones son demasiado largas.");
  const { error } = await db.from("foundation_settings").update({ enabled: form.get("enabled") === "on", donation_instructions: instructions, updated_at: new Date().toISOString() }).eq("id", 1);
  if (error) return fail("No se pudo guardar la configuración.");
  refresh(); return done("Configuración guardada.");
}

export async function saveFoundationPost(_: FoundationResult, form: FormData) {
  const db = await admin();
  if (!db) return fail("Inicia sesión como administrador.");
  const id = field(form, "id"), title = field(form, "title"), body = field(form, "body"), attachment = media(form);
  if (title.length < 3 || title.length > 150 || body.length < 5 || body.length > 6000 || !attachment.valid) return fail("Revisa el título, el texto y el archivo.");
  let items: { url: string; type: "image" | "video" }[];
  try { items = JSON.parse(field(form, "media_items") || "[]"); } catch { return fail("Galería inválida."); }
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!Array.isArray(items) || items.length > 12 || items.some(item => !item || typeof item.url !== "string" || !base || !item.url.startsWith(base + "/storage/v1/object/public/foundation-media/") || !["image", "video"].includes(item.type))) return fail("Revisa los archivos de la galería.");
  const row = { title, body, media_url: items[0]?.url ?? attachment.url, media_type: items[0]?.type ?? attachment.type, media_items: items, published: form.get("published") === "on" };
  const { error } = id ? await db.from("foundation_posts").update(row).eq("id", id) : await db.from("foundation_posts").insert(row);
  if (error) return fail("No se pudo guardar la publicación.");
  refresh(); return done("Publicación guardada.");
}

export async function deleteFoundationPost(_: FoundationResult, form: FormData) {
  const db = await admin();
  if (!db) return fail("Inicia sesión como administrador.");
  const { error } = await db.from("foundation_posts").delete().eq("id", field(form, "id"));
  if (error) return fail("No se pudo eliminar la publicación.");
  refresh(); return done("Publicación eliminada.");
}

export async function reviewFoundationDonation(_: FoundationResult, form: FormData) {
  const db = await admin();
  if (!db) return fail("Inicia sesión como administrador.");
  const status = field(form, "status");
  if (status !== "confirmed" && status !== "rejected") return fail("Estado inválido.");
  const { data, error } = await db.from("foundation_donations").update({ status, confirmed_at: status === "confirmed" ? new Date().toISOString() : null }).eq("id", field(form, "id")).eq("status", "pending").select("id");
  if (error || !data?.length) return fail("No se pudo revisar la donación o ya fue revisada.");
  refresh(); return done(status === "confirmed" ? "Donación confirmada." : "Solicitud rechazada.");
}

export async function saveFoundationExpense(_: FoundationResult, form: FormData) {
  const db = await admin();
  if (!db) return fail("Inicia sesión como administrador.");
  const title = field(form, "title"), description = field(form, "description"), amount = Number(field(form, "amount")), attachment = media(form);
  if (title.length < 3 || title.length > 150 || description.length > 3000 || !Number.isSafeInteger(amount) || amount <= 0 || !attachment.valid) return fail("Revisa los datos del gasto.");
  const { error } = await db.from("foundation_expenses").insert({ title, description, amount, evidence_url: attachment.url, evidence_type: attachment.type });
  if (error) return fail("No se pudo guardar el gasto.");
  refresh(); return done("Gasto registrado en la fundación.");
}

export async function deleteFoundationExpense(_: FoundationResult, form: FormData) {
  const db = await admin();
  if (!db) return fail("Inicia sesión como administrador.");
  const { error } = await db.from("foundation_expenses").delete().eq("id", field(form, "id"));
  if (error) return fail("No se pudo eliminar el gasto.");
  refresh(); return done("Gasto eliminado.");
}

export async function submitFoundationDonation(_: FoundationResult, form: FormData) {
  const db = await createSupabaseServerClient();
  if (!db) return fail("La fundación no está disponible.");
  const donor_name = field(form, "name"), email = field(form, "email"), reference = field(form, "reference"), amount = Number(field(form, "amount"));
  if (donor_name.length < 2 || donor_name.length > 100 || email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || reference.length > 120 || !Number.isSafeInteger(amount) || amount < 1000 || amount > 100000000) return fail("Revisa el nombre, correo y monto de la donación.");
  const { error } = await db.from("foundation_donations").insert({ donor_name, email, reference, amount, public_name: form.get("public_name") === "on" });
  if (error) return fail("No se pudo registrar la solicitud. Comprueba que la fundación esté activa.");
  refresh(); return done("Solicitud registrada. El aporte aparecerá en el recaudo cuando el equipo confirme su recepción.");
}
