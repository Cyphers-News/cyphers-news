"use client";

import { useSyncExternalStore } from "react";

/**
 * Saved cypher combinations for Legion's publish box: a main cypher and the
 * ones tagged with it, kept in this browser so a member can switch between
 * the sets they publish with in one press. Names, not objects: a cypher that leaves
 * the engine just drops out when a combination is used.
 */
export type Combo = { id: string; main: string; tags: string[] };

const KEY = "cyphers.legion.combos.v1";
/** As many as fit on one row of chips. */
export const MAX_COMBOS = 8;
const EMPTY: Combo[] = [];

let cache: Combo[] | null = null;
const listeners = new Set<() => void>();

const isCombo = (x: unknown): x is Combo =>
  !!x && typeof x === "object" && typeof (x as Combo).id === "string" && typeof (x as Combo).main === "string" && Array.isArray((x as Combo).tags) && (x as Combo).tags.every((t) => typeof t === "string");

function read(): Combo[] {
  if (cache) return cache;
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(raw) ? raw.filter(isCombo).slice(0, MAX_COMBOS) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Combo[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // private mode or a full store: the combination lasts until the tab closes
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  // another tab saved or removed one
  const other = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    l();
  };
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", other);
  };
}

/** The same main cypher and the same tags, in any order. */
export const sameCombo = (a: Pick<Combo, "main" | "tags">, b: Pick<Combo, "main" | "tags">) =>
  a.main === b.main && a.tags.length === b.tags.length && a.tags.every((t) => b.tags.includes(t));

export const combos = {
  /** Newest first; a combination already kept is not kept twice. */
  add(main: string, tags: string[]) {
    const list = read();
    if (list.some((c) => sameCombo(c, { main, tags }))) return;
    write([{ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, main, tags }, ...list].slice(0, MAX_COMBOS));
  },
  remove(id: string) {
    write(read().filter((c) => c.id !== id));
  },
};

export function useCombos(): Combo[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
