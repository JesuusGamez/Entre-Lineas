import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { FoundationAdmin } from "./FoundationAdmin";
import type { FoundationSettings, FoundationPost, FoundationDonation, FoundationExpense } from "@/features/foundation/data";
import styles from "@/features/foundation/foundation.module.css";

export const metadata: Metadata = { title: "Administrar fundación · Entre Líneas" };
export const instant = false;
export default async function AdminFoundationPage() {
  const db = await createSupabaseServerClient();
  if (!db) redirect("/auth");
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/auth");
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") redirect("/");
  const [settings, posts, donations, expenses] = await Promise.all([
    db.from("foundation_settings").select("enabled,donation_instructions").eq("id", 1).single(),
    db.from("foundation_posts").select("*").order("created_at", { ascending: false }),
    db.from("foundation_donations").select("*").order("created_at", { ascending: false }),
    db.from("foundation_expenses").select("*").order("created_at", { ascending: false }),
  ]);
  return <main className={styles.shell}><Link className={styles.back} href="/admin">← Volver al panel</Link><h1>Administrar Fundación Entre Líneas</h1>
    <FoundationAdmin settings={settings.data as FoundationSettings} posts={(posts.data ?? []) as FoundationPost[]} donations={(donations.data ?? []) as FoundationDonation[]} expenses={(expenses.data ?? []) as FoundationExpense[]}/>
  </main>;
}
