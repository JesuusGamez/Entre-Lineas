"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { saveFoundationSettings, deleteFoundationPost, reviewFoundationDonation, saveFoundationExpense, deleteFoundationExpense, type FoundationResult } from "@/features/foundation/actions";
import { FoundationPostForm } from "./FoundationPostForm";
import type { FoundationPost, FoundationExpense, FoundationDonation, FoundationSettings } from "@/features/foundation/data";
import styles from "@/features/foundation/foundation.module.css";

type Action = (state: FoundationResult, form: FormData) => Promise<FoundationResult>;
const initial = { success: false, message: "" };
const money = (n: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(n));

function ActionForm({ action, children, confirm }: { action: Action; children: ReactNode; confirm?: string }) {
  const [state, submit, pending] = useActionState(action, initial);
  return <form action={submit} className={styles.form} onSubmit={event => { if (confirm && !window.confirm(confirm)) event.preventDefault(); }}>
    <fieldset disabled={pending}>{children}</fieldset>
    {state.message && <small role="status">{state.message}</small>}
  </form>;
}

function MediaForm({ action, children, url, type, label }: { action: Action; children: ReactNode; url?: string | null; type?: string | null; label: string }) {
  const [state, submit, pending] = useActionState(action, initial);
  const [mediaUrl, setMediaUrl] = useState(url ?? "");
  const [mediaType, setMediaType] = useState(type ?? "");
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => { if (state.success && !url) { setMediaUrl(""); setMediaType(""); setMessage(""); } }, [state, url]);
  async function upload(file?: File) {
    if (!file) return;
    const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm" } as Record<string,string>)[file.type];
    if (!ext || file.size > 50 * 1024 * 1024) { setMessage("Usa JPG, PNG, WebP, MP4 o WebM de hasta 50 MB."); return; }
    const db = createSupabaseBrowserClient();
    if (!db) { setMessage("No se pudo conectar."); return; }
    setUploading(true); setMessage("Subiendo archivo…");
    const path = crypto.randomUUID() + "." + ext;
    const { error } = await db.storage.from("foundation-media").upload(path, file, { contentType: file.type });
    setUploading(false);
    if (error) { setMessage("No se pudo subir el archivo."); return; }
    setMediaUrl(db.storage.from("foundation-media").getPublicUrl(path).data.publicUrl);
    setMediaType(file.type.startsWith("video/") ? "video" : "image"); setMessage("Archivo listo para guardar.");
  }
  return <form action={submit} className={styles.form}><fieldset disabled={pending || uploading}>
    {children}
    <input type="hidden" name="media_url" value={mediaUrl}/><input type="hidden" name="media_type" value={mediaType}/>
    <label>{label}<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={event => void upload(event.target.files?.[0])}/></label>
    {message && <small role="status">{message}</small>}
    {mediaUrl && <button type="button" className={styles.secondary} onClick={() => { setMediaUrl(""); setMediaType(""); setMessage("Archivo quitado del formulario."); }}>Quitar archivo adjunto</button>}
    <button type="submit">{pending ? "Guardando…" : "Guardar"}</button>
  </fieldset>{state.message && <small role="status">{state.message}</small>}</form>;
}

function PostEditor({ post }: { post?: FoundationPost }) {
  return <article className={styles.card}><div>
    <FoundationPostForm post={post}/>
    {post && <ActionForm action={deleteFoundationPost} confirm="¿Eliminar esta publicación?"><input type="hidden" name="id" value={post.id}/><button className={styles.secondary}>Eliminar publicación</button></ActionForm>}
  </div></article>;
}

export function FoundationAdmin({ settings, posts, donations, expenses }: { settings: FoundationSettings; posts: FoundationPost[]; donations: FoundationDonation[]; expenses: FoundationExpense[] }) {
  const raised = donations.filter(d => d.status === "confirmed").reduce((sum,d) => sum + Number(d.amount), 0);
  const spent = expenses.reduce((sum,e) => sum + Number(e.amount), 0);
  return <div className={styles.admin}>
    <section className={styles.panel}><h2>Configuración</h2>
      <ActionForm action={saveFoundationSettings}>
        <label className={styles.check}><input type="checkbox" name="enabled" defaultChecked={settings.enabled}/> Mostrar Fundación en la tienda</label>
        <label>Instrucciones y cuentas para donar<textarea name="instructions" maxLength={2000} defaultValue={settings.donation_instructions} placeholder="Escribe aquí los datos de la cuenta destinada a la fundación."/></label>
        <small>Sin instrucciones, la página invitará a consultar por WhatsApp antes de transferir.</small><button>Guardar configuración</button>
      </ActionForm>
    </section>
    <section className={styles.panel}><h2>Publicaciones y obras</h2><p>Sube fotos o videos y añade comentarios sobre cada actividad.</p>
      <div className={styles.grid}><PostEditor/>{posts.map(post => <PostEditor key={post.id} post={post}/>)}</div>
    </section>
    <section className={styles.panel} id="economia-fundacion"><h2>Economía de la fundación</h2>
      <div className={styles.stats}><div><span>Recaudo confirmado</span><strong>{money(raised)}</strong></div><div><span>Gastos</span><strong>{money(spent)}</strong></div><div><span>Saldo</span><strong>{money(raised-spent)}</strong></div></div>
      <h3>Donaciones</h3><p>Confirma únicamente los aportes que hayas recibido.</p>
      {donations.length ? donations.map(d => <article className={styles.card} key={d.id}><div><strong>{d.donor_name} · {money(d.amount)}</strong><p>{d.status === "pending" ? "Pendiente" : d.status === "confirmed" ? "Confirmada" : "Rechazada"} · {new Date(d.created_at).toLocaleDateString("es-CO")}</p>{d.email && <p>{d.email}</p>}{d.reference && <p>Referencia: {d.reference}</p>}
        {d.status === "pending" && <ActionForm action={reviewFoundationDonation}><input type="hidden" name="id" value={d.id}/><div className={styles.links}><button name="status" value="confirmed">Confirmar recepción</button><button className={styles.secondary} name="status" value="rejected">Rechazar</button></div></ActionForm>}
      </div></article>) : <p>No hay donaciones registradas.</p>}
      <h3>Registrar gasto y evidencia</h3>
      <MediaForm action={saveFoundationExpense} label="Evidencia pública (opcional)">
        <label>Concepto<input name="title" required minLength={3} maxLength={150}/></label>
        <label>Descripción<textarea name="description" maxLength={3000}/></label>
        <label>Valor en COP<input name="amount" type="number" min="1" step="1" required/></label>
      </MediaForm>
      {expenses.map(e => <article className={styles.card} key={e.id}><div><strong>{e.title} · {money(e.amount)}</strong><p>{e.description}</p>{e.evidence_url && <a href={e.evidence_url} target="_blank" rel="noreferrer">Ver evidencia</a>}<ActionForm action={deleteFoundationExpense} confirm="¿Eliminar este gasto del registro?"><input type="hidden" name="id" value={e.id}/><button className={styles.secondary}>Eliminar gasto</button></ActionForm></div></article>)}
    </section>
  </div>;
}
