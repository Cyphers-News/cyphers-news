"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { bebas, montserrat, robotoMono } from "@/app/fonts";
import { closeEarned, earnedNow, onEarned, type Win } from "@/lib/social/earned";
import s from "./earned.module.css";

/** How long it stays when nobody touches it, and at the least after somebody did. */
const STAYS = 7000;
const LINGERS = 2500;

/** What has the page to itself, if anything does: an open dialog, else a story or a sheet. Whatever is outside it can't be pressed and isn't read out. */
function inFront(): Element | null {
  const last = (css: string) => [...document.querySelectorAll(css)].pop() ?? null;
  return last("dialog[open]") ?? last('[aria-modal="true"]');
}
const nobody = () => null;
const never = () => () => undefined;
function onFront(changed: () => void): () => void {
  const watch = new MutationObserver(changed);
  watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
  return () => watch.disconnect();
}

/**
 * Where it would stand on the × of what is in front, it goes above that, or
 * under it when there is no room above, or to the foot of the window when
 * there is something to pick or to type in under it (the GIF sheet's tabs
 * and search). On a film that plays (`data-keep-clear`), which nothing may
 * cover, it goes under that, or beside it.
 */
function clearOf(pop: HTMLElement, front: Element | null) {
  const ways = [...(front?.querySelectorAll('[aria-label="Close"]') ?? [])].flatMap((x) => (pop.contains(x) ? [] : [x.getBoundingClientRect()]));
  Object.assign(pop.style, { top: "", left: "", width: "" });
  const { offsetLeft: left, offsetTop: top, offsetWidth: wide, offsetHeight: high } = pop;
  const under = (r: DOMRect) => r.right > left && r.left < left + wide && r.bottom > top && r.top < top + high;
  const film = front ? null : document.querySelector("[data-keep-clear]")?.getBoundingClientRect();
  if (film && under(film)) {
    const below = film.bottom + 10;
    Object.assign(pop.style, below + high < window.innerHeight ? { top: `${below}px` } : { left: `${film.right + 8}px`, width: "auto" });
    return;
  }
  // a sheet's backdrop is a way out as well, and there is no getting clear of that one
  const out = ways.find((r) => r.width < 100 && under(r));
  if (!out) return;
  const above = out.top - high - 10;
  const below = out.bottom + 10;
  const inUse = [...(front?.querySelectorAll("input, textarea, [role=tablist]") ?? [])].some((e) => {
    const r = e.getBoundingClientRect();
    return r.right > left && r.left < left + wide && r.bottom > below && r.top < below + high;
  });
  const seen = window.visualViewport;
  const foot = (seen ? seen.offsetTop + seen.height : window.innerHeight) - high - 12;
  pop.style.top = `${above >= 8 ? above : inUse ? foot : below}px`;
}

/**
 * Thanks earned, the moment they are (lib/social/earned.ts): how many, what
 * for, and that they are in the notifications. One for the whole site, put
 * up by MemberRuntime. It goes by itself, stays while the pointer or the
 * focus is on it, and the next one takes its place.
 *
 * It is a popover, so it stands in the browser's top layer: over a story,
 * over a dialog, wherever the page is scrolled to. That alone would leave it
 * out of reach while a dialog is open, so it is drawn inside whatever is in
 * front, and moves when that opens or shuts.
 */
export function EarnedPop() {
  const win = useSyncExternalStore(onEarned, earnedNow, nobody);
  const front = useSyncExternalStore(win ? onFront : never, win ? inFront : nobody, nobody);
  // whoever signs out leaves nothing behind for the next
  useEffect(() => closeEarned, []);
  const inside = (what: ReactNode) => (front ? createPortal(what, front) : what);
  return (
    <>
      {inside(<Aloud win={win} />)}
      {win && inside(<Pop win={win} front={front} />)}
    </>
  );
}

const number = (n: number) => n.toLocaleString("en-GB");

/** The same for a screen reader. The line is there first and gets its words a moment later: one that comes with its words in it is often passed over. */
function Aloud({ win }: { win: Win | null }) {
  const [words, setWords] = useState("");
  useEffect(() => {
    // moved into another frame it has been read out already
    if (win && performance.now() - win.came > 1500) return;
    const t = setTimeout(
      () => setWords(win ? `You earned ${number(win.got)} Thanks${win.by && ` for ${win.by}`}. It is in your notifications.${win.today > win.got ? ` ${number(win.today)} today.` : ""}` : ""),
      win ? 150 : 0,
    );
    return () => clearTimeout(t);
  }, [win]);
  return (
    <p role="status" className="sr-only">
      {words}
    </p>
  );
}

function Pop({ win, front }: { win: Win; front: Element | null }) {
  const box = useRef<HTMLDivElement>(null);
  /** Where the keyboard was before it came in here. */
  const from = useRef<HTMLElement | null>(null);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (held) return;
    const t = setTimeout(closeEarned, Math.max(LINGERS, STAYS - (performance.now() - win.came)));
    return () => clearTimeout(t);
  }, [win, held]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    // moved into another frame it goes on from where it was, instead of coming in again
    el.style.setProperty("--since", `${Math.min(0, Math.round(win.came - performance.now()))}ms`);
    try {
      el.showPopover();
    } catch {
      // it is up already, or the browser has no popovers: then it stands in the page like any other box
    }
    clearOf(el, front);
  }, [win, front]);

  // a phone's keyboard can push the page up under the glass: the pop-up stays in the part that is seen
  useEffect(() => {
    const seen = window.visualViewport;
    if (!seen) return;
    const follow = () => box.current?.style.setProperty("--seen-top", `${Math.max(0, seen.offsetTop)}px`);
    follow();
    seen.addEventListener("resize", follow);
    seen.addEventListener("scroll", follow);
    return () => {
      seen.removeEventListener("resize", follow);
      seen.removeEventListener("scroll", follow);
    };
  }, []);

  function close() {
    if (box.current?.contains(document.activeElement)) from.current?.focus({ preventScroll: true });
    closeEarned();
  }

  return (
    <div
      ref={box}
      popover="manual"
      role="group"
      aria-label="Thanks earned"
      // a story just shared is in the row at the top of the page: on a phone that stays free
      data-foot={(win.what === "stories" && !front) || undefined}
      className={`${bebas.variable} ${montserrat.variable} ${robotoMono.variable} ${s.pop} print:hidden`}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) from.current = e.relatedTarget as HTMLElement | null;
        setHeld(true);
      }}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHeld(false)}
      onKeyDown={(e) => {
        // the story underneath has keys of its own: Space, the arrows and Escape
        e.stopPropagation();
        if (e.key !== "Escape") return;
        e.preventDefault();
        close();
      }}
    >
      {/* drawn afresh for the next one, so that it shines again */}
      <div key={win.line} className={s.inner}>
        <span className={s.star} aria-hidden="true">
          ⭐
        </span>
        <div className={s.words}>
          <p className={s.got}>
            <b>+{number(win.got)}</b> Thanks
          </p>
          <p className={s.by}>{win.by ? `for ${win.by}` : "for what you just did"}</p>
          <p className={s.where}>
            It’s in your notifications
            {win.today > win.got && <span className={s.today}> · {number(win.today)} today</span>}
          </p>
        </div>
        <i className={s.gleam} aria-hidden="true" />
      </div>
      <div className={s.go}>
        <Link href="/notifications" className={s.see} onClick={closeEarned}>
          See it
        </Link>
        <Link href="/log?tab=leaderboard" className={s.board} onClick={closeEarned}>
          Leaderboard
        </Link>
      </div>
      {/* a press on it leaves the keyboard where it was typing */}
      <button type="button" aria-label="Close" title="Close" className={s.close} onMouseDown={(e) => e.preventDefault()} onClick={close}>
        ×
      </button>
    </div>
  );
}
