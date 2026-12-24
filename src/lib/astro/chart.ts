import { BODIES, BODY_LABEL, CHART_BODIES, angles, ayanamsa, isExtra, positions, type Body, type Placement } from "./ephemeris";

/** The signs, in order from Aries. */
/** Each element's colour, on the wheel and the big-three tiles. No purple, orange or brown on the site: fire is a coral red, water a teal. */
export const ELEMENT_COLOUR: Record<string, string> = { Fire: "#ff6b7a", Earth: "#a2ff57", Air: "#79adfc", Water: "#3ae1da" };

export const SIGNS = [
  // each glyph is followed by U+FE0E so it draws as a text symbol, never as a coloured emoji tile
  { name: "Aries", glyph: "♈\uFE0E", element: "Fire", modality: "Cardinal", ruler: "Mars" },
  { name: "Taurus", glyph: "♉\uFE0E", element: "Earth", modality: "Fixed", ruler: "Venus" },
  { name: "Gemini", glyph: "♊\uFE0E", element: "Air", modality: "Mutable", ruler: "Mercury" },
  { name: "Cancer", glyph: "♋\uFE0E", element: "Water", modality: "Cardinal", ruler: "Moon" },
  { name: "Leo", glyph: "♌\uFE0E", element: "Fire", modality: "Fixed", ruler: "Sun" },
  { name: "Virgo", glyph: "♍\uFE0E", element: "Earth", modality: "Mutable", ruler: "Mercury" },
  { name: "Libra", glyph: "♎\uFE0E", element: "Air", modality: "Cardinal", ruler: "Venus" },
  { name: "Scorpio", glyph: "♏\uFE0E", element: "Water", modality: "Fixed", ruler: "Pluto" },
  { name: "Sagittarius", glyph: "♐\uFE0E", element: "Fire", modality: "Mutable", ruler: "Jupiter" },
  { name: "Capricorn", glyph: "♑\uFE0E", element: "Earth", modality: "Cardinal", ruler: "Saturn" },
  { name: "Aquarius", glyph: "♒\uFE0E", element: "Air", modality: "Fixed", ruler: "Uranus" },
  { name: "Pisces", glyph: "♓\uFE0E", element: "Water", modality: "Mutable", ruler: "Neptune" },
] as const;
export type Sign = (typeof SIGNS)[number];
export type Element = Sign["element"];
export type Modality = Sign["modality"];

export const ELEMENTS: Element[] = ["Fire", "Earth", "Air", "Water"];
export const MODALITIES: Modality[] = ["Cardinal", "Fixed", "Mutable"];

const norm = (d: number) => ((d % 360) + 360) % 360;

export function signOf(longitude: number): Sign {
  return SIGNS[Math.floor(norm(longitude) / 30) % 12];
}

/** Degrees and minutes within the sign: 19°24′. */
export function degreeInSign(longitude: number): string {
  const within = norm(longitude) % 30;
  const deg = Math.floor(within);
  const min = Math.floor((within - deg) * 60);
  return `${deg}°${String(min).padStart(2, "0")}′`;
}

export function formatLongitude(longitude: number): string {
  const s = signOf(longitude);
  return `${degreeInSign(longitude)} ${s.name}`;
}

// ---- aspects -----------------------------------------------------------------

export const ASPECTS = [
  { name: "Conjunction", glyph: "☌", angle: 0, orb: 8, tone: "neutral" },
  { name: "Opposition", glyph: "☍", angle: 180, orb: 8, tone: "hard" },
  { name: "Trine", glyph: "△", angle: 120, orb: 7, tone: "soft" },
  { name: "Square", glyph: "□", angle: 90, orb: 7, tone: "hard" },
  { name: "Sextile", glyph: "⚹", angle: 60, orb: 5, tone: "soft" },
  { name: "Quincunx", glyph: "⚻", angle: 150, orb: 2.5, tone: "minor" },
] as const;
export type AspectType = (typeof ASPECTS)[number];

export type Aspect = { a: Body; b: Body; type: AspectType; orb: number; separation: number };

/** The angular distance between two longitudes, 0–180. */
export function separation(a: number, b: number): number {
  const d = Math.abs(norm(a) - norm(b)) % 360;
  return d > 180 ? 360 - d : d;
}

/** Aspects within one set of placements (a natal chart). Tighter orbs for the outer planets and the node. */
export function aspectsWithin(placements: Placement[], scale = 1): Aspect[] {
  const out: Aspect[] = [];
  for (let i = 0; i < placements.length; i++) {
    for (let j = i + 1; j < placements.length; j++) {
      const hit = match(placements[i], placements[j], scale);
      if (hit) out.push(hit);
    }
  }
  return out.sort((x, y) => x.orb - y.orb);
}

/** Aspects from one set (transits) to another (natal). */
export function aspectsBetween(moving: Placement[], fixed: Placement[], scale = TRANSIT_ORB): Aspect[] {
  const out: Aspect[] = [];
  for (const m of moving) for (const f of fixed) {
    const hit = match(m, f, scale);
    if (hit) out.push(hit);
  }
  return out.sort((x, y) => x.orb - y.orb);
}

/** Transits are held to a tighter orb than the birth chart (aspectsBetween's default). */
export const TRANSIT_ORB = 0.6;
const SLOW: Body[] = ["uranus", "neptune", "pluto", "node"];

/** How far from exact an aspect of this type between these two bodies may be and still count: slow points and transits are held tighter. */
export function orbAllowed(type: AspectType, a: Body, b: Body, scale = 1): number {
  return type.orb * (SLOW.includes(a) || SLOW.includes(b) ? 0.75 : 1) * scale;
}

function match(p: Placement, q: Placement, scale: number): Aspect | null {
  // the south node and Lilith are drawn, not aspected (the south node would only double the north node's)
  if (isExtra(p.body) || isExtra(q.body)) return null;
  const sep = separation(p.longitude, q.longitude);
  for (const type of ASPECTS) {
    const orb = Math.abs(sep - type.angle);
    if (orb <= orbAllowed(type, p.body, q.body, scale)) return { a: p.body, b: q.body, type, orb, separation: sep };
  }
  return null;
}

// ---- houses ------------------------------------------------------------------

export type HouseSystem = "whole" | "equal";

/** Twelve cusps from the Ascendant: whole sign starts each house at 0° of a sign, equal every 30° from the Ascendant. */
export function houseCusps(ascendant: number, system: HouseSystem): number[] {
  const start = system === "whole" ? Math.floor(ascendant / 30) * 30 : ascendant;
  return Array.from({ length: 12 }, (_, i) => norm(start + 30 * i));
}

export function houseOf(longitude: number, cusps: number[]): number {
  const l = norm(longitude);
  for (let i = 0; i < 12; i++) {
    const a = cusps[i];
    const b = cusps[(i + 1) % 12];
    const inside = a < b ? l >= a && l < b : l >= a || l < b;
    if (inside) return i + 1;
  }
  return 12;
}

// ---- the chart ---------------------------------------------------------------

export type Zodiac = "tropical" | "sidereal";

export type ChartInput = {
  /** The instant, UTC. */
  when: Date;
  /** Degrees north and east; absent when the place is unknown. */
  latitude?: number;
  longitude?: number;
  /** False when only the date is known: no angles, no houses, Moon shown as a range. */
  timeKnown: boolean;
  zodiac: Zodiac;
  houses: HouseSystem;
};

export type ChartPoint = Placement & { sign: Sign; house: number | null };

export type Chart = {
  input: ChartInput;
  points: ChartPoint[];
  ascendant: number | null;
  midheaven: number | null;
  cusps: number[] | null;
  aspects: Aspect[];
  ayanamsa: number;
  /** The Moon's longitude at the start and end of the day when the time is unknown. */
  moonRange: [number, number] | null;
  elements: Record<Element, number>;
  modalities: Record<Modality, number>;
  phase: { angle: number; name: string };
};

const WEIGHT: Partial<Record<Body, number>> = { sun: 2, moon: 2, mercury: 1, venus: 1, mars: 1, jupiter: 1, saturn: 1, uranus: 0.5, neptune: 0.5, pluto: 0.5, node: 0 };

export function computeChart(input: ChartInput): Chart {
  const ayan = ayanamsa(input.when);
  const shift = input.zodiac === "sidereal" ? -ayan : 0;
  const raw = positions(input.when, CHART_BODIES).map((p) => ({ ...p, longitude: norm(p.longitude + shift) }));

  let ascendant: number | null = null;
  let midheaven: number | null = null;
  let cusps: number[] | null = null;
  if (input.timeKnown && input.latitude !== undefined && input.longitude !== undefined) {
    const a = angles(input.when, input.latitude, input.longitude);
    ascendant = norm(a.ascendant + shift);
    midheaven = norm(a.midheaven + shift);
    cusps = houseCusps(ascendant, input.houses);
  }

  const points: ChartPoint[] = raw.map((p) => ({ ...p, sign: signOf(p.longitude), house: cusps ? houseOf(p.longitude, cusps) : null }));

  let moonRange: [number, number] | null = null;
  if (!input.timeKnown) {
    const day = new Date(input.when);
    day.setUTCHours(0, 0, 0, 0);
    const end = new Date(day.getTime() + 86400000 - 1);
    const m0 = positions(day).find((p) => p.body === "moon")!.longitude;
    const m1 = positions(end).find((p) => p.body === "moon")!.longitude;
    moonRange = [norm(m0 + shift), norm(m1 + shift)];
  }

  const elements = { Fire: 0, Earth: 0, Air: 0, Water: 0 } as Record<Element, number>;
  const modalities = { Cardinal: 0, Fixed: 0, Mutable: 0 } as Record<Modality, number>;
  for (const p of points) {
    const w = WEIGHT[p.body] ?? 0;
    elements[p.sign.element] += w;
    modalities[p.sign.modality] += w;
  }
  if (ascendant !== null) {
    elements[signOf(ascendant).element] += 1;
    modalities[signOf(ascendant).modality] += 1;
  }

  const sun = points.find((p) => p.body === "sun")!.longitude;
  const moon = points.find((p) => p.body === "moon")!.longitude;
  const angle = norm(moon - sun);

  return {
    input,
    points,
    ascendant,
    midheaven,
    cusps,
    aspects: aspectsWithin(raw),
    ayanamsa: ayan,
    moonRange,
    elements,
    modalities,
    phase: { angle, name: phaseName(angle) },
  };
}

export function phaseName(angle: number): string {
  const a = norm(angle);
  if (a < 22.5 || a >= 337.5) return "New Moon";
  if (a < 67.5) return "Waxing crescent";
  if (a < 112.5) return "First quarter";
  if (a < 157.5) return "Waxing gibbous";
  if (a < 202.5) return "Full Moon";
  if (a < 247.5) return "Waning gibbous";
  if (a < 292.5) return "Last quarter";
  return "Waning crescent";
}

export const bodyLabel = (b: Body) => BODY_LABEL[b];
export const ALL_BODIES = BODIES;
