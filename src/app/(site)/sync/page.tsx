import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { Skeleton } from "@/components/community/ui";
import { SyncView } from "./SyncView";

export const metadata: Metadata = { title: "Sync" };

/** Sync: the members’ page, all on one screen: the live feed, who is on now and friends. Messages and the Lodges (the members' rooms) are on Chat, notifications under the bell, the history sync in Settings. */
export default function SyncPage({ searchParams }: PageProps<"/sync">) {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <SyncContent searchParams={searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function SyncContent({ searchParams }: { searchParams: PageProps<"/sync">["searchParams"] }) {
  // old links, sent on before anything draws (a move the browser makes while a full load is still starting can be lost):
  // the chat tab and a conversation are the Chat page, the forum tab is the Lodges (on Chat), the other tabs are panels here
  const sp = await searchParams;
  const tab = one(sp.tab);
  const withId = one(sp.with);
  const topic = one(sp.topic);
  if (tab === "chat" || withId) redirect((withId ? `/chat?with=${encodeURIComponent(withId)}` : "/chat") as never);
  if (tab === "forum") redirect(`/sync?lodge=${encodeURIComponent(topic || "all")}` as never);
  // the history sync is a setting now
  if (tab === "history") redirect("/settings#data" as never);
  if (tab) {
    const rest = new URLSearchParams();
    const by = one(sp.by);
    if (by) rest.set("by", by);
    // the friends list is a tab in People you may know: ?friends= opens it (find: with the member search ready)
    if (tab === "friends" || tab === "members") rest.set("friends", tab === "members" ? "find" : "1");
    redirect(`/sync${rest.size ? `?${rest}` : ""}` as never);
  }

  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  return (
    <div className="flex flex-col gap-4">
      <SyncView userId={data?.claims.sub ?? null} />
    </div>
  );
}
