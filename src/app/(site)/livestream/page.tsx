import type { Metadata } from "next";
import { Suspense } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { Skeleton } from "@/components/community/ui";
import { MembersOnly } from "@/components/MembersOnly";
import { LivestreamView } from "@/components/social/LivestreamView";

export const metadata: Metadata = { title: "Livestream" };

/** Livestream (Social pack): go live on the Cyphers YouTube channel. For members; a guest gets what it is and the way in. */
export default function LivestreamPage() {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <LivestreamContent />
    </Suspense>
  );
}

async function LivestreamContent() {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims.sub;
  return (
    <MembersOnly
      kicker="Legion"
      title="Livestream"
      path="/livestream"
      blurb="Livestream is where members go live on the Cyphers YouTube channel: book a slot, invite guests and plan the show together."
    >
      {id ? <LivestreamView userId={id} /> : null}
    </MembersOnly>
  );
}
