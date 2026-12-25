import { useSyncExternalStore } from "react";
import type { Report } from "./common";

/**
 * Reports the member kept, in this browser and, signed in, in their account
 * too (src/lib/account-lists/). `editedAt` is set when the text changes after
 * saving (a note added to a logged tarot reading) and goes again once the
 * account has the change; `was` is how it read before, for when another
 * device changed it meanwhile. `savedAt` stays the moment it was saved.
 *
 * Up to SAVED_MAX are kept: saving one more lets the oldest go, here and
 * (as a removal) in the account. The merge the sync arrives at is never cut,
 * so nothing the member kept is dropped by syncing; past the cap the account
 * refuses the newest and they stay in the browser, which the library says.
 */
export const SAVED_MAX = 200;
export type Saved = { id: string; kind: string; title: string; subtitle: string; savedAt: string; text: string; editedAt?: string; was?: { title: string; text: string } };

const KEY = "cyphers.reports.v1";
let cached: Saved[] | null = null;
const listeners = new Set<() => void>();
const EMPTY: Saved[] = [];

function load(): Saved[] {
  if (cached) return cached;
  if (typeof window === "undefined") return EMPTY;
  try {
    cached = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as Saved[];
  } catch {
    cached = [];
  }
  return cached;
}

function write(next: Saved[]) {
  cached = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // keep in memory
  }
  listeners.forEach((l) => l());
}

export function reportText(r: Report): string {
  const lines = [r.title.toUpperCase(), r.subtitle, ""];
  for (const s of r.sections) {
    lines.push(s.heading, "-".repeat(s.heading.length));
    for (const p of s.paragraphs ?? []) lines.push(p, "");
    if (s.table) {
      lines.push(s.table.head.join(" | "));
      for (const row of s.table.rows) lines.push(row.join(" | "));
      lines.push("");
    }
    for (const b of s.bullets ?? []) lines.push(`- ${b}`);
    if (s.bullets?.length) lines.push("");
  }
  lines.push(`Saved from cyphers.news on ${new Date().toLocaleDateString("en-GB")}.`);
  return lines.join("\n");
}

function subscribe(l: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cached = null;
    l();
  };
  listeners.add(l);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Puts a new reading first. At the cap, or over it (a merge with a full
 * account keeps the extra here), exactly one goes: the oldest. Cutting to
 * the cap would make one save delete every extra from the account.
 */
function keep(s: Saved) {
  const all = load();
  write([s, ...(all.length >= SAVED_MAX ? all.slice(0, -1) : all)]);
}

export const saved = {
  all: load,
  /** The list as the browser holds it now: another tab may have written it since. */
  reread() {
    cached = null;
    return load();
  },
  subscribe,
  /** The merge the account sync arrived at, newest first, whole. */
  replace(next: Saved[]) {
    write([...next].sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt)));
  },
  add(r: Report): Saved {
    const s: Saved = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, kind: r.kind, title: r.title, subtitle: r.subtitle, savedAt: new Date().toISOString(), text: reportText(r) };
    keep(s);
    return s;
  },
  addText(kind: string, title: string, subtitle: string, text: string): Saved {
    const s: Saved = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, kind, title, subtitle, savedAt: new Date().toISOString(), text };
    keep(s);
    return s;
  },
  /** Changes a kept report's title, subtitle or text in place. */
  edit(id: string, patch: Partial<Pick<Saved, "title" | "subtitle" | "text">>) {
    const now = new Date().toISOString();
    write(load().map((s) => (s.id === id ? { ...s, ...patch, editedAt: now, was: s.editedAt ? s.was : { title: s.title, text: s.text } } : s)));
  },
  remove(id: string) {
    write(load().filter((s) => s.id !== id));
  },
  /** Removes the reports named, and only those. */
  removeMany(ids: string[]) {
    const gone = new Set(ids);
    write(load().filter((s) => !gone.has(s.id)));
  },
  clear() {
    write([]);
  },
};

export function useSaved(): Saved[] {
  return useSyncExternalStore(subscribe, load, () => EMPTY);
}
