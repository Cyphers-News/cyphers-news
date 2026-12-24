"use client";

import { useSyncExternalStore } from "react";
import type { Film, Segment } from "./types";

/*
 * Films wrapped in the video store by somebody who is not signed in, and
 * the segments they wrote: kept in their own browser and seen by nobody
 * else. A member's go on the shelves for everyone instead (shared.ts). The
 * key is personal, so it is on the lists that clear a browser when an
 * account is deleted (device-wipe.ts, and ACCOUNT_DEVICE_KEYS in
 * public/auth/profile-features.js).
 */

const KEY = "cyphers.movies.v1";
const MOST_TAPES = 60;
const MOST_PARTS = 24;

export type Mine = {
  /** Newest first. */
  tapes: (Film & { at: string })[];
  /** By article title. */
  parts: Record<string, Segment[]>;
};

const NONE: Mine = { tapes: [], parts: {} };
let now: Mine = NONE;
/** The stored text `now` was read from: when another tab has written since, they differ. */
let from: string | null | undefined;
const listeners = new Set<() => void>();

function read(): Mine {
  let text: string | null;
  try {
    text = window.localStorage.getItem(KEY);
  } catch {
    // refused: what there is, is in this page
    return now;
  }
  if (text === from) return now;
  from = text;
  try {
    const raw = JSON.parse(text ?? "null") as Partial<Mine> | null;
    now = raw && Array.isArray(raw.tapes) && raw.parts && typeof raw.parts === "object" ? { tapes: raw.tapes.filter((t) => t && typeof t.wiki === "string" && typeof t.title === "string"), parts: raw.parts } : NONE;
  } catch {
    now = NONE;
  }
  return now;
}

/** False when the browser would not keep it: it is there until the page is closed, and no longer. */
function write(next: Mine): boolean {
  now = next;
  let kept = true;
  try {
    const text = JSON.stringify(next);
    window.localStorage.setItem(KEY, text);
    from = text;
  } catch {
    kept = false;
  }
  listeners.forEach((l) => l());
  return kept;
}

export const mine = {
  /** Keeps a film, newest first. What its article says is asked for again each time, so it is not kept. False when the browser refused. */
  keep(film: Film): boolean {
    const m = read();
    const kept = { ...film, segments: [], record: undefined, at: new Date().toISOString() };
    return write({ ...m, tapes: [kept, ...m.tapes.filter((t) => t.wiki !== film.wiki)].slice(0, MOST_TAPES) });
  },
  drop(wiki: string) {
    const m = read();
    write({ ...m, tapes: m.tapes.filter((t) => t.wiki !== wiki) });
  },
  /** False when the browser refused. */
  addPart(wiki: string, part: Segment): boolean {
    const m = read();
    return write({ ...m, parts: { ...m.parts, [wiki]: [...(m.parts[wiki] ?? []), { ...part, yours: true }].slice(-MOST_PARTS) } });
  },
  dropPart(wiki: string, i: number) {
    const m = read();
    const parts = { ...m.parts, [wiki]: (m.parts[wiki] ?? []).filter((_, k) => k !== i) };
    if (!parts[wiki].length) delete parts[wiki];
    write({ ...m, parts });
  },
};

export function useMine(): Mine {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      const other = (e: StorageEvent) => {
        if (e.key === KEY || e.key === null) l();
      };
      window.addEventListener("storage", other);
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", other);
      };
    },
    read,
    () => NONE,
  );
}
