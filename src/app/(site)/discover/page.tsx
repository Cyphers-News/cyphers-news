import type { Metadata } from "next";
import { Suspense } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { Skeleton } from "@/components/community/ui";
import { DiscoverView } from "@/components/social/DiscoverView";

export const metadata: Metadata = { title: "Discover" };

/** Discover (Social pack): projects members made, credited to their makers. Anyone can look; sharing one is for members. */
export default function DiscoverPage() {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <DiscoverContent />
    </Suspense>
  );
}

async function DiscoverContent() {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  return <DiscoverView userId={data?.claims.sub ?? null} />;
}
