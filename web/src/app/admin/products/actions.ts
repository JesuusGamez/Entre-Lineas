"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdminActionState = { message: string; success: boolean };
const failure = (message: string): AdminActionState => ({ message, success: false });

async function authorizedAdmin() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") return null;
  return supabase;
}

function slugify(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export async function createProductAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("Inicia sesión con una cuenta administradora para guardar productos.");

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const parentCategoryId = String(formData.get("parent_category_id") ?? "").trim();
  const categoryId = String(formData.get("category_id") ?? "");
  const price = Number(formData.get("price"));
  const discountPercent = Number(formData.get("discount_percent") ?? 0);
  const stock = Number(formData.get("stock"));
  const variantLabel = String(formData.get("variant_label") ?? "").trim();
  const isActive = formData.get("is_active") === "on";
  const imageEntry = formData.get("image_file");

  if (name.length < 2 || name.length > 120) return failure("El nombre debe tener entre 2 y 120 caracteres.");
  if (!parentCategoryId) return failure("Selecciona una categoría.");
  if (!categoryId) return failure("Selecciona una subcategoría.");
  if (!Number.isFinite(price) || price < 0) return failure("Escribe un precio válido en pesos colombianos.");
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) return failure("El descuento debe estar entre 0 y 100%.");
  if (!Number.isInteger(stock) || stock < 0) return failure("La cantidad disponible debe ser un número entero igual o mayor que cero.");
  if (description.length > 1000 || variantLabel.length > 100) return failure("La descripción o presentación supera el límite permitido.");

  const { data: category, error: categoryError } = await supabase.from("categories").select("id").eq("id", categoryId).eq("parent_id", parentCategoryId).eq("is_active", true).maybeSingle();
  if (categoryError) {
    console.error("[admin/products] Error al verificar subcategoría", { code: categoryError.code, message: categoryError.message });
    return failure("No pudimos validar la subcategoría. Actualiza la página y vuelve a intentarlo.");
  }
  if (!category) return failure("La subcategoría no corresponde a la categoría seleccionada. Elige ambas de nuevo.");
  const { data: rootCategory } = await supabase.from("categories").select("is_active").eq("id", parentCategoryId).maybeSingle();
  if (!rootCategory?.is_active) return failure("La categoría principal está marcada como próximamente. Actívala antes de publicar productos.");

  const slug = slugify([name, variantLabel].filter(Boolean).join(" "));
  if (!slug) return failure("El nombre debe incluir letras o números para identificar el producto.");

  let imagePath: string | null = null;
  if (imageEntry instanceof File && imageEntry.size > 0) {
    const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
    const extension = extensions[imageEntry.type];
    if (!extension) return failure("La foto debe estar en formato JPG, PNG o WebP.");
    if (imageEntry.size > 4 * 1024 * 1024) return failure("La foto no puede superar los 4 MB.");
    imagePath = `${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from("product-images").upload(imagePath, imageEntry, {
      contentType: imageEntry.type,
      upsert: false,
    });
    if (uploadError) {
      console.error("[admin/products] Error al subir imagen", { code: uploadError.name, message: uploadError.message });
      return failure(uploadError.message.includes("row-level security")
        ? "Supabase no autorizó la foto. Cierra sesión y vuelve a entrar con la cuenta administradora."
        : "No se pudo subir la foto. Revisa el formato y el tamaño e inténtalo de nuevo.");
    }
  }

  const { data: insertedProduct, error } = await supabase.from("products").insert({
    category_id: categoryId,
    slug,
    name,
    description,
    variant_label: variantLabel,
    price,
    discount_percent: discountPercent,
    stock,
    image_path: imagePath,
    status: isActive ? "active" : "draft",
  }).select("id").single();
  if (error?.code === "23505") {
    if (imagePath) await supabase.storage.from("product-images").remove([imagePath]);
    return failure("Ya existe un producto con ese nombre y presentación. Cambia alguno de los dos para distinguirlo.");
  }
  if (error) {
    console.error("[admin/products] Error al insertar producto", { code: error.code, message: error.message, details: error.details });
    if (imagePath) await supabase.storage.from("product-images").remove([imagePath]);
    const message = error.code === "42501"
      ? "Supabase rechazó el permiso para guardar. Cierra sesión y vuelve a entrar con una cuenta administradora."
      : error.code === "23503"
        ? "La categoría seleccionada ya no está disponible. Actualiza la página y selecciónala de nuevo."
        : error.code === "42703" || error.code === "PGRST204"
          ? "La base de datos está desactualizada. Hay que aplicar la migración del catálogo."
          : `No se pudo guardar el producto (código ${error.code || "desconocido"}). Revisa los registros del servidor.`;
    return failure(message);
  }
  if (!insertedProduct) {
    if (imagePath) await supabase.storage.from("product-images").remove([imagePath]);
    return failure("Supabase no confirmó el registro del producto. Inténtalo de nuevo.");
  }

  updateTag("catalog");
  revalidatePath("/admin/products");
  revalidatePath("/");
  return { message: "Producto agregado al catálogo.", success: true };
}

export async function createCategoryAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("Inicia sesión con una cuenta administradora.");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const parentId = String(formData.get("parent_id") ?? "").trim();
  if (name.length < 2 || name.length > 80) return failure("El nombre debe tener entre 2 y 80 caracteres.");
  const { data: parent } = parentId ? await supabase.from("categories").select("id,parent_id").eq("id", parentId).maybeSingle() : { data: null };
  if (parentId && !parent) return failure("La categoría principal no existe.");
  if (parent?.parent_id) {
    const { data: ancestor } = await supabase.from("categories").select("parent_id").eq("id", parent.parent_id).maybeSingle();
    if (ancestor?.parent_id) return failure("Por ahora la estructura permite categoría y subcategoría; usa la variante del producto para indicar formato y cantidad de hojas.");
  }
  const slug = slugify(name);
  if (!slug) return failure("Escribe un nombre de categoría válido.");
  const { error } = await supabase.from("categories").insert({ parent_id: parentId || null, name, slug, description, is_active: formData.get("availability") !== "coming_soon" });
  if (error?.code === "23505") return failure("Ya existe una categoría con ese nombre o identificador.");
  if (error) return failure("No se pudo guardar la categoría.");
  updateTag("catalog");
  updateTag("home-categories");
  revalidatePath("/");
  return { message: "Categoría agregada.", success: true };
}

export async function updateCategoryAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("Inicia sesión con una cuenta administradora.");
  const id = String(formData.get("category_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const discountPercent = Number(formData.get("discount_percent") ?? 0);
  if (!id || name.length < 2 || name.length > 80 || description.length > 300) return failure("Revisa el nombre y la descripción de la categoría.");
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) return failure("El descuento debe estar entre 0 y 100%.");
  const { error } = await supabase.from("categories").update({ name, slug: slugify(name), description, discount_percent: discountPercent, is_active: formData.get("is_active") === "on", updated_at: new Date().toISOString() }).eq("id", id);
  if (error?.code === "23505") return failure("Ya existe una categoría con ese nombre.");
  if (error) return failure("No se pudieron guardar los cambios de la categoría.");
  updateTag("catalog"); updateTag("home-categories"); revalidatePath("/"); revalidatePath("/admin");
  return { message: "Categoría actualizada.", success: true };
}

export async function changeUserRoleAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("Inicia sesión con una cuenta administradora.");
  const userId = String(formData.get("user_id") ?? "");
  const role = String(formData.get("role") ?? "");
  if (!userId || !["admin", "customer"].includes(role)) return failure("Elige un nivel de acceso válido.");
  const { error } = await supabase.rpc("admin_set_user_role", { p_user_id: userId, p_role: role });
  if (error) return failure(error.code === "42501" ? "No tienes permiso para cambiar roles." : error.message.includes("last_admin") ? "Debe quedar al menos una persona administradora." : "No se pudo actualizar el acceso.");
  return { message: "Nivel de acceso actualizado.", success: true };
}

export async function updateProductAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("No tienes permisos para editar productos.");
  const productId = String(formData.get("product_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const variantLabel = String(formData.get("variant_label") ?? "").trim();
  const categoryId = String(formData.get("category_id") ?? "");
  const price = Number(formData.get("price"));
  const discountPercent = Number(formData.get("discount_percent") ?? 0);
  const stock = Number(formData.get("stock"));
  const status = String(formData.get("status") ?? "");
  if (!productId || name.length < 2 || name.length > 120 || description.length > 1000 || variantLabel.length > 100 || !categoryId || !Number.isFinite(price) || price < 0) return failure("Revisa el nombre, categoría, descripción y precio del producto.");
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) return failure("El descuento debe estar entre 0 y 100%.");
  if (!Number.isInteger(stock) || stock < 0) return failure("El inventario debe ser un número entero igual o mayor que cero.");
  if (!["active", "draft", "archived"].includes(status)) return failure("Elige un estado válido.");
  const { data: category } = await supabase.from("categories").select("id,parent_id").eq("id", categoryId).eq("is_active", true).maybeSingle();
  if (!category?.parent_id) return failure("Selecciona una subcategoría activa.");
  const { data: rootCategory } = await supabase.from("categories").select("is_active").eq("id", category.parent_id).maybeSingle();
  if (!rootCategory?.is_active) return failure("La categoría principal está marcada como próximamente.");
  const imageEntry = formData.get("image_file");
  let newImagePath: string | undefined;
  if (imageEntry instanceof File && imageEntry.size > 0) {
    const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
    const extension = extensions[imageEntry.type];
    if (!extension) return failure("La foto debe estar en formato JPG, PNG o WebP.");
    if (imageEntry.size > 4 * 1024 * 1024) return failure("La foto no puede superar los 4 MB.");
    newImagePath = `${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from("product-images").upload(newImagePath, imageEntry, { contentType: imageEntry.type, upsert: false });
    if (uploadError) return failure("No se pudo subir la foto del producto.");
  }
  const { data: oldProduct } = await supabase.from("products").select("image_path").eq("id", productId).maybeSingle();
  const updates: Record<string, string | number> = { category_id: categoryId, name, slug: slugify([name, variantLabel].filter(Boolean).join(" ")), description, variant_label: variantLabel, price, discount_percent: discountPercent, stock, status };
  if (newImagePath) updates.image_path = newImagePath;
  const { error } = await supabase.from("products").update(updates).eq("id", productId);
  if (error) {
    if (newImagePath) await supabase.storage.from("product-images").remove([newImagePath]);
    return failure(error.code === "23505" ? "Ya existe un producto con ese nombre y presentación." : "No se pudieron guardar los cambios.");
  }
  if (newImagePath && oldProduct?.image_path) await supabase.storage.from("product-images").remove([oldProduct.image_path]);
  updateTag("catalog"); revalidatePath("/admin/products"); revalidatePath("/");
  return { message: "Producto actualizado.", success: true };
}

export async function deleteProductAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("No tienes permisos para eliminar productos.");
  const id = String(formData.get("product_id") ?? "");
  if (!id) return failure("No encontramos el producto que quieres eliminar.");
  const { data: product } = await supabase.from("products").select("image_path").eq("id", id).maybeSingle();
  if (!product) return failure("El producto ya no existe o ya fue eliminado.");
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) return failure("No se pudo eliminar el producto. Actualiza la página e inténtalo de nuevo.");
  if (product.image_path) await supabase.storage.from("product-images").remove([product.image_path]);
  updateTag("catalog"); revalidatePath("/admin/products"); revalidatePath("/");
  return { message: "Producto eliminado.", success: true };
}
