"use client";

import { MemberHead } from "@/components/nav/MemberHead";
import design from "@/components/nav/member.module.css";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PeopleFound } from "../sync/SyncFind";
import { SearchPill } from "../community/SearchPill";
import { useCallback, useEffect, useState } from "react";
import { useBadges } from "@/components/community/badges-store";
import { Conversation, ThreadList, useOther, useThreads } from "@/components/community/ChatSection";
import { GroupConversation, GroupList, NewGroup, useGroups } from "@/components/community/GroupSection";
import { miniBtn } from "@/components/form-styles";
import { Panel } from "@/components/community/Panel";
import { Notice, Skeleton } from "@/components/community/ui";
import { FriendsRail } from "./FriendsRail";
export function ChatPage({ userId }: { userId: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const b = useBadges();
  const withId = params.get("with");
  const groupId = params.get("group");

  const [person, setPerson] = useState("");
  const [lookup, setLookup] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setLookup(person.trim()), 250);
    return () => clearTimeout(timer);
  }, [person]);
  const th = useThreads();
  const [query,setQuery]=useState("");
  const q=query.trim().toLowerCase();
  const matches=th.threads?.filter(t=>!q || t.display_name.toLowerCase().includes(q) || t.last_body?.toLowerCase().includes(q)) ?? null;
  const other = useOther(withId, th.threads);
  const gs = useGroups();
  const [making, setMaking] = useState(false);
  const group = groupId ? (gs.groups?.find((g) => g.id === groupId) ?? null) : null;

  const open = useCallback(
    (id: string | null) => {
      setMaking(false);
      router.replace((id ? `${pathname}?with=${encodeURIComponent(id)}` : pathname) as never, { scroll: false });
    },
    [pathname, router],
  );
  const openGroup = useCallback(
    (id: string | null) => {
      setMaking(false);
      router.replace((id ? `${pathname}?group=${encodeURIComponent(id)}` : pathname) as never, { scroll: false });
    },
    [pathname, router],
  );

  const unread = (th.threads?.reduce((n, t) => n + t.unread, 0) ?? b.chat) + (gs.groups?.reduce((n, g) => n + g.unread, 0) ?? 0);
  // on a phone the open conversation is the page
  const busyRight = !!withId || !!groupId || making;
  const away = busyRight ? "max-desk:hidden" : "";

  return (
    <div className={design.workspace}>
      <MemberHead page="chat">
        <SearchPill label="Find a member" placeholder="Find a member by name or @username" value={person} onChange={setPerson} className="w-full max-w-[480px]" />
      </MemberHead>
      {lookup && <PeopleFound q={lookup === person.trim() ? lookup : ""} onMessage={id => { setPerson(""); setLookup(""); open(id); }} />}
      <div className={away}>
        <FriendsRail
          openId={withId}
          onPick={open}
          status={
        <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1 num text-tiny text-ink-3">
          <span className="inline-flex items-center gap-[0.55em] text-ink-2">
            <span aria-hidden="true" className="inline-block w-[8px] h-[8px] rounded-full bg-primary shadow-glow animate-pulse" />
            live
          </span>
          <span className={unread ? "text-primary" : ""}>{unread ? `${unread} unread` : "no unread messages"}</span>
        </p>
          }
        />
      </div>

      <div className="grid gap-5 desk:grid-cols-[320px_minmax(0,1fr)] min-[1240px]:grid-cols-[360px_minmax(0,1fr)] items-start">
        <div className={`min-w-0 ${away}`}>
          <Panel
            id="messages"
            label="Messages"
            count={unread > 0 ? unread : undefined}
            action={
              <label className="inline-flex items-center gap-[0.4em] text-tiny text-ink-3 cursor-pointer">
                <input type="checkbox" checked={th.archived} onChange={(e) => th.setArchived(e.target.checked)} className="accent-primary" />
                archived
              </label>
            }
          >
            {th.error && <Notice tone="bad">{th.error}</Notice>}
            <input type="search" className={design.find} placeholder="Find a chat…" aria-label="Search names and latest messages" value={query} onChange={e=>setQuery(e.target.value)} />
            {q && matches?.length===0 ? <p role="status">No matching chats.</p> : <ThreadList userId={userId} threads={matches} withId={withId} onOpen={open} />}
          </Panel>
          {gs.available && (
            <div className="mt-5">
              <Panel
                id="groups"
                label="Groups"
                count={gs.groups?.some((g) => g.unread) ? gs.groups.reduce((n, g) => n + g.unread, 0) : undefined}
                action={
                  <button type="button" onClick={() => (router.replace(pathname as never, { scroll: false }), setMaking(true))} className={miniBtn}>
                    + New group
                  </button>
                }
              >
                {gs.error && <Notice tone="bad">{gs.error}</Notice>}
                <GroupList userId={userId} list={gs.groups} openId={groupId} onOpen={openGroup} />
              </Panel>
            </div>
          )}
        </div>

        <section aria-label="Conversation" className={`surface-card overflow-hidden flex flex-col min-w-0 ${busyRight ? "" : "max-desk:hidden"}`}>
          {making ? (
            <NewGroup onMade={(id) => (void gs.reload(), openGroup(id))} onCancel={() => setMaking(false)} />
          ) : groupId ? (
            group ? (
              <GroupConversation key={group.id} userId={userId} group={group} onBack={() => openGroup(null)} onChanged={gs.reload} />
            ) : gs.groups !== null ? (
              <div className="p-4">
                <Notice>That group is not in your list any more.</Notice>
              </div>
            ) : (
              <Skeleton rows={3} />
            )
          ) : withId ? (
            other ? (
              <Conversation key={other.id} userId={userId} other={other} onBack={() => open(null)} onChanged={th.reload} />
            ) : (
              <Skeleton rows={3} />
            )
          ) : (
            <Idle />
          )}
        </section>

      </div>
    </div>
  );
}

/** The middle of the page before a conversation is picked. */
function Idle() {
  return (
    <div className={`${design.idle} min-h-[390px] flex flex-col items-center justify-center gap-3 px-6 py-10 text-center`}>
      <span aria-hidden="true" className="grid place-items-center w-[72px] h-[72px] rounded-full bg-lime-soft border border-line-lime text-primary shadow-glow">
        <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3.5 20.5l1.6-4.7A8.4 8.4 0 1 1 21 11.5z" />
        </svg>
      </span>
      <p className="m-0 display text-title text-ink-1">Start a conversation</p>
      <p className="m-0 text-small text-ink-3 max-w-[26em]">Select a chat or choose a friend above.</p>
      <Link className={design.jump} href="/sync?friends=find">Find people ↗</Link>
    </div>
  );
}
