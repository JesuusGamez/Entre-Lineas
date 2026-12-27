"use client";

import { useActionState, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { saveFoundationPost } from "@/features/foundation/actions";
import type { FoundationPost, FoundationMedia } from "@/features/foundation/data";
import styles from "@/features/foundation/foundation.module.css";

export function FoundationPostForm({ post }: { post?: FoundationPost }) {
  const [state, action, pending] = useActionState(saveFoundationPost, { success: false, message: "" });
  const [items, setItems] = useState<FoundationMedia[]>(post?.media_items?.length ? post.media_items : post?.media_url && post.media_type ? [{ url: post.media_url, type: post.media_type }] : []);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    if (items.length + files.length > 12) { setMessage("Puedes adjuntar hasta 12 archivos."); return; }
    const db = createSupabaseBrowserClient();
    if (!db) { setMessage("No se pudo conectar."); return; }
    const list = Array.from(files);
    const extensions: Record<string,string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm" };
    if (list.some(file => !extensions[file.type] || file.size > 50 * 1024 * 1024)) { setMessage("Usa JPG, PNG, WebP, MP4 o WebM de hasta 50 MB por archivo."); return; }
    setUploading(true); setMessage("Subiendo archivos…");
    const uploaded: FoundationMedia[] = [];
    for (const file of list) {
      const path = crypto.randomUUID() + "." + extensions[file.type];
      const { error } = await db.storage.from("foundation-media").upload(path, file, { contentType: file.type });
      if (error) { setItems(current => [...current, ...uploaded]); setUploading(false); setMessage("No se pudo subir uno de los archivos."); return; }
      uploaded.push({ url: db.storage.from("foundation-media").getPublicUrl(path).data.publicUrl, type: file.type.startsWith("video/") ? "video" : "image" });
    }
    setItems(current => [...current, ...uploaded]); setUploading(false); setMessage("Archivos listos para guardar.");
  }
  return <form action={action} className={styles.form}>
    <fieldset disabled={pending || uploading}>
      {post && <input type="hidden" name="id" value={post.id}/>}
      <label>Título<input name="title" required minLength={3} maxLength={150} defaultValue={post?.title}/></label>
      <label>Comentario sobre la obra<textarea name="body" required minLength={5} maxLength={6000} defaultValue={post?.body}/></label>
      <label>Fotos y videos<input type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={event => { void upload(event.target.files); event.target.value = ""; }}/></label>
      <input type="hidden" name="media_items" value={JSON.stringify(items)}/>
      {items.map((item, index) => <div className={styles.attachment} key={item.url}><a href={item.url} target="_blank" rel="noreferrer">{item.type === "image" ? "Foto" : "Video"} {index + 1}</a><button type="button" onClick={() => setItems(current => current.filter((_, i) => i !== index))}>Quitar</button></div>)}
      <label className={styles.check}><input type="checkbox" name="published" defaultChecked={post?.published ?? true}/> Publicar en la fundación</label>
      <button>{pending ? "Guardando…" : "Guardar publicación"}</button>
    </fieldset>
    {message && <small role="status">{message}</small>}{state.message && <small role="status">{state.message}</small>}
  </form>;
}
