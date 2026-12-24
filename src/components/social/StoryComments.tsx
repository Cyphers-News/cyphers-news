"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent as KeyPress, type MouseEvent as Press, type ReactNode } from "react";
import { EarnsChip } from "@/components/community/EarnsChip";
import { ReportContent } from "@/components/community/ReportContent";
import { Confirm, MemberLink, When } from "@/components/community/ui";
import { miniBtn } from "@/components/form-styles";
import { useSession } from "@/components/session-store";
import { Avatar } from "@/components/ui";
import { members } from "@/lib/community/api";
import { previewFeedback } from "@/lib/community/posts";
import { NotSetUp } from "@/lib/social/api";
import { sayEarned } from "@/lib/social/earned";
import { COMMENTS_SHOWN, MAX_COMMENT, stories, tidyComment, type Story, type StoryComment } from "@/lib/social/stories";
import st from "./stories.module.css";

/** How many float over the picture at once, and how far apart they come in. */
const IN_SIGHT = 5;
const APART = 450;
/** How often an open story asks whether somebody has said something new. */
const EVERY = 8_000;
/** How many comments of one member's earn in one story. The database keeps the score; this only says so. */
const EARN_TIMES = 3;

/** `key`: what a comment of one's own was drawn by before the database named it, so that it doesn't come in twice. */
type Row = StoryComment & { key?: string };

// What this page has learnt, kept from one story to the next.
/** Whether the database has comments under stories (20261223210000_social_round.sql): unknown until it first answers. */
let has: boolean | null = null;
/** The answer stays on this device too, so that on the next visit the foot of a story is in its place from the start. */
const KEPT = "cyphers:story-comments";
function learn(yes: boolean) {
  if (has === yes) return;
  has = yes;
  try {
    if (yes) localStorage.setItem(KEPT, "1");
    else localStorage.removeItem(KEPT);
  } catch {
    /* this visit only */
  }
}
function expected(): boolean {
  if (has !== null) return has;
  try {
    return localStorage.getItem(KEPT) === "1";
  } catch {
    return false;
  }
}
/** Words typed under a story and not sent, so that going on and back doesn't lose them. */
const drafts = new Map<string, string>();
/** The member's own name and picture, for the moment before the database answers with them. */
let self: { id: string; name: string; avatar: string | null } | null = null;
let sent = 0;

/** What went wrong, fit to show: a browser's own words for a lost network help nobody. */
function reason(e: unknown): string {
  const { message } = e as Error;
  return /failed to fetch|load failed|networkerror/i.test(message) ? "That did not go through. Check your connection and try again." : message;
}

const MOTION = "(prefers-reduced-motion: reduce)";
const onMotion = (fn: () => void) => {
  const media = window.matchMedia(MOTION);
  media.addEventListener("change", fn);
  return () => media.removeEventListener("change", fn);
};

function TalkIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
      <path d="M4 5h16v11H11l-4.5 4v-4H4z" />
    </svg>
  );
}

/**
 * What members say under a story, floating over the lower part of the
 * picture: the newest at the foot, the ones before it fading out upwards.
 * They come in one after another. A press on them opens the whole list, and
 * the box at the bottom adds one. The story holds still (`onHold`) while
 * somebody types or reads.
 *
 * The line under a photo, Seen by and the heart are handed in, because they
 * share the foot of the frame with the box. Where the database has no
 * comments yet, those are all there is, each in its old place.
 *
 * Give it the story's id as its key: everything here is about one story, and
 * is forgotten with it.
 */
export function StoryComments({
  story,
  ready,
  away,
  caption,
  views,
  heart,
  onHold,
  onLeave,
}: {
  story: Story;
  /** The picture is there: nothing floats over an empty frame. */
  ready: boolean;
  /** One of the viewer's own panels is open in this place. */
  away: boolean;
  caption: ReactNode;
  views: ReactNode;
  heart: ReactNode;
  onHold: (held: boolean) => void;
  /** A member's name was pressed, and their page is on its way. */
  onLeave: () => void;
}) {
  const { userId } = useSession();
  const local = previewFeedback || story.id.startsWith("sample-");
  const [on, setOn] = useState(() => local || expected());
  // of the rows, `from` is where the floating ones began and `upto` how many have come in
  const [list, setList] = useState<{ rows: Row[]; from: number; upto: number } | null>(local ? { rows: [], from: 0, upto: 0 } : null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState(() => drafts.get(story.id) ?? "");
  const [wrote, setWrote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [reporting, setReporting] = useState<string | null>(null);
  const still = useSyncExternalStore(
    onMotion,
    () => window.matchMedia(MOTION).matches,
    () => false,
  );
  const box = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLUListElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLUListElement>(null);
  const heard = useRef<Set<string> | null>(null);
  const pinned = useRef(true);
  const reading = open && !away;

  // Ask when the story opens, then every few seconds while it is in sight. Not while something of one's own is on its
  // way (busy): an answer from just before it would take it off the screen again.
  useEffect(() => {
    if (local || busy || has === false) return;
    let alive = true;
    let turn = 0;
    // the newest answer so far: on a slow line each comes in after the next question has gone out
    let shown = 0;
    const ask = async () => {
      if (document.hidden) return;
      const mine = ++turn;
      try {
        const got = await stories.comments(story.id);
        if (!alive || mine < shown) return;
        shown = mine;
        learn(true);
        setOn(true);
        setFailed(false);
        setList((had) => {
          if (!had) {
            const from = Math.max(0, got.length - IN_SIGHT);
            return { rows: got, from, upto: from };
          }
          const keys = new Map(had.rows.map((r) => [r.id, r.key]));
          return {
            rows: got.map((r) => ({ ...r, key: keys.get(r.id) })),
            from: had.from,
            // however many are new, no more than fit are still to come in
            upto: Math.max(Math.min(had.upto, got.length), got.length - IN_SIGHT),
          };
        });
        const known = heard.current;
        const fresh = known ? got.filter((r) => !r.mine && !known.has(r.id)) : [];
        heard.current = new Set(got.map((r) => r.id));
        if (fresh.length) setSaid(fresh.length === 1 ? `${fresh[0].name ?? "A member"}: ${fresh[0].body}` : `${fresh.length} new comments`);
      } catch (e) {
        if (e instanceof NotSetUp) {
          learn(false);
          stop();
          if (alive) setOn(false);
        } else if (alive && mine > shown) setFailed(true);
      }
    };
    const timer = setInterval(ask, EVERY);
    const stop = () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
    document.addEventListener("visibilitychange", ask);
    void ask();
    return () => {
      alive = false;
      stop();
    };
  }, [story.id, local, busy]);

  // They come in one after another, like comments on something live. With motion turned down they are simply there.
  const total = list?.rows.length ?? 0;
  const upto = still ? total : Math.min(list?.upto ?? 0, total);
  useEffect(() => {
    if (!ready || upto >= total) return;
    const timer = setTimeout(() => setList((had) => had && { ...had, upto: Math.min(had.upto, total) + 1 }), APART);
    return () => clearTimeout(timer);
  }, [ready, upto, total]);

  const held = typing || open || busy || (wrote && draft.trim() !== "");
  useEffect(() => {
    onHold(held);
    return () => onHold(false);
  }, [held, onHold]);

  // The viewer's own keys (Space, the arrows, Escape) are not for somebody who types or reads: Escape puts away one
  // thing at a time. Caught on the way in, so that it doesn't matter where the focus is.
  useEffect(() => {
    if (!typing && !reading) return;
    const keys = (e: KeyboardEvent) => {
      if (e.key === " " || e.key.startsWith("Arrow")) e.stopPropagation();
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (e.isComposing) return;
      if (typing) box.current?.blur();
      else if (reporting) {
        setReporting(null);
        sheet.current?.focus({ preventScroll: true });
      } else setOpen(false);
    };
    window.addEventListener("keydown", keys, true);
    return () => window.removeEventListener("keydown", keys, true);
  }, [typing, reading, reporting]);

  // the focus goes into the list when it opens, and back to what opened it
  const read = useRef(false);
  useEffect(() => {
    if (read.current === reading) return;
    read.current = reading;
    (reading ? sheet : opener).current?.focus({ preventScroll: true });
  }, [reading]);

  // the list starts at the newest, beside the box, and stays there unless somebody has scrolled up to read, or is
  // writing a report on one of them
  useLayoutEffect(() => {
    const el = sheet.current;
    if (reading && el && pinned.current && !reporting) el.scrollTop = el.scrollHeight;
  }, [reading, list, reporting]);
  useEffect(() => {
    if (reporting) form.current?.scrollIntoView({ block: "nearest" });
  }, [reporting]);

  function write(next: string) {
    if (next) drafts.set(story.id, next);
    else drafts.delete(story.id);
    setDraft(next);
    setWrote(true);
    setError(null);
  }

  function show() {
    pinned.current = true;
    setError(null);
    setOpen(true);
  }

  function putAway() {
    box.current?.blur();
    setReporting(null);
    setOpen(false);
  }

  function knowMe() {
    setTyping(true);
    if (!userId || story.mine || self?.id === userId) return;
    members
      .profile(userId)
      .then((p) => {
        if (p) self = { id: userId, name: p.display_name, avatar: p.avatar };
      })
      .catch(() => undefined);
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const words = tidyComment(draft);
    if (busy || !words) return;
    const key = `said-${++sent}`;
    const me = story.mine ? { name: story.author_name, avatar: story.author_avatar } : self?.id === userId ? self : null;
    const now: Row = {
      id: key,
      key,
      user_id: userId ?? "",
      name: me?.name ?? "You",
      avatar: me?.avatar ?? null,
      body: words,
      created_at: new Date().toISOString(),
      mine: true,
      can_remove: false,
    };
    setBusy(true);
    // emptied first, so that the same words are read out again for the next one
    setSaid("");
    write("");
    pinned.current = true;
    setList((had) => {
      const rows = [...(had?.rows ?? []), now];
      return { rows, from: had?.from ?? 0, upto: rows.length };
    });
    try {
      const id = local ? key : await stories.comment(story.id, words);
      setList((had) => had && { ...had, rows: had.rows.map((r) => (r.key === key ? { ...r, id, can_remove: true } : r)) });
      setSaid("Your comment is up.");
      if (!local) sayEarned(stories.commentedAt(story.id, id));
      // said: the keyboard goes down and the story goes on, unless there is more on its way
      if (!box.current?.value) box.current?.blur();
    } catch (x) {
      // taken back, with the reason, and the words are in the box again
      setList((had) => had && { ...had, rows: had.rows.filter((r) => r.key !== key) });
      if (!drafts.get(story.id)) write(words);
      setError(reason(x));
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: Row) {
    setBusy(true);
    setSaid("");
    setError(null);
    try {
      if (!local) await stories.uncomment(row.id);
      setList((had) => had && { ...had, rows: had.rows.filter((r) => r.id !== row.id) });
      setSaid("Comment removed.");
      sheet.current?.focus({ preventScroll: true });
    } catch (x) {
      setError(reason(x));
    } finally {
      setBusy(false);
    }
  }

  const rows = list?.rows ?? [];
  // one more than are in sight, so that the oldest fades away instead of vanishing
  const floating = on && !reading ? rows.slice(Math.max(0, upto - IN_SIGHT - 1, still ? 0 : (list?.from ?? 0)), upto) : [];
  // where there is less room, one that no longer fits in whole fades away too, rather than leave its foot behind
  const names = floating.map((c) => c.key ?? c.id).join();
  useEffect(() => {
    const el = stack.current;
    if (!el || !names) return;
    const room = new IntersectionObserver((all) => all.forEach((x) => x.target.toggleAttribute("data-out", x.intersectionRatio < 0.95)), { root: el, threshold: 0.95 });
    for (const bubble of el.children) room.observe(bubble);
    return () => room.disconnect();
  }, [names]);
  const full = total >= COMMENTS_SHOWN;
  const count = !list ? "Comments" : full ? `${COMMENTS_SHOWN}+ comments` : total === 1 ? "1 comment" : `${total} comments`;
  const length = [...tidyComment(draft)].length;
  const over = length > MAX_COMMENT;
  const earns = !story.mine && rows.filter((r) => r.mine).length < EARN_TIMES;

  return (
    <>
      {/* while somebody types or reads, a press on the picture only puts that away: nobody loses their words to the next story */}
      {on && !away && (typing || open) && <button type="button" tabIndex={-1} aria-hidden="true" className={st.cover} onMouseDown={(e) => e.preventDefault()} onClick={putAway} />}
      <section
        className={st.dock}
        aria-label={on ? "Comments" : undefined}
        data-on={on || undefined}
        data-open={reading || undefined}
        data-away={away || undefined}
        onKeyDown={(e: KeyPress) => {
          // Space on a button here presses it; it doesn't pause the story too
          if (e.key === " ") e.stopPropagation();
        }}
        onClick={(e: Press) => {
          // a link the site follows itself: the story shuts behind it (one opened in a new tab leaves it open)
          if (e.defaultPrevented && (e.target as Element).closest("a")) onLeave();
        }}
      >
        {on && reading && (
          <>
            <div className={st.sheetTop}>
              <b>{full ? `The newest ${COMMENTS_SHOWN} comments` : count}</b>
              <button type="button" className={`${miniBtn} ${st.touch}`} onClick={putAway}>
                Done
              </button>
            </div>
            <ul
              ref={sheet}
              tabIndex={0}
              aria-label="All comments"
              className={st.sheet}
              onScroll={(e) => {
                const el = e.currentTarget;
                pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
              }}
            >
              {rows.map((c) => (
                <li key={c.key ?? c.id}>
                  <div className={st.sheetWho}>
                    <MemberLink id={c.user_id} name={c.name ?? "A member"} avatar={c.avatar} size={26} />
                    <When iso={c.created_at} />
                    <span className={st.sheetDo}>
                      {c.can_remove && <Confirm label="Remove" confirm="Press again to remove" onConfirm={() => remove(c)} className={st.quiet} />}
                      {!c.mine && (
                        <button type="button" className={st.quiet} aria-expanded={reporting === c.id} onClick={() => setReporting((r) => (r === c.id ? null : c.id))}>
                          Report
                        </button>
                      )}
                    </span>
                  </div>
                  <p>{c.body}</p>
                  {reporting === c.id && (
                    <div ref={form}>
                      <ReportContent
                        kind="story_comment"
                        target={c.id}
                        onDone={() => {
                          setReporting(null);
                          sheet.current?.focus({ preventScroll: true });
                        }}
                      />
                    </div>
                  )}
                </li>
              ))}
              {!total && <li className={st.none}>{list ? "No comments yet." : failed ? "The comments didn’t load. Trying again in a moment." : "Loading the comments…"}</li>}
            </ul>
          </>
        )}

        {floating.length > 0 && (
          // a press on the words opens the list, as the button under them does; with a mouse a name goes to the member
          <ul ref={stack} className={st.floating} aria-label="Newest comments" onClick={(e) => !(e.target as Element).closest("a") && show()}>
            {floating.map((c) => (
              <li key={c.key ?? c.id} className={st.bubble}>
                <div>
                  <p>
                    <Avatar src={c.avatar} name={c.name ?? "A member"} size={22} />
                    <span>
                      <Link href={`/members/${c.user_id}` as never} tabIndex={-1}>
                        {c.name ?? "A member"}
                      </Link>{" "}
                      {c.body}
                    </span>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {on && !reading && !story.mine && total > 0 && (
          <button ref={opener} type="button" className={st.allComments} onClick={show}>
            {full ? `The newest ${COMMENTS_SHOWN} comments` : total === 1 ? "1 comment" : `All ${total} comments`}
          </button>
        )}
        {!reading && caption}

        <div className={st.dockRow}>
          {!reading && views}
          {on && !reading && story.mine && (
            <button ref={opener} type="button" className={st.viewButton} onClick={show}>
              <TalkIcon />
              {count}
            </button>
          )}
        </div>
        {on && error && (
          <p role="alert" className={st.problem}>
            {error}
          </p>
        )}
        <div className={st.dockRow}>
          {on && !story.held && (
            <form className={st.say} onSubmit={send}>
              <input
                ref={box}
                type="text"
                value={draft}
                onChange={(e) => write(e.target.value)}
                onFocus={knowMe}
                onBlur={() => setTyping(false)}
                maxLength={600}
                autoComplete="off"
                enterKeyHint="send"
                placeholder="Say something…"
                aria-label="Say something about this story"
                aria-invalid={over}
              />
              {length > MAX_COMMENT - 30 ? (
                <span className={st.left} data-over={over || undefined}>
                  {length}/{MAX_COMMENT}
                </span>
              ) : earns ? (
                <EarnsChip what="comment" />
              ) : null}
              <button type="submit" disabled={busy || !length || over} onMouseDown={(e) => e.preventDefault()}>
                Send
              </button>
            </form>
          )}
          {!story.mine && <span className={st.heartSpot}>{heart}</span>}
        </div>
        {on && !story.held && <p className={st.small}>Everybody who sees this story sees comments.</p>}
        {on && (
          <p className="sr-only" aria-live="polite">
            {said}
          </p>
        )}
      </section>
    </>
  );
}
