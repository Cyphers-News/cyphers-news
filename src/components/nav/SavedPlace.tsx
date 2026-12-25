"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { calcUnderneath } from "@/lib/calculator";
import { savedPhrases } from "../community/saved-store";
import { sawBookmarks } from "../community/use-personal-glow";
import { useOwnParams } from "../own-params";
import { useSession } from "../session-store";
import { NavIcon } from "./NavIcon";
import { useSavedCounts } from "./saved-counts";
import { PUBLIC_TABS, SAVED_TABS, savedHref, savedTab, savedTabOf, shortCount, type SavedPage, type SavedTab, type SavedTabId } from "./saved-tabs";
import s from "./SavedPlace.module.css";

/**
 * Saved is one place on three pages (/saved, /diary and /almanac; see
 * saved-tabs.ts), so all three are drawn in this: the same width, the same
 * title and the same bar of six tabs, in a head whose height is set in the
 * stylesheet. A press goes from one tab to the next with nothing above it
 * moving. A tab of the same page is only a change of its address, another
 * page is a client-side move, and Back walks them all; in the panel over the
 * calculator Back puts the panel away instead (Tab).
 *
 * The Index is open to everyone and keeps its own name for a visitor, with
 * its two tabs in the same room (PlaceHead).
 */
export function SavedPlace({ page, children }: { page: SavedPage; children: ReactNode }) {
  return (
    <div className={s.place} data-saved-place="">
      {page === "/diary" ? (
        <PlaceHead page={page} tab="numbers" />
      ) : (
        // built ahead of time without an address; on /saved it cannot know which of the three, so none is lit until it does
        <Suspense fallback={<PlaceHead page={page} tab={page === "/almanac" ? "index" : null} />}>
          <HeadFromUrl page={page} />
        </Suspense>
      )}
      {children}
    </div>
  );
}

function HeadFromUrl({ page }: { page: SavedPage }) {
  return <PlaceHead page={page} tab={savedTabOf(page, useOwnParams().get("view"))} />;
}

/**
 * The Index's own sections, kept as they are while its other tab, the
 * cyphers, shows (what is open in them stays open). Hidden by the stylesheet
 * from the lit tab in the head, so the page can stay built ahead of time.
 */
export function WhileOnIndex({ children }: { children: ReactNode }) {
  return <div className={s.onIndex}>{children}</div>;
}

/** What someone who is not signed in reads over each of the three. */
const THEIRS: Record<SavedPage, { title: string; line: string }> = {
  "/almanac": { title: "Index", line: "Every number and what it means" },
  "/diary": { title: "My numbers", line: "A number book of your own" },
  "/saved": { title: "Saved", line: "Everything you keep" },
};

/**
 * The title and the bar. A member gets Saved and the six tabs. A visitor gets
 * the page's own name and the two tabs that are open to everyone, the Index
 * and its cyphers, in a head of the same height: on the Index, where search
 * engines come too, on My numbers, and on Saved itself after logging out in
 * another tab (who arrives there signed out is sent to the log-in page by the
 * server, and sees nothing here on the way). Which of the two it is, is only
 * known once the browser has read who is signed in, so until then the head
 * keeps its room and the stylesheet shows the right one as soon as the top bar
 * has said it (a member's picture, or Log in). With no word from the bar the
 * page's likelier reader is taken after a moment. The page never jumps, and
 * nobody sees the other's head first.
 */
function PlaceHead({ page, tab }: { page: SavedPage; tab: SavedTabId | null }) {
  const { status, userId } = useSession();
  // the dot of a new bookmark goes out with the look at it; one that comes in while the list is open has been seen too
  useEffect(() => {
    if (tab !== "bookmarks" || !userId) return;
    const seen = () => sawBookmarks(userId);
    seen();
    return savedPhrases.subscribe(seen);
  }, [tab, userId]);
  useOuterAddress(tab);
  const { title, line } = THEIRS[page];
  const theirs = status === "out" || (status === "loading" && page !== "/saved");
  return (
    <header className={s.head} data-who={status} data-for={page === "/almanac" ? "all" : "members"} data-lit={tab ?? undefined}>
      {theirs && (
        <div className={s.theirs} data-page={page}>
          <div className={s.name}>
            <p className="eyebrow m-0">{line}</p>
            <h1 className={s.title}>{title}</h1>
          </div>
          <nav aria-label="Index" className={s.bar}>
            <Half tabs={PUBLIC_TABS} page={page} lit={tab} />
          </nav>
        </div>
      )}
      {status !== "out" && <Mine page={page} tab={tab} sure={!theirs} />}
    </header>
  );
}

/** Dropped down over the calculator, the window has this page's address (CalcTopBar.tsx): it goes along from tab to tab, so a reload opens the one that shows. */
function useOuterAddress(tab: SavedTabId | null) {
  useEffect(() => {
    if (!tab || !calcUnderneath() || !window.top) return;
    const outer = window.top.history;
    outer.replaceState({ calcPanel: outer.state?.calcPanel }, "", savedHref(savedTab(tab)));
  }, [tab]);
}

/** A member's: Saved, and all six. While it is not `sure` that this is one, the visitor's title is the page's heading and this one only text. */
function Mine({ page, tab, sure }: { page: SavedPage; tab: SavedTabId | null; sure: boolean }) {
  const counts = useSavedCounts(useSession().userId, tab);
  const Title = sure ? "h1" : "p";
  return (
    <div className={s.mine}>
      <Title className={s.title}>Saved</Title>
      <nav aria-label="Saved" className={s.bar} data-saved-bar="">
        <Half label="Phrases" tabs={SAVED_TABS.filter((t) => t.half === "phrases")} page={page} lit={tab} counts={counts} />
        <span className={s.rule} aria-hidden="true" />
        <Half label="Numbers" tabs={SAVED_TABS.filter((t) => t.half === "numbers")} page={page} lit={tab} counts={counts} />
      </nav>
    </div>
  );
}

function Half({ label, tabs, page, lit, counts = {} }: { label?: string; tabs: SavedTab[]; page: SavedPage; lit: SavedTabId | null; counts?: Partial<Record<SavedTabId, number>> }) {
  return (
    <div className={s.half} role={label ? "group" : undefined} aria-label={label}>
      {tabs.map((t) => (
        <Tab key={t.id} tab={t} page={page} on={t.id === lit} count={counts[t.id] ?? 0} />
      ))}
    </div>
  );
}

/** The tab last opened from the keyboard on another page of the three: the link pressed is gone with its page, so the same tab in the new head takes the focus back. */
let pressed: SavedTabId | null = null;

function Tab({ tab, page, on, count }: { tab: SavedTab; page: SavedPage; on: boolean; count: number }) {
  const router = useRouter();
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (!on || pressed !== tab.id) return;
    pressed = null;
    link.current?.focus({ preventScroll: true });
  }, [on, tab.id]);

  const press = (e: MouseEvent) => {
    // a press that asks for a new tab or window is the browser's own
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // over the calculator a tab takes the last one's place in the browser's history: the panel goes away with
    // all it had there, and each step left in it would be a press on Back that does nothing
    const over = calcUnderneath() !== null;
    if (tab.page !== page) {
      pressed = e.detail === 0 ? tab.id : null;
      if (!over) return;
      e.preventDefault();
      router.replace(savedHref(tab) as never, { scroll: false });
      return;
    }
    e.preventDefault();
    if (on) return;
    // the same page: only its address changes, and what else it says stays (the drawer open on the Index)
    const to = new URL(window.location.href);
    if (tab.view) to.searchParams.set("view", tab.view);
    else to.searchParams.delete("view");
    to.hash = "";
    if (over) window.history.replaceState(null, "", to);
    else window.history.pushState(null, "", to);
  };

  return (
    <Link ref={link} href={savedHref(tab) as never} scroll={false} aria-current={on ? "page" : undefined} data-tab={tab.id} className={s.tab} onClick={press}>
      <NavIcon name={tab.icon} size={17} className={s.icon} />
      <span>{tab.label}</span>
      {count > 0 && (
        <span className={s.count}>
          <span className={s.exact}>{count.toLocaleString("en-GB")}</span>
          {/* where a tab is narrow a big number is written short, and read out whole */}
          {count > 999 && (
            <span className={s.short} aria-hidden="true">
              {shortCount(count)}
            </span>
          )}
        </span>
      )}
    </Link>
  );
}
