import { useSyncExternalStore } from "react";
import { isPack, PACK_IDS, RENAMED_PACKS, type PackId } from "@/lib/nav";

/**
 * Which starterpack the site is in (PACKS in lib/nav.ts): the mode word by
 * the logo goes round them, and the Spine opens the one that is on. Kept in localStorage under
 * cyphers:mode so the calculator's full page loads, and a return visit, find
 * it as it was left; the root layout marks <html data-mode> from it before
 * the first paint, and the calculator's menu row reads the same key. Read
 * through useSyncExternalStore so the server render and the first client
 * render agree (Decoder), after which the stored mode applies. A renamed
 * pack (Esoteric) reads as what it became (Mystic); anything else unknown
 * reads as Decoder.
 */
const KEY = "cyphers:mode";
const EVENT = "cyphers:mode";

function stored(): PackId {
  try {
    const raw = window.localStorage.getItem(KEY);
    const v = raw ? (RENAMED_PACKS[raw] ?? raw) : raw;
    return isPack(v) ? v : "decoder";
  } catch {
    return "decoder";
  }
}

let mode: PackId = typeof window !== "undefined" ? stored() : "decoder";

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    mode = stored();
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function setMode(next: PackId) {
  if (mode === next) return;
  mode = next;
  document.documentElement.setAttribute("data-mode", next);
  try {
    window.localStorage.setItem(KEY, next);
  } catch {
    // private mode or storage full: the mode still holds for this page
  }
  window.dispatchEvent(new Event(EVENT));
}

/** The mode as the store holds it now: the stored one from the first client render on, where the hook may still be on the server's Decoder. */
export function modeNow(): PackId {
  return mode;
}

/*
 * Which packs the ◆ button flips through (Settings › Appearance): all of them
 * unless some are switched off, kept in this browser under cyphers:packs-skip
 * as the list of those left out. At least one always stays in. The ▾ list
 * still offers every pack; this only shortens the round.
 */
const SKIP_KEY = "cyphers:packs-skip";
const SKIP_EVENT = "cyphers:packs-skip";

function storedSkips(): PackId[] {
  try {
    const raw = window.localStorage.getItem(SKIP_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    const skips = Array.isArray(list) ? PACK_IDS.filter((p) => list.includes(p)) : [];
    return skips.length < PACK_IDS.length ? skips : [];
  } catch {
    return [];
  }
}

let skipped: PackId[] = typeof window !== "undefined" ? storedSkips() : [];
let inCycle: PackId[] = PACK_IDS.filter((p) => !skipped.includes(p));

function subscribeCycle(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== SKIP_KEY) return;
    skipped = storedSkips();
    inCycle = PACK_IDS.filter((p) => !skipped.includes(p));
    onChange();
  };
  window.addEventListener(SKIP_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(SKIP_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** Put a pack in the ◆ button's round, or take it out; the last one in stays in. */
export function setPackInCycle(id: PackId, on: boolean) {
  const next = on ? skipped.filter((p) => p !== id) : PACK_IDS.filter((p) => p === id || skipped.includes(p));
  if (next.length >= PACK_IDS.length) return;
  skipped = next;
  inCycle = PACK_IDS.filter((p) => !skipped.includes(p));
  try {
    if (skipped.length) window.localStorage.setItem(SKIP_KEY, JSON.stringify(skipped));
    else window.localStorage.removeItem(SKIP_KEY);
  } catch {
    // private mode or storage full: the choice still holds for this page
  }
  window.dispatchEvent(new Event(SKIP_EVENT));
}

/** The packs the ◆ button flips through, in order. */
export function usePacksInCycle(): PackId[] {
  return useSyncExternalStore(
    subscribeCycle,
    () => inCycle,
    () => PACK_IDS,
  );
}

/** The next pack round (Decoder, Legion, Mystic, CCRU, Encoder, Researcher, and back), passing over any switched off. */
export function cycleMode() {
  const at = PACK_IDS.indexOf(mode);
  for (let step = 1; step <= PACK_IDS.length; step++) {
    const next = PACK_IDS[(at + step) % PACK_IDS.length];
    if (!skipped.includes(next)) return setMode(next);
  }
}

export function useMode(): PackId {
  return useSyncExternalStore(
    subscribe,
    () => mode,
    () => "decoder",
  );
}
