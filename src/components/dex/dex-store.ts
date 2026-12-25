import { useSyncExternalStore } from "react";

/**
 * The numbers you have caught, and for each what it means to you: part of My
 * numbers, which was called the Dex (the names here and in the account stay).
 * Kept in this browser under cyphers.dex.v1 and, for a signed-in member,
 * saved to their account too (src/lib/account-lists/), where only they can
 * read it. The server render and the first client render see an empty list,
 * then the stored one applies.
 */
export type DexEntry = { n: number; title: string; notes: string; added: string; updated: string };

const KEY = "cyphers.dex.v1";
const EVENT = "cyphers:dex";
const NONE: DexEntry[] = [];
/** How many add() lets in. A merge with the account can hold more (the extra stay in this browser), so nothing else cuts the list. */
const MAX = 2000;
let list: DexEntry[] | null = null;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

function load(): DexEntry[] {
  if (list) return list;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    list = Array.isArray(parsed)
      ? parsed
          .filter((e): e is DexEntry => !!e && typeof e === "object" && Number.isInteger((e as DexEntry).n) && (e as DexEntry).n >= 0)
          .map((e) => ({ n: e.n, title: str(e.title, 80), notes: str(e.notes, 4000), added: str(e.added, 40), updated: str(e.updated, 40) }))
      : [];
  } catch {
    list = [];
  }
  return list;
}

function commit(next: DexEntry[]) {
  list = [...next].sort((a, b) => a.n - b.n);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // storage blocked or full: the list holds for this page
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    list = null;
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export const dex = {
  all: load,
  /** The list as the browser holds it now: another tab may have written it since. */
  reread() {
    list = null;
    return load();
  },
  subscribe,
  /** The merge the account sync arrived at, whole: cutting it would drop numbers caught here, or delete the account's own rows. */
  replace(next: DexEntry[]) {
    commit(next);
  },
  /** Catches a number; one already caught stays as it is. */
  add(n: number) {
    if (!Number.isInteger(n) || n < 0 || n > 9_999_999) return;
    const all = load();
    if (all.some((e) => e.n === n) || all.length >= MAX) return;
    const now = new Date().toISOString();
    commit([...all, { n, title: "", notes: "", added: now, updated: now }]);
  },
  edit(n: number, patch: Partial<Pick<DexEntry, "title" | "notes">>) {
    const now = new Date().toISOString();
    commit(load().map((e) => (e.n === n ? { ...e, title: patch.title !== undefined ? patch.title.slice(0, 80) : e.title, notes: patch.notes !== undefined ? patch.notes.slice(0, 4000) : e.notes, updated: now } : e)));
  },
  remove(n: number) {
    commit(load().filter((e) => e.n !== n));
  },
  /** All of them as a file of your own. */
  exportJson(): string {
    return JSON.stringify({ kind: "cyphers-dex", version: 1, entries: load() }, null, 2);
  },
};

export function useDex(): DexEntry[] {
  return useSyncExternalStore(subscribe, load, () => NONE);
}
