import type { SupabaseClient } from "@supabase/supabase-js";

export type Profile = {
  id: string;
  email: string | null;
  username: string | null;
  discord_username: string | null;
  discord_avatar: string | null;
};

/** The member's row in public.profiles (kept in step with auth.users by a trigger). */
export async function loadProfile(supabase: SupabaseClient, userId: string): Promise<Profile | null> {
  const { data } = await supabase
    .from("profiles")
    .select("id, email, username, discord_username, discord_avatar")
    .eq("id", userId)
    .maybeSingle();
  return (data as Profile | null) ?? null;
}

/** There are no tiers: every member is a member. Shown on the account card. */
export function membershipLabel(): string {
  return "Member";
}
