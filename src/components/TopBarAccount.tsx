import { StoryRing } from "./social/StoryRing";
import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { loadProfile } from "@/lib/profile";
import { Avatar } from "@/components/ui";
import { AccountMenu } from "@/components/AccountMenu";

const slot = "inline-flex items-center gap-2 h-12 px-3 text-tiny desk:text-small whitespace-nowrap";

/** The right end of the top menu: Log in, or the member's avatar and name, which open the profile, with Settings and Log out behind the small arrow beside them. */
export async function TopBarAccount() {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;

  if (!userId) {
    return (
      <Link href="/login" className={`${slot} text-ink-2 hover:text-ink-1`}>
        Log in
      </Link>
    );
  }

  const profile = await loadProfile(supabase, userId);
  const name = profile?.username ?? profile?.email ?? "Profile";

  return (
    <AccountMenu>
      <Link href="/profile" title="Your profile" className={`${slot} pr-1 text-ink-1 hover:text-primary max-w-[14em]`}>
        <StoryRing><Avatar src={profile?.discord_avatar} name={name} size={22} /></StoryRing>
        <span className="hidden desk:inline truncate font-semibold">{name}</span>
      </Link>
    </AccountMenu>
  );
}
