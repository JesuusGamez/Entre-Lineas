"use client";

import Link from "next/link";
import Image from "next/image";
import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import styles from "./auth.module.css";

type UserInfo = { id: string; email?: string };
type Profile = { full_name: string; phone: string; address: string; avatar_path: string | null };
const emptyProfile: Profile = { full_name: "", phone: "", address: "", avatar_path: null };

export function AccountProfile({ user, isAdmin, onSignOut }: { user: UserInfo; isAdmin: boolean; onSignOut: () => void }) {
  const [profile, setProfile] = useState(emptyProfile);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let mounted = true;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    supabase.from("profiles").select("full_name,phone,address,avatar_path").eq("id", user.id).maybeSingle()
      .then(async ({ data, error: profileError }) => {
        if (!mounted) return;
        if (profileError) setError("No se pudieron cargar tus datos. Vuelve a intentarlo.");
        if (data) {
          const nextProfile = { ...emptyProfile, ...data };
          setProfile(nextProfile);
          if (nextProfile.avatar_path) {
            const { data: signedImage } = await supabase.storage.from("profile-avatars").createSignedUrl(nextProfile.avatar_path, 3600);
            if (mounted && signedImage) setAvatarUrl(signedImage.signedUrl);
          }
        }
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, [user.id]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setMessage("");
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setError("No se pudo conectar con la tienda."); setSaving(false); return; }
    const { error: saveError } = await supabase.from("profiles").update({
      full_name: profile.full_name.trim(),
      phone: profile.phone.trim(),
      address: profile.address.trim(),
    }).eq("id", user.id);
    if (saveError) setError("No se pudieron guardar tus datos. Revisa la conexión e inténtalo de nuevo.");
    else setMessage("Tus datos quedaron guardados.");
    setSaving(false);
  }

  async function uploadAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Elige una imagen JPG, PNG o WebP."); return; }
    if (file.size > 5 * 1024 * 1024) { setError("La imagen debe pesar menos de 5 MB."); return; }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setUploading(true); setError(""); setMessage("");
    const path = `${user.id}/avatar`;
    const { error: uploadError } = await supabase.storage.from("profile-avatars").upload(path, file, { upsert: true, contentType: file.type });
    if (uploadError) {
      setError("No se pudo subir la foto. Inténtalo de nuevo.");
      setUploading(false);
      return;
    }
    const { error: profileError } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", user.id);
    const { data: signedImage } = await supabase.storage.from("profile-avatars").createSignedUrl(path, 3600);
    setProfile((current) => ({ ...current, avatar_path: path }));
    if (signedImage) setAvatarUrl(signedImage.signedUrl);
    if (profileError) setError("La imagen se subió, pero no se pudo guardar en el perfil.");
    else setMessage("Foto de perfil actualizada.");
    setUploading(false);
  }

  if (loading) return <p className={styles.profileLoading}>Cargando tu perfil…</p>;

  const initials = profile.full_name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "EL";
  return <section className={styles.profile} aria-labelledby="profile-title">
    <div className={styles.profileHeading}>
      <label className={styles.avatarPicker}>
        {avatarUrl ? <Image src={avatarUrl} alt={`Foto de ${profile.full_name || "perfil"}`} width={82} height={82} unoptimized /> : <span aria-hidden="true">{initials}</span>}
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadAvatar} aria-label="Elegir foto de perfil" />
        <small>{uploading ? "Subiendo…" : "Cambiar foto"}</small>
      </label>
      <div><p className={styles.eyebrow}>MI CUENTA</p><h2 id="profile-title">Hola, {profile.full_name.split(/\s+/)[0] || "qué bueno verte"}.</h2><p>{user.email}</p></div>
    </div>

    <form className={`${styles.form} ${styles.profileForm}`} onSubmit={saveProfile}>
      <h3>Datos personales</h3>
      <label>Nombre completo<input value={profile.full_name} onChange={(event) => setProfile({ ...profile, full_name: event.target.value })} autoComplete="name" required minLength={2} maxLength={120} /></label>
      <label>Teléfono<input type="tel" value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} autoComplete="tel" maxLength={30} placeholder="Tu número de contacto" /></label>
      <label>Dirección de entrega<textarea value={profile.address} onChange={(event) => setProfile({ ...profile, address: event.target.value })} autoComplete="street-address" maxLength={300} rows={3} placeholder="Dirección, barrio, ciudad y una referencia" /></label>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {message && <p className={styles.success} role="status">{message}</p>}
      <button className={styles.primary} type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar mis datos"}</button>
    </form>
    <div className={styles.profileActions}>
      {isAdmin && <Link className={styles.secondary} href="/admin">Panel de administración</Link>}
      <button className={styles.textButton} type="button" onClick={onSignOut}>Cerrar sesión</button>
    </div>
  </section>;
}
