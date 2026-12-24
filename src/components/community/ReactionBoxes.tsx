"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as Pointer, type ReactNode } from "react";
import { chat, forum } from "@/lib/community/api";
import { bump } from "@/lib/community/reactions";
import { reactionGlyph, reactionKey, type MessageReaction, type MessageReactions } from "@/lib/community/types";
import { Icon } from "@/components/sync/SocialIcon";
import { EmojiLibrary } from "./EmojiLibrary";
import s from "./message.module.css";

/**
 * Reactions on the messages of a Lodge, a group or a private chat, and on
 * Sync's posts and comments (SyncReactions.tsx): any emoji, several from one
 * member (the database allows eight on one thing and says so itself). The
 * Log's phrases keep their eight kinds: ReactionPills.
 */

/** One of the viewer's own, on its way to the database or just answered: `done` is when. */
type Moving = { id: string; key: string; on: boolean; sent: Promise<void>; done: number };

/** The reactions on a conversation's messages: `load` them beside the messages, `react` to give one or take it back. */
export function useMessageReactions(where: "messages" | "lodge", userId: string) {
  const [all, setAll] = useState<MessageReactions>({});
  const moving = useRef(new Map<string, Moving>());
  const clock = useRef(0);
  const newest = useRef(0);
  const api = where === "lodge" ? forum : chat;

  const load = useCallback(
    async (ids: string[]) => {
      const began = ++clock.current;
      const counts = await api.reactions(ids);
      // a later question has been answered already, and that answer knows more than this one
      if (began < newest.current) return;
      newest.current = began;
      // an answer that set off before the viewer's last press does not know of it yet
      for (const [name, m] of moving.current) if (m.done <= began) moving.current.delete(name);
      const own = [...moving.current.values()];
      setAll((had) => {
        const next: MessageReactions = {};
        for (const id of ids) {
          // the boxes keep their places: a new one goes to the end, never under a finger
          const place = new Map(had[id]?.map((r, i) => [r.key, i]));
          let list = [...(counts[id] ?? [])].sort((a, b) => (place.get(a.key) ?? 99) - (place.get(b.key) ?? 99));
          for (const m of own) if (m.id === id) list = bump(list, m.key, m.on);
          if (list.length) next[id] = list;
        }
        return next;
      });
    },
    [api],
  );

  /** The box moves at once, and back when the database says no; rejects with its words. */
  const react = useCallback(
    async (id: string, key: string, on: boolean) => {
      const name = `${id} ${key}`;
      const before = moving.current.get(name)?.sent;
      const sent = (before ? before.catch(() => undefined) : Promise.resolve()).then(() => api.react(id, userId, key, on));
      const mine: Moving = { id, key, on, sent, done: Infinity };
      moving.current.set(name, mine);
      setAll((had) => ({ ...had, [id]: bump(had[id], key, on) }));
      try {
        await sent;
        mine.done = ++clock.current;
      } catch (e) {
        if (moving.current.get(name) === mine) {
          moving.current.delete(name);
          setAll((had) => ({ ...had, [id]: bump(had[id], key, !on) }));
        }
        throw e;
      }
    },
    [api, userId],
  );

  return { reactions: all, loadReactions: load, react };
}

const QUICK = ["❤️", "👍", "😂", "🔥", "👀", "📖"].map(reactionKey);

/** The six offered first: the site's own four, and 👍 and 👀, which make way for the emoji a room has taken to when nobody there uses them. */
export function quickOnes(all: MessageReactions): string[] {
  const used = new Map<string, number>();
  for (const list of Object.values(all)) for (const r of list) used.set(r.key, (used.get(r.key) ?? 0) + r.count);
  const own = [...used.keys()].filter((k) => !QUICK.includes(k)).sort((a, b) => used.get(b)! - used.get(a)!);
  const out = [...QUICK];
  for (const usual of ["👀", "👍"]) if (own.length && !used.has(usual)) out[out.indexOf(usual)] = own.shift()!;
  return out;
}

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));

/**
 * One message's reactions as small boxes, lit when the viewer gave them, and
 * a box that offers the quick ones and, behind its +, every emoji. Under a
 * `post` they are a size larger, and a heart is there from the start: one
 * press is a like. On `sync` the quick ones open over the boxes, where there
 * is always something to cover, and stay for a second and a third. The box
 * that offers them comes `first` where the line grows to the right, so that a
 * new one never takes its place under a finger.
 */
export function ReactionBoxes({
  list = [],
  quick,
  onReact,
  post = false,
  sync = post,
  first = sync,
  lead,
}: {
  list?: MessageReaction[];
  /** The ones offered first; without it, only what is there can be pressed. */
  quick?: () => string[];
  onReact: (key: string, on: boolean) => Promise<void>;
  post?: boolean;
  sync?: boolean;
  first?: boolean;
  /** What stands before them in the same line. */
  lead?: ReactNode;
}) {
  const [offer, setOffer] = useState<string[] | null>(null);
  /** The one just given: it jumps once. */
  const [just, setJust] = useState("");
  const [library, setLibrary] = useState(false);
  const [refused, setRefused] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const why = useRef<HTMLParagraphElement>(null);
  /** One of the quick ones was given since they opened. */
  const picked = useRef(false);
  /** The mouse has left them: they go in a moment. */
  const going = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Until then no box takes a press: the one that was pressed has gone, and the next one stands in its place. */
  const still = useRef(0);
  const mine = (key: string) => list.some((r) => r.key === key && r.mine);
  const boxes = post ? [list.find((r) => r.key === "heart") ?? { key: "heart", count: 0, mine: false }, ...list.filter((r) => r.key !== "heart")] : list;

  // under the last box, where the message stays in sight, or over it when there is no room; always inside the thread that scrolls
  useLayoutEffect(() => {
    const el = menu.current, button = add.current, from = root.current;
    if (!offer || !el || !button || !from) return;
    let thread: HTMLElement | null = from.parentElement;
    while (thread && !/auto|scroll/.test(getComputedStyle(thread).overflowY)) thread = thread.parentElement;
    const room = (thread ?? document.documentElement).getBoundingClientRect();
    const b = button.getBoundingClientRect(), r = from.getBoundingClientRect();
    /** What they have to stay clear of: every line of boxes, when the button is in the first one. */
    const clear = first ? r : b;
    // over them the site's own bar needs its room
    const under = sync ? r.top < el.offsetHeight + 84 : Math.min(room.bottom, innerHeight) - clear.bottom > el.offsetHeight + 10;
    // beside a post there is the site's menu
    const sides = (sync && from.closest('[id^="post-"]')?.getBoundingClientRect()) || room;
    // the narrowest phones have less room beside a post than they are wide: then the screen's edge counts
    const left = Math.min(clamp(b.left + b.width / 2 - el.offsetWidth / 2, sides.left + 6, sides.right - 10 - el.offsetWidth), document.documentElement.clientWidth - 6 - el.offsetWidth);
    el.style.left = `${left - r.left}px`;
    // on Sync the last line of boxes brings that gap with it
    const top = under ? clear.bottom + (sync ? 0 : 6) : clear.top - el.offsetHeight - 6;
    el.style.top = `${top - r.top}px`;
  }, [offer, sync, first]);

  useEffect(() => {
    if (!offer) return;
    const away = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !add.current?.contains(e.target as Node)) setOffer(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOffer(null);
      add.current?.focus();
    };
    // a phone was turned; its keyboard only changes the height
    const width = innerWidth;
    const turned = () => innerWidth !== width && setOffer(null);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", turned);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("resize", turned);
    };
  }, [offer]);

  // a refusal has said its piece after a while; on the newest message it would stand under the thread's edge
  useEffect(() => {
    if (!refused) return;
    why.current?.scrollIntoView({ block: "nearest" });
    const t = setTimeout(() => setRefused(""), 8000);
    return () => clearTimeout(t);
  }, [refused]);

  const stay = () => clearTimeout(going.current);
  /** One was given, and the mouse goes on: that was all. Not at once, or the press meant to shut them would open them again. */
  const leave = (e: Pointer) => {
    if (e.pointerType !== "mouse" || !picked.current) return;
    stay();
    going.current = setTimeout(() => setOffer(null), 400);
  };
  const open = () => {
    stay();
    picked.current = false;
    setOffer(offer || !quick ? null : quick());
  };

  const give = async (key: string) => {
    setRefused("");
    setJust(mine(key) ? "" : key);
    try {
      await onReact(key, !mine(key));
    } catch (e) {
      setRefused((e as Error).message);
      // the quick ones, where they opened below, would stand over the reason
      if ((menu.current?.offsetTop ?? 0) > 0) setOffer(null);
    }
  };

  const box = (r: MessageReaction) => {
    const like = post && r.key === "heart";
    return (
      <button
        key={r.key}
        type="button"
        aria-pressed={r.mine}
        aria-label={(like ? "Like" : reactionGlyph(r.key)) + (r.count ? ` ${r.count}` : "")}
        title={r.mine ? "Take yours back" : like ? "Like" : "Add yours"}
        onClick={(e) => {
          if (!like && performance.now() < still.current) return;
          if (!like && r.mine && r.count === 1) {
            still.current = performance.now() + 400;
            // the keyboard goes on beside it
            if (document.activeElement === e.currentTarget) add.current?.focus({ preventScroll: true });
          }
          void give(r.key);
        }}
        className={`${s.box} ${r.mine ? s.on : ""}`}
      >
        {r.count ? (
          <>
            <span aria-hidden="true" className={`${s.glyph} ${r.mine && just === r.key ? s.jump : ""}`}>
              {reactionGlyph(r.key)}
            </span>
            <span aria-hidden="true" className={s.count}>
              {r.count}
            </span>
          </>
        ) : (
          <Icon name="heart" />
        )}
      </button>
    );
  };
  /** How many boxes stand before the one that offers more. */
  const before = !first ? boxes.length : post ? 1 : 0;

  return (
    <div ref={root} className={`${s.reactions} ${sync ? s.flow : ""} ${post ? s.under : ""}`} role="group" aria-label="Reactions">
      {lead}
      {boxes.slice(0, before).map(box)}
      {quick && (
        <button
          ref={add}
          type="button"
          aria-expanded={!!offer}
          aria-label="Add a reaction"
          title="Add a reaction"
          onClick={open}
          onPointerEnter={stay}
          onPointerLeave={leave}
          className={`${s.box} ${s.add} ${offer ? s.on : ""}`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <path d="M20.2 11.5A8.7 8.7 0 1 1 12.5 3.8M8.2 14.2c1.9 2.5 5.7 2.5 7.6 0M9 9.6v.1M15 9.6v.1M19 2.5v6M16 5.5h6" />
          </svg>
        </button>
      )}
      {boxes.slice(before).map(box)}
      {offer && (
        <div
          ref={menu}
          className={s.quick}
          role="group"
          aria-label="Quick reactions"
          onBlur={(e) => {
            // the box they came from shuts them itself
            if (e.relatedTarget && e.relatedTarget !== add.current && !e.currentTarget.contains(e.relatedTarget)) setOffer(null);
          }}
          onPointerEnter={stay}
          onPointerLeave={leave}
        >
          {offer.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={mine(key)}
              onClick={() => {
                if (sync) picked.current = true;
                else {
                  add.current?.focus({ preventScroll: true });
                  setOffer(null);
                }
                void give(key);
              }}
            >
              {reactionGlyph(key)}
            </button>
          ))}
          <button
            type="button"
            aria-label="Every emoji"
            title="Every emoji"
            onClick={() => {
              // the dialog hands the focus back to whatever had it
              add.current?.focus({ preventScroll: true });
              setOffer(null);
              setRefused("");
              setLibrary(true);
            }}
          >
            +
          </button>
        </div>
      )}
      {library && (
        <EmojiLibrary
          mine={list.filter((r) => r.mine).map((r) => reactionGlyph(r.key))}
          choose={(emoji) => {
            // it shows under the message at once, and so does a refusal
            setLibrary(false);
            void give(reactionKey(emoji));
          }}
          dismiss={() => setLibrary(false)}
        />
      )}
      {refused && (
        <p ref={why} role="alert" className={s.refused}>
          {refused}
        </p>
      )}
    </div>
  );
}
