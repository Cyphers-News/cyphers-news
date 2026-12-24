import { useSyncExternalStore } from "react";

/*
 * The member's Akashic notebook, kept in this browser under
 * cyphers.akashic.v1 (in the device-wipe lists, so it goes with the
 * account): the soul energy profile they fill in from their own Records
 * work or a reading, and the past lives they sense, placed on Earth's
 * timeline. Nothing here is computed or claimed by the site; it is the
 * member's own record. Account sync can follow with a table of its own,
 * once one is approved.
 */

export type Region = "africa" | "middle-east" | "europe" | "south-asia" | "east-asia" | "americas" | "oceania" | "at-sea" | "unknown";

export const REGIONS: { id: Region; label: string; c: string }[] = [
  { id: "africa", label: "Africa", c: "#ffd447" },
  { id: "middle-east", label: "Middle East", c: "#ff5a6e" },
  { id: "europe", label: "Europe", c: "#9cc8ff" },
  { id: "south-asia", label: "South Asia", c: "#ff8fc8" },
  { id: "east-asia", label: "East Asia", c: "#3ae1da" },
  { id: "americas", label: "The Americas", c: "#a2ff57" },
  { id: "oceania", label: "Oceania", c: "#6dffb8" },
  { id: "at-sea", label: "At sea / travelling", c: "#5cc8ff" },
  { id: "unknown", label: "Not sure", c: "#f6ffee" },
];
export const regionOf = (r: Region) => REGIONS.find((x) => x.id === r) ?? REGIONS[REGIONS.length - 1];

/** A life sensed: when (years, negative for BCE), where, who you were, what you sense. */
export type PastLife = { id: string; from: number; to: number; place: string; region: Region; who: string; note: string; added: string; updated: string };

export type CentreState = "" | "open" | "balanced" | "blocked";
/** One energy centre's state and note, by centre id (root, sacral… crown). */
export type Centre = { state: CentreState; note: string };

export type Block = { id: string; text: string; cleared: boolean };

export type Source = "" | "self" | "practitioner" | "intuition";

export type SoulProfile = {
  origin: string;
  gifts: string[];
  blocks: Block[];
  centres: Record<string, Centre>;
  lessons: string;
  source: Source;
  /** YYYY-MM-DD the reading was received, if given. */
  readOn: string;
  updated: string;
};

/** `held`: removed lives Undo could not put back because the log was full, kept here (not in the page) until there is room or the member lets them go. Oldest first. */
export type Akashic = { profile: SoulProfile; lives: PastLife[]; held: PastLife[] };

export const LIMITS = { lives: 200, gifts: 24, blocks: 40, text: 80, note: 2000, origin: 600, lessons: 2000, centreNote: 300 } as const;
export const YEAR_MIN = -100000;

const KEY = "cyphers.akashic.v1";
const EMPTY_PROFILE: SoulProfile = { origin: "", gifts: [], blocks: [], centres: {}, lessons: "", source: "", readOn: "", updated: "" };
const EMPTY: Akashic = { profile: EMPTY_PROFILE, lives: [], held: [] };
let cached: Akashic | null = null;
// the stored text the cache was read from: another tab (or this one, after a while with
// nothing on screen listening) may have changed it, so every read checks it first
let cachedRaw: string | null = null;
const listeners = new Set<() => void>();

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const year = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= YEAR_MIN && v <= 9999 ? v : null);
const REGION_IDS = new Set<string>(REGIONS.map((r) => r.id));
const STATES = new Set<string>(["", "open", "balanced", "blocked"]);
const SOURCES = new Set<string>(["", "self", "practitioner", "intuition"]);

function cleanLife(v: unknown): PastLife | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Partial<PastLife>;
  const from = year(r.from), to = year(r.to);
  if (typeof r.id !== "string" || !r.id || from === null || to === null) return null;
  return {
    id: r.id.slice(0, 40),
    from: Math.min(from, to),
    to: Math.max(from, to),
    place: str(r.place, LIMITS.text),
    region: REGION_IDS.has(String(r.region)) ? (r.region as Region) : "unknown",
    who: str(r.who, LIMITS.text),
    note: str(r.note, LIMITS.note),
    added: str(r.added, 40),
    updated: str(r.updated, 40),
  };
}

function cleanProfile(v: unknown): SoulProfile {
  if (!v || typeof v !== "object") return EMPTY_PROFILE;
  const r = v as Partial<SoulProfile>;
  const centres: Record<string, Centre> = {};
  if (r.centres && typeof r.centres === "object") {
    for (const [k, c] of Object.entries(r.centres).slice(0, 12)) {
      if (!c || typeof c !== "object") continue;
      const state = STATES.has(String((c as Centre).state)) ? (c as Centre).state : "";
      centres[k.slice(0, 20)] = { state, note: str((c as Centre).note, LIMITS.centreNote) };
    }
  }
  return {
    origin: str(r.origin, LIMITS.origin),
    gifts: Array.isArray(r.gifts) ? r.gifts.map((g) => str(g, LIMITS.text)).filter(Boolean).slice(0, LIMITS.gifts) : [],
    blocks: Array.isArray(r.blocks)
      ? r.blocks
          .map((b) => (b && typeof b === "object" && typeof (b as Block).id === "string" ? { id: (b as Block).id.slice(0, 40), text: str((b as Block).text, LIMITS.text), cleared: (b as Block).cleared === true } : null))
          .filter((b): b is Block => !!b && !!b.text)
          .slice(0, LIMITS.blocks)
      : [],
    centres,
    lessons: str(r.lessons, LIMITS.lessons),
    source: SOURCES.has(String(r.source)) ? (r.source as Source) : "",
    readOn: /^\d{4}-\d{2}-\d{2}$/.test(String(r.readOn)) ? String(r.readOn) : "",
    updated: str(r.updated, 40),
  };
}

function stored(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function load(): Akashic {
  if (typeof window === "undefined") return EMPTY;
  const text = stored();
  if (cached && text === cachedRaw) return cached;
  cachedRaw = text;
  try {
    const raw = JSON.parse(text ?? "null") as Partial<Akashic> | null;
    const lives = Array.isArray(raw?.lives) ? raw.lives.map(cleanLife).filter((l): l is PastLife => !!l).slice(0, LIMITS.lives) : [];
    const rawHeld: unknown[] = Array.isArray(raw?.held) ? raw.held : [];
    const held: PastLife[] = [];
    for (const h of rawHeld.map(cleanLife)) if (h && !lives.some((l) => l.id === h.id) && !held.some((x) => x.id === h.id)) held.push(h);
    cached = { profile: cleanProfile(raw?.profile), lives, held: held.slice(0, LIMITS.lives) };
  } catch {
    cached = { profile: EMPTY_PROFILE, lives: [], held: [] };
  }
  return cached;
}

function write(next: Akashic) {
  cached = { profile: next.profile, lives: [...next.lives].sort((a, b) => a.from - b.from || a.to - b.to), held: next.held ?? [] };
  try {
    const text = JSON.stringify(cached);
    window.localStorage.setItem(KEY, text);
    cachedRaw = text;
  } catch {
    // storage blocked or full: kept for this page only
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  // another tab wrote: load() sees the stored text has changed and reads it again
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);

export type LifeInput = Pick<PastLife, "from" | "to" | "place" | "region" | "who" | "note">;

export const akashic = {
  load,
  /** Adds a life; false when the log is full or the years are out of range. */
  addLife(v: LifeInput): boolean {
    const cur = load();
    if (cur.lives.length >= LIMITS.lives) return false;
    const now = new Date().toISOString();
    const life = cleanLife({ ...v, id: newId(), added: now, updated: now });
    if (!life) return false;
    write({ ...cur, lives: [...cur.lives, life] });
    return true;
  },
  updateLife(id: string, v: LifeInput): boolean {
    const cur = load();
    const old = cur.lives.find((l) => l.id === id);
    if (!old) return false;
    const life = cleanLife({ ...old, ...v, updated: new Date().toISOString() });
    if (!life) return false;
    write({ ...cur, lives: cur.lives.map((l) => (l.id === id ? life : l)) });
    return true;
  },
  /** Removes a life. The oldest held life goes straight back into the room this makes; it is returned so the page can say so. */
  removeLife(id: string): PastLife | null {
    const cur = load();
    const lives = cur.lives.filter((l) => l.id !== id);
    const back = lives.length < LIMITS.lives ? (cur.held.find((h) => h.id !== id) ?? null) : null;
    write({ ...cur, lives: back ? [...lives, back] : lives, held: cur.held.filter((h) => h.id !== back?.id) });
    return back;
  },
  /**
   * Puts a removed life back (Undo). "full" when the log is full again: the
   * life is then held in the store (a reload or another tab keeps it) until
   * there is room or the member lets it go.
   */
  restoreLife(life: PastLife): "back" | "full" {
    const cur = load();
    if (cur.lives.some((l) => l.id === life.id)) return "back";
    const others = cur.held.filter((h) => h.id !== life.id);
    if (cur.lives.length >= LIMITS.lives) {
      write({ ...cur, held: [...others, life] });
      return "full";
    }
    write({ ...cur, lives: [...cur.lives, life], held: others });
    return "back";
  },
  /** Drops one held life for good: the member chose to. */
  letGo(id: string) {
    const cur = load();
    if (cur.held.some((h) => h.id === id)) write({ ...cur, held: cur.held.filter((h) => h.id !== id) });
  },
  setProfile(patch: Partial<SoulProfile>) {
    const cur = load();
    write({ ...cur, profile: cleanProfile({ ...cur.profile, ...patch, updated: new Date().toISOString() }) });
  },
};

export function useAkashic(): Akashic {
  return useSyncExternalStore(subscribe, load, () => EMPTY);
}

/** "3100 BCE", "1347" */
export function yearLabel(y: number): string {
  return y < 0 ? `${-y} BCE` : y === 0 ? "1 BCE" : `${y}`;
}
