"use client";

import Link from "next/link";
import { Suspense } from "react";
import { Notice, PageHead, Skeleton } from "@/components/community/ui";
import { SyncPage } from "@/components/sync/SyncPage";

/**
 * Sync: the members' page, all on show. A visitor sees what it is and where
 * to sign in; a member gets the page itself (components/sync/SyncPage).
 */
export function SyncView({ userId }: { userId: string | null }) {
  if (!userId) {
    return (
      <div className="flex flex-col gap-4 max-w-[760px]">
        <PageHead kicker="Members" title="Sync" />
        <Notice>
          Sync is the members&apos; page: the live feed of updates, who is on now, your friends and the Lodges, the members&apos; rooms. Messages are on Chat, with your notifications beside them. <Link href="/login?next=/sync">Log in</Link> or <Link href="/signup">join free</Link>.
        </Notice>
      </div>
    );
  }
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <SyncPage userId={userId} />
    </Suspense>
  );
}
