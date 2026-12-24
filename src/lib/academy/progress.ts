"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Academy progress: the lessons a reader has finished and their best quiz
 * score per course, kept in this browser (cyphers.academy.v1). Readers do
 * not need an account to learn; nothing is sent anywhere.
 */
export type Progress = { done: Record<string, string>; best: Record<string, { score: number; total: number; at: string }> };

const KEY = "cyphers.academy.v1";
const EVENT = "cyphers:academy";
const EMPTY: Progress = { done: {}, best: {} };

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

const read = () => window.localStorage.getItem(KEY) ?? "";

function parse(raw: string): Progress {
  if (!raw) return EMPTY;
  try {
    const p = JSON.parse(raw) as Partial<Progress>;
    return { done: p.done && typeof p.done === "object" ? p.done : {}, best: p.best && typeof p.best === "object" ? p.best : {} };
  } catch {
    return EMPTY;
  }
}

function write(p: Progress) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // storage blocked: progress holds for this page only
  }
  window.dispatchEvent(new Event(EVENT));
}

export const lessonKey = (course: string, lesson: string) => `${course}/${lesson}`;

export const academy = {
  finish(course: string, lesson: string) {
    const p = parse(read());
    const k = lessonKey(course, lesson);
    if (p.done[k]) return;
    write({ ...p, done: { ...p.done, [k]: new Date().toISOString() } });
  },
  score(course: string, score: number, total: number) {
    const p = parse(read());
    const prev = p.best[course];
    if (prev && prev.score >= score) return;
    write({ ...p, best: { ...p.best, [course]: { score, total, at: new Date().toISOString() } } });
  },
  reset() {
    window.localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(EVENT));
  },
};

export function useProgress(): Progress {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  return useMemo(() => parse(raw), [raw]);
}
