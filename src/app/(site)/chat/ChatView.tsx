"use client";

import Link from "next/link";
import { Suspense } from "react";
import { Notice, PageHead, Skeleton } from "@/components/community/ui";
import { ChatPage } from "@/components/chat/ChatPage";

/**
 * Chat: a visitor sees what it is and where to sign in; a member gets the
 * page itself (components/chat/ChatPage).
 */
export function ChatView({ userId }: { userId: string | null }) {
  if (!userId) {
    return (
      <div className="flex flex-col gap-4 max-w-[760px]">
        <PageHead kicker="Members" title="Chat" />
        <Notice>
          Send private messages and start group chats. Find Lodges in Sync. <Link href="/login?next=/chat">Log in</Link> or <Link href="/signup">join free</Link>.
        </Notice>
      </div>
    );
  }
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <ChatPage userId={userId} />
    </Suspense>
  );
}
