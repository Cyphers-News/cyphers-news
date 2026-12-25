import { useSyncExternalStore } from "react";

/**
 * The dates a member keeps on the Dates page: a date and what it is ("Mum's
 * birthday", "the day the site launched"). Kept in this browser under
 * cyphers.dates.v1 and, for a signed-in member, saved to their account too
 * (src/lib/account-lists/); the server render and the first client render
 * see an empty list, then the stored one applies. updated is when the label
 * last changed, for the merge; older entries take it from added.
 *
 * The calendar's colours live in the same list, so they follow
 * the member to every device without a table of their own: the look ("s-look"),
 * a brand and its colour ("b-…") and a plan's own colour ("c-…"). Those are
 * not dates: useKept() leaves them out and only all(), which the account sync
 * reads, has them. src/components/year/look-store.ts reads and writes them.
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
/** What a member is told when their list is full: the colours count too, so it says so. */
export const KEPT_FULL = `Your account keeps ${MAX_KEPT} notes, dates and colours, and yours is full. Remove a few old notes to make room.`;

/** A day that exists, years 1000 to 9999 (redate refuses "2027-02-31" and half-typed "0002-03-14"). */
function realDay(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 1000 && t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** Whether a row of the list is a date or a note, and not one of the calendar's colours. */
export const isDateRow = (id: string) => !/^[bsc]-/.test(id);

/** The time of a change: now, and always after the change before it, so a device whose clock runs behind can't lose to its own older copy. */
const nowAfter = (before: string) => new Date(Math.max(Date.now(), (Date.parse(before) || 0) + 1)).toISOString();

export const kept = {
  /** Every row, the calendar's colours too: for the account sync, and for counting towards MAX_KEPT. */
  all: load,
  /** The list as the browser holds it now: another tab may have written it since. */
  reread() {
    list = null;
    return load();
  },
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
    commit(load().map((k) => (k.id === id ? { ...k, iso, updated: nowAfter(k.updated) } : k)));
  },
  relabel(id: string, label: string) {
    commit(load().map((k) => (k.id === id ? { ...k, label: label.trim().slice(0, 80), updated: nowAfter(k.updated) } : k)));
  },
  /**
   * Writes rows whose ids are given, in one change: a new one on its day, one
   * that is there keeps its day and its place. False, and nothing written,
   * when the new ones would not fit in the account's 500.
   */
  put(rows: { id: string; iso: string; label: string }[]): boolean {
    const list = load();
    const by = new Map(rows.map((r) => [r.id, r]));
    const fresh = [...by.values()].filter((r) => !list.some((k) => k.id === r.id));
    if (fresh.length && list.length + fresh.length > MAX_KEPT) return false;
    const now = Date.now();
    // each a thousandth of a second after the one before: the account hands rows back by when they were added, and all stamped alike they came back in another order
    const stamp = (nth: number) => new Date(now + nth).toISOString();
    commit([
      ...list.map((k) => {
        const r = by.get(k.id);
        return r && r.label !== k.label ? { ...k, label: r.label.slice(0, 80), updated: nowAfter(k.updated) } : k;
      }),
      ...fresh.map((r, nth) => ({ id: r.id, iso: r.iso, label: r.label.slice(0, 80), added: stamp(nth), updated: stamp(nth) })),
    ]);
    return true;
  },
  /** The merge the account sync arrived at. */
  replace(next: KeptDate[]) {
    commit(next);
  },
  remove(id: string) {
    commit(load().filter((k) => k.id !== id));
  },
};

// the dates alone, worked out once for each new list (React compares by identity)
let dates: KeptDate[] = NONE;
let datesOf: KeptDate[] | null = null;
function loadDates(): KeptDate[] {
  const rows = load();
  if (rows !== datesOf) {
    datesOf = rows;
    dates = rows.some((k) => !isDateRow(k.id)) ? rows.filter((k) => isDateRow(k.id)) : rows;
  }
  return dates;
}

/** The dates and notes, as pages list them. */
export function useKept(): KeptDate[] {
  return useSyncExternalStore(subscribe, loadDates, () => NONE);
}
