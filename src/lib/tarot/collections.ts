import { useSyncExternalStore } from "react";

/**
 * Collections of kept tarot readings, named by the member ("Work stuff",
 * "Him", "New year"). Kept in this browser only, under a key of their own:
 * the readings themselves stay in the tarot log (log.ts, a saved report each)
 * exactly as they were, and a collection only holds their ids. So deleting a
 * collection never deletes a reading, a reading can sit in several
 * collections, and a reading deleted from the log simply drops out (the log
 * calls forget(); an id whose reading went some other way is ignored).
 */
export type TarotCollection = { id: string; name: string; readings: string[]; at: string };

const KEY = "cyphers.tarot.collections.v1";
/** The longest name a collection can have. */
export const COLLECTION_NAME_MAX = 40;
/** How many collections one browser keeps. */
export const COLLECTIONS_MAX = 60;

let cached: TarotCollection[] | null = null;
const listeners = new Set<() => void>();
const NONE: TarotCollection[] = [];

/** Only what looks like a collection is read back, so a damaged key can't break the log. */
function clean(raw: unknown): TarotCollection[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c): c is TarotCollection => !!c && typeof c.id === "string" && typeof c.name === "string" && Array.isArray(c.readings))
    .map((c) => ({ id: c.id, name: c.name.slice(0, COLLECTION_NAME_MAX), readings: [...new Set(c.readings.filter((r) => typeof r === "string"))], at: typeof c.at === "string" ? c.at : "" }));
}

function load(): TarotCollection[] {
  if (cached) return cached;
  if (typeof window === "undefined") return NONE;
  try {
    cached = clean(JSON.parse(window.localStorage.getItem(KEY) ?? "[]"));
  } catch {
    cached = [];
  }
  return cached;
}

function write(next: TarotCollection[]) {
  cached = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // the page still has them
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  // another tab changed them: read them again
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cached = null;
    l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

const tidy = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, COLLECTION_NAME_MAX);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const change = (id: string, fn: (c: TarotCollection) => TarotCollection) => write(load().map((c) => (c.id === id ? fn(c) : c)));

export const tarotCollections = {
  all: load,
  /**
   * Makes a collection (with a first reading in it, if one is named) and
   * returns its id. A name already in use goes to that collection instead of
   * making a second one; null when the name is empty or the shelf is full.
   */
  create(name: string, reading?: string): string | null {
    const n = tidy(name);
    if (!n) return null;
    const had = load().find((c) => same(c.name, n));
    if (had) {
      if (reading) tarotCollections.add(had.id, reading);
      return had.id;
    }
    if (load().length >= COLLECTIONS_MAX) return null;
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    write([...load(), { id, name: n, readings: reading ? [reading] : [], at: new Date().toISOString() }]);
    return id;
  },
  /** A new name; an empty one, or one another collection has, leaves it as it was. Returns whether it changed. */
  rename(id: string, name: string): boolean {
    const n = tidy(name);
    if (!n || load().some((c) => c.id !== id && same(c.name, n))) return false;
    change(id, (c) => ({ ...c, name: n }));
    return true;
  },
  /** Deletes the collection only: its readings stay in the log. */
  remove(id: string) {
    write(load().filter((c) => c.id !== id));
  },
  add(id: string, reading: string) {
    change(id, (c) => (c.readings.includes(reading) ? c : { ...c, readings: [reading, ...c.readings] }));
  },
  /** Takes a reading out of one collection (it stays in the log). */
  take(id: string, reading: string) {
    change(id, (c) => ({ ...c, readings: c.readings.filter((r) => r !== reading) }));
  },
  /** A reading deleted from the log leaves every collection it was in. */
  forget(reading: string) {
    if (!load().some((c) => c.readings.includes(reading))) return;
    write(load().map((c) => ({ ...c, readings: c.readings.filter((r) => r !== reading) })));
  },
};

/** Every collection, oldest first (the order they were made in). */
export function useTarotCollections(): TarotCollection[] {
  return useSyncExternalStore(subscribe, load, () => NONE);
}
