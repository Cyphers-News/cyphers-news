import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/community/ui";

/**
 * Lodges, the members' rooms, live on Chat now: a strip in its heading, and
 * the list or an open room in its conversation panel
 * (components/chat/ChatPage.tsx). This address stays for old links and the
 * calculator's menu and sends them on, a room to that room. The address is
 * read inside Suspense, as runtime data must be for the page to prerender.
 */
export default function LodgesPage({ searchParams }: PageProps<"/lodges">) {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <SendOn searchParams={searchParams} />
    </Suspense>
  );
}

async function SendOn({ searchParams }: { searchParams: PageProps<"/lodges">["searchParams"] }): Promise<null> {
  const sp = await searchParams;
  const lodge = Array.isArray(sp.lodge) ? sp.lodge[0] : sp.lodge;
  redirect(`/sync?lodge=${encodeURIComponent(lodge || "all")}` as never);
}
