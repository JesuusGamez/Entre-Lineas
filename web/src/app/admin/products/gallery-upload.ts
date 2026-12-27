import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function takeGalleryFiles(formData: FormData): { files: File[]; error: string } {
  const files = formData.getAll("gallery_images").filter((value): value is File => value instanceof File && value.size > 0);
  formData.delete("gallery_images");
  if (files.length > 12 || files.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024)) {
    return { files: [], error: "Selecciona hasta 12 fotos JPG, PNG o WebP de máximo 4 MB cada una." };
  }
  return { files, error: "" };
}

export async function uploadGalleryFiles(productId: string, files: File[]): Promise<string> {
  if (!files.length) return "";
  const client = createSupabaseBrowserClient();
  if (!client) return "El producto se guardó, pero no se pudieron subir las fotos.";
  let failed = 0;
  for (const file of files) {
    const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
    const path = `galleries/${productId}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const { error } = await client.storage.from("product-images").upload(path, file, { contentType: file.type });
    if (error) failed++;
  }
  return failed ? `El producto se guardó. No se pudieron subir ${failed} fotos; puedes añadirlas al editar.` : "";
}
