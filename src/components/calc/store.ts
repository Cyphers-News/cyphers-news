import { useSyncExternalStore } from "react";
import { CYPHERS, DEFAULT_SET, type NumberMode } from "@/lib/cyphers/engine";
import { PACKS, nextPack, packOf, type Pack } from "@/lib/cyphers/packs";

/**
 * The calculator's state: the phrase being typed, which cyphers are on, the
 * history of queried phrases and two options. It lives at module level and in
 * localStorage, so switching to another feature and back, or reloading, keeps
 * every calculation.
 */
export type CalcState = {
  phrase: string;
  enabled: string[];
  history: string[];
  mode: NumberMode;
  newestFirst: boolean;
  breakCypher: string | null;
  /** Instant match: the history shows only phrases sharing a value with the one in the box. */
  instant: boolean;
  /** The set a member put together themselves, kept while a starter pack is on. */
  custom: string[];
  /** When the cyphers on, and the phrase, last changed on this side (ms): the calculator's bridge applies only when newer. */
  enabledAt: number;
  phraseAt: number;
};

/**
 * What the calculator writes as it is used (public/calc/platform.js, the
 * bridge): the cyphers on there and the last phrase entered, each with the
 * time it changed. Every page reads it here, so the site uses the same
 * cyphers and phrase as the calculator; whichever side changed last wins.
 */
type Bridge = { enabled?: unknown; enabledAt?: unknown; phrase?: unknown; phraseAt?: unknown };
const BRIDGE = "cyphers.calc.bridge.v1";
/** Fired by the calculator in its own window, where no storage event arrives. */
const BRIDGE_EVENT = "cyphers:calc-bridge";

const KEY = "cyphers.calc.v1";
const EVENT = "cyphers:calc";
const DEFAULTS: CalcState = {
  phrase: "",
  enabled: DEFAULT_SET,
  history: [],
  mode: "reduced",
  newestFirst: false,
  breakCypher: null,
  instant: false,
  custom: [],
  enabledAt: 0,
  phraseAt: 0,
};

let state: CalcState | null = null;

function load(): CalcState {
  if (state) return state;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<CalcState>;
      const names = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : null);
      const enabled = names(saved.enabled) ?? DEFAULTS.enabled;
      const custom = names(saved.custom) ?? [];
      state = {
        ...DEFAULTS,
        ...saved,
        enabled,
        history: names(saved.history) ?? [],
        mode: saved.mode === "off" || saved.mode === "full" ? saved.mode : "reduced",
        instant: !!saved.instant,
        // a set saved before there were packs is the member's own
        custom: custom.length ? custom : packOf(enabled) === "custom" ? enabled : [],
        enabledAt: typeof saved.enabledAt === "number" ? saved.enabledAt : 0,
        phraseAt: typeof saved.phraseAt === "number" ? saved.phraseAt : 0,
      };
      return fromBridge(state);
    }
  } catch {
    // unreadable storage: start from defaults
  }
  state = DEFAULTS;
  return fromBridge(state);
}

/** The calculator's cyphers and phrase, where they changed after this side's. */
function fromBridge(cur: CalcState): CalcState {
  let b: Bridge;
  try {
    b = JSON.parse(window.localStorage.getItem(BRIDGE) ?? "null") ?? {};
  } catch {
    return cur;
  }
  const patch: Partial<CalcState> = {};
  const enabledAt = typeof b.enabledAt === "number" ? b.enabledAt : 0;
  if (enabledAt > cur.enabledAt && Array.isArray(b.enabled)) {
    const known = new Set(CYPHERS.map((c) => c.name));
    const enabled = b.enabled.filter((n): n is string => typeof n === "string" && known.has(n));
    if (enabled.length) Object.assign(patch, remember(enabled, cur), { enabledAt });
  }
  const phraseAt = typeof b.phraseAt === "number" ? b.phraseAt : 0;
  if (phraseAt > cur.phraseAt && typeof b.phrase === "string") Object.assign(patch, { phrase: b.phrase.slice(0, 500), phraseAt });
  if (Object.keys(patch).length === 0) return cur;
  state = { ...cur, ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // the page still has it
  }
  return state;
}

function commit(next: CalcState) {
  state = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage full or blocked: the page still has the state in memory
  }
  window.dispatchEvent(new Event(EVENT));
}

function update(patch: Partial<CalcState> | ((s: CalcState) => Partial<CalcState>)) {
  const cur = load();
  const next = { ...cur, ...(typeof patch === "function" ? patch(cur) : patch) };
  // a change made here is newer than anything the calculator has said so far
  if (next.enabled !== cur.enabled) next.enabledAt = Date.now();
  if (next.phrase !== cur.phrase) next.phraseAt = Date.now();
  commit(next);
}

let watching = false;

/** Once per page: when the calculator says something new, apply it and tell every subscriber. */
function watchBridge() {
  if (watching) return;
  watching = true;
  const apply = () => {
    if (!state) return;
    const before = state;
    if (fromBridge(state) !== before) window.dispatchEvent(new Event(EVENT));
  };
  // the calculator in another tab, or under the panel this page is open in
  window.addEventListener("storage", (e) => {
    if (e.key === BRIDGE) apply();
  });
  // the calculator in this window
  window.addEventListener(BRIDGE_EVENT, apply);
}

function subscribe(onChange: () => void) {
  watchBridge();
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** The state right now, for code outside React (the history sync). */
export function getCalc(): CalcState {
  return load();
}

/** Listen for any change, outside React. Returns the unsubscribe. */
export function subscribeCalc(onChange: () => void): () => void {
  return subscribe(onChange);
}

export function useCalc(): CalcState {
  return useSyncExternalStore(subscribe, load, () => DEFAULTS);
}

// a set that is not a named pack is the member's own, and is remembered as such
const remember = (enabled: string[], s: CalcState): Partial<CalcState> => ({ enabled, custom: packOf(enabled) === "custom" ? enabled : s.custom });

const packSet = (pack: Pack, s: CalcState): Partial<CalcState> => {
  if (pack === "custom") return s.custom.length ? { enabled: s.custom } : {};
  const p = PACKS.find((x) => x.id === pack);
  return p ? { enabled: p.set } : {};
};

export const calc = {
  setPhrase: (phrase: string) => update({ phrase }),
  setEnabled: (enabled: string[]) => update((s) => remember(enabled, s)),
  toggleCypher: (name: string) =>
    update((s) => remember(s.enabled.includes(name) ? s.enabled.filter((n) => n !== name) : [...s.enabled, name], s)),
  /** Switches to a starter pack, or back to the custom set; the custom set is left as it is. */
  setPack: (pack: Pack) => update((s) => packSet(pack, s)),
  /** One press goes round: Base-4, CCRU, Custom when there is one, and back. */
  nextPack: () => update((s) => packSet(nextPack(packOf(s.enabled), s.custom.length > 0), s)),
  setMode: (mode: NumberMode) => update({ mode }),
  setNewestFirst: (newestFirst: boolean) => update({ newestFirst }),
  setBreakCypher: (breakCypher: string | null) => update({ breakCypher }),
  setInstant: (instant: boolean) => update({ instant }),
  /** Adds a phrase to the history once; a repeat moves nothing and adds nothing. */
  addPhrase: (phrase: string) =>
    update((s) => {
      const p = phrase.trim();
      if (!p || s.history.some((h) => h.toLowerCase() === p.toLowerCase())) return {};
      return { history: s.newestFirst ? [p, ...s.history] : [...s.history, p] };
    }),
  removePhrase: (phrase: string) => update((s) => ({ history: s.history.filter((h) => h !== phrase) })),
  clearHistory: () => update({ history: [] }),
  /** The history as a whole, in this order: the sync engine's merge. */
  replaceHistory: (history: string[]) => update({ history }),
  /** Everything back to how it started, history included. The custom set is kept. */
  reset: () => update((s) => ({ ...DEFAULTS, custom: s.custom })),
};
