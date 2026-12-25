import { useSyncExternalStore } from "react";
import type { Density } from "@/lib/year/items";
import type { Layer } from "@/lib/year/types";

/*
 * How the member likes the Year ahead laid out: the tab, the density and
 * the layers, whether they put the invitation to pick colours away, and
 * whether Colours was left open with brands still to confirm (the colours
 * themselves follow their account: look-store.ts). Preferences only,
 * nothing personal, so like the Legion view switch it stays out of the wipe
 * lists. Kept under cyphers.year.view.v1.
 */

export type YearTab = "calendar" | "agenda" | "text";
export type YearView = { tab: YearTab | null; density: Density; layers: Record<Layer, boolean>; /** "Not now" was pressed on the invitation to pick colours. */ notNow: boolean; /** Colours is open with ticked brands not kept yet: a reload opens it again, or the calendar would lose the colours it was wearing (which ones: drafts.ts). */ setup: boolean };

const KEY = "cyphers.year.view.v1";
export const LAYERS: Layer[] = ["numbers", "moon", "planets", "eclipses", "holidays", "mine"];
const DEFAULT: YearView = { tab: null, density: "key", layers: { numbers: true, moon: true, planets: true, eclipses: true, holidays: true, mine: true }, notNow: false, setup: false };

let cached: YearView | null = null;
const listeners = new Set<() => void>();

function load(): YearView {
  if (cached) return cached;
  if (typeof window === "undefined") return DEFAULT;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<YearView>;
    const tab = raw.tab === "calendar" || raw.tab === "agenda" || raw.tab === "text" ? raw.tab : null;
    const density = raw.density === "all" ? "all" : "key";
    const layers = { ...DEFAULT.layers };
    if (raw.layers && typeof raw.layers === "object") for (const l of LAYERS) if (typeof raw.layers[l] === "boolean") layers[l] = raw.layers[l];
    cached = { tab, density, layers, notNow: raw.notNow === true, setup: raw.setup === true };
  } catch {
    cached = DEFAULT;
  }
  return cached;
}

export function setYearView(patch: Partial<YearView>) {
  const was = load();
  if ((Object.keys(patch) as (keyof YearView)[]).every((k) => patch[k] === was[k])) return;
  cached = { ...was, ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(cached));
  } catch {
    // the page keeps it
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useYearView(): YearView {
  return useSyncExternalStore(subscribe, load, () => DEFAULT);
}
