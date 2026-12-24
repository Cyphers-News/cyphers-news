"use client";

import { inbox, readPreview } from "@/lib/social/preview-notices";
import { rememberFriends } from "../community/friend-history";
import { useSession } from "../session-store";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { friends, notifications } from "@/lib/community/api";
import { socialNotices, type SocialNotice } from "@/lib/social/api";
import { earned } from "@/lib/social/points-line";
import { REACTION_BY_KEY, type ForumNotification, type PhraseNotification, type RequestRow } from "@/lib/community/types";
import { badges, requestsSeenAt, seeRequests } from "@/components/community/badges-store";
import { FriendButton } from "@/components/community/FriendButton";
import { Panel } from "@/components/community/Panel";
import { Empty, MemberLink, Notice, Skeleton, When } from "@/components/community/ui";
import { usePoll } from "@/components/community/use-poll";
import { Avatar } from "@/components/ui";
import c from "@/components/community/chart.module.css";

type Kind = "phrase" | "lodge" | "friend" | "social";
type Filter = "all" | "unread" | Kind;
type Item =
  | { kind: "phrase"; id: string; at: string; read: boolean; n: PhraseNotification }
  | { kind: "lodge"; id: string; at: string; read: boolean; n: ForumNotification }
  | {
      kind: "friend";
      id: string;
      at: string;
      read: boolean;
      r: Pick<RequestRow, "id" | "display_name" | "avatar">;
      pending: boolean;
      event: "received" | "sent" | "accepted";
    }
  | { kind: "social"; id: string; at: string; read: boolean; n: SocialNotice };

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "phrase", label: "Phrases" },
  { key: "lodge", label: "Lodges" },
  { key: "friend", label: "Friends" },
  { key: "social", label: "Social" },
];

/**
 * Everything that happened to you, in one list, newest first (the
 * Notifications page, the bell in the top bar; `full` lets the list run the
 * length of the page instead of scrolling in a box): reactions to
 * your phrases and approvals (Legion), posts and mentions in the lodges you
 * follow, friend requests waiting on you, which are answered here, and
 * Social news (what happens to your posts and stories, Thanks you earn, a
 * Discover project approved or not, a credit to confirm).
 * Pressing one marks it read and opens what it is about. The pills narrow
 * the list; Mark all read clears the lot (a friend request stays until it is
 * answered).
 */
export function NotificationsPanel({ full = false }: { full?: boolean }) {
  const router = useRouter();
  const [openReceipt, setOpenReceipt] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState<string | null>(null);

  const { userId } = useSession();
  const load = useCallback(async () => {
    const [p, f, r, so, out, connections] = await Promise.allSettled([
      notifications.phrase.list(40),
      notifications.forum.list(40),
      friends.requests("incoming"),
      socialNotices.list(40),
      friends.requests("outgoing"),
      friends.list(),
    ]);
    const next: Item[] = [];
    if (p.status === "fulfilled")
      for (const n of p.value ?? []) next.push({ kind: "phrase", id: `p${n.id}`, at: n.created_at, read: n.read, n });
    if (f.status === "fulfilled")
      for (const n of f.value ?? []) next.push({ kind: "lodge", id: `l${n.id}`, at: n.created_at, read: n.read, n });
    const incoming = r.status === "fulfilled" ? (r.value ?? []) : [];
    const history = rememberFriends(
      userId,
      incoming,
      out.status === "fulfilled" ? (out.value ?? []) : [],
      connections.status === "fulfilled" ? (connections.value ?? []) : [],
    );
    const notices = [...inbox(userId), ...(so.status === "fulfilled" ? so.value : [])];
    for (const entry of history) {
      const pending = entry.event === "received" && incoming.some((x) => x.id === entry.r.id && x.asked_at === entry.at);
      if (
        !pending &&
        notices.some(
          (n) =>
            n.kind === "friend_" + entry.event &&
            n.actor_id === entry.r.id &&
            Math.abs(Date.parse(n.created_at) - Date.parse(entry.at)) < 60000,
        )
      )
        continue;
      next.push({ kind: "friend", ...entry, pending, read: !pending || Date.parse(entry.at) <= requestsSeenAt(userId ?? "") });
    }
    for (const n of notices)
      if (!(
        n.kind === "friend_received" &&
        incoming.some((x) => x.id === n.actor_id && Math.abs(Date.parse(x.asked_at) - Date.parse(n.created_at)) < 60000)
      ))
        next.push({ kind: "social", id: `s${n.id}`, at: n.created_at, read: Boolean(n.read_at), n });
    next.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    setItems(next);
    const failed = [p, f, r, so, out, connections].find((x) => x.status === "rejected") as PromiseRejectedResult | undefined;
    setError(failed ? (failed.reason as Error).message : null);
  }, [userId]);
  usePoll(load, 60_000);

  const markRead = (it: Item) => {
    if (it.read || it.kind === "friend") return;
    setItems((xs) => xs?.map((x) => (x.id === it.id ? { ...x, read: true } : x)) ?? null);
    if (it.kind === "social" && it.n.id.startsWith("local-")) {
      readPreview(userId, it.n.id);
      return;
    }
    const done =
      it.kind === "phrase"
        ? notifications.phrase.markRead(it.n.id)
        : it.kind === "social"
          ? socialNotices.markRead([it.n.id])
          : notifications.forum.markRead(it.n.id);
    void done.catch(() => undefined).then(badges.refresh);
  };
  // Acknowledge one loaded inbox per visit. Later arrivals stay unread,
  // and viewing a request never accepts or declines it.
  const acknowledged = useRef<string | null>(null);
  const markAll = useCallback(async () => {
    if (!userId || !items) return;
    seeRequests(userId, items.flatMap(it => it.kind === "friend" && it.pending ? [it.at] : []));
    readPreview(userId);
    const results = await Promise.allSettled([
      notifications.phrase.markAll(), notifications.forum.markAll(), socialNotices.markRead(null)
    ]);
    badges.refresh();
    if (results.some(r => r.status === "rejected")) {
      setError("Some notifications couldn’t be marked read. Try again.");
      return;
    }
    setItems(xs => xs === items ? xs.map(x => ({ ...x, read: true })) : xs);
  }, [items, userId]);
  useEffect(() => {
    if (!full || !userId || !items || error) return;
    const acknowledge = () => {
      if (document.hidden || acknowledged.current === userId) return;
      acknowledged.current = userId;
      void markAll();
    };
    acknowledge();
    document.addEventListener("visibilitychange", acknowledge);
    return () => document.removeEventListener("visibilitychange", acknowledge);
  }, [full, userId, items, error, markAll]);

  const group = (it: Item) => (it.kind === "social" && it.n.kind.startsWith("friend_") ? "friend" : it.kind);
  const unreadOf = (k: Filter) =>
    items?.filter((x) => !x.read && (k === "all" || k === "unread" || group(x) === k)).length ?? 0;
  const shown = items?.filter((x) => filter === "all" || (filter === "unread" && !x.read) || group(x) === filter) ?? null;
  const hasReadable = items?.some((x) => !x.read);

  return (
    <Panel
      id="notifications"
      label={full ? "Inbox" : "Notifications"}
      count={unreadOf("all") || undefined}
      action={
        hasReadable ? (
          <button type="button" onClick={markAll} className={`${c.tab} ${c.tabSm}`}>
            Mark all read
          </button>
        ) : undefined
      }
    >
      <span className={c.tabs} role="group" aria-label="Show">
        {FILTERS.map((x) => {
          const n = unreadOf(x.key);
          return (
            <button
              key={x.key}
              type="button"
              aria-pressed={filter === x.key}
              onClick={() => setFilter(x.key)}
              className={`${c.tab} ${c.tabSm} ${filter === x.key ? c.tabOn : ""}`}
            >
              {x.label}
              {n > 0 && x.key !== "all" ? ` · ${n}` : ""}
            </button>
          );
        })}
      </span>
      {error && <Notice tone="bad">{error}</Notice>}
      {shown === null ? (
        <Skeleton rows={4} lines={1} bare />
      ) : shown.length === 0 ? (
        <Empty>
          {filter === "unread"
            ? "You’re all caught up."
            : filter === "social"
              ? "Nothing from Social yet. Post on Sync, share a project or book a stream, and you hear about it here."
              : filter === "friend"
                ? "No friend activity yet."
                : filter === "lodge"
                  ? "Nothing from the lodges. Follow one to hear when it moves."
                  : filter === "phrase"
                    ? "Nothing yet. Publish a phrase and reactions show up here."
                    : "All quiet. Reactions, comments, friend requests and the Thanks you earn show up here."}
        </Empty>
      ) : (
        <ul className={`m-0 p-0 list-none ${full ? "" : "overflow-y-auto max-h-[60dvh]"}`}>
          {shown.map((it) => (
            <li
              key={it.kind + it.id}
              className={`relative isolate border-b border-line-soft last:border-0 px-3 py-1 ${it.read ? "" : "bg-[#ffd89f08] border-l-2 border-l-[#ffd89f99]"}`}
            >
              {it.kind === "friend" ? (
                <Line
                  read={it.read}
                  who={<MemberLink id={it.r.id} name={it.r.display_name} avatar={it.r.avatar} size={26} />}
                  at={it.at}
                >
                  <span className="text-ink-2">
                    {it.pending
                      ? "wants to be friends"
                      : it.event === "accepted"
                        ? "Friend request accepted"
                        : it.event === "sent"
                          ? "You sent a friend request"
                          : "Sent you a friend request"}
                  </span>
                  {it.pending && (
                    <span className="basis-full flex justify-end pt-1">
                      <FriendButton
                        id={it.r.id}
                        state="received"
                        withMessage={false}
                        onChange={() => {
                          void load();
                          badges.refresh();
                        }}
                      />
                    </span>
                  )}
                </Line>
              ) : (
                <>
                <button
                  type="button"
                  aria-labelledby={`notice-${it.id}`}
                  onClick={() => {
                    markRead(it);
                    if (it.kind === "lodge") router.push(`/sync?lodge=${encodeURIComponent(it.n.topic_id)}` as never);
                    if (it.kind === "social" && it.n.id.startsWith("local-") && !it.n.kind.startsWith("sync_") && it.n.kind !== "story_comment" && it.n.kind !== "points") {
                      setOpenReceipt((value) => (value === it.id ? "" : it.id));
                      return;
                    }
                    if (it.kind === "social") router.push(placeOf(it.n) as never);
                  }}
                  className="absolute inset-0 w-full bg-transparent hover:bg-white/5 border-0 p-0 cursor-pointer"
                />
                <span id={`notice-${it.id}`} onClickCapture={() => markRead(it)}>
                  {it.kind === "social" ? (
                    <Line
                      read={it.read}
                      who={
                        it.n.kind === "points" ? (
                          <Mark>⭐</Mark>
                        ) : it.n.kind === "sync_clip_refused" ? (
                          <Mark>×</Mark>
                        ) : it.n.actor_name ? (
                          <Actor n={it.n} picture />
                        ) : (
                          <Approved />
                        )
                      }
                      at={it.at}
                    >
                      <span>
                        {it.n.id.startsWith("local-") && <small className="text-primary">Local preview · </small>}
                        <SocialText n={it.n} />
                        {openReceipt === it.id && (
                          <span className="block mt-2 text-ink-2 whitespace-pre-line break-words">
                            {it.n.detail || "This is a local test. Nothing has been sent for review."}
                          </span>
                        )}
                      </span>
                    </Line>
                  ) : (
                    <Line
                      read={it.read}
                      who={
                        it.kind === "phrase" && it.n.reaction === "approved" ? (
                          <Approved />
                        ) : (
                          <Actor n={it.n} picture />
                        )
                      }
                      at={it.at}
                    >
                      {it.kind === "phrase" ? <PhraseText n={it.n} /> : <LodgeText n={it.n} />}
                    </Line>
                  )}
                </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** One notification: the unread dot, who, what, and when. */
function Line({ read, who, at, children }: { read: boolean; who: ReactNode; at: string; children: ReactNode }) {
  return (
    <span
      className={`flex flex-wrap items-center gap-x-[0.6em] gap-y-1 py-[0.6em] text-small ${read ? "text-ink-3" : "text-ink-1"}`}
    >
      <span
        aria-hidden="true"
        className={`w-[6px] h-[6px] rounded-full shrink-0 ${read ? "bg-transparent" : "bg-primary shadow-glow"}`}
      />
      <span className="shrink-0">{who}</span>
      <span className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-[0.4em]">{children}</span>
      <When iso={at} className="shrink-0" />
    </span>
  );
}

/** Where pressing a Social notice goes: the post or story it is about, or the page that has the rest. */
function placeOf(n: SocialNotice): string {
  const id = n.detail ? encodeURIComponent(n.detail) : "";
  if (n.kind === "points") return "/log?tab=leaderboard";
  if (n.kind === "story_comment") return id ? `/sync?story=${id}` : "/sync";
  if (n.kind.startsWith("sync_")) return id ? `/sync?post=${id}` : "/sync";
  if (n.kind.startsWith("friend_")) return "/sync?friends=1";
  if (n.kind.startsWith("stream") || n.kind.startsWith("invite")) return "/livestream#yours";
  if (n.kind.startsWith("project") || n.kind.startsWith("credit")) return "/discover#yours";
  return "/notifications";
}

/** In place of a picture where nobody did it: a sign on plain glass. */
function Mark({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="grid place-items-center w-[26px] h-[26px] rounded-full bg-raised border border-line-soft text-ink-2 text-[13px] leading-none"
    >
      {children}
    </span>
  );
}

/** In place of a picture when the database took one of your phrases: a lime tick. */
function Approved() {
  return (
    <span
      aria-hidden="true"
      className="grid place-items-center w-[26px] h-[26px] rounded-full bg-lime-soft border border-line-lime text-primary text-[13px] leading-none"
    >
      ✓
    </span>
  );
}

// Keep the row action and profile links as siblings so keyboard navigation
// and opening a profile in another tab work independently.
function Actor({ n, picture }: { n: PhraseNotification | ForumNotification | SocialNotice; picture?: boolean }) {
  const name = n.actor_name ?? "A member";
  const content = picture ? <Avatar name={name} src={"actor_avatar" in n ? n.actor_avatar : null} size={26} /> : name;
  if (!n.actor_id) return <b className="font-semibold">{content}</b>;
  return (
    <Link href={`/members/${encodeURIComponent(n.actor_id)}` as never} prefetch={false}
      aria-label={picture ? `View ${name}’s profile` : undefined}
      className="relative z-10 inline-flex font-semibold text-ink-1 hover:text-primary hover:underline focus-visible:underline">
      {content}
    </Link>
  );
}

function PhraseText({ n }: { n: PhraseNotification }) {
  if (n.reaction === "approved") {
    return (
      <span>
        <b className="font-semibold">Your phrase</b> “{n.phrase}” went into the phrase database
      </span>
    );
  }
  const r = REACTION_BY_KEY.get(n.reaction);
  return (
    <span>
      <Actor n={n} /> reacted {r?.glyph} to “{n.phrase}”
    </span>
  );
}

function LodgeText({ n }: { n: ForumNotification }) {
  return (
    <span>
      <Actor n={n} /> {n.kind === "mention" ? "mentioned you in" : "opened"} “
      {n.topic_title ?? "a lodge"}”
    </span>
  );
}

/** The day on the site's clock, London's: the bell has one line of Thanks for each. */
const dayOf = (t?: string) => (t ? new Date(t) : new Date()).toLocaleDateString("en-GB", { timeZone: "Europe/London" });

/** Thanks earned: "+100 Thanks for your post on Sync. 250 today.", after its star, as the pop-up said it (EarnedPop.tsx). `at`: the line's own time, an older one says "that day". */
function PointsText({ detail, at }: { detail: string | null; at: string }) {
  const { got, by, today } = earned(detail);
  if (!got) return <span>You earned Thanks. See the Leaderboard</span>;
  return (
    <span>
      <b className="num font-semibold text-[#ffe6a3]">+{got.toLocaleString("en-GB")}</b> Thanks {by ? `for ${by}.` : "earned."}
      {today > got && <span className="text-ink-3"> {today.toLocaleString("en-GB")} {dayOf(at) === dayOf() ? "today" : "that day"}.</span>}
    </span>
  );
}

/** What a Social notification says: what happens on Sync, Thanks earned, Discover's checks and credits, and Livestream's bookings and guests. */
function SocialText({ n }: { n: SocialNotice }) {
  const title = <b className="text-ink-1 font-semibold">{n.project_title ?? "your project"}</b>;
  const who = <Actor n={n} />;
  const show = <b className="text-ink-1 font-semibold">{n.stream_title ?? "the stream"}</b>;
  const why = n.detail ? `: ${n.detail}` : "";
  switch (n.kind) {
    case "project_submitted":
      return <span>{title} submitted for Discover review</span>;
    case "stream_submitted":
      return <span>Pitch received for {show}</span>;
    case "friend_sent":
      return <span>You sent {who} a friend request</span>;
    case "friend_received":
      return <span>{who} sent you a friend request</span>;
    case "friend_accepted":
      return <span>You and {who} became friends</span>;
    case "sync_like":
      return <span>{who} reacted to your post</span>;
    case "sync_reply":
      return <span>{who} replied to your comment</span>;
    case "sync_comment":
      return <span>{who} commented on your post</span>;
    case "sync_repost":
      return <span>{who} reposted your post</span>;
    case "sync_mention":
      return <span>{who} mentioned you in a Sync post</span>;
    case "sync_quote":
      return <span>{who} quoted your post</span>;
    case "sync_find":
      return <span>{who} sent your find to Sync</span>;
    case "sync_clip_up":
      return <span>Your video is up: everybody can watch it now</span>;
    case "sync_clip_refused":
      return <span>Your video was taken down: it broke the rules for videos</span>;
    case "story_comment":
      return <span>{who} commented on your story</span>;
    case "points":
      return <PointsText detail={n.detail} at={n.created_at} />;
    case "stream_approved":
      return <span className="text-ink-2">{show} is approved and on the Livestream schedule</span>;
    case "stream_declined":
      return (
        <span className="text-ink-2">
          {show} wasn&apos;t approved for Livestream{why}
        </span>
      );
    case "stream_cancelled":
      return (
        <span className="text-ink-2">
          {show} is cancelled{why}
        </span>
      );
    case "stream_invite":
      return (
        <span className="text-ink-2">
          {who} invited you onto {show}. Accept or decline
        </span>
      );
    case "invite_accepted":
      return (
        <span className="text-ink-2">
          {who} is coming on {show}
        </span>
      );
    case "invite_declined":
      return (
        <span className="text-ink-2">
          {who} can&apos;t make {show}
        </span>
      );
    case "project_approved":
      if (n.detail === "project_edit") return <span>Your changes to {title} are live</span>;
      return <span className="text-ink-2">{title} is on show in Discover</span>;
    case "project_declined":
      if (n.detail === "project_edit") return <span>Your changes to {title} were declined. The original is still live.</span>;
      return (
        <span className="text-ink-2">
          {title} wasn&apos;t approved for Discover{n.detail ? `: ${n.detail}` : ""}
        </span>
      );
    case "project_removed":
      return (
        <span className="text-ink-2">
          {title} was taken down from Discover{n.detail ? `: ${n.detail}` : ""}
        </span>
      );
    case "credit_request":
      return (
        <span className="text-ink-2">
          {who} shared {title} and says you made it. Confirm or decline
        </span>
      );
    case "credit_confirmed":
      return (
        <span className="text-ink-2">
          {who} confirmed they made {title}
        </span>
      );
    case "credit_declined":
      return (
        <span className="text-ink-2">
          {who} says they didn&apos;t make {title}, so their tag is off
        </span>
      );
    // a kind from a newer database than this page: never an empty line
    default:
      return n.actor_name ? <span>Something new from {who}</span> : <span>Something new for you</span>;
  }
}
