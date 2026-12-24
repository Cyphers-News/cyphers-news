import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { membershipLabel } from "@/lib/profile";
import type { ProfileSettings } from "@/lib/community/types";
import { ProfileEditor } from "./ProfileEditor";

export const metadata: Metadata = { title: "Your profile" };

/** The member's own profile, privacy, published phrases and account, with the leaders and the contributors. */
export default function ProfilePage() {
  return (
    <Suspense fallback={<p className="text-ink-3">Loading your profile…</p>}>
      <ProfileContent />
    </Suspense>
  );
}

const COLUMNS = "id, username, avatar_url, discord_avatar, friend_policy, show_online, show_last_active, show_mutuals, show_friend_count, public_profile, roles, fav_ciphers, forum_notifications";

async function ProfileContent() {
  const supabase = await supabaseServer();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) redirect("/login?next=/profile");

  const { data } = await supabase.from("profiles").select(COLUMNS).eq("id", user.id).maybeSingle();
  const account = {
    email: user.email ?? null,
    providers: (user.identities ?? []).map((i) => i.provider),
    since: new Date(user.created_at).toLocaleDateString("en-GB", { dateStyle: "long" }),
    tier: membershipLabel(),
  };
  return <ProfileEditor userId={user.id} account={account} initial={(data as ProfileSettings | null) ?? null} />;
}
