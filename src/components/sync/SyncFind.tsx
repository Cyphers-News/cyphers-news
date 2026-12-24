"use client";

import Link from "next/link";
import { FriendButton } from "../community/FriendButton";
import { miniBtn } from "../form-styles";
import { useEffect, useState } from "react";
import { friends, members } from "@/lib/community/api";
import { posts } from "@/lib/community/posts";
import { trendingTags } from "@/lib/community/hashtags";
import type { MemberCard } from "@/lib/community/types";
import { Avatar } from "@/components/ui";
import s from "@/components/community/chart.module.css";

/**
 * Trending on Sync: the hashtags in the last week's posts, each counted by
 * the different people who used it. Nothing shows until three tags have been
 * used by two people or more each (lib/community/hashtags.ts), so the row
 * never sits there empty. It reads the newest 200 posts with a # in them,
 * which is plenty at this size; a busier Sync would want a database function
 * and an index for it instead.
 */
export function TrendingTags({ active, onPick }: { active: string | null; onPick: (tag: string | null) => void }) {
  const [tags, setTags] = useState<{ tag: string; people: number }[]>([]);
  useEffect(() => {
    let alive = true;
    posts
      .recentText()
      .then((rows) => alive && setTags(trendingTags(rows)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (tags.length === 0) return null;
  return (
    <nav aria-label="Trending tags" className="flex flex-wrap items-center gap-2 min-w-0">
      <span className="microcap text-ink-4">Trending</span>
      {tags.map((t) => (
        <button key={t.tag} type="button" aria-pressed={active === t.tag} onClick={() => onPick(active === t.tag ? null : t.tag)} title={`${t.people} people this week`} className={`${s.hashtagChip} ${active === t.tag ? s.hashtagChipOn : ""}`}>
          #{t.tag}
        </button>
      ))}
    </nav>
  );
}

/** Shared member results. Only public profiles returned by member_search. */
export function PeopleFound({ q, onMessage }: { q: string; onMessage?: (id: string) => void }) {
  // Private profiles stay out of the public directory. A member can still
  // find friends already visible to them and open their existing chat.
  const [contacts, setContacts] = useState<MemberCard[] | null>(null);
  useEffect(() => {
    let alive = true;
    friends.list("name").then(rows => {
      if (alive) setContacts((rows ?? []).map(row => ({...row, state: "friends"})));
    }).catch(() => { if (alive) setContacts([]); });
    return () => { alive = false; };
  }, []);
  const term = q.trim().replace(/^@/, "").slice(0, 80);
  const [found, setFound] = useState<{ term: string; rows: MemberCard[]; failed?: boolean } | null>(null);
  useEffect(() => {
    if (!term) return;
    let alive = true;
    members.search(term, 20)
      .then(rows => alive && setFound({ term, rows: rows ?? [] }))
      .catch(() => alive && setFound({ term, rows: [], failed: true }));
    return () => { alive = false; };
  }, [term]);
  if (!term) return null;
  if (found?.term !== term) return <p role="status">Looking for people…</p>;
  const lower = term.toLowerCase();
  const matchingFriends = (contacts ?? []).filter(m =>
    [m.display_name, m.username].some(name => name?.toLowerCase().includes(lower)) &&
    !found.rows.some(row => row.id === m.id));
  const rows = [...matchingFriends, ...found.rows];
  if (!rows.length && contacts === null) return <p role="status">Looking for friends…</p>;
  if (!rows.length && found.failed) return <p role="alert">Member search is unavailable. Try again shortly.</p>;
  if (!rows.length) return <p role="status">No matching members.</p>;
  return (
    <section aria-label="Matching members" className="rounded-2xl border border-line bg-[#0a0e10] p-4">
      <div className="microcap text-primary mb-2">People · {rows.length}</div>
      <ul className="m-0 p-0 list-none overflow-y-auto overscroll-contain max-h-[40dvh] grid gap-x-5 desk:grid-cols-2">
        {rows.map(m => (
          <li key={m.id} className="min-w-0 flex flex-wrap items-center justify-between gap-2 py-2 border-t border-line-soft">
            <Link href={`/members/${m.id}` as never} prefetch={false} className="min-w-0 flex items-center gap-3 text-ink-1 hover:text-primary">
              <Avatar src={m.avatar} name={m.display_name} size={38} />
              <span className="min-w-0"><strong className="block truncate">{m.display_name}</strong>
                {m.username && <span className="block truncate text-tiny text-ink-3">@{m.username}</span>}
              </span>
            </Link>
            {m.state === "friends" ? (
              onMessage ? <button type="button" className={miniBtn} onClick={() => onMessage(m.id)}>Message</button>
              : <Link className={miniBtn} href={{pathname:"/chat",query:{with:m.id}}}>Message</Link>
            ) : m.state !== "self" && (
              <FriendButton id={m.id} state={m.state} onChange={state => setFound(current => current && ({
                ...current, rows: current.rows.map(row => row.id === m.id ? {...row, state} : row)
              }))} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
