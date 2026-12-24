import { useMobileRain, setMobileRain } from "./mobile-rain";
import { useSyncExternalStore } from "react";
import { hexToHsl, parseColour, type Hsl } from "@/lib/colour";

/**
 * The code rain's settings: which style is running, how dense and fast, and
 * its colour. The colour is either the selected cypher's (follow) or a hand
 * pick; choosing one drops the other, since both would otherwise fight over
 * the same value every frame. Kept in localStorage so the page comes back as
 * the member left it.
 */
export type RainStyle = "decode" | "matrix" | "ccru" | "snow" | "space" | "off";
export type RainState = {
  style: RainStyle;
  density: number; // 0.2 sparse … 2 heavy
  speed: number; // 0.3 slow … 2.5 fast
  hue: number; // 0–359
  sat: number; // 0–1
  picked: boolean;
  follow: boolean;
};

export const RAIN_CYCLE: RainStyle[] = ["matrix", "off", "snow", "space", "decode", "ccru"];
export const RAIN_LABEL: Record<RainStyle, string> = { decode: "Decode", matrix: "Matrix", ccru: "CCRU", snow: "Snow", space: "Void", off: "Off" };
export const RAIN_DEFAULTS: RainState = { style: "matrix", density: 0.8, speed: 1, hue: 148, sat: 0.45, picked: false, follow: true };
/** Lightness the rain is drawn at: fixed, so a bright pick can never wash out the page. */
export const RAIN_LIT = 32;

const KEY = "cyphers.rain.v1";
const EVENT = "cyphers:rain";
let state: RainState | null = null;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

function load(): RainState {
  if (state) return state;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as Partial<RainState>;
      state = {
        style: RAIN_CYCLE.includes(s.style as RainStyle) ? (s.style as RainStyle) : RAIN_DEFAULTS.style,
        density: clamp(num(s.density, RAIN_DEFAULTS.density), 0.2, 2),
        speed: clamp(num(s.speed, 1), 0.3, 2.5),
        hue: clamp(num(s.hue, RAIN_DEFAULTS.hue), 0, 359),
        sat: clamp(num(s.sat, RAIN_DEFAULTS.sat), 0, 1),
        picked: !!s.picked,
        follow: s.follow === undefined ? RAIN_DEFAULTS.follow : !!s.follow,
      };
      return state;
    }
  } catch {
    // unreadable storage: defaults
  }
  state = RAIN_DEFAULTS;
  return state;
}

function commit(next: RainState) {
  state = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage blocked: the page keeps the state in memory
  }
  window.dispatchEvent(new Event(EVENT));
}

function update(patch: Partial<RainState>) {
  commit({ ...load(), ...patch });
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  const refresh = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    state = null;
    onChange();
  };
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", refresh);
  };
}

export const rain = {
  setStyle: (style: RainStyle) => {
    update({ style });
    setMobileRain(null);
  },
  setDensity: (v: number) => update({ density: clamp(v, 0.2, 2) }),
  setSpeed: (v: number) => update({ speed: clamp(v, 0.3, 2.5) }),
  /** A hand-picked hue. Turns follow off: the two would fight otherwise. */
  setHue: (h: number) => update({ hue: clamp(Math.round(h), 0, 359), picked: true, follow: false }),
  /** The swatch: hue and saturation from the pick; lightness stays fixed so a near-white pick cannot blow out the page. */
  setColour: (hex: string) => {
    const c = hexToHsl(hex);
    update({ hue: clamp(Math.round(c.h), 0, 359), sat: clamp(c.s / 100, 0, 1), picked: true, follow: false });
  },
  setFollow: (on: boolean) => update(on ? { follow: true, picked: false } : { follow: false }),
  /** Back to the stock density, speed and colour. The style stays. */
  reset: () => update({ ...RAIN_DEFAULTS, style: load().style }),
};

export function useRain(): RainState {
  const current = useSyncExternalStore(subscribe, load, () => RAIN_DEFAULTS);
  const choice = useMobileRain();
  if (choice === "off") return { ...current, style: "off" };
  if (choice === "on" && current.style === "off") return { ...current, style: "matrix" };
  return current;
}

/** The colour the rain draws in: the selected cypher's when following, else the pick. */
export function rainColour(r: RainState, cypherColour: string | null): Hsl {
  if (r.follow && cypherColour) {
    const c = parseColour(cypherColour);
    return { h: c.h, s: c.s * 0.75, l: RAIN_LIT }; // pulled back so it reads as texture, not signal
  }
  return { h: r.hue, s: r.sat * 100, l: RAIN_LIT };
}
