import { useSyncExternalStore } from "react";
import type { Zodiac } from "@/lib/astro/chart";

/**
 * The birth details the astrology views share. Kept in this browser
 * (localStorage). With an account the member's own details are saved there
 * too, as they are typed (src/lib/legacy/birth-sync.ts).
 * A second record holds the other person for
 * compatibility.
 */
export type Birth = {
  name: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM, local to the zone */
  time: string;
  timeKnown: boolean;
  zone: string;
  place: string;
  lat: number | null;
  lon: number | null;
};

export type Who = "self" | "partner";

const DEFAULTS: Birth = { name: "", date: "", time: "12:00", timeKnown: true, zone: "Europe/London", place: "", lat: null, lon: null };

/** What a birth form reads and writes: one person's details. */
export type BirthStore = { load: () => Birth; subscribe: (l: () => void) => () => void; set: (patch: Partial<Birth>) => void; clear: () => void };

function makeStore(key: string): BirthStore {
  let cached: Birth | null = null;
  const listeners = new Set<() => void>();
  const load = (): Birth => {
    if (cached) return cached;
    if (typeof window === "undefined") return DEFAULTS;
    try {
      const raw = window.localStorage.getItem(key);
      cached = raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Birth>) } : DEFAULTS;
    } catch {
      cached = DEFAULTS;
    }
    return cached;
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  };
  return {
    load,
    subscribe,
    set(patch: Partial<Birth>) {
      cached = { ...load(), ...patch };
      try {
        window.localStorage.setItem(key, JSON.stringify(cached));
      } catch {
        // the page still has it
      }
      listeners.forEach((l) => l());
    },
    clear() {
      cached = DEFAULTS;
      try {
        window.localStorage.removeItem(key);
      } catch {
        // nothing to clear
      }
      listeners.forEach((l) => l());
    },
  };
}

const stores: Record<Who, ReturnType<typeof makeStore>> = {
  self: makeStore("cyphers.birth.v1"),
  partner: makeStore("cyphers.partner.v1"),
};

export const birth = stores.self;
export const partner = stores.partner;
export const storeFor = (who: Who) => stores[who];

export function useBirthOf(who: Who): Birth {
  const s = stores[who];
  return useSyncExternalStore(s.subscribe, s.load, () => DEFAULTS);
}

export function useBirth(): Birth {
  return useBirthOf("self");
}

/** Whether there is enough to draw a chart. */
export function birthComplete(b: Birth): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(b.date) && (!b.timeKnown || /^\d{2}:\d{2}$/.test(b.time));
}

export function useStoreBirth(s: BirthStore): Birth {
  return useSyncExternalStore(s.subscribe, s.load, () => DEFAULTS);
}

/*
 * Saved people: anyone else whose chart the member wants to hand, a friend, a
 * partner, family. Kept in this browser only (localStorage), like the
 * partner record; nothing about them is sent anywhere. Account sync would
 * need its own table, which is a separate decision.
 */
export type Person = { id: string; birth: Birth };

const PEOPLE_KEY = "cyphers.people.v1";
/** How many people the panel keeps. */
export const PEOPLE_MAX = 40;
let peopleCache: Person[] | null = null;
const peopleListeners = new Set<() => void>();
const NO_PEOPLE: Person[] = [];

function loadPeople(): Person[] {
  if (peopleCache) return peopleCache;
  if (typeof window === "undefined") return NO_PEOPLE;
  try {
    const raw = JSON.parse(window.localStorage.getItem(PEOPLE_KEY) ?? "[]") as Person[];
    peopleCache = Array.isArray(raw) ? raw.filter((p) => p && typeof p.id === "string").map((p) => ({ id: p.id, birth: { ...DEFAULTS, ...p.birth } })) : [];
  } catch {
    peopleCache = [];
  }
  return peopleCache;
}

function writePeople(next: Person[]) {
  peopleCache = next;
  try {
    window.localStorage.setItem(PEOPLE_KEY, JSON.stringify(next));
  } catch {
    // the page still has them
  }
  peopleListeners.forEach((l) => l());
}

function subscribePeople(l: () => void) {
  peopleListeners.add(l);
  return () => {
    peopleListeners.delete(l);
  };
}

const personStores = new Map<string, BirthStore>();

export const people = {
  list: loadPeople,
  subscribe: subscribePeople,
  /** Adds someone, from details already known or blank with the member's own zone; returns their id. */
  add(name: string, from?: Birth): string | null {
    const list = loadPeople();
    if (list.length >= PEOPLE_MAX) return null;
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    writePeople([...list, { id, birth: from ? { ...DEFAULTS, ...from } : { ...DEFAULTS, zone: birth.load().zone || DEFAULTS.zone, name } }]);
    return id;
  },
  remove(id: string) {
    writePeople(loadPeople().filter((p) => p.id !== id));
    personStores.delete(id);
    if (viewing === id) setViewing(null);
  },
  /** The birth form's store for one saved person. */
  store(id: string): BirthStore {
    const had = personStores.get(id);
    if (had) return had;
    const s: BirthStore = {
      load: () => loadPeople().find((p) => p.id === id)?.birth ?? DEFAULTS,
      subscribe: subscribePeople,
      set(patch) {
        writePeople(loadPeople().map((p) => (p.id === id ? { ...p, birth: { ...p.birth, ...patch } } : p)));
      },
      clear() {
        writePeople(loadPeople().map((p) => (p.id === id ? { ...p, birth: { ...DEFAULTS, zone: p.birth.zone, name: p.birth.name } } : p)));
      },
    };
    personStores.set(id, s);
    return s;
  },
};

export function usePeople(): Person[] {
  return useSyncExternalStore(subscribePeople, loadPeople, () => NO_PEOPLE);
}

/*
 * Whose chart the astrology views are showing: null is the member, an id is
 * a saved person. Held for the visit (moving between Chart and Transits keeps
 * it), not kept after the tab closes.
 */
let viewing: string | null = null;
const viewingListeners = new Set<() => void>();
export function setViewing(id: string | null) {
  viewing = id;
  viewingListeners.forEach((l) => l());
}
export function useViewing(): string | null {
  return useSyncExternalStore(
    (l) => {
      viewingListeners.add(l);
      return () => {
        viewingListeners.delete(l);
      };
    },
    () => viewing,
    () => null,
  );
}

/**
 * False in the server's HTML and while the page hydrates, true once the
 * browser has read what is saved here: until then a page can't tell "no
 * birth details" from "not read yet", so it shows neither.
 */
const never = () => () => {};
export function useHydrated(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}

/*
 * Tropical or sidereal: the member's choice, remembered in this browser. The
 * chart page can also show both zodiacs at once ("both"); every other page
 * reads that as tropical.
 */
export type ZodiacView = Zodiac | "both";
const ZODIAC_KEY = "cyphers.zodiac.v1";
const zodiacListeners = new Set<() => void>();
function loadView(): ZodiacView {
  try {
    const v = window.localStorage.getItem(ZODIAC_KEY);
    return v === "sidereal" || v === "both" ? v : "tropical";
  } catch {
    return "tropical";
  }
}
function loadZodiac(): Zodiac {
  return loadView() === "sidereal" ? "sidereal" : "tropical";
}
export function setZodiac(z: ZodiacView) {
  try {
    window.localStorage.setItem(ZODIAC_KEY, z);
  } catch {
    // this visit only
  }
  zodiacListeners.forEach((l) => l());
}
function subscribeZodiac(l: () => void) {
  zodiacListeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === ZODIAC_KEY && l();
  window.addEventListener("storage", onStorage);
  return () => {
    zodiacListeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}
export function useZodiac(): Zodiac {
  return useSyncExternalStore(subscribeZodiac, loadZodiac, () => "tropical");
}
/** The chart page's choice, which may be both zodiacs at once. */
export function useZodiacView(): ZodiacView {
  return useSyncExternalStore(subscribeZodiac, loadView, () => "tropical");
}

/**
 * The old "other person" of the compatibility report becomes a saved
 * person, once: compatibility now picks two people from the People list.
 * Their details move over and the old record goes, so nothing is lost and
 * there is one list. Returns the new person's id, if one was made.
 */
export function movePartnerToPeople(): string | null {
  const old = partner.load();
  if (!birthComplete(old)) return null;
  const id = people.add(old.name, old);
  if (id) partner.clear();
  return id;
}
