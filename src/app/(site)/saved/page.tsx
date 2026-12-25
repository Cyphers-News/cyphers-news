import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Skeleton } from "@/components/community/ui";
import { SavedList } from "@/components/legion/SavedList";
import { logInTo, savedTabOf } from "@/components/nav/saved-tabs";
import { SavedPlace } from "@/components/nav/SavedPlace";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Saved" };

/**
 * Saved's three tabs of phrases: History, Published and Bookmarks
 * (nav/saved-tabs.ts). For members: the server sends anyone else to the
 * log-in page, and from there back to the tab they asked for. The list itself
 * is drawn from the browser's own session, so going from tab to tab waits for
 * nothing.
 */
export default function SavedPage({ searchParams }: PageProps<"/saved">) {
  return (
    <SavedPlace page="/saved">
      <Suspense fallback={null}>
        <MembersOnly searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<Skeleton rows={5} />}>
        <SavedList />
      </Suspense>
    </SavedPlace>
  );
}

async function MembersOnly({ searchParams }: Pick<PageProps<"/saved">, "searchParams">): Promise<null> {
  const { data } = await (await supabaseServer()).auth.getClaims();
  if (!data?.claims.sub) {
    const { view } = await searchParams;
    // only the name of a tab goes along, never what the address said
    redirect(logInTo(savedTabOf("/saved", typeof view === "string" ? view : null)) as never);
  }
  return null;
}
