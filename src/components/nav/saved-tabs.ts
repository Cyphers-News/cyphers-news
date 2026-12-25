import type { IconName } from "@/lib/nav";

/**
 * Saved, the one place for what you keep: six tabs, always the same six in the same order,
 * three of phrases and then three of numbers. The pages behind them kept
 * their old addresses, so old links still land; this list is what makes them
 * one place, and the head (SavedPlace.tsx) draws its bar from it on all of
 * them. "Index" is the public one, every number and what it means; your own
 * number book is "My numbers". Nothing is imported here but a type, so a test
 * can read the list as it is (tests/saved-nav.test.mjs).
 */
export type SavedTabId = "history" | "published" | "bookmarks" | "numbers" | "index" | "cyphers";

/** The three pages the six tabs are on. */
export type SavedPage = "/saved" | "/diary" | "/almanac";

export type SavedTab = {
  id: SavedTabId;
  label: string;
  page: SavedPage;
  /** What ?view= asks for on that page; the page opens on the tab without one. */
  view?: string;
  half: "phrases" | "numbers";
  icon: IconName;
};

export const SAVED_TABS: SavedTab[] = [
  { id: "history", label: "History", page: "/saved", half: "phrases", icon: "history" },
  { id: "published", label: "Published", page: "/saved", view: "published", half: "phrases", icon: "published" },
  { id: "bookmarks", label: "Bookmarks", page: "/saved", view: "bookmarks", half: "phrases", icon: "bookmark" },
  { id: "numbers", label: "My numbers", page: "/diary", half: "numbers", icon: "dex" },
  { id: "index", label: "Index", page: "/almanac", half: "numbers", icon: "index" },
  { id: "cyphers", label: "Cyphers", page: "/almanac", view: "cyphers", half: "numbers", icon: "cryptogram" },
];

/** What a visitor who is not signed in sees of them: the public Index and its cyphers. */
export const PUBLIC_TABS = SAVED_TABS.filter((t) => t.page === "/almanac");

/** A tab's own address. */
export const savedHref = (t: SavedTab) => (t.view ? `${t.page}?view=${t.view}` : t.page);

export const savedTab = (id: SavedTabId): SavedTab => SAVED_TABS.find((t) => t.id === id) ?? SAVED_TABS[0];

/** The way in for someone who is not signed in, and back to this very tab afterwards, its ?view= with it. */
export const logInTo = (id: SavedTabId) => `/login?next=${encodeURIComponent(savedHref(savedTab(id)))}`;
export const joinFrom = (id: SavedTabId) => `/signup?next=${encodeURIComponent(savedHref(savedTab(id)))}`;

/** A count in the room a phone's tab has beside its drawing: 999, 1.8k, 12k. Never more than there are. */
export function shortCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${Math.floor(n / 100) / 10}k`;
  return n < 1_000_000 ? `${Math.floor(n / 1000)}k` : `${Math.floor(n / 100_000) / 10}m`;
}

/** The tab a page shows, with what its ?view= asks for; a word it does not know opens the page on its first tab. */
export function savedTabOf(page: SavedPage, view: string | null): SavedTabId {
  const here = SAVED_TABS.filter((t) => t.page === page);
  return (here.find((t) => t.view !== undefined && t.view === view) ?? here[0]).id;
}
