import type { Metadata } from "next";
import { Suspense } from "react";
import { DexTabs } from "@/components/dex/DexTabs";
import { Skeleton } from "@/components/community/ui";
import { SavedGuest } from "@/components/nav/SavedGuest";
import { SavedPlace } from "@/components/nav/SavedPlace";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "My numbers",
  description: "Your own number book: the numbers that find you, and the ones you have caught, with what each one means to you and the phrases from your saved history that land on it. Private to you.",
};

/**
 * "My numbers", a tab of Saved (nav/saved-tabs.ts), at the address the
 * private number book always had. For members: a guest gets its name, one
 * line on what it does and the way in, from the server; the book itself is
 * kept in the member's own browser and account, and drawn from there.
 */
export default function DiaryPage() {
  return (
    <SavedPlace page="/diary">
      <Suspense fallback={null}>
        <Guest />
      </Suspense>
      <Suspense fallback={<Skeleton rows={4} />}>
        <DexTabs />
      </Suspense>
    </SavedPlace>
  );
}

async function Guest() {
  const { data } = await (await supabaseServer()).auth.getClaims();
  return <SavedGuest tab="numbers" member={Boolean(data?.claims.sub)} />;
}
