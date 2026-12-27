import { createSupabaseServerClient } from "@/lib/supabase/server";

export type FoundationMedia = { url: string; type: "image" | "video" };
export type FoundationPost = { media_items: FoundationMedia[]; id: string; title: string; body: string; media_url: string | null; media_type: "image" | "video" | null; published: boolean; created_at: string };
export type FoundationExpense = { id: string; title: string; description: string; amount: number; evidence_url: string | null; evidence_type: "image" | "video" | null; created_at: string };
export type FoundationDonation = { id: string; donor_name: string; email: string; amount: number; reference: string; public_name: boolean; status: string; created_at: string };
export type FoundationSettings = { enabled: boolean; donation_instructions: string };
export type PublicSummary = { raised: number; spent: number; donations: { donor_name: string; amount: number; confirmed_at: string }[] };

export async function getFoundationEnabled() {
  const db = await createSupabaseServerClient();
  if (!db) return false;
  const { data } = await db.from("foundation_settings").select("enabled").eq("id", 1).maybeSingle();
  return Boolean(data?.enabled);
}

export async function getFoundationPublic() {
  const db = await createSupabaseServerClient();
  if (!db) return null;
  const { data: settings } = await db.from("foundation_settings").select("enabled,donation_instructions").eq("id", 1).maybeSingle();
  if (!settings?.enabled) return null;
  const [posts, expenses, summary] = await Promise.all([
    db.from("foundation_posts").select("*").eq("published", true).order("created_at", { ascending: false }),
    db.from("foundation_expenses").select("*").order("created_at", { ascending: false }),
    db.rpc("foundation_public_summary"),
  ]);
  return { settings: settings as FoundationSettings, posts: (posts.data ?? []) as FoundationPost[], expenses: (expenses.data ?? []) as FoundationExpense[], summary: (summary.data ?? { raised: 0, spent: 0, donations: [] }) as PublicSummary };
}
