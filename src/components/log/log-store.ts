import { useSyncExternalStore } from "react";

/**
 * The Log: a member's own numerology journal. Every time a number finds
 * them (2:22 on the clock, a bill that comes to 333, a name that lands on a
 * date) they log it here with when, where and a note. Kept in this browser
 * under cyphers.log.v1 and, for a signed-in member, mirrored to their own
 * rows in log_entries (src/lib/account-lists/lists.ts, logSync;
 * supabase/migrations/20261215020000_log_entries.sql). Until that table
 * exists in the database nothing leaves the device and the page says so;
 * a Log kept meanwhile is the member's own and goes up once it does.
 */

export type LogKind = "clock" | "number" | "date" | "phrase" | "dream" | "note";
export type Mood = "good" | "mixed" | "hard" | "";

export type LogEntry = {
  id: string;
  /** When it was seen, local time as YYYY-MM-DDTHH:MM. */
  at: string;
  /** What was seen, as written. */
  what: string;
  /** The number in it, when there is one. */
  n: number | null;
  kind: LogKind;
  where: string;
  note: string;
  mood: Mood;
  added: string;
  updated: string;
};

export const KINDS: { id: LogKind; label: string }[] = [
  { id: "clock", label: "Clock" },
  { id: "number", label: "Number" },
  { id: "date", label: "Date" },
  { id: "phrase", label: "Phrase" },
  { id: "dream", label: "Dream" },
  { id: "note", label: "Note" },
];

const KEY = "cyphers.log.v1";
const EVENT = "cyphers:log";
const NONE: LogEntry[] = [];
export const LOG_MAX = 3000;
let list: LogEntry[] | null = null;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const KIND_IDS = new Set(KINDS.map((k) => k.id));

/** An entry as the Log keeps it, or null for one it cannot use (no id, a time in the wrong shape). */
export function cleanLogEntry(e: unknown): LogEntry | null {
  if (!e || typeof e !== "object") return null;
  const r = e as Partial<LogEntry>;
  if (typeof r.id !== "string" || !r.id || !AT.test(String(r.at))) return null;
  const n = typeof r.n === "number" && Number.isInteger(r.n) && r.n >= 0 && r.n <= 9_999_999_999 ? r.n : null;
  return {
    id: r.id.slice(0, 40),
    at: String(r.at),
    what: str(r.what, 200),
    n,
    kind: KIND_IDS.has(r.kind as LogKind) ? (r.kind as LogKind) : "note",
    where: str(r.where, 120),
    note: str(r.note, 4000),
    mood: r.mood === "good" || r.mood === "mixed" || r.mood === "hard" ? r.mood : "",
    added: str(r.added, 40),
    updated: str(r.updated, 40),
  };
}

function load(): LogEntry[] {
  if (list) return list;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    list = Array.isArray(parsed) ? parsed.map(cleanLogEntry).filter((e): e is LogEntry => !!e) : [];
  } catch {
    list = [];
  }
  return list;
}

function commit(next: LogEntry[]) {
  // newest sighting first
  list = [...next].sort((a, b) => b.at.localeCompare(a.at) || b.added.localeCompare(a.added));
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // storage blocked or full: the Log holds for this page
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

function newId() {
  const b = new Uint8Array(9);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(36).padStart(2, "0")).join("").slice(0, 16);
}

/** Local time now as YYYY-MM-DDTHH:MM, the shape a datetime-local field takes. */
export function nowLocal(d = new Date()): string {
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const log = {
  all: load,
  /** The list as the browser holds it now: another tab may have written it since. */
  reread() {
    list = null;
    return load();
  },
  subscribe,
  /**
   * The merge an account sync arrives at. Not cut at LOG_MAX: two full Logs
   * from two devices can add up to more, and cutting here would drop entries
   * the member kept (and then remove them from the account). Adding stops at
   * the cap instead.
   */
  replace(next: LogEntry[]) {
    commit(next.map(cleanLogEntry).filter((e): e is LogEntry => !!e));
  },
  add(e: Omit<LogEntry, "id" | "added" | "updated">): string | null {
    const all = load();
    if (all.length >= LOG_MAX) return null;
    const now = new Date().toISOString();
    const entry = cleanLogEntry({ ...e, id: newId(), added: now, updated: now });
    if (!entry) return null;
    commit([entry, ...all]);
    return entry.id;
  },
  edit(id: string, patch: Partial<Omit<LogEntry, "id" | "added">>) {
    const now = new Date().toISOString();
    commit(
      load().map((e) => {
        if (e.id !== id) return e;
        return cleanLogEntry({ ...e, ...patch, updated: now }) ?? e;
      }),
    );
  },
  remove(id: string) {
    commit(load().filter((e) => e.id !== id));
  },
  /** The whole Log as a file of your own. */
  exportJson(): string {
    return JSON.stringify({ kind: "cyphers-log", version: 1, entries: load() }, null, 2);
  },
  /**
   * Takes back a file this page exported. Entries already here are kept as
   * they are, an id listed twice in the file comes in once, and when the Log
   * is full the rest are left out and counted; nothing already here is ever
   * dropped.
   */
  importJson(text: string): { added: number; skipped: number } {
    const data = JSON.parse(text) as { kind?: string; entries?: unknown[] };
    if (data.kind !== "cyphers-log" || !Array.isArray(data.entries)) throw new Error("Not a Log file");
    const all = load();
    const have = new Set(all.map((e) => e.id));
    const fresh = new Map<string, LogEntry>();
    for (const raw of data.entries) {
      const e = cleanLogEntry(raw);
      if (e && !have.has(e.id) && !fresh.has(e.id)) fresh.set(e.id, e);
    }
    const kept = [...fresh.values()].slice(0, Math.max(0, LOG_MAX - all.length));
    if (kept.length) commit([...all, ...kept]);
    return { added: kept.length, skipped: fresh.size - kept.length };
  },
};

export function useLog(): LogEntry[] {
  return useSyncExternalStore(subscribe, load, () => NONE);
}
