import { ASPECTS, type AspectType, type Chart } from "@/lib/astro/chart";
import { ANGLE_COLOUR, BODY_COLOUR, GOLD } from "@/lib/astro/colours";
import { BODY_GLYPH, BODY_LABEL, longitudeOf, type Body } from "@/lib/astro/ephemeris";
import { ASKS } from "@/lib/planner/nudges";
import { addDays, dateOf, type Lane } from "./types";

/*
 * The slow planets' exact aspects to a birth chart, worked out day by day:
 * Jupiter, Saturn, Uranus, Neptune, Pluto and the Node against the natal Sun
 * to Pluto (the Moon only with a birth time; the Ascendant and Midheaven
 * when the houses are known). Each crossing of the exact degree is refined
 * by bisection to about a second; the days within half the usual orb (as
 * the Text tab's scan counts them) become a lane. A planet turning back can
 * cross the same degree two or three times: those are the passes.
 */

export type TargetKey = Body | "asc" | "mc";

export type TransitHit = {
  key: string;
  mover: Body;
  target: TargetKey;
  aspect: AspectType;
  at: Date;
  /** 1-based, of `passes`. */
  pass: number;
  passes: number;
  tier: 1 | 2;
  isReturn: boolean;
  laneKey: string;
};

export type TransitLane = Lane & { mover: Body; target: TargetKey; aspect: AspectType; isReturn: boolean; openStart: boolean; openEnd: boolean };

const MOVERS: Body[] = ["jupiter", "saturn", "uranus", "neptune", "pluto", "node"];
const NATAL: Body[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
const MAJOR = ASPECTS.filter((a) => a.tone !== "minor");
const HEAVY = new Set<Body>(["saturn", "uranus", "neptune", "pluto"]);
const LIGHTS = new Set<TargetKey>(["sun", "moon", "asc", "mc"]);

const wrap = (x: number) => ((((x + 180) % 360) + 360) % 360) - 180;

export const targetLabel = (t: TargetKey) => (t === "asc" ? "Ascendant" : t === "mc" ? "Midheaven" : BODY_LABEL[t]);
export const targetGlyph = (t: TargetKey) => (t === "asc" ? "AC" : t === "mc" ? "MC" : BODY_GLYPH[t]);
const targetColour = (t: TargetKey) => (t === "asc" || t === "mc" ? ANGLE_COLOUR : BODY_COLOUR[t]);

type Target = { key: TargetKey; lon: number };

function targetsOf(natal: Chart): Target[] {
  const out: Target[] = [];
  for (const b of NATAL) {
    if (b === "moon" && !natal.input.timeKnown) continue;
    const p = natal.points.find((x) => x.body === b);
    if (p) out.push({ key: b, lon: p.longitude });
  }
  if (natal.cusps && natal.ascendant !== null) out.push({ key: "asc", lon: natal.ascendant });
  if (natal.cusps && natal.midheaven !== null) out.push({ key: "mc", lon: natal.midheaven });
  return out;
}

function tierOf(mover: Body, target: TargetKey, aspect: AspectType): 1 | 2 {
  if (isReturnOf(mover, target, aspect)) return 1;
  return HEAVY.has(mover) && LIGHTS.has(target) && (aspect.angle === 0 || aspect.angle === 90 || aspect.angle === 180) ? 1 : 2;
}
const isReturnOf = (mover: Body, target: TargetKey, aspect: AspectType) => aspect.angle === 0 && mover === target && (mover === "jupiter" || mover === "saturn");

/** The instant between t0 and t1 where f changes sign, to about a second. */
function refine(f: (t: number) => number, t0: number, t1: number): number {
  let lo = t0;
  let hi = t1;
  const s0 = Math.sign(f(lo));
  for (let k = 0; k < 17; k++) {
    const mid = (lo + hi) / 2;
    if (Math.sign(f(mid)) === s0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** A passage: consecutive crossings of one degree less than this apart (a retrograde loop spans under a year). */
const PASSAGE_DAYS = 360;
/** Days between samples per planet. */
const STEP: Partial<Record<Body, number>> = { saturn: 2, uranus: 4, neptune: 4, pluto: 5 };
/** How far either side of the range a mover is scanned: a whole passage, so each year's scan sees the same passes and numbers them alike (Pluto's five passes can take over two years). */
const PAD: Partial<Record<Body, number>> = { saturn: 420, uranus: 560, neptune: 820, pluto: 900 };
/** Aspects as words, so a screen reader says "square", not "white square". */
const ASPECT_WORD: Record<string, string> = { Conjunction: "conjunct", Opposition: "opposite", Trine: "trine", Square: "square", Sextile: "sextile", Quincunx: "quincunx" };
const DAY = 86400000;

export const SLOW_MOVERS = MOVERS;
type Scan = { hits: TransitHit[]; lanes: TransitLane[] };
const memo = new Map<string, Scan>();

const chartKey = (natal: Chart) => `${natal.input.when.toISOString()}|${natal.input.timeKnown}|${natal.ascendant ?? ""}`;
const localDay = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * One slow planet's exact aspects to the chart between two local days
 * (inclusive), with their lanes. The scan runs a passage's length either
 * side, so a planet's two or three passes over a degree are all counted.
 * Memoised; a few tens of milliseconds per planet for 30 months.
 */
export function scanMover(natal: Chart, mover: Body, from: string, to: string): Scan {
  const memoKey = `${chartKey(natal)}|${mover}|${from}|${to}`;
  const had = memo.get(memoKey);
  if (had) return had;

  const pad = PAD[mover] ?? PASSAGE_DAYS;
  const first = addDays(from, -pad);
  const last = addDays(to, pad);
  const days: string[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);
  const times = days.map((d) => dateOf(d).getTime());
  // the slow movers are sampled every few days and joined in straight lines (Pluto moves under 0.04° a day); every crossing is refined on the real positions
  const step = STEP[mover] ?? 1;
  const lon: number[] = new Array(times.length);
  for (let j = 0; j < times.length; j += step) lon[j] = longitudeOf(mover, new Date(times[j]));
  const lastJ = times.length - 1;
  if (lastJ % step !== 0) lon[lastJ] = longitudeOf(mover, new Date(times[lastJ]));
  for (let j = 0; j < times.length; j++) {
    if (lon[j] !== undefined) continue;
    const a = j - (j % step);
    const b = Math.min(a + step, lastJ);
    lon[j] = lon[a] + (wrap(lon[b] - lon[a]) * (j - a)) / (b - a);
  }
  const hits: TransitHit[] = [];
  const lanes: TransitLane[] = [];

  for (const target of targetsOf(natal)) {
    // a slow planet meets its own natal place only by a return, and only Jupiter and Saturn return in a lifetime
    if (mover === target.key && mover !== "jupiter" && mover !== "saturn") continue;
    for (const aspect of MAJOR) {
      const orb = aspect.orb * 0.5;
      const tier = tierOf(mover, target.key, aspect);
      const isReturn = isReturnOf(mover, target.key, aspect);
      for (const side of aspect.angle === 0 || aspect.angle === 180 ? [1] : [1, -1]) {
        const aim = target.lon + side * aspect.angle;
        const f = lon.map((l) => wrap(l - aim));
        const exact = (t: number) => wrap(longitudeOf(mover, new Date(t)) - aim);

        // every crossing of the exact degree (a jump of more than 90° is the ±180 wrap, not a crossing)
        const crossings: number[] = [];
        for (let j = 0; j < f.length - 1; j++) {
          if (f[j] === 0) crossings.push(times[j]);
          else if (f[j + 1] !== 0 && Math.sign(f[j]) !== Math.sign(f[j + 1]) && Math.abs(f[j] - f[j + 1]) < 90) crossings.push(refine(exact, times[j], times[j + 1]));
        }
        if (crossings.length === 0) continue;

        // the passages: crossings close enough to be one planet looping over the degree
        const passages: number[][] = [];
        for (const t of crossings) {
          const cur = passages[passages.length - 1];
          if (cur && t - cur[cur.length - 1] < PASSAGE_DAYS * DAY) cur.push(t);
          else passages.push([t]);
        }

        // the runs of days within orb, each with the crossings inside it
        let i = 0;
        while (i < f.length) {
          if (Math.abs(f[i]) > orb) {
            i++;
            continue;
          }
          const s = i;
          while (i + 1 < f.length && Math.abs(f[i + 1]) <= orb) i++;
          const e = i;
          i++;
          if (days[e] < from || days[s] > to) continue;
          const inside = crossings.filter((t) => t >= times[s] - DAY && t <= times[e] + DAY);
          if (inside.length === 0) continue; // within orb but never exact: a near miss, left out
          const passage = passages.find((p) => p.includes(inside[0]))!;
          const passes = passage.length;
          const laneKey = `transit:${mover}:${aspect.angle * side}:${target.key}:${new Date(passage[0]).toISOString().slice(0, 13)}`;
          const exactDays = inside.map(localDay);
          const nums = inside.map((t) => passage.indexOf(t) + 1);
          const passText = passes > 1 ? (nums.length > 1 ? `passes ${nums[0]}–${nums[nums.length - 1]} of ${passes}` : `pass ${nums[0]} of ${passes}`) : "";
          const openStart = s === 0;
          const openEnd = e === f.length - 1;
          for (const t of inside) {
            if (localDay(t) < from || localDay(t) > to) continue;
            hits.push({ key: `${laneKey}:${passage.indexOf(t)}`, mover, target: target.key, aspect, at: new Date(t), pass: passage.indexOf(t) + 1, passes, tier, isReturn, laneKey });
          }
          lanes.push({
            key: `${laneKey}:${days[s]}`,
            mover,
            target: target.key,
            aspect,
            isReturn,
            openStart,
            openEnd,
            title: `${transitTitle(mover, target.key, aspect)}${passText ? `, ${passText}` : ""}`,
            glyph: `${BODY_GLYPH[mover]}${aspect.glyph}${targetGlyph(target.key)}`,
            colour: isReturn ? GOLD : BODY_COLOUR[mover],
            colourTo: isReturn ? GOLD : targetColour(target.key),
            start: days[s],
            end: days[e],
            exact: exactDays,
            tier,
            fact: `Within ${orb}° of exact ${openStart ? "before" : "from"} ${days[s]} ${openEnd ? "and still after" : "to"} ${days[e]}.`,
            reading: ASKS[mover][aspect.tone],
          });
        }
      }
    }
  }
  hits.sort((a, b) => a.at.getTime() - b.at.getTime());
  const result = { hits, lanes };
  memo.set(memoKey, result);
  if (memo.size > 48) memo.delete(memo.keys().next().value!);
  return result;
}

/** Every slow planet at once (for tests and small ranges; the page runs scanMover one planet per idle slice). */
export function transitsBetween(natal: Chart, from: string, to: string): Scan {
  const all = MOVERS.map((m) => scanMover(natal, m, from, to));
  return { hits: all.flatMap((r) => r.hits).sort((a, b) => a.at.getTime() - b.at.getTime()), lanes: all.flatMap((r) => r.lanes) };
}

export function transitTitle(mover: Body, target: TargetKey, aspect: AspectType): string {
  if (isReturnOf(mover, target, aspect)) return `${BODY_LABEL[mover]} return`;
  return `${BODY_LABEL[mover]} ${ASPECT_WORD[aspect.name] ?? aspect.name.toLowerCase()} your ${targetLabel(target)}`;
}

/** "Saturn is exactly 90° from your birth Sun." */
export function transitFact(h: TransitHit): string {
  if (h.isReturn) return `${BODY_LABEL[h.mover]} is back on the degree it held when you were born.`;
  const where = h.aspect.angle === 0 ? `exactly on your birth ${targetLabel(h.target)}` : `exactly ${h.aspect.angle}° from your birth ${targetLabel(h.target)}`;
  return `${BODY_LABEL[h.mover]} (${h.aspect.name.toLowerCase()}) is ${where}.`;
}
