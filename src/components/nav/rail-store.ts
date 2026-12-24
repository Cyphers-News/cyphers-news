import { useSyncExternalStore } from "react";

/**
 * Whether the Spine is on the site's pages, and whether a phone has it out.
 *
 * On a screen 768px wide or more the rail stays on every site page until
 * its ‹ is pressed; the top bar's › brings it back. The choice is kept in
 * localStorage, and the root layout marks <html data-rail="closed"> from it
 * before the first paint, so the page never jumps. The widths follow from
 * that mark in CSS (globals.css): the full rail from 1,180px, its icons
 * below that, nothing on a phone. On a phone the rail is a drawer the top
 * bar's › pulls out over the page (html.railDrawer), gone again on the next
 * page, a press outside it or Escape.
 *
 * The calculator's page keeps its own pop-out list (sidebar-store.ts), so
 * the calculator looks as it always has until its arrow is pressed.
 */
const KEY = "cyphers:rail";
const EVENT = "cyphers:rail";

type RailState = { closed: boolean; drawer: boolean };
let state: RailState = { closed: false, drawer: false };
if (typeof window !== "undefined") {
  try {
    state = { closed: window.localStorage.getItem(KEY) === "closed", drawer: false };
  } catch {
    // storage unavailable: the rail is on
  }
}

function emit() {
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** Put the rail away (closed) or back (open), and remember it. */
export function setRailClosed(closed: boolean) {
  if (state.closed === closed) return;
  state = { ...state, closed };
  if (closed) document.documentElement.setAttribute("data-rail", "closed");
  else document.documentElement.removeAttribute("data-rail");
  try {
    if (closed) window.localStorage.setItem(KEY, "closed");
    else window.localStorage.removeItem(KEY);
  } catch {
    // private mode or storage full: the choice still holds for this page
  }
  emit();
}

/** Pull the rail out over a phone's page, or put it back. */
export function setRailDrawer(drawer: boolean) {
  if (state.drawer === drawer) return;
  state = { ...state, drawer };
  document.documentElement.classList.toggle("railDrawer", drawer);
  emit();
}

/** True on a phone, where the rail is a drawer rather than a column. */
export function railIsDrawer(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
}

/** The top bar's arrow: a drawer on a phone, else the rail back on (or away). */
export function toggleRail() {
  if (railIsDrawer()) setRailDrawer(!state.drawer);
  else setRailClosed(!state.closed);
}

const SERVER: RailState = { closed: false, drawer: false };

export function useRail(): RailState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER,
  );
}

/*
 * The Spine's group of pages in every pack opens and folds on its heading,
 * like a pack. Folded is kept in localStorage, and the root layout marks
 * <html data-every="closed"> from it before the first paint, so the rail
 * arrives as it was left; the CSS reads the mark.
 */
const EVERY_KEY = "cyphers:every";
const EVERY_EVENT = "cyphers:every";

let everyOpen = true;
if (typeof window !== "undefined") {
  try {
    everyOpen = window.localStorage.getItem(EVERY_KEY) !== "closed";
  } catch {
    // storage unavailable: the group is open
  }
}

function subscribeEvery(onChange: () => void) {
  window.addEventListener(EVERY_EVENT, onChange);
  return () => window.removeEventListener(EVERY_EVENT, onChange);
}

/** Open the group in every pack if it is folded, fold it if it is open, and remember it. */
export function toggleEvery() {
  everyOpen = !everyOpen;
  if (everyOpen) document.documentElement.removeAttribute("data-every");
  else document.documentElement.setAttribute("data-every", "closed");
  try {
    if (everyOpen) window.localStorage.removeItem(EVERY_KEY);
    else window.localStorage.setItem(EVERY_KEY, "closed");
  } catch {
    // private mode or storage full: the choice still holds for this page
  }
  window.dispatchEvent(new Event(EVERY_EVENT));
}

/** True while the group in every pack is open. */
export function useEveryOpen(): boolean {
  return useSyncExternalStore(
    subscribeEvery,
    () => everyOpen,
    () => true,
  );
}

/*
 * The pack that is on can be folded too: a press on its own heading folds
 * it, a press on another pack's heading turns that one on and opens it.
 * Folded is kept in localStorage, and the root layout marks
 * <html data-packs="closed"> from it before the first paint.
 */
const PACKS_KEY = "cyphers:packs";
const PACKS_EVENT = "cyphers:packs";

let packsOpen = true;
if (typeof window !== "undefined") {
  try {
    packsOpen = window.localStorage.getItem(PACKS_KEY) !== "closed";
  } catch {
    // storage unavailable: the pack is open
  }
}

function subscribePacks(onChange: () => void) {
  window.addEventListener(PACKS_EVENT, onChange);
  return () => window.removeEventListener(PACKS_EVENT, onChange);
}

/** Open or fold the pack that is on, and remember it. */
export function setPacksOpen(open: boolean) {
  if (open === packsOpen) return;
  packsOpen = open;
  if (open) document.documentElement.removeAttribute("data-packs");
  else document.documentElement.setAttribute("data-packs", "closed");
  try {
    if (open) window.localStorage.removeItem(PACKS_KEY);
    else window.localStorage.setItem(PACKS_KEY, "closed");
  } catch {
    // private mode or storage full: the choice still holds for this page
  }
  window.dispatchEvent(new Event(PACKS_EVENT));
}

/** True while the pack that is on is open in the Spine. */
export function usePacksOpen(): boolean {
  return useSyncExternalStore(
    subscribePacks,
    () => packsOpen,
    () => true,
  );
}
