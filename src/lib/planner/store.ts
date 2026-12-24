import { useSyncExternalStore } from "react";

/**
 * The planner: where you are now, where you want to get, and the goals in
 * between with their check-ins. Kept in this browser (localStorage) and, for a
 * signed-in member, mirrored to the profile and planner_goals by sync.ts.
 */
export type Mood = 1 | 2 | 3 | 4 | 5;
export type Checkin = { at: string; note: string; mood: Mood | null };
export type Goal = {
  id: string;
  title: string;
  note: string;
  /** YYYY-MM-DD, or null for no date. */
  targetDate: string | null;
  createdAt: string;
  updatedAt: string;
  doneAt: string | null;
  checkins: Checkin[];
};
export type Plan = { now: string; aim: string; textAt: string | null; goals: Goal[] };

export const MAX_TEXT = 2000;
export const MAX_TITLE = 200;
export const MAX_GOALS = 60;

const KEY = "cyphers.planner.v1";
const EMPTY: Plan = { now: "", aim: "", textAt: null, goals: [] };
let cached: Plan | null = null;
const listeners = new Set<() => void>();

const nowIso = () => new Date().toISOString();

/** A uuid, so a goal kept here before the table existed is pushed under the same id. */
export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, "0");
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-${((8 + Math.floor(Math.random() * 4)).toString(16) + hex().slice(1))}-${hex()}${hex()}${hex()}`;
}

function load(): Plan {
  if (cached) return cached;
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    cached = raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<Plan>) } : EMPTY;
  } catch {
    cached = EMPTY;
  }
  return cached;
}

function write(next: Plan) {
  cached = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // the page still has it
  }
  listeners.forEach((l) => l());
}

function patchGoal(id: string, fn: (g: Goal) => Goal) {
  const p = load();
  write({ ...p, goals: p.goals.map((g) => (g.id === id ? { ...fn(g), updatedAt: nowIso() } : g)) });
}

export const planner = {
  load,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  setText(patch: { now?: string; aim?: string }) {
    const p = load();
    write({ ...p, now: (patch.now ?? p.now).slice(0, MAX_TEXT), aim: (patch.aim ?? p.aim).slice(0, MAX_TEXT), textAt: nowIso() });
  },
  addGoal(title: string, targetDate: string | null, note = ""): Goal | null {
    const t = title.trim().slice(0, MAX_TITLE);
    if (!t) return null;
    const p = load();
    if (p.goals.length >= MAX_GOALS) return null;
    const at = nowIso();
    const g: Goal = { id: newId(), title: t, note: note.trim().slice(0, MAX_TEXT), targetDate: targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate) ? targetDate : null, createdAt: at, updatedAt: at, doneAt: null, checkins: [] };
    write({ ...p, goals: [...p.goals, g] });
    return g;
  },
  updateGoal(id: string, patch: Partial<Pick<Goal, "title" | "note" | "targetDate">>) {
    patchGoal(id, (g) => ({
      ...g,
      title: (patch.title ?? g.title).trim().slice(0, MAX_TITLE) || g.title,
      note: (patch.note ?? g.note).slice(0, MAX_TEXT),
      targetDate: patch.targetDate === undefined ? g.targetDate : patch.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.targetDate) ? patch.targetDate : null,
    }));
  },
  checkIn(id: string, note: string, mood: Mood | null) {
    patchGoal(id, (g) => ({ ...g, checkins: [...g.checkins, { at: nowIso(), note: note.trim().slice(0, MAX_TEXT), mood }].slice(-500) }));
  },
  setDone(id: string, on: boolean) {
    patchGoal(id, (g) => ({ ...g, doneAt: on ? nowIso() : null }));
  },
  removeGoal(id: string) {
    const p = load();
    write({ ...p, goals: p.goals.filter((g) => g.id !== id) });
  },
  /** The merge the sync arrived at. Timestamps are kept as given. */
  replace(plan: Plan) {
    write(plan);
  },
};

export function usePlanner(): Plan {
  return useSyncExternalStore(planner.subscribe, load, () => EMPTY);
}

export const isOpen = (g: Goal) => g.doneAt === null;
