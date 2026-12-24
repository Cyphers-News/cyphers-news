import { useSyncExternalStore } from "react";

/**
 * The dates a member keeps on the Dates page: a date and what it is ("Mum's
 * birthday", "the day the site launched"). Kept in this browser under
 * cyphers.dates.v1 and, for a signed-in member, saved to their account too
 * (src/lib/account-lists/); the server render and the first client render
 * see an empty list, then the stored one applies. updated is when the label
 * last changed, for the merge; older entries take it from added.
 */
export type KeptDate = { id: string; iso: string; label: string; added: string; updated: string };

const KEY = "cyphers.dates.v1";
const EVENT = "cyphers:dates";
const NONE: KeptDate[] = [];
let list: KeptDate[] | null = null;

function load(): KeptDate[] {
  if (list) return list;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    list = Array.isArray(parsed)
      ? parsed
          .filter((k): k is KeptDate => !!k && typeof k === "object" && typeof (k as KeptDate).iso === "string" && typeof (k as KeptDate).id === "string")
          .map((k) => {
            const added = typeof k.added === "string" ? k.added : "";
            return { id: k.id, iso: k.iso, label: typeof k.label === "string" ? k.label : "", added, updated: typeof k.updated === "string" && k.updated ? k.updated : added };
          })
      : [];
  } catch {
    list = [];
  }
  return list;
}

function commit(next: KeptDate[]) {
  list = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage blocked: the list holds for this page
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

/** The most kept dates an account holds (the table's trigger refuses more); the Year ahead calendar checks it before adding. */
export const MAX_KEPT = 500;

/** A day that exists, years 1000 to 9999 (redate refuses "2027-02-31" and half-typed "0002-03-14"). */
function realDay(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 1000 && t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

export const kept = {
  all: load,
  subscribe,
  /**
   * Keeps a date and returns its id. The Year ahead calendar's notes carry a
   * prefix on the id: "n-" for a one-off note, "y-" for one every year.
   */
  add(iso: string, label: string, prefix?: "n" | "y"): string {
    // the calendar's notes ("n-"/"y-") must land on a real day; the Dates page keeps any day, BCE ones too
    if (prefix && !realDay(iso)) return "";
    const uuid = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const id = prefix ? `${prefix}-${uuid}` : uuid;
    const now = new Date().toISOString();
    commit([...load(), { id, iso, label: label.trim().slice(0, 80), added: now, updated: now }]);
    return id;
  },
  /** Moves a kept date to another day; stamps updated so the account sync takes the move. */
  redate(id: string, iso: string) {
    if (!realDay(iso)) return;
    commit(load().map((k) => (k.id === id ? { ...k, iso, updated: new Date().toISOString() } : k)));
  },
  relabel(id: string, label: string) {
    commit(load().map((k) => (k.id === id ? { ...k, label: label.trim().slice(0, 80), updated: new Date().toISOString() } : k)));
  },
  /** The merge the account sync arrived at. */
  replace(next: KeptDate[]) {
    commit(next);
  },
  remove(id: string) {
    commit(load().filter((k) => k.id !== id));
  },
};

export function useKept(): KeptDate[] {
  return useSyncExternalStore(subscribe, load, () => NONE);
}
