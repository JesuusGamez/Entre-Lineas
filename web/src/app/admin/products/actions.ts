"use server";

import { isCategoryIcon } from "@/features/catalog/category-icons";
import { revalidatePath, updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdminActionState = { message: string; success: boolean; productId?: string };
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

function parseDesigns(formData: FormData) {
  const raw = String(formData.get("designs") ?? "");
  return raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const [name, stockText, priceText] = line.split("|").map((part) => part.trim());
    return { name: name ?? "", stock: stockText === undefined && formData.get("stock_mode") === "unlimited" ? 0 : Number(stockText), price: priceText ? Number(priceText) : null };
  });
}

async function uploadDesignImages(supabase: NonNullable<Awaited<ReturnType<typeof authorizedAdmin>>>, formData: FormData) {
  const files = formData.getAll("design_images").filter((value): value is File => value instanceof File && value.size > 0);
  const paths: string[] = [];
  for (const file of files) {
    const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[file.type];
    if (!extension || file.size > 4 * 1024 * 1024) {
      if (paths.length) await supabase.storage.from("product-images").remove(paths);
      return { paths: [], error: "Cada diseño debe usar JPG, PNG o WebP y pesar máximo 4 MB." };
    }
    const path = `designs/${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type });
    if (error) { if (paths.length) await supabase.storage.from("product-images").remove(paths); return { paths: [], error: "No se pudieron subir las fotos de los diseños." }; }
    paths.push(path);
  }
  return { paths, error: "" };
}

export async function createProductAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("Inicia sesión con una cuenta administradora para guardar productos.");

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const parentCategoryId = String(formData.get("parent_category_id") ?? "").trim();
  const secondaryCategoryId = String(formData.get("secondary_category_id") ?? "").trim();
  const subcategoryId = String(formData.get("category_id") ?? "").trim();
  const price = Number(formData.get("price"));
  const discountPercent = Number(formData.get("discount_percent") ?? 0);
  const unlimitedStock = formData.get("stock_mode") === "unlimited";
  const stock = Number(formData.get("stock") ?? 0);
  const variantLabel = String(formData.get("variant_label") ?? "").trim();
  const hasVariants = formData.get("has_variants") === "yes";
  const designs = hasVariants ? parseDesigns(formData) : [];
  const isActive = formData.get("is_active") === "on";
  const customizationEnabled = formData.get("customization_enabled") === "yes";
  const customizationFields = String(formData.get("customization_fields") ?? "").split(/\r?\n/).map((field) => field.trim()).filter(Boolean);
  const customizationImageRequired = formData.get("customization_image_required") === "on";
  const imageEntry = formData.get("image_file");

  if (name.length < 2 || name.length > 120) return failure("El nombre debe tener entre 2 y 120 caracteres.");
  if (!parentCategoryId) return failure("Selecciona una categoría.");
  if (!Number.isFinite(price) || price < 0) return failure("Escribe un precio válido en pesos colombianos.");
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) return failure("El descuento debe estar entre 0 y 100%.");
  if (!Number.isInteger(stock) || stock < 0) return failure("La cantidad disponible debe ser un número entero igual o mayor que cero.");
  if (description.length > 1000 || variantLabel.length > 100) return failure("La descripción o presentación supera el límite permitido.");
  if (hasVariants && designs.length === 0) return failure("Agrega al menos una variante e indica cuántas unidades tienes de cada una.");
  if (designs.length > 20 || designs.some((design) => !design.name || design.name.length > 100 || !Number.isInteger(design.stock) || design.stock < 0 || (design.price !== null && (!Number.isFinite(design.price) || design.price < 0 || !Number.isInteger(design.price)))) || new Set(designs.map((design) => design.name.toLocaleLowerCase("es"))).size !== designs.length) return failure("Revisa los diseños: escribe uno por línea como “Azul | 5”, con nombre único e inventario entero.");
  if (customizationFields.length > 8 || customizationFields.some((field) => field.length > 60)) return failure("Usa hasta ocho preguntas de personalización, de máximo 60 caracteres cada una.");
  if (!customizationEnabled && (customizationFields.length || customizationImageRequired)) return failure("Activa la personalización antes de configurar sus requisitos.");

  const { data: rootCategory, error: rootError } = await supabase.from("categories").select("id,parent_id,is_active").eq("id", parentCategoryId).maybeSingle();
  if (rootError) {
    console.error("[admin/products] Error al verificar categoría principal", { code: rootError.code, message: rootError.message });
    return failure("No pudimos validar la categoría. Actualiza la página y vuelve a intentarlo.");
  }
  if (!rootCategory || rootCategory.parent_id || !rootCategory.is_active) return failure("Selecciona una categoría principal disponible.");
  let categoryId = parentCategoryId;
  if (secondaryCategoryId) {
    const { data: secondary, error: secondaryError } = await supabase.from("categories").select("id").eq("id", secondaryCategoryId).eq("parent_id", parentCategoryId).eq("is_active", true).maybeSingle();
    if (secondaryError) return failure("No pudimos validar la categoría secundaria. Actualiza la página y vuelve a intentarlo.");
    if (!secondary) return failure("La categoría secundaria no corresponde a la categoría principal seleccionada.");
    categoryId = secondary.id;
    if (subcategoryId) {
      const { data: category, error: categoryError } = await supabase.from("categories").select("id").eq("id", subcategoryId).eq("parent_id", secondaryCategoryId).eq("is_active", true).maybeSingle();
      if (categoryError) return failure("No pudimos validar la subcategoría. Actualiza la página y vuelve a intentarlo.");
      if (!category) return failure("La subcategoría no corresponde a la categoría secundaria seleccionada.");
      categoryId = category.id;
    }
  } else if (subcategoryId) {
    return failure("Selecciona primero una categoría secundaria para usar una subcategoría.");
  }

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
    unlimited_stock: unlimitedStock,
    image_path: imagePath,
    customization_enabled: customizationEnabled,
    customization_fields: customizationEnabled ? customizationFields : [],
    customization_image_required: customizationEnabled && customizationImageRequired,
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

  if (designs.length) {
    const uploaded = await uploadDesignImages(supabase, formData);
    if (uploaded.error) { await supabase.from("products").delete().eq("id", insertedProduct.id); return failure(uploaded.error); }
    const { error: variantError } = await supabase.from("product_variants").insert(designs.map((design, index) => ({ product_id: insertedProduct.id, name: design.name, stock: design.stock, price: design.price, image_path: uploaded.paths[index] ?? null, sort_order: index })));
    if (variantError) { await supabase.storage.from("product-images").remove(uploaded.paths); await supabase.from("products").delete().eq("id", insertedProduct.id); return failure("No se pudieron guardar los diseños. Comprueba que la migración de variantes esté aplicada."); }
    await supabase.from("products").update({ stock: designs.reduce((sum, design) => sum + design.stock, 0) }).eq("id", insertedProduct.id);
  }

  updateTag("catalog");
  revalidatePath("/admin/products");
  revalidatePath("/");
  return { message: "Producto agregado al catálogo.", success: true, productId: insertedProduct.id };
}

export async function createCategoryAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("Inicia sesión con una cuenta administradora.");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const parentId = String(formData.get("parent_id") ?? "").trim();
  const imageEntry = formData.get("image_file");
  if (name.length < 2 || name.length > 80) return failure("El nombre debe tener entre 2 y 80 caracteres.");
  const { data: parent } = parentId ? await supabase.from("categories").select("id,parent_id").eq("id", parentId).maybeSingle() : { data: null };
  if (parentId && !parent) return failure("La categoría principal no existe.");
  if (parent?.parent_id) {
    const { data: ancestor } = await supabase.from("categories").select("parent_id").eq("id", parent.parent_id).maybeSingle();
    if (ancestor?.parent_id) return failure("Por ahora la estructura permite categoría y subcategoría; usa la variante del producto para indicar formato y cantidad de hojas.");
  }
  const slug = slugify(name);
  if (!slug) return failure("Escribe un nombre de categoría válido.");
  let imagePath: string | null = null;
  if (imageEntry instanceof File && imageEntry.size > 0) {
    const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[imageEntry.type];
    if (!extension) return failure("La imagen debe ser JPG, PNG o WebP.");
    if (imageEntry.size > 4 * 1024 * 1024) return failure("La imagen no puede superar los 4 MB.");
    imagePath = `categories/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from("product-images").upload(imagePath, imageEntry, { contentType: imageEntry.type });
    if (uploadError) return failure("No se pudo subir la imagen de la categoría.");
  }
  const iconKey = String(formData.get("icon_key") ?? "generic");
  if (!isCategoryIcon(iconKey)) return failure("Selecciona un ícono válido.");
  const { data: lastRoot } = parentId ? { data: null } : await supabase.from("categories").select("sort_order").is("parent_id", null).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("categories").insert({ parent_id: parentId || null, name, slug, description, image_path: imagePath, icon_key: parentId ? "generic" : iconKey, sort_order: (lastRoot?.sort_order ?? -1) + 1, is_active: formData.get("availability") !== "coming_soon", show_on_home: !parentId && formData.get("show_on_home") === "on" });
  if (error?.code === "23505") return failure("Ya existe una categoría con ese nombre o identificador.");
  if (error) { if (imagePath) await supabase.storage.from("product-images").remove([imagePath]); return failure("No se pudo guardar la categoría."); }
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
  const iconKey = String(formData.get("icon_key") ?? "generic");
  if (!id || name.length < 2 || name.length > 80 || description.length > 300) return failure("Revisa el nombre y la descripción de la categoría.");
  if (!isCategoryIcon(iconKey)) return failure("Selecciona un ícono válido.");
  const imageEntry = formData.get("image_file");
  let newImagePath: string | null = null;
  if (imageEntry instanceof File && imageEntry.size > 0) {
    const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[imageEntry.type];
    if (!extension) return failure("La imagen debe ser JPG, PNG o WebP.");
    if (imageEntry.size > 4 * 1024 * 1024) return failure("La imagen no puede superar los 4 MB.");
    newImagePath = `categories/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from("product-images").upload(newImagePath, imageEntry, { contentType: imageEntry.type });
    if (uploadError) return failure("No se pudo subir la imagen de la categoría.");
  }
  const { data: oldCategory } = await supabase.from("categories").select("image_path").eq("id", id).maybeSingle();
  const updates: Record<string, string | boolean> = { name, slug: slugify(name), description, icon_key: iconKey, is_active: formData.get("is_active") === "on", show_on_home: formData.get("show_on_home") === "on", updated_at: new Date().toISOString() };
  if (newImagePath) updates.image_path = newImagePath;
  const { error } = await supabase.from("categories").update(updates).eq("id", id);
  if (error?.code === "23505") return failure("Ya existe una categoría con ese nombre.");
  if (error) { if (newImagePath) await supabase.storage.from("product-images").remove([newImagePath]); return failure("No se pudieron guardar los cambios de la categoría."); }
  if (newImagePath && oldCategory?.image_path) await supabase.storage.from("product-images").remove([oldCategory.image_path]);
  updateTag("catalog"); updateTag("home-categories"); revalidatePath("/"); revalidatePath("/admin");
  return { message: "Categoría actualizada.", success: true };
}

export async function deleteCategoryAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("Inicia sesión con una cuenta administradora.");
  const id = String(formData.get("category_id") ?? "");
  if (!id) return failure("No encontramos esa categoría.");
  const { data: category } = await supabase.from("categories").select("image_path").eq("id", id).maybeSingle();
  const { error } = await supabase.rpc("admin_delete_category", { p_category_id: id });
  if (error) {
    if (error.message.includes("category_has_children")) return failure("Primero elimina o mueve sus subcategorías.");
    if (error.message.includes("category_has_products")) return failure("No se puede eliminar: todavía tiene productos asociados.");
    return failure("No se pudo eliminar la categoría.");
  }
  if (category?.image_path) await supabase.storage.from("product-images").remove([category.image_path]);
  updateTag("catalog"); updateTag("home-categories"); revalidatePath("/"); revalidatePath("/admin");
  return { message: "Categoría eliminada.", success: true };
}

export async function changeUserRoleAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("Inicia sesión con una cuenta administradora.");
  const userId = String(formData.get("user_id") ?? "");
  const role = String(formData.get("role") ?? "");
  if (!userId || !["admin", "customer"].includes(role)) return failure("Elige un nivel de acceso válido.");
  const { error } = await supabase.rpc("admin_set_user_role", { p_user_id: userId, p_role: role });
  if (error) return failure(error.message.includes("last_admin") ? "Debe quedar al menos una persona administradora." : error.message.includes("cannot_demote_self") ? "No puedes quitarte tus propios permisos de administrador." : "No se pudo actualizar el acceso. Actualiza la página y vuelve a intentarlo.");
  revalidatePath("/admin/users");
  revalidatePath("/admin");
  return { message: "Nivel de acceso actualizado.", success: true };
}

export async function changeUserBlockAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("Inicia sesión con una cuenta administradora.");
  const userId = String(formData.get("user_id") ?? "");
  const blocked = formData.get("is_blocked") === "true";
  if (!userId) return failure("No encontramos esa cuenta.");
  const { error } = await supabase.rpc("admin_set_user_blocked", { p_user_id: userId, p_is_blocked: blocked });
  if (error) return failure(error.message.includes("demote_admin_first") ? "Primero cambia el permiso de administrador a cliente." : error.message.includes("cannot_block_self") ? "No puedes suspender tu propia cuenta." : "No se pudo cambiar el acceso de esta cuenta.");
  revalidatePath("/admin/users");
  revalidatePath("/admin");
  return { message: blocked ? "Cuenta suspendida." : "Acceso restablecido.", success: true };
}

export async function applyDiscountAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("Inicia sesión con una cuenta administradora.");
  const type = String(formData.get("target_type") ?? "");
  const id = String(formData.get("target_id") ?? "");
  const percent = Number(formData.get("percent"));
  if (!id || !["product", "category"].includes(type) || !Number.isInteger(percent) || percent < 0 || percent > 100) return failure("Selecciona un producto o categoría y un porcentaje entre 0 y 100.");
  if (type === "product") {
    const { error } = await supabase.from("products").update({ discount_percent: percent }).eq("id", id);
    if (error) return failure("No se pudo guardar el descuento del producto.");
  } else {
    const { data: category } = await supabase.from("categories").select("id").eq("id", id).maybeSingle();
    if (!category) return failure("La categoría seleccionada ya no existe.");
    const { data: allCategories, error: categoriesError } = await supabase.from("categories").select("id,parent_id");
    if (categoriesError) return failure("No pudimos revisar las subcategorías de este descuento.");
    const affectedCategoryIds = new Set([id]);
    let foundChildren = true;
    while (foundChildren) {
      foundChildren = false;
      for (const child of allCategories ?? []) {
        if (child.parent_id && affectedCategoryIds.has(child.parent_id) && !affectedCategoryIds.has(child.id)) {
          affectedCategoryIds.add(child.id);
          foundChildren = true;
        }
      }
    }
    const descendantIds = [...affectedCategoryIds].filter((categoryId) => categoryId !== id);
    const { error: catError } = await supabase.from("categories").update({ discount_percent: percent, updated_at: new Date().toISOString() }).eq("id", id);
    if (catError) return failure("No se pudo guardar el descuento de la categoría.");
    if (descendantIds.length) {
      const { error: subcategoryError } = await supabase.from("categories").update({ discount_percent: 0, updated_at: new Date().toISOString() }).in("id", descendantIds);
      if (subcategoryError) return failure("No se pudo actualizar el descuento en las categorías secundarias.");
    }
    const { error: productError } = await supabase.from("products").update({ discount_percent: 0 }).in("category_id", [...affectedCategoryIds]);
    if (productError) return failure("El descuento quedó guardado en la categoría, pero no se pudo actualizar el precio de todos sus productos.");
  }
  updateTag("catalog");
  revalidatePath("/admin");
  revalidatePath("/admin/products");
  revalidatePath("/");
  return { message: percent === 0 ? "Descuento quitado; el precio anterior vuelve a ser el vigente." : `Descuento del ${percent}% aplicado. La tienda mostrará el precio anterior y el nuevo.`, success: true };
}

export async function updateProductAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("No tienes permisos para editar productos.");
  const productId = String(formData.get("product_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const variantLabel = String(formData.get("variant_label") ?? "").trim();
  const hasVariants = formData.get("has_variants") === "yes";
  const designs = hasVariants ? parseDesigns(formData) : [];
  const parentCategoryId = String(formData.get("parent_category_id") ?? "").trim();
  const secondaryCategoryId = String(formData.get("secondary_category_id") ?? "").trim();
  const subcategoryId = String(formData.get("category_id") ?? "").trim();
  const price = Number(formData.get("price"));
  const discountPercent = formData.has("discount_percent") ? Number(formData.get("discount_percent")) : null;
  const unlimitedStock = formData.get("stock_mode") === "unlimited";
  const stock = Number(formData.get("stock") ?? 0);
  const status = String(formData.get("status") ?? "");
  const customizationEnabled = formData.get("customization_enabled") === "yes";
  const customizationFields = String(formData.get("customization_fields") ?? "").split(/\r?\n/).map((field) => field.trim()).filter(Boolean);
  const customizationImageRequired = formData.get("customization_image_required") === "on";
  if (!productId || name.length < 2 || name.length > 120 || description.length > 1000 || variantLabel.length > 100 || !parentCategoryId || !Number.isFinite(price) || price < 0) return failure("Revisa el nombre, categoría, descripción y precio del producto.");
  if (discountPercent !== null && (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100)) return failure("El descuento debe estar entre 0 y 100%.");
  if (!Number.isInteger(stock) || stock < 0) return failure("El inventario debe ser un número entero igual o mayor que cero.");
  if (hasVariants && designs.length === 0) return failure("Agrega al menos una variante e indica cuántas unidades tienes de cada una.");
  if (designs.length > 20 || designs.some((design) => !design.name || design.name.length > 100 || !Number.isInteger(design.stock) || design.stock < 0 || (design.price !== null && (!Number.isFinite(design.price) || design.price < 0 || !Number.isInteger(design.price)))) || new Set(designs.map((design) => design.name.toLocaleLowerCase("es"))).size !== designs.length) return failure("Revisa los diseños: escribe uno por línea como “Azul | 5”, con nombre único e inventario entero.");
  if (customizationFields.length > 8 || customizationFields.some((field) => field.length > 60)) return failure("Usa hasta ocho preguntas de personalización, de máximo 60 caracteres cada una.");
  if (!["active", "draft", "archived"].includes(status)) return failure("Elige un estado válido.");
  const { data: rootCategory } = await supabase.from("categories").select("id,parent_id,is_active").eq("id", parentCategoryId).maybeSingle();
  if (!rootCategory || rootCategory.parent_id) return failure("Selecciona una categoría principal válida.");
  let categoryId = parentCategoryId;
  if (secondaryCategoryId) {
    const { data: secondary } = await supabase.from("categories").select("id").eq("id", secondaryCategoryId).eq("parent_id", parentCategoryId).maybeSingle();
    if (!secondary) return failure("La categoría secundaria no corresponde a la categoría principal seleccionada.");
    categoryId = secondary.id;
    if (subcategoryId) {
      const { data: category } = await supabase.from("categories").select("id").eq("id", subcategoryId).eq("parent_id", secondaryCategoryId).maybeSingle();
      if (!category) return failure("La subcategoría no corresponde a la categoría secundaria seleccionada.");
      categoryId = category.id;
    }
  } else if (subcategoryId) {
    return failure("Selecciona primero una categoría secundaria para usar una subcategoría.");
  }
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
  const updates: Record<string, string | number | boolean | string[]> = { category_id: categoryId, name, slug: slugify([name, variantLabel].filter(Boolean).join(" ")), description, variant_label: variantLabel, price, stock, unlimited_stock: unlimitedStock, status, customization_enabled: customizationEnabled, customization_fields: customizationEnabled ? customizationFields : [], customization_image_required: customizationEnabled && customizationImageRequired };
  if (discountPercent !== null) updates.discount_percent = discountPercent;
  if (newImagePath) updates.image_path = newImagePath;
  const { error } = await supabase.from("products").update(updates).eq("id", productId);
  if (error) {
    if (newImagePath) await supabase.storage.from("product-images").remove([newImagePath]);
    return failure(error.code === "23505" ? "Ya existe un producto con ese nombre y presentación." : "No se pudieron guardar los cambios.");
  }
  if (newImagePath && oldProduct?.image_path && !oldProduct.image_path.startsWith("/images/")) await supabase.storage.from("product-images").remove([oldProduct.image_path]);
  const removedGallery = formData.getAll("remove_gallery").map(String).filter((path) => path.startsWith(`galleries/${productId}/`) && !path.slice(`galleries/${productId}/`.length).includes("/"));
  const removedLocalGallery = formData.getAll("remove_gallery").map(String).filter((path) => path.startsWith("/images/kintsugi/"));
  if (removedLocalGallery.length) {
    const { data: localProduct } = await supabase.from("products").select("catalog_gallery").eq("id", productId).maybeSingle();
    await supabase.from("products").update({ catalog_gallery: (localProduct?.catalog_gallery ?? []).filter((path: string) => !removedLocalGallery.includes(path)) }).eq("id", productId);
  }
  if (removedGallery.length) await supabase.storage.from("product-images").remove(removedGallery);
  const { data: oldDesigns } = await supabase.from("product_variants").select("id,name,image_path").eq("product_id", productId);
  const removed = (oldDesigns ?? []).filter((design) => !designs.some((next) => next.name.toLocaleLowerCase("es") === design.name.toLocaleLowerCase("es")));
  if (removed.length) {
    await supabase.from("product_variants").delete().in("id", removed.map((design) => design.id));
    const oldPaths = removed.map((design) => design.image_path).filter((path): path is string => Boolean(path));
    if (oldPaths.length) await supabase.storage.from("product-images").remove(oldPaths);
  }
  if (designs.length) {
    const uploaded = await uploadDesignImages(supabase, formData);
    if (uploaded.error) return failure(uploaded.error);
    const rows = designs.map((design, index) => ({ product_id: productId, name: design.name, stock: design.stock, price: design.price, sort_order: index, ...(uploaded.paths[index] ? { image_path: uploaded.paths[index] } : {}) }));
    const { error: variantsError } = await supabase.from("product_variants").upsert(rows, { onConflict: "product_id,name" });
    if (variantsError) { await supabase.storage.from("product-images").remove(uploaded.paths); return failure("No se pudieron guardar los diseños del producto."); }
    await supabase.from("products").update({ stock: designs.reduce((sum, design) => sum + design.stock, 0) }).eq("id", productId);
  } else if (oldDesigns?.length) {
    const oldPaths = oldDesigns.map((design) => design.image_path).filter((path): path is string => Boolean(path));
    await supabase.from("product_variants").delete().eq("product_id", productId);
    if (oldPaths.length) await supabase.storage.from("product-images").remove(oldPaths);
  }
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
  if (product.image_path && !product.image_path.startsWith("/images/")) await supabase.storage.from("product-images").remove([product.image_path]);
  const { data: gallery } = await supabase.storage.from("product-images").list(`galleries/${id}`, { limit: 1000 });
  if (gallery?.length) await supabase.storage.from("product-images").remove(gallery.filter((file) => file.id).map((file) => `galleries/${id}/${file.name}`));
  updateTag("catalog"); revalidatePath("/admin/products"); revalidatePath("/");
  return { message: "Producto eliminado.", success: true };
}

export async function reorderHomeCategoriesAction(_state: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const supabase = await authorizedAdmin();
  if (!supabase) return failure("Inicia sesión con una cuenta administradora.");
  let ids: unknown;
  try { ids = JSON.parse(String(formData.get("category_order") ?? "")); }
  catch { return failure("No se pudo leer el orden."); }
  const { data: roots, error } = await supabase.from("categories").select("id").is("parent_id", null);
  if (error || !roots || !Array.isArray(ids) || ids.length !== roots.length ||
      new Set(ids).size !== roots.length || !ids.every((id) => typeof id === "string" && roots.some((root) => root.id === id))) {
    return failure("Las categorías cambiaron. Recarga el panel e intenta nuevamente.");
  }
  const results = await Promise.all(ids.map((id: string, index: number) =>
    supabase.from("categories").update({ sort_order: index }).eq("id", id).is("parent_id", null)
  ));
  updateTag("home-categories");
  revalidatePath("/");
  revalidatePath("/admin");
  if (results.some((result) => result.error)) return failure("No se pudo guardar el orden completo. Intenta nuevamente.");
  return { success: true, message: "Orden de categorías guardado." };
}
