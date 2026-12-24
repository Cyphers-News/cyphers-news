"use client";

import { MemberHead } from "@/components/nav/MemberHead";
import design from "@/components/nav/member.module.css";
import Link from "next/link";
import { useBadges } from "@/components/community/badges-store";
import { Notice, PageHead } from "@/components/community/ui";
import { NotificationsPanel } from "@/components/chat/NotificationsPanel";

/**
 * Notifications: a visitor sees what it is and where to sign in; a member
 * gets the whole list (reactions to your phrases and approvals, lodge posts
 * and mentions, friend requests to answer, Thanks earned), the length of the page.
 */
export function NotificationsView({ userId }: { userId: string | null }) {
  const b = useBadges();
  if (!userId) {
    return (
      <div className="flex flex-col gap-4 max-w-[760px]">
        <PageHead kicker="Chat" title="Notifications" />
        <Notice>
          Notifications are everything that happens to you here: reactions to your phrases, posts in the lodges you follow, friend requests, and the Thanks you earn. <Link href="/login?next=/notifications">Log in</Link> or <Link href="/signup">join free</Link>.
        </Notice>
      </div>
    );
  }
  const news = b.phrase + b.forum + b.requests + b.social;
  return (
    <div className={design.workspace} style={{maxWidth:1050}}>
      <MemberHead page="notifications">
        <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1 num text-tiny text-ink-3">
          <span className={news ? "text-primary" : ""}>{news ? `${news} new` : "nothing new"}</span>
          <Link href="/chat" className={design.jump}>
            {b.chat ? `${b.chat} unread in Chat` : "Chat"} ›
          </Link>
        </p>
      </MemberHead>
      <NotificationsPanel full />
    </div>
  );
}
