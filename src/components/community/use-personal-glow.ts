"use client";

import { useEffect } from "react";
import { useSession } from "../session-store";
import { kept } from "../dates/kept-store";
import { dex } from "../dex/dex-store";
import { savedPhrases } from "./saved-store";

// "saved" is a new bookmark, "dex" a number entered in the calculator (the Index lists them), "caught"
// one caught elsewhere. All three light the bookmark, the one door to Saved (the Dex had
// its own before), and a dot shows on the tab the news is on (personal.css, nav/SavedPlace.module.css);
// each goes out once its own page has been opened.
const links = { saved: "/saved", calendar: "/calendar", dex: "/almanac", caught: "/diary" };
type Shortcut = keyof typeof links;
const SAVED_PAGES = [links.saved, links.dex, links.caught];

// The bookmark opens on History, so the dot of a new bookmark has a time of its own: it stays on the tab
// Bookmarks, on every page of Saved, until that tab has been opened (sawBookmarks).
const BOOKMARK = "bookmark";
const newestBookmark = () => Date.parse(savedPhrases.all()[0]?.added ?? "") || 0;

/**
 * How far the member has seen. In a browser that has not known them, up to the
 * moment before this one: a new phone fills up from the account after the page
 * has opened, and marked every old thing New.
 */
const seenTo = (last: string | null, stamp: number, first = Date.now() - 1) => String(Math.max(last === null ? first : Number(last) || 0, stamp));

/** The member is looking at Bookmarks (nav/SavedPlace.tsx). */
export function sawBookmarks(userId: string) {
  const key = "cyphers.seen." + userId + "." + BOOKMARK;
  try {
    localStorage.setItem(key, seenTo(localStorage.getItem(key), newestBookmark()));
  } catch { /* Indicators are optional when storage is disabled. */ }
  document.documentElement.removeAttribute("data-new-" + BOOKMARK);
}

// Only timestamps are kept here. The account lists provide both local edits
// and changes arriving from a different tab. A page dropped down over the
// calculator does the same in its frame: it has the dots, and the bar outside
// hears what has been opened in there (`changed`).
export function usePersonalGlow(path: string) {
  const { userId } = useSession();
  useEffect(() => {
    if (!userId) return;
    const prefix = "cyphers.seen." + userId + ".";
    const root = document.documentElement;
    const paint = (name: Shortcut | typeof BOOKMARK, stamp: number, first?: number) => {
      try {
        const key = prefix + name;
        const active = name !== BOOKMARK && path === links[name];
        const last = localStorage.getItem(key);
        if (last === null || active) localStorage.setItem(key, seenTo(last, stamp, first));
        const fresh = last !== null && stamp > Number(last);
        root.toggleAttribute("data-new-" + name, fresh && (name === BOOKMARK ? SAVED_PAGES.includes(path) : !active));
      } catch { /* Indicators are optional when storage is disabled. */ }
    };
    const saved = () => {
      paint("saved", newestBookmark());
      paint(BOOKMARK, newestBookmark());
    };
    const dates = () => {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const iso = new Date(+today - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      // the calendar keeps its colours in the same list (kept-store.ts, isDateRow): those are not dates
      const days = kept.all().filter((d) => !/^[bsc]-/.test(d.id));
      // (a new phone has seen up to yesterday: a date that falls today is worth its light there too)
      paint("calendar", days.reduce((max, d) => Math.max(max, Date.parse(d.updated) || 0, d.iso === iso ? +today : 0), 0), +today - 1);
    };
    const numbers = () => {
      let entered = 0;
      try { entered = Number(localStorage.getItem(prefix + "entered")) || 0; } catch { return; }
      paint("dex", entered, entered); // entered in this browser or not at all: nothing old can arrive
      paint("caught", dex.all().reduce((max, d) => Math.max(max, Date.parse(d.updated || d.added) || 0), 0));
    };
    const record = () => {
      try { localStorage.setItem(prefix + "entered", String(Date.now())); } catch { return; }
      numbers();
    };
    const changed = (e: StorageEvent) => {
      if (!e.key?.startsWith(prefix)) return;
      saved(); dates(); numbers();
    };
    const off = [savedPhrases.subscribe(saved), kept.subscribe(dates), dex.subscribe(numbers)];
    saved(); dates(); numbers();
    window.addEventListener("cyphers:dex-entered", record);
    window.addEventListener("storage", changed);
    document.addEventListener("visibilitychange", dates);
    const midnight = setInterval(dates, 60_000);
    return () => {
      off.forEach(stop => stop());
      clearInterval(midnight);
      window.removeEventListener("cyphers:dex-entered", record);
      window.removeEventListener("storage", changed);
      document.removeEventListener("visibilitychange", dates);
      for (const name of [...Object.keys(links), BOOKMARK]) root.removeAttribute("data-new-" + name);
    };
  }, [path, userId]);
}
