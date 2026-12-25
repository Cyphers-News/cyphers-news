import { useSyncExternalStore } from "react";

/**
 * Phrases saved from others: what a member pressed Save on, on someone
 * else's published phrase or one from the phrase database. The member's own phrases are their calculator history, a
 * different list. Kept in this browser under cyphers.saved-phrases.v1 and,
 * for a signed-in member, mirrored to their own rows in saved_phrases
 * (src/lib/account-lists/lists.ts, savedSync;
 * supabase/migrations/20261217100000_saved_phrases.sql). Until that table
 * exists in the database nothing leaves the device and the tab says so.
 * One entry per phrase, matched without regard to case.
 */

export type SavedPhrase = {
  /** The phrase in lower case: one entry per phrase, whatever its case. */
  key: string;
  phrase: string;
  /** Whose it was: a member's name, "Phrase database", or "" when not known. */
  by: string;
  added: string;
};

const KEY = "cyphers.saved-phrases.v1";
const EVENT = "cyphers:saved-phrases";
const NONE: SavedPhrase[] = [];
export const SAVED_MAX = 2000;
export const SAVED_PHRASE_MAX = 500;
let list: SavedPhrase[] | null = null;

export const keyOf = (phrase: string) => phrase.trim().toLowerCase().slice(0, SAVED_PHRASE_MAX);

/** An entry as the list keeps it, or null for one it cannot use. */
export function cleanSaved(e: unknown): SavedPhrase | null {
  if (!e || typeof e !== "object") return null;
  const r = e as Partial<SavedPhrase>;
  const phrase = typeof r.phrase === "string" ? r.phrase.trim().slice(0, SAVED_PHRASE_MAX) : "";
  if (!phrase) return null;
  return { key: keyOf(phrase), phrase, by: typeof r.by === "string" ? r.by.slice(0, 80) : "", added: typeof r.added === "string" ? r.added.slice(0, 40) : "" };
}

function load(): SavedPhrase[] {
  if (list) return list;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    list = Array.isArray(parsed) ? parsed.map(cleanSaved).filter((e): e is SavedPhrase => !!e) : [];
  } catch {
    list = [];
  }
  return list;
}

function commit(next: SavedPhrase[]) {
  // one per phrase, newest saved first
  const seen = new Set<string>();
  list = [...next].sort((a, b) => b.added.localeCompare(a.added)).filter((e) => !seen.has(e.key) && !!seen.add(e.key));
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // storage full or blocked: the list still holds for this visit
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

export const savedPhrases = {
  all: load,
  /** The list as the browser holds it now: another tab may have written it since. */
  reread() {
    list = null;
    return load();
  },
  subscribe,
  /** The merge an account sync arrives at; not cut at the cap (adding stops there instead). */
  replace(next: SavedPhrase[]) {
    commit(next.map(cleanSaved).filter((e): e is SavedPhrase => !!e));
  },
  has(phrase: string) {
    const k = keyOf(phrase);
    return load().some((e) => e.key === k);
  },
  /** False when the list is full or the phrase is empty. */
  add(phrase: string, by = ""): boolean {
    const e = cleanSaved({ phrase, by, added: new Date().toISOString() });
    const all = load();
    if (!e || all.length >= SAVED_MAX) return false;
    if (all.some((x) => x.key === e.key)) return true;
    commit([e, ...all]);
    return true;
  },
  remove(phrase: string) {
    const k = keyOf(phrase);
    commit(load().filter((e) => e.key !== k));
  },
};

/** The saved list, live; empty on the server and in the first render. */
export function useSavedPhrases(): SavedPhrase[] {
  return useSyncExternalStore(subscribe, load, () => NONE);
}
