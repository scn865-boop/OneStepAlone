import { getSupabaseAdmin } from "@/lib/supabase/supabaseAdmin"; // or use createServerComponentClient if scoped to user

export async function getAvatarUrl(userId: string): Promise<string | null> {
  const supabase = await getSupabaseAdmin();

  const { data, error } = await supabase
    .from("user_profiles") // ✅ your table name
    .select("avatar_url")
    .eq("id", userId)
    .single();

  if (error) {
    console.error("Error fetching avatar URL:", error);
    return null;
  }

  return data?.avatar_url ?? null;
}