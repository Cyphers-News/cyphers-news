"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * How a member's Numogram looks: every colour, shape, layer and word on it,
 * kept in this browser so the page opens the way they left it, and small
 * enough to travel in a link (?look=).
 */

export type SyKey = "0::9" | "1::8" | "2::7" | "3::6" | "4::5";
/** cosmic: balls of energy that turn into planets (the slider over the stage); glass: the first lit spheres. */
export type OrbStyle = "cosmic" | "glass" | "ring" | "disc";
export type Motion = "pointer" | "drift" | "still";
export type Inner = "planet" | "particle" | "none";
export type Focus = "all" | "torque" | "warp" | "plex";

export type Show = {
  title: boolean;
  grid: boolean;
  currents: boolean;
  currentNames: boolean;
  bonds: boolean;
  demons: boolean;
  channels: boolean;
  gates: boolean;
  zoneNums: boolean;
  systems: boolean;
  pandemonium: boolean;
};

export type Look = {
  preset: string;
  lights: Record<SyKey, string>;
  gate: string;
  field: string;
  ink: string;
  hue: number;
  orb: OrbStyle;
  zoneSize: number;
  line: number;
  filaments: 1 | 3 | 5;
  glow: number;
  depth: number;
  /** neon energy running along the currents and channels */
  flow: boolean;
  /** how strong the flow runs, 0 to 1 */
  flowPower: number;
  motion: Motion;
  inner: Inner;
  focus: Focus;
  show: Show;
  title: string;
  caption: string;
};

const SHOW_ALL: Show = {
  title: true,
  grid: true,
  currents: true,
  currentNames: true,
  bonds: true,
  demons: true,
  channels: true,
  gates: true,
  zoneNums: true,
  systems: true,
  pandemonium: false,
};

const BASE: Omit<Look, "preset" | "lights" | "gate" | "field" | "ink"> = {
  hue: 0,
  orb: "cosmic",
  zoneSize: 1,
  line: 1,
  filaments: 3,
  glow: 0.6,
  depth: 0.6,
  flow: true,
  flowPower: 0.6,
  motion: "pointer",
  inner: "planet",
  focus: "all",
  show: SHOW_ALL,
  title: "The Numogram",
  caption: "Decimal Labyrinth · ten zones, five syzygies",
};

/**
 * Ready-made looks. Signal is the one decided for the site: one light per
 * syzygy (3::6 lime, 2::7 mint, 1::8 cyan, 4::5 ice, 0::9 white) with silver
 * gates. Paper is for printing on a home printer.
 */
export const PRESETS: { id: string; label: string; look: Pick<Look, "lights" | "gate" | "field" | "ink"> & Partial<Look> }[] = [
  {
    id: "signal",
    label: "Signal",
    look: { lights: { "3::6": "#a2ff57", "2::7": "#5dffb4", "1::8": "#3ae1da", "4::5": "#8fc8ff", "0::9": "#f2f6f4" }, gate: "#c3ccd1", field: "#040706", ink: "#eef3ef" },
  },
  {
    id: "ice",
    label: "Ice",
    look: { lights: { "3::6": "#d8f6ff", "2::7": "#9fe7ff", "1::8": "#5fc8ff", "4::5": "#3a8dff", "0::9": "#ffffff" }, gate: "#a9bccb", field: "#030912", ink: "#e9f4ff" },
  },
  {
    id: "monolith",
    label: "Monolith",
    look: { lights: { "3::6": "#ffffff", "2::7": "#d9dfe2", "1::8": "#b6c0c5", "4::5": "#939ea4", "0::9": "#f4f4f4" }, gate: "#7d878c", field: "#050505", ink: "#f2f2f2", orb: "ring" },
  },
  {
    id: "blueprint",
    label: "Blueprint",
    look: { lights: { "3::6": "#ffffff", "2::7": "#cfe6ff", "1::8": "#a8d2ff", "4::5": "#86bfff", "0::9": "#ffffff" }, gate: "#d6e8ff", field: "#0a2a4a", ink: "#ffffff", orb: "ring", glow: 0.15 },
  },
  {
    id: "crimson",
    label: "Crimson",
    look: { lights: { "3::6": "#ff2d48", "2::7": "#ff5a6e", "1::8": "#ff8c99", "4::5": "#ffc2c9", "0::9": "#ffffff" }, gate: "#c9c3c4", field: "#070304", ink: "#fff0f1" },
  },
  {
    id: "paper",
    label: "Paper",
    look: { lights: { "3::6": "#2f7d0c", "2::7": "#0f7d55", "1::8": "#0b6f78", "4::5": "#1f4fa8", "0::9": "#1b1d1c" }, gate: "#5f686d", field: "#f6f4ee", ink: "#0c0e0d", glow: 0, orb: "disc" },
  },
];

export const DEFAULT_LOOK: Look = { ...BASE, preset: "signal", ...PRESETS[0].look } as Look;

export function presetLook(id: string, keep?: Look): Look {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0];
  // a preset sets the colours (and the shape it was made for); words and layers stay as the member left them
  const base = keep ?? DEFAULT_LOOK;
  return { ...base, orb: "cosmic", glow: BASE.glow, hue: 0, ...p.look, preset: p.id, show: base.show, title: base.title, caption: base.caption };
}

// ------------------------------------------------------------- colour maths

function hexToHsl(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`;
}

/** A colour turned `deg` round the wheel, lightness and strength kept. */
export function shiftHue(hex: string, deg: number): string {
  if (!deg) return hex;
  const [h, s, l] = hexToHsl(hex);
  return hslToHex((((h + deg) % 360) + 360) % 360, s, l);
}

/** Lighter or darker by `amt` (-1 to 1) of the way to white or black. */
export function tone(hex: string, amt: number): string {
  const [h, s, l] = hexToHsl(hex);
  return hslToHex(h, s, amt >= 0 ? l + (1 - l) * amt : l * (1 + amt));
}

/** Whether dark or light text reads better on this colour. */
export function inkOn(hex: string): "dark" | "light" {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0;
  const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return lum > 0.55 ? "dark" : "light";
}

/** The five lights as drawn: the member's colours turned by the colour glider. */
export function lightsOf(look: Look): Record<SyKey, string> {
  const out = {} as Record<SyKey, string>;
  for (const k of Object.keys(look.lights) as SyKey[]) out[k] = shiftHue(look.lights[k], look.hue);
  return out;
}

// --------------------------------------------------------------- the store

const KEY = "cyphers.numogram.look.v1";
const EVENT = "cyphers:numogram-look";

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

const read = () => window.localStorage.getItem(KEY) ?? "";

/** Keeps only fields a Look has, with the right kinds, over the default: a stale or hand-edited saved look cannot break the page. */
export function cleanLook(raw: unknown): Look {
  if (!raw || typeof raw !== "object") return DEFAULT_LOOK;
  const r = raw as Partial<Look>;
  const out: Look = { ...DEFAULT_LOOK, show: { ...DEFAULT_LOOK.show }, lights: { ...DEFAULT_LOOK.lights } };
  const hex = (v: unknown) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
  const num = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
  if (typeof r.preset === "string") out.preset = r.preset.slice(0, 20);
  if (r.lights && typeof r.lights === "object") for (const k of Object.keys(out.lights) as SyKey[]) if (hex(r.lights[k])) out.lights[k] = r.lights[k];
  if (hex(r.gate)) out.gate = r.gate!;
  if (hex(r.field)) out.field = r.field!;
  if (hex(r.ink)) out.ink = r.ink!;
  if (num(r.hue, 0, 360)) out.hue = r.hue!;
  // "sphere" was the default before the energy-and-planets zones: a look saved then opens on the new ones
  if (r.orb === "cosmic" || r.orb === "glass" || r.orb === "ring" || r.orb === "disc") out.orb = r.orb;
  else if ((r.orb as unknown) === "sphere") out.orb = "cosmic";
  if (num(r.zoneSize, 0.7, 1.25)) out.zoneSize = r.zoneSize!;
  if (num(r.line, 0.4, 2.5)) out.line = r.line!;
  if (r.filaments === 1 || r.filaments === 3 || r.filaments === 5) out.filaments = r.filaments;
  if (num(r.glow, 0, 1)) out.glow = r.glow!;
  if (num(r.depth, 0, 1)) out.depth = r.depth!;
  if (typeof r.flow === "boolean") out.flow = r.flow;
  if (num(r.flowPower, 0, 1)) out.flowPower = r.flowPower!;
  if (r.motion === "pointer" || r.motion === "drift" || r.motion === "still") out.motion = r.motion;
  if (r.inner === "planet" || r.inner === "particle" || r.inner === "none") out.inner = r.inner;
  if (r.focus === "all" || r.focus === "torque" || r.focus === "warp" || r.focus === "plex") out.focus = r.focus;
  if (r.show && typeof r.show === "object") for (const k of Object.keys(out.show) as (keyof Show)[]) if (typeof r.show[k] === "boolean") out.show[k] = r.show[k];
  if (typeof r.title === "string") out.title = r.title.slice(0, 60);
  if (typeof r.caption === "string") out.caption = r.caption.slice(0, 120);
  return out;
}

export function parseLook(raw: string): Look {
  if (!raw) return DEFAULT_LOOK;
  try {
    return cleanLook(JSON.parse(raw));
  } catch {
    return DEFAULT_LOOK;
  }
}

export function saveLook(look: Look) {
  window.localStorage.setItem(KEY, JSON.stringify(look));
  window.dispatchEvent(new Event(EVENT));
}

export function clearLook() {
  window.localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}

/** The member's look, and a setter that takes a patch. */
export function useLook(): [Look, (patch: Partial<Look>) => void] {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  const look = useMemo(() => parseLook(raw), [raw]);
  const set = (patch: Partial<Look>) => saveLook({ ...look, ...patch });
  return [look, set];
}

// ------------------------------------------------------------- in a link

/** The look as a URL-safe string, for ?look=. */
export function encodeLook(look: Look): string {
  const bytes = new TextEncoder().encode(JSON.stringify(look));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeLook(s: string): Look | null {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return cleanLook(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}
