import { useSyncExternalStore } from "react";

/*
 * Collections the member makes of their saved readings ("Dreams", "For Mum"),
 * kept in this browser only, apart from the readings themselves: the saved
 * readings (cyphers.reports.v1) keep their format and their account sync,
 * and never learn about these. A collection holds reading ids. A reading
 * that is no longer saved (removed on another device, or let go at the cap)
 * just drops out of view; its id is tidied away when the member removes the
 * reading here, and never sooner, so one that the account sync brings back
 * a moment later is still in its collections.
 */

export type Collection = { id: string; name: string; ids: string[] };
export const COLLECTION_NAME_MAX = 40;
export const COLLECTIONS_MAX = 40;

const KEY = "cyphers.reports.collections.v1";
const EMPTY: Collection[] = [];
let cached: Collection[] | null = null;
const listeners = new Set<() => void>();

/** Only well-formed collections come back from storage: anything else is left out rather than trusted. */
function clean(raw: unknown): Collection[] {
  if (!Array.isArray(raw)) return [];
  const out: Collection[] = [];
  for (const c of raw) {
    if (!c || typeof c !== "object") continue;
    const { id, name, ids } = c as Record<string, unknown>;
    if (typeof id !== "string" || !id || typeof name !== "string" || !name.trim() || !Array.isArray(ids)) continue;
    out.push({ id, name: name.trim().slice(0, COLLECTION_NAME_MAX), ids: [...new Set(ids.filter((x): x is string => typeof x === "string" && x.length > 0))] });
  }
  return out.slice(0, COLLECTIONS_MAX);
}

function load(): Collection[] {
  if (cached) return cached;
  if (typeof window === "undefined") return EMPTY;
  try {
    cached = clean(JSON.parse(window.localStorage.getItem(KEY) ?? "[]"));
  } catch {
    cached = [];
  }
  return cached;
}

function write(next: Collection[]) {
  cached = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // keep in memory
  }
  listeners.forEach((l) => l());
}

/** Another tab changed them: read them again. */
function onStorage(e: StorageEvent) {
  if (e.key !== KEY && e.key !== null) return;
  cached = null;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  if (listeners.size === 0 && typeof window !== "undefined") window.addEventListener("storage", onStorage);
  listeners.add(l);
  return () => {
    listeners.delete(l);
    if (listeners.size === 0 && typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const collections = {
  all: load,
  subscribe,
  /**
   * Makes a collection, or finds the one already called that (names are
   * matched without case), and puts any readings given in it. Null when the
   * name is empty or there are already as many as can be kept.
   */
  create(name: string, ids: string[] = []): Collection | null {
    const n = name.trim().replace(/\s+/g, " ").slice(0, COLLECTION_NAME_MAX);
    if (!n) return null;
    const all = load();
    const found = all.find((c) => sameName(c.name, n));
    if (found) {
      if (ids.length) collections.put(found.id, ids, true);
      return found;
    }
    if (all.length >= COLLECTIONS_MAX) return null;
    const c: Collection = { id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: n, ids: [...new Set(ids)] };
    write([...all, c]);
    return c;
  },
  /** False when the name is empty or another collection has it. */
  rename(id: string, name: string): boolean {
    const n = name.trim().replace(/\s+/g, " ").slice(0, COLLECTION_NAME_MAX);
    const all = load();
    if (!n || all.some((c) => c.id !== id && sameName(c.name, n))) return false;
    write(all.map((c) => (c.id === id ? { ...c, name: n } : c)));
    return true;
  },
  /** Lets the collection go; the readings in it stay saved. */
  remove(id: string) {
    write(load().filter((c) => c.id !== id));
  },
  /** Puts the readings in the collection (`on`) or takes them out. */
  put(id: string, ids: string[], on: boolean) {
    const these = new Set(ids);
    write(load().map((c) => (c.id !== id ? c : on ? { ...c, ids: [...new Set([...c.ids, ...ids])] } : { ...c, ids: c.ids.filter((x) => !these.has(x)) })));
  },
  /** Takes readings that were removed out of every collection. */
  forget(ids: string[]) {
    const gone = new Set(ids);
    const all = load();
    if (!all.some((c) => c.ids.some((x) => gone.has(x)))) return;
    write(all.map((c) => ({ ...c, ids: c.ids.filter((x) => !gone.has(x)) })));
  },
};

export function useCollections(): Collection[] {
  return useSyncExternalStore(subscribe, load, () => EMPTY);
}
