"use client";

import { memo, type CSSProperties, type KeyboardEvent, type Ref } from "react";
import { CHANNELS, CURRENTS, GATES, LEMURS, PLANETS, SYZYGIES, ZONES, ZONE_LORE, at, head, labelAt, lemurFor, span, syzygyOf, tangent, type Curve, type Pair } from "@/lib/numogram/model";
import { inkOn, lightsOf, tone, type Look, type SyKey } from "@/lib/numogram/look";
import type { Art } from "@/lib/numogram/bodies";
import s from "./numogram.module.css";

/**
 * The Numogram drawn as layers (field, regions, currents, flow, links,
 * gates, zones, labels). The 3D stage puts each in its own sheet at its own
 * depth; the poster (print and download) stacks them in one flat SVG. Same
 * drawing either way, so what you tilt is what you print, except the flow,
 * which moves and so lives on the stage alone.
 *
 * On the stage the drawing floats free on the page: a dark field is not
 * drawn at all (no card behind it). A light field, which is paper, is still
 * drawn as a sheet.
 */

export type Part = "field" | "regions" | "currents" | "flow" | "links" | "gates" | "zones" | "labels";
/** The poster's layers, back to front. */
export const PARTS: Part[] = ["field", "regions", "currents", "links", "gates", "zones", "labels"];
/** The stage's layers, back to front: the poster's and the moving flow. */
export const STAGE_PARTS: Part[] = ["field", "regions", "currents", "flow", "links", "gates", "zones", "labels"];

export const WIDTH = 800;
const HEADER = 130;
export const PLATE_H = 1150;
const FOOTER = 350;

/** Where the plate starts (below the title, when there is one) and the poster's full height. */
export function sizeOf(look: Look) {
  const top = look.show.title ? HEADER : 0;
  return { top, h: top + PLATE_H + (look.show.pandemonium ? FOOTER : 0) };
}

/** dim: how far the rest sits back, when not all the way (so the structure round a pair or a few picked zones still reads) */
type Lit = { zones: Set<number>; sy: Set<string>; gates: Set<number>; dim?: number } | null;

/** No zones picked: one array for all, so a memoised drawing is not redrawn for a new empty one. */
export const NO_ZONES: readonly number[] = [];

/** A zone with what belongs to it: its twin, its current's tractor zone, its gate and the gates that run into it. */
function litZone(z: number): Lit {
  const sy = syzygyOf(z);
  const cur = Math.abs(sy.b - sy.a);
  const gates = new Set<number>([z, ...GATES.filter((g) => g.to === z && g.zone !== 0).map((g) => g.zone)]);
  return { zones: new Set([z, 9 - z, cur]), sy: new Set([sy.key]), gates };
}

/**
 * Zones picked one by one: each lights alone; a current or a bond lights only when both
 * its twins are picked, a gate's channel only when both its ends are.
 */
function litPicked(sel: readonly number[]): Lit {
  const on = new Set(sel);
  return {
    zones: on,
    sy: new Set(SYZYGIES.filter((x) => on.has(x.a) && on.has(x.b)).map((x) => x.key)),
    gates: new Set(GATES.filter((g) => on.has(g.zone) && on.has(g.to)).map((g) => g.zone)),
    dim: 0.26,
  };
}

/**
 * What stays lit: the zones picked; else a hovered zone with its twin,
 * current and gates; else a decoded pair, the two zones alone (and their
 * current when they are twins); else one region. Everything else sits back.
 */
function litFor(look: Look, sel: readonly number[], pair: Pair | null, hover: number | null): Lit {
  if (sel.length) return litPicked(sel);
  if (pair) {
    if (pair.b === null || pair.b === pair.a) return litZone(pair.a);
    const twins = pair.a + pair.b === 9;
    return { zones: new Set([pair.a, pair.b]), sy: new Set(twins ? [syzygyOf(pair.a).key] : []), gates: new Set(), dim: twins ? undefined : 0.4 };
  }
  if (hover !== null) return litZone(hover);
  if (look.focus === "all") return null;
  const zones = look.focus === "torque" ? [1, 2, 4, 5, 7, 8] : look.focus === "warp" ? [3, 6] : [0, 9];
  return { zones: new Set(zones), sy: new Set(SYZYGIES.filter((x) => x.sys === look.focus).map((x) => x.key)), gates: new Set(zones) };
}

const DIM = 0.14;
const DISPLAY: CSSProperties = { fontFamily: "var(--font-display)" };
const MONO: CSSProperties = { fontFamily: "var(--font-mono)" };
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A filament: the current's own curve, pushed sideways along its normal, so five can share one route without drifting. */
function offsetD(p: Curve, off: number, n = 36) {
  let d = "";
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const q = at(p, t);
    const tn = tangent(p, t);
    // fan the filaments in at both ends so the bundle leaves and arrives as one
    const squeeze = Math.min(1, Math.sin(Math.PI * t) * 2.2);
    d += `${i ? "L" : "M"}${(q.x - tn.y * off * squeeze).toFixed(1)} ${(q.y + tn.x * off * squeeze).toFixed(1)}`;
  }
  return d;
}

const filamentOffsets = (look: Look) => (look.filaments === 1 ? [0] : look.filaments === 3 ? [-5, 0, 5] : [-9, -4.5, 0, 4.5, 9]);

// Hand-placed words, in plate units, clear of the paths around them.
const DEMON_AT: Record<string, { x: number; y: number; anchor: "start" | "end" }> = {
  "3::6": { x: 212, y: 84, anchor: "end" },
  "2::7": { x: 668, y: 366, anchor: "start" },
  "1::8": { x: 464, y: 730, anchor: "start" },
  "4::5": { x: 98, y: 468, anchor: "end" },
  "0::9": { x: 340, y: 1004, anchor: "end" },
};

// ------------------------------------------------------------- the regions

/**
 * The three regions as bands right across the grid: each starts at a faint line in
 * its own light, Warp's lime, the Torque's teal, Plex's silver, and is washed
 * faintly in it below. The Torque, the time-circuit, is the inside: ruled
 * finer and scanned like a running simulation. Warp above it and Plex below
 * are the outside, open space with stars. (This inside and outside is the
 * site's own picture of the structure: the Torque's three currents close
 * into one cycle, while Warp and Plex each loop back on themselves.)
 */
const WARP_Y = 22;
const TORQUE_Y = 208;
const PLEX_Y = 884;
const inTorque = (y: number) => y > TORQUE_Y && y < PLEX_Y;
type Region = "warp" | "torque" | "plex";
const BANDS: { key: Region; y: number; to: number; sy: SyKey }[] = [
  { key: "warp", y: WARP_Y, to: TORQUE_Y, sy: "3::6" },
  { key: "torque", y: TORQUE_Y, to: PLEX_Y, sy: "1::8" },
  { key: "plex", y: PLEX_Y, to: PLATE_H, sy: "0::9" },
];
/** How far the bands run past the plate's sides on the open grid, so they cross the whole of it. */
const RUN = 4000;

/** Where a gate's channel crosses out of the Torque: Gates 3, 15 and 36, from Zones 2, 5 and 8 out to 3, 6 and 9. */
const BREACHES = CHANNELS.flatMap((ch) => {
  if (ch.self) return [];
  const p = ch.path as Curve;
  const out: { key: string; value: number; x: number; y: number; up: boolean }[] = [];
  let prev = inTorque(p.y0);
  for (let i = 1; i <= 240; i++) {
    const q = at(p, i / 240);
    const now = inTorque(q.y);
    if (now !== prev) {
      const up = Math.abs(q.y - TORQUE_Y) < Math.abs(q.y - PLEX_Y);
      out.push({ key: `${ch.gate.zone}-${i}`, value: ch.gate.value, x: q.x, y: up ? TORQUE_Y : PLEX_Y, up });
    }
    prev = now;
  }
  return out;
});

/** The outside's stars: the same ones every time, none in the Torque. */
const STARS = (() => {
  let a = 1997;
  const rnd = () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
  const out: { x: number; y: number; r: number; o: number; tw: boolean; d: number }[] = [];
  for (let i = 0; i < 400 && out.length < 150; i++) {
    const x = rnd() * WIDTH;
    const y = rnd() * PLATE_H;
    const r = 0.45 + Math.pow(rnd(), 3) * 1.5;
    const o = 0.18 + rnd() * 0.6;
    const tw = rnd() < 0.16;
    const d = rnd() * 4;
    if (y > TORQUE_Y - 8 && y < PLEX_Y + 8) continue;
    out.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, r: Math.round(r * 100) / 100, o: Math.round(o * 100) / 100, tw, d: Math.round(d * 100) / 100 });
  }
  return out;
})();

// ------------------------------------------------------------------- defs

export function PlateDefs({ look, idp, wide = false }: { look: Look; idp: string; wide?: boolean }) {
  const L = lightsOf(look);
  const blur = 2 + look.glow * 9;
  const lightField = inkOn(look.field) === "dark";
  const { top } = sizeOf(look);
  return (
    <defs>
      <radialGradient id={`${idp}-vig`} cx="50%" cy="46%" r="78%">
        <stop offset="0%" stopColor={tone(look.field, lightField ? 0.3 : 0.07)} />
        <stop offset="100%" stopColor={tone(look.field, lightField ? -0.06 : -0.6)} />
      </radialGradient>
      <pattern id={`${idp}-grid`} width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M40 0H0V40" fill="none" stroke={look.ink} strokeOpacity="0.07" strokeWidth="1" />
      </pattern>
      {/* the inside: a fine grid, a coarse one (both on the open grid's own lines), and scanlines */}
      <pattern id={`${idp}-sim`} width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M20 0H0V20" fill="none" stroke={look.ink} strokeOpacity="0.05" strokeWidth="1" />
      </pattern>
      <pattern id={`${idp}-simMajor`} width="200" height="200" patternUnits="userSpaceOnUse">
        <path d="M200 0H0V200" fill="none" stroke={look.ink} strokeOpacity="0.1" strokeWidth="1" />
      </pattern>
      <pattern id={`${idp}-scan`} width="4" height="4" patternUnits="userSpaceOnUse">
        <rect width="4" height="1.2" fill={look.ink} fillOpacity="0.035" />
      </pattern>
      {/* the three bands: each washed in its region's light, strongest under its line */}
      {BANDS.map((b) => (
        <linearGradient key={b.key} id={`${idp}-band-${b.key}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={b.y} y2={b.to}>
          <stop offset="0%" stopColor={L[b.sy]} stopOpacity="0.13" />
          <stop offset="30%" stopColor={L[b.sy]} stopOpacity="0.05" />
          <stop offset="100%" stopColor={L[b.sy]} stopOpacity="0.02" />
        </linearGradient>
      ))}
      {/* the outside: a haze in each region's light */}
      <radialGradient id={`${idp}-nebWarp`}>
        <stop offset="0%" stopColor={L["3::6"]} stopOpacity="0.2" />
        <stop offset="55%" stopColor={L["3::6"]} stopOpacity="0.06" />
        <stop offset="100%" stopColor={L["3::6"]} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${idp}-nebPlex`}>
        <stop offset="0%" stopColor={L["0::9"]} stopOpacity="0.13" />
        <stop offset="55%" stopColor={L["0::9"]} stopOpacity="0.04" />
        <stop offset="100%" stopColor={L["0::9"]} stopOpacity="0" />
      </radialGradient>
      <clipPath id={`${idp}-outside`}>
        {/* Warp above the Torque and Plex below it; on the open grid they run on past the edges */}
        <path d={wide ? `M${-RUN} ${-RUN}H${WIDTH + RUN}V${TORQUE_Y}H${-RUN}ZM${-RUN} ${PLEX_Y}H${WIDTH + RUN}V${PLATE_H + RUN}H${-RUN}Z` : `M0 ${-top}H${WIDTH}V${TORQUE_Y}H0ZM0 ${PLEX_Y}H${WIDTH}V${PLATE_H}H0Z`} />
      </clipPath>
      {ZONES.map((z) => {
        const c = L[z.sy as SyKey];
        return (
          <radialGradient key={z.n} id={`${idp}-orb-${z.n}`} cx="40%" cy="34%" r="70%" fx="33%" fy="27%">
            <stop offset="0%" stopColor={tone(c, 0.8)} />
            <stop offset="40%" stopColor={c} />
            <stop offset="100%" stopColor={tone(c, -0.75)} />
          </radialGradient>
        );
      })}
      {ZONES.map((z) => {
        const c = L[z.sy as SyKey];
        return (
          <radialGradient key={z.n} id={`${idp}-halo-${z.n}`}>
            <stop offset="0%" stopColor={c} stopOpacity="0.9" />
            <stop offset="32%" stopColor={c} stopOpacity="0.45" />
            <stop offset="62%" stopColor={c} stopOpacity="0.12" />
            <stop offset="100%" stopColor={c} stopOpacity="0" />
          </radialGradient>
        );
      })}
      <filter id={`${idp}-glow`} x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation={blur} result="b" />
        <feMerge>
          <feMergeNode in="b" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id={`${idp}-soft`} x="-80%" y="-80%" width="260%" height="260%">
        <feGaussianBlur stdDeviation={blur * 1.8} />
      </filter>
    </defs>
  );
}

// ------------------------------------------------------------------ layers

type PartProps = {
  part: Part;
  look: Look;
  /** the zones picked, each on its own */
  sel: readonly number[];
  /** a zone pointed at, lit with its twin, current and gates while nothing is picked */
  hover?: number | null;
  idp: string;
  /** on the stage: no card behind it, and the moving things move */
  live?: boolean;
  /** the zones: solid balls (-1), balls of energy (0), planets (1) */
  form?: number;
  /** the painted energy and planets (bodies.ts), as they come */
  art?: Art | null;
  /** two zones a name (or two) decoded to: lit, ringed, their Lemur's span drawn */
  pair?: Pair | null;
  onPick?: (zone: number) => void;
};

export function PlatePart({ part, look, sel, hover = null, idp, live, form: dial = 0, art, pair = null, onPick }: PartProps) {
  const L = lightsOf(look);
  const { top, h } = sizeOf(look);
  const lit = litFor(look, sel, pair, hover);
  const dim = lit?.dim ?? DIM;
  const show = look.show;
  // a decoded pair of different zones, while no zone is picked over it: not twins, a span is drawn with the Lemur's name on it; twins have their bond, and get the name only when the demons' names are off
  const two = !sel.length && pair && pair.b !== null && pair.b !== pair.a ? { a: pair.a, b: pair.b, lemur: lemurFor(pair.a, pair.b)! } : null;
  const spanned = two && two.a + two.b !== 9 ? { curve: span(two.a, two.b), lemur: two.lemur } : null;
  const named = spanned ?? (two && !show.demons ? { curve: CURRENTS.find((c) => c.sy.key === syzygyOf(two.a).key)!.bond, lemur: two.lemur } : null);
  const ringed = (z: number) => sel.includes(z) || (!sel.length && (pair ? pair.a === z || pair.b === z : hover === z));
  const glow = look.glow > 0 ? `url(#${idp}-glow)` : undefined;

  if (part === "field") {
    // a dark field on the stage is the page itself; a light one is paper, and stays a sheet
    // on the stage the grid under it is the field, so no sheet; the poster is a sheet whatever its colour
    const sheet = !live;
    const rx = live ? 26 : 0;
    return (
      <g>
        {sheet && (
          <>
            <rect width={WIDTH} height={h} rx={rx} fill={look.field} />
            <rect width={WIDTH} height={h} rx={rx} fill={`url(#${idp}-vig)`} />
            {/* with the regions on, the grid belongs to the inside alone */}
            {show.grid && !show.systems && <rect width={WIDTH} height={h} rx={rx} fill={`url(#${idp}-grid)`} />}
          </>
        )}
        {show.title && <line x1="60" x2="740" y1={top - 6} y2={top - 6} stroke={look.ink} strokeOpacity="0.14" />}
        {show.pandemonium && <line x1="60" x2="740" y1={top + PLATE_H} y2={top + PLATE_H} stroke={look.ink} strokeOpacity="0.14" />}
      </g>
    );
  }

  if (part === "regions") {
    if (!show.systems) return null;
    const on = (k: string) => (look.focus === "all" || look.focus === k ? 1 : 0.3);
    const inside = L["1::8"];
    // on the open grid the bands cross the whole of it; on the poster, the sheet
    const x0 = live ? -RUN : 0;
    const x1 = live ? WIDTH + RUN : WIDTH;
    const across = (y: number, to: number) => `M${x0} ${y}H${x1}V${to}H${x0}Z`;
    return (
      <g transform={`translate(0 ${top})`}>
        {/* the three bands, each from its line in its own light */}
        {BANDS.map((b) => (
          <g key={b.key} opacity={on(b.key)}>
            <path d={across(b.y, live && b.key === "plex" ? PLATE_H + RUN : b.to)} fill={`url(#${idp}-band-${b.key})`} />
            <path d={`M${x0} ${b.y}H${x1}`} stroke={L[b.sy]} strokeOpacity="0.1" strokeWidth="9" />
            <path d={`M${x0} ${b.y}H${x1}`} stroke={L[b.sy]} strokeOpacity="0.55" strokeWidth="1.2" />
          </g>
        ))}

        {/* the outside: open space, Warp above and Plex below */}
        <g clipPath={`url(#${idp}-outside)`}>
          <ellipse cx="330" cy="96" rx="430" ry="270" fill={`url(#${idp}-nebWarp)`} opacity={on("warp")} />
          <ellipse cx="402" cy="1002" rx="410" ry="260" fill={`url(#${idp}-nebPlex)`} opacity={on("plex")} />
          <g fill={look.ink}>
            {STARS.map((st, i) => (
              <circle key={i} cx={st.x} cy={st.y} r={st.r} opacity={st.o} className={live && st.tw ? s.twinkle : undefined} style={live && st.tw ? { animationDelay: `${-st.d}s` } : undefined} />
            ))}
          </g>
        </g>

        {/* the inside: the time-circuit, running like a simulation */}
        <g opacity={on("torque")}>
          {show.grid && (
            <>
              <path d={across(TORQUE_Y, PLEX_Y)} fill={`url(#${idp}-sim)`} />
              {/* the open grid draws its own heavy lines */}
              {!live && <path d={across(TORQUE_Y, PLEX_Y)} fill={`url(#${idp}-simMajor)`} />}
            </>
          )}
          <path d={across(TORQUE_Y, PLEX_Y)} fill={`url(#${idp}-scan)`} />
          <text x={400} y={TORQUE_Y + 52} textAnchor="middle" fontSize="30" letterSpacing="9" fill={inside} opacity="0.92" style={DISPLAY}>
            TORQUE
          </text>
          <text x={400} y={TORQUE_Y + 69} textAnchor="middle" fontSize="9.5" letterSpacing="2.4" fill={look.ink} opacity="0.6" style={MONO}>
            INSIDE · THE TIME-CIRCUIT
          </text>
          <circle cx={356} cy={TORQUE_Y + 84} r="3.2" fill={inside} className={live ? s.blink : undefined} />
          <text x={366} y={TORQUE_Y + 87.5} fontSize="8.5" letterSpacing="2" fill={look.ink} opacity="0.55" style={MONO}>
            LOOP CLOSED
          </text>
          <text x={24} y={PLEX_Y - 11} fontSize="8.5" letterSpacing="1.8" fill={look.ink} opacity="0.5" style={MONO}>
            CYCLE 8::1 → 7 · 7::2 → 5 · 5::4 → 1
          </text>
        </g>

        {/* the breaches: where a gate's channel tears out of the inside, across its line */}
        {show.channels &&
          BREACHES.map((b) => (
            <g key={b.key} className={s.dimmable} opacity={lit && !lit.gates.has(Number(b.key.split("-")[0])) ? dim + 0.1 : 1}>
              <path d="M0 -24V-11M0 11V24" transform={`translate(${b.x} ${b.y})`} stroke={look.gate} strokeOpacity="0.9" strokeWidth="1.2" strokeDasharray="3 3" />
              <circle cx={b.x} cy={b.y} r="8.5" fill={look.field} stroke={look.gate} strokeWidth="1.4" />
              <circle cx={b.x} cy={b.y} r="3.2" fill={tone(look.gate, 0.7)} className={live ? s.blink : undefined} />
              <text x={b.x + 13} y={b.up ? b.y - 12 : b.y + 21} fontSize="8" letterSpacing="1.6" fill={look.gate} opacity="0.85" style={MONO}>
                GATE {b.value} OUT
              </text>
            </g>
          ))}

        {/* the outside's names */}
        <g opacity={on("warp")} textAnchor="middle">
          <text x="590" y="80" fontSize="30" letterSpacing="9" fill={L["3::6"]} opacity="0.75" style={DISPLAY}>
            WARP
          </text>
          <text x="590" y="97" fontSize="9" letterSpacing="2.4" fill={look.ink} opacity="0.55" style={MONO}>
            OUTSIDE · ABOVE THE CIRCUIT
          </text>
        </g>
        <g opacity={on("plex")} textAnchor="middle">
          <text x="610" y="1052" fontSize="30" letterSpacing="9" fill={L["0::9"]} opacity="0.75" style={DISPLAY}>
            PLEX
          </text>
          <text x="610" y="1069" fontSize="9" letterSpacing="2.4" fill={look.ink} opacity="0.55" style={MONO}>
            OUTSIDE · BELOW THE CIRCUIT
          </text>
        </g>
      </g>
    );
  }

  if (part === "currents") {
    if (!show.currents) return null;
    const offs = filamentOffsets(look);
    return (
      <g transform={`translate(0 ${top})`}>
        {CURRENTS.map((c) => (
          <g key={c.sy.key} className={s.dimmable} opacity={lit && !lit.sy.has(c.sy.key) ? dim : 1} stroke={L[c.sy.key as SyKey]} fill="none" strokeLinecap="round" strokeLinejoin="round" filter={glow}>
            {offs.map((o) => (
              <path key={o} d={o === 0 ? c.path.d : offsetD(c.path, o)} strokeWidth={(look.filaments === 1 ? 3.4 : 1.8) * look.line} strokeOpacity={o === 0 ? 1 : 0.62} />
            ))}
            <path d={head(c.path, 18)} strokeWidth={2.8 * look.line} />
          </g>
        ))}
      </g>
    );
  }

  if (part === "flow") {
    if (!look.flow) return null;
    // the power sets how many pulses ride each line, how long and bright they are, and how fast they run
    const I = look.flowPower;
    const k = 3 + Math.round(I * 3);
    const period = 100 / k;
    const dash = period * (0.16 + 0.24 * I);
    const gap = period - dash;
    const dur = 7.5 - 5.2 * I;
    const core = (1 + 1.9 * I) * look.line;
    const pulse = (key: string, d: string, col: string, w: number, delay: number, slow = 1) => {
      const style = { animationDuration: `${(dur * slow).toFixed(2)}s`, animationDelay: `${-delay.toFixed(2)}s` } as CSSProperties;
      const da = `${dash.toFixed(2)} ${gap.toFixed(2)}`;
      return (
        <g key={key}>
          <path d={d} pathLength={100} stroke={col} strokeWidth={w * 6.5} strokeOpacity={0.05 + 0.1 * I} strokeDasharray={da} className={s.flow} style={style} />
          <path d={d} pathLength={100} stroke={col} strokeWidth={w * 2.6} strokeOpacity={0.22 + 0.32 * I} strokeDasharray={da} className={s.flow} style={style} />
          <path d={d} pathLength={100} stroke={tone(col, 0.82)} strokeWidth={w} strokeOpacity="0.95" strokeDasharray={da} className={s.flow} style={style} />
        </g>
      );
    };
    const offs = filamentOffsets(look);
    return (
      <g transform={`translate(0 ${top})`} fill="none" strokeLinecap="round">
        {show.currents &&
          CURRENTS.map((c, i) => (
            <g key={c.sy.key} className={s.dimmable} opacity={lit && !lit.sy.has(c.sy.key) ? dim : 1}>
              {offs.map((o, j) => pulse(String(o), o === 0 ? c.path.d : offsetD(c.path, o), L[c.sy.key as SyKey], o === 0 ? core : core * 0.7, i * 0.9 + j * 0.41, 1 + j * 0.09))}
            </g>
          ))}
        {show.channels &&
          CHANNELS.map((ch, i) => (
            <g key={ch.gate.zone} className={s.dimmable} opacity={(lit && !lit.gates.has(ch.gate.zone) ? dim : 0.75) * (0.5 + 0.5 * I)}>
              {pulse("c", ch.path.d, look.gate, core * 0.6, i * 0.53, 1.6)}
            </g>
          ))}
      </g>
    );
  }

  if (part === "links") {
    return (
      <g transform={`translate(0 ${top})`}>
        {show.channels &&
          CHANNELS.map((ch) => (
            <g key={ch.gate.zone} className={s.dimmable} opacity={lit && !lit.gates.has(ch.gate.zone) ? dim : 0.92} stroke={look.gate} fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d={ch.path.d} strokeWidth={1.5 * look.line} />
              <path d={head(ch.path, 11)} strokeWidth={1.5 * look.line} />
            </g>
          ))}
        {show.bonds &&
          CURRENTS.map((c) => {
            const col = L[c.sy.key as SyKey];
            return (
              <g key={c.sy.key} className={s.dimmable} opacity={lit && !lit.sy.has(c.sy.key) ? dim : 1} fill="none" strokeLinecap="round">
                <path d={c.bond.d} stroke={col} strokeWidth={12 * look.line} strokeOpacity="0.85" filter={glow} />
                <path d={c.bond.d} stroke={tone(col, 0.7)} strokeWidth={3 * look.line} />
              </g>
            );
          })}
        {spanned && (
          <g fill="none" strokeLinecap="round">
            <path d={spanned.curve.d} stroke={look.ink} strokeWidth={10 * look.line} strokeOpacity="0.16" filter={glow} />
            <path d={spanned.curve.d} stroke={look.ink} strokeWidth={2.2 * look.line} strokeOpacity="0.9" strokeDasharray="4 6" pathLength={100} className={live ? s.flow : undefined} style={live ? { animationDuration: "9s" } : undefined} />
          </g>
        )}
      </g>
    );
  }

  if (part === "gates") {
    if (!show.gates || !show.channels) return null;
    const ink = tone(look.gate, inkOn(look.field) === "dark" ? -0.4 : 0.45);
    return (
      <g transform={`translate(0 ${top})`}>
        {CHANNELS.map((ch) => (
          <g key={ch.gate.zone} className={s.dimmable} opacity={lit && !lit.gates.has(ch.gate.zone) ? dim : 1}>
            <circle cx={ch.tag.x} cy={ch.tag.y} r="15.5" fill={look.field} stroke={look.gate} strokeWidth={1.5 * look.line} />
            <circle cx={ch.tag.x} cy={ch.tag.y} r="11.5" fill="none" stroke={look.gate} strokeOpacity="0.3" />
            <text x={ch.tag.x} y={ch.tag.y + 4.6} textAnchor="middle" fontSize={ch.gate.value > 9 ? 12.5 : 14} fontWeight="500" fill={ink} style={MONO}>
              {ch.gate.value}
            </text>
          </g>
        ))}
      </g>
    );
  }

  if (part === "zones") {
    const zs = look.zoneSize;
    const cosmic = look.orb === "cosmic";
    // the slider runs -1 (solid) through 0 (energy) to 1 (planets): below 0 the energy sets into a solid ball
    const solid = smoothstep(0.05, 0.9, -dial);
    const form = Math.max(0, dial);
    // energy fades as the planet comes up through it; the energy also draws in a little, condensing
    const eAmt = (1 - smoothstep(0.25, 0.85, form)) * (1 - solid);
    const pAmt = smoothstep(0.15, 0.75, form);
    return (
      <g transform={`translate(0 ${top})`}>
        {ZONES.map((z) => {
          const col = L[z.sy as SyKey];
          const r = z.r * zs;
          const on = ringed(z.n);
          const numFill = cosmic ? "#ffffff" : look.orb === "ring" ? col : inkOn(col) === "dark" ? "#04100a" : "#ffffff";
          const numStroke = cosmic ? { paintOrder: "stroke" as const, stroke: "rgba(2,8,5,0.72)", strokeWidth: 6 * zs, strokeLinejoin: "round" as const } : {};
          const inner = look.inner === "planet" ? PLANETS[z.n].toUpperCase() : look.inner === "particle" ? ZONE_LORE[z.n].particle : "";
          const label = `Zone ${z.n}, ${PLANETS[z.n]}, twin of Zone ${9 - z.n}`;
          const energy = art?.energy[col];
          const planet = art?.planet[z.n];
          const key = (e: KeyboardEvent) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onPick?.(z.n);
            }
          };
          return (
            <g
              key={z.n}
              className={`${s.zone} ${s.dimmable}`}
              opacity={lit && !lit.zones.has(z.n) ? dim + 0.1 : 1}
              {...(onPick ? { role: "button", tabIndex: 0, "aria-label": label, "aria-pressed": sel.includes(z.n), onClick: () => onPick(z.n), onKeyDown: key } : {})}
            >
              {cosmic && (
                <>
                  {/* the glow: a blaze round the energy, thinning to an atmosphere round the planet */}
                  <circle cx={z.x} cy={z.y} r={r * (2.15 - 0.8 * form)} fill={`url(#${idp}-halo-${z.n})`} opacity={(0.28 + 0.72 * eAmt) * (0.35 + 0.65 * look.glow) * (1 - 0.45 * solid)} className={live ? s.breathe : undefined} />
                  {eAmt > 0.01 && (
                    <g opacity={eAmt} transform={`translate(${z.x} ${z.y}) scale(${(1 - 0.2 * form).toFixed(3)})`}>
                      {energy ? (
                        <>
                          <image href={energy} x={-r * 1.55} y={-r * 1.55} width={r * 3.1} height={r * 3.1} className={live ? s.swirl : undefined} />
                          <g transform="scale(-1 1)">
                            <image href={energy} x={-r * 1.55} y={-r * 1.55} width={r * 3.1} height={r * 3.1} opacity="0.55" className={live ? s.swirlBack : undefined} />
                          </g>
                        </>
                      ) : (
                        <circle r={r} fill={`url(#${idp}-orb-${z.n})`} />
                      )}
                      <g transform="rotate(-28)">
                        <ellipse rx={r * 1.24} ry={r * 0.4} fill="none" stroke={tone(col, 0.55)} strokeWidth="1.3" strokeDasharray="20 9 3 14" strokeLinecap="round" className={live ? s.orbit : undefined} />
                      </g>
                      <g transform="rotate(36)">
                        <ellipse rx={r * 1.1} ry={r * 0.33} fill="none" stroke={tone(col, 0.35)} strokeOpacity="0.8" strokeWidth="1" strokeDasharray="20 9 3 14" strokeLinecap="round" className={live ? s.orbitBack : undefined} />
                      </g>
                    </g>
                  )}
                  {/* solid: the energy set into a lit ball of its light, the first stop on the slider */}
                  {solid > 0.01 && (
                    <g opacity={solid}>
                      <circle cx={z.x} cy={z.y} r={r} fill={`url(#${idp}-orb-${z.n})`} />
                      <ellipse cx={z.x - r * 0.3} cy={z.y - r * 0.44} rx={r * 0.34} ry={r * 0.15} fill="#ffffff" opacity="0.42" transform={`rotate(-26 ${z.x - r * 0.3} ${z.y - r * 0.44})`} />
                      <circle cx={z.x} cy={z.y} r={r - 0.5} fill="none" stroke={tone(col, 0.6)} strokeOpacity="0.5" />
                    </g>
                  )}
                  {pAmt > 0.01 &&
                    (planet ? (
                      <image href={planet.href} x={z.x - r * planet.extent} y={z.y - r * planet.extent} width={2 * r * planet.extent} height={2 * r * planet.extent} opacity={pAmt} />
                    ) : (
                      <circle cx={z.x} cy={z.y} r={r} fill={`url(#${idp}-orb-${z.n})`} opacity={pAmt} />
                    ))}
                </>
              )}
              {!cosmic && look.orb !== "ring" && look.glow > 0 && <circle cx={z.x} cy={z.y} r={r * 1.32} fill={col} opacity={0.3 * look.glow} filter={`url(#${idp}-soft)`} />}
              {look.orb === "glass" && (
                <>
                  <circle cx={z.x} cy={z.y} r={r} fill={`url(#${idp}-orb-${z.n})`} />
                  <ellipse cx={z.x - r * 0.3} cy={z.y - r * 0.44} rx={r * 0.36} ry={r * 0.16} fill="#ffffff" opacity="0.5" transform={`rotate(-26 ${z.x - r * 0.3} ${z.y - r * 0.44})`} />
                  <circle cx={z.x} cy={z.y} r={r - 0.5} fill="none" stroke={tone(col, 0.6)} strokeOpacity="0.45" />
                </>
              )}
              {look.orb === "ring" && (
                <>
                  <circle cx={z.x} cy={z.y} r={r} fill={look.field} stroke={col} strokeWidth={3 * look.line} filter={glow} />
                  <circle cx={z.x} cy={z.y} r={r - 7} fill="none" stroke={col} strokeOpacity="0.35" />
                </>
              )}
              {look.orb === "disc" && <circle cx={z.x} cy={z.y} r={r} fill={col} />}
              {/* a clear target to press, whatever is drawn */}
              <circle cx={z.x} cy={z.y} r={r} fill="transparent" />
              {on && <circle cx={z.x} cy={z.y} r={r + 10} fill="none" stroke={look.ink} strokeWidth="1.6" strokeDasharray="3 7" className={s.spin} />}
              {show.zoneNums && (
                <text x={z.x} y={z.y + (inner ? 9 : 16) * zs} textAnchor="middle" fontSize={(inner ? 44 : 50) * zs} fill={numFill} style={DISPLAY} {...numStroke}>
                  {z.n}
                </text>
              )}
              {inner && (
                <text
                  x={z.x}
                  y={z.y + 27 * zs}
                  textAnchor="middle"
                  fontSize={7.6 * zs}
                  letterSpacing="1.4"
                  fill={numFill}
                  opacity={cosmic ? 0.92 : 0.78}
                  style={MONO}
                  {...(cosmic ? { paintOrder: "stroke" as const, stroke: "rgba(2,8,5,0.72)", strokeWidth: 3 * zs } : {})}
                >
                  {inner}
                </text>
              )}
              <title>{label}</title>
            </g>
          );
        })}
      </g>
    );
  }

  // labels
  return (
    <g>
      {show.title && (
        <g fill={look.ink}>
          <text x={WIDTH / 2} y={72} textAnchor="middle" fontSize="62" letterSpacing="5" style={DISPLAY}>
            {look.title.toUpperCase()}
          </text>
          <text x={WIDTH / 2} y={102} textAnchor="middle" fontSize="11" letterSpacing="3.2" opacity="0.62" style={MONO}>
            {look.caption.toUpperCase()}
          </text>
        </g>
      )}
      <g transform={`translate(0 ${top})`}>
        {show.demons &&
          SYZYGIES.map((sy) => {
            const p = DEMON_AT[sy.key];
            const col = L[sy.key as SyKey];
            return (
              <g key={sy.key} className={s.dimmable} opacity={lit && !lit.sy.has(sy.key) ? dim + 0.1 : 1} fill={col} textAnchor={p.anchor}>
                <text x={p.x} y={p.y} fontSize="21" letterSpacing="2" style={DISPLAY} paintOrder="stroke" stroke={look.field} strokeWidth="4">
                  {sy.demon.toUpperCase()}
                </text>
                <text x={p.x} y={p.y + 15} fontSize="9.5" letterSpacing="1.5" opacity="0.75" style={MONO}>
                  {sy.b}::{sy.a}
                </text>
              </g>
            );
          })}
        {show.currents &&
          show.currentNames &&
          CURRENTS.filter((c) => !(c.closed && show.systems)).map((c) => {
            const p = at(c.path, 0.5);
            const t = tangent(c.path, 0.5);
            const side = c.closed ? 1 : -1;
            return (
              <text
                key={c.sy.key}
                className={s.dimmable}
                opacity={lit && !lit.sy.has(c.sy.key) ? dim : 0.95}
                x={p.x - t.y * 22 * side}
                y={p.y + t.x * 22 * side + 4}
                textAnchor="middle"
                fontSize="10"
                letterSpacing="2.4"
                fill={L[c.sy.key as SyKey]}
                paintOrder="stroke"
                stroke={look.field}
                strokeWidth="4"
                style={MONO}
              >
                {c.sy.current.toUpperCase()}
              </text>
            );
          })}
        {named &&
          (() => {
            const { x, y, anchor } = labelAt(named.curve);
            return (
              <g textAnchor={anchor} fill={look.ink} paintOrder="stroke" stroke={look.field} strokeWidth="5" strokeLinejoin="round">
                <text x={x} y={y + 6} fontSize="24" letterSpacing="2.5" style={DISPLAY}>
                  {named.lemur.name.toUpperCase()}
                </text>
                <text x={x} y={y + 22} fontSize="9" letterSpacing="2" opacity="0.8" style={MONO}>
                  MESH-{String(named.lemur.mesh).padStart(2, "0")} · {named.lemur.b}::{named.lemur.a}
                </text>
              </g>
            );
          })()}
        <text x={WIDTH / 2} y={PLATE_H - 16} textAnchor="middle" fontSize="8.5" letterSpacing="2.2" fill={look.ink} opacity="0.4" style={MONO}>
          AFTER CCRU · WRITINGS 1997–2003 · DRAWN ON CYPHERS.NEWS
        </text>
      </g>
      {show.pandemonium && <Pandemonium look={look} y0={top + PLATE_H} />}
    </g>
  );
}

/** The 45 Lemurs, one per pair of zones, in Mesh order, for the foot of the poster. The five syzygetic ones take their syzygy's light. */
function Pandemonium({ look, y0 }: { look: Look; y0: number }) {
  const L = lightsOf(look);
  return (
    <g>
      <text x={WIDTH / 2} y={y0 + 46} textAnchor="middle" fontSize="30" letterSpacing="6" fill={look.ink} style={DISPLAY}>
        THE PANDEMONIUM
      </text>
      <text x={WIDTH / 2} y={y0 + 66} textAnchor="middle" fontSize="9" letterSpacing="2" fill={look.ink} opacity="0.55" style={MONO}>
        45 LEMURS · ONE FOR EACH PAIR OF ZONES · MESH-00 TO MESH-44
      </text>
      {LEMURS.map((l) => {
        const col = l.a + l.b === 9 ? L[`${l.a}::${l.b}` as SyKey] : look.ink;
        const c = Math.floor(l.mesh / 9);
        const r = l.mesh % 9;
        const x = 44 + c * 146;
        const y = y0 + 100 + r * 26;
        return (
          <g key={l.mesh}>
            <text x={x} y={y} fontSize="8.5" fill={look.ink} opacity="0.45" style={MONO}>
              {String(l.mesh).padStart(2, "0")}
            </text>
            <text x={x + 20} y={y + 1} fontSize="15.5" letterSpacing="0.8" fill={col} style={DISPLAY}>
              {l.name.toUpperCase()}
            </text>
            <text x={x + 136} y={y} textAnchor="end" fontSize="8.5" fill={look.ink} opacity="0.5" style={MONO}>
              {l.b}::{l.a}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** The whole poster as one flat SVG: what prints and what downloads. Memoised: typing in the decoder changes nothing on it. */
export const Poster = memo(function Poster({ look, sel = NO_ZONES, idp, form, art, svgRef, className }: { look: Look; sel?: readonly number[]; idp: string; form?: number; art?: Art | null; svgRef?: Ref<SVGSVGElement>; className?: string }) {
  const { h } = sizeOf(look);
  return (
    <svg ref={svgRef} className={className} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${WIDTH} ${h}`} width={WIDTH} height={h} role="img" aria-label={look.title}>
      <PlateDefs look={look} idp={idp} />
      {PARTS.map((p) => (
        <PlatePart key={p} part={p} look={look} sel={sel} idp={idp} form={form} art={art} />
      ))}
    </svg>
  );
});
