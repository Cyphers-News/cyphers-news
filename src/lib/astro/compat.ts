import { BODY_LABEL, type Body } from "./ephemeris";
import { aspectsBetween, type Aspect, type Chart, type ChartPoint } from "./chart";
import { elementPair } from "./text";

/*
 * A compatibility match, scored. The aspects between two charts (synastry)
 * feed five dials, read either as lovers or as friends, and the dials make
 * an overall score and a tier. The dials, their weights and the tiers are
 * Cyphers' own playful formula built on common Western synastry readings
 * (Venus-Mars for chemistry, the Moon for feeling at home, the nodes for
 * "fated", Saturn and the south node for "karmic"); they are not part of
 * traditional astrology and they predict nothing.
 */

export type CompatMode = "lovers" | "friends";
export type AxisKey = "friendship" | "romance" | "passion" | "talk" | "fun" | "loyalty" | "fated" | "karmic";
export type Axis = { key: AxisKey; label: string; colour: string; score: number; why: string[] };
export type Contact = Aspect & { line: string; feeds: AxisKey | null };
export type Tier = { level: 0 | 1 | 2 | 3 | 4; name: string; line: string };
export type Pair = { label: string; a: ChartPoint; b: ChartPoint; text: string };
export type Match = {
  mode: CompatMode;
  axes: Axis[];
  overall: number;
  tier: Tier;
  lead: Axis;
  pairs: Pair[];
  contacts: Contact[];
  moonUnsure: boolean;
};

export const AXIS_LOOK: Record<AxisKey, { label: string; colour: string }> = {
  friendship: { label: "Friendship", colour: "#3ae1da" },
  romance: { label: "Romance", colour: "#ff8fc8" },
  passion: { label: "Passion", colour: "#ff5a6e" },
  talk: { label: "Talk", colour: "#3ae1da" },
  fun: { label: "Fun", colour: "#a2ff57" },
  loyalty: { label: "Loyalty", colour: "#6dffb8" },
  fated: { label: "Fated", colour: "#ffd447" },
  karmic: { label: "Karmic", colour: "#9cc8ff" },
};

export const MODE_AXES: Record<CompatMode, AxisKey[]> = {
  lovers: ["friendship", "romance", "passion", "fated", "karmic"],
  friends: ["talk", "fun", "loyalty", "fated", "karmic"],
};

const TIERS: Record<CompatMode, [string, string][]> = {
  lovers: [
    ["Spark", "A flicker: fun to explore, nothing written yet."],
    ["Crush", "Real pull, with some translating to do."],
    ["Flame", "A warm, steady draw between the two charts."],
    ["Devotion", "The charts lean towards each other in a lot of places."],
    ["Fireworks", "One of the strongest pulls the formula gives."],
  ],
  friends: [
    ["Acquaintances", "Friendly, but you run on different channels."],
    ["Mates", "Good company once you find your shared thing."],
    ["Good friends", "Easy to talk to and easy to be around."],
    ["Best friends", "The charts click: talk, fun and trust all show up."],
    ["Ride or die", "One of the strongest friendship pulls the formula gives."],
  ],
};

// a rule: a pair of planets, one from each chart, the dial it feeds and how much
type Rule = { x: Body; y: Body; axis: AxisKey; w: number };
const R = (x: Body, y: Body, axis: AxisKey, w: number): Rule => ({ x, y, axis, w });

// how much each kind of contact counts on each dial (soft = trine/sextile, hard = square/opposition, neutral = conjunction)
const TONE: Record<AxisKey, { soft: number; hard: number; neutral: number }> = {
  friendship: { soft: 1, hard: 0.35, neutral: 1 },
  romance: { soft: 1, hard: 0.45, neutral: 1.1 },
  passion: { soft: 0.75, hard: 1.05, neutral: 1.2 },
  talk: { soft: 1, hard: 0.5, neutral: 1 },
  fun: { soft: 1, hard: 0.45, neutral: 1 },
  loyalty: { soft: 1, hard: 0.3, neutral: 0.9 },
  fated: { soft: 0.35, hard: 0.2, neutral: 1.4 },
  karmic: { soft: 0.5, hard: 1, neutral: 1 },
};

const SHARED: Rule[] = [
  ...(["sun", "moon", "venus", "mars", "mercury", "jupiter", "saturn"] as Body[]).map((p) => R("node", p, "fated", p === "sun" || p === "moon" || p === "venus" ? 1.3 : 0.9)),
  R("sun", "moon", "fated", 0.6),
  ...(["sun", "moon", "venus", "mars", "mercury"] as Body[]).map((p) => R("saturn", p, "karmic", p === "moon" || p === "venus" ? 1.1 : 0.9)),
  R("pluto", "sun", "karmic", 0.6),
  R("pluto", "moon", "karmic", 0.6),
];

const RULES: Record<CompatMode, Rule[]> = {
  lovers: [
    R("sun", "sun", "friendship", 1.1),
    R("mercury", "mercury", "friendship", 1),
    R("mercury", "sun", "friendship", 0.8),
    R("mercury", "moon", "friendship", 0.6),
    R("jupiter", "sun", "friendship", 0.8),
    R("jupiter", "moon", "friendship", 0.7),
    R("mercury", "venus", "friendship", 0.6),
    R("jupiter", "jupiter", "friendship", 0.5),
    R("venus", "moon", "romance", 1.4),
    R("venus", "sun", "romance", 1.2),
    R("sun", "moon", "romance", 1.2),
    R("venus", "venus", "romance", 1),
    R("moon", "moon", "romance", 1),
    R("venus", "jupiter", "romance", 0.6),
    R("venus", "neptune", "romance", 0.6),
    R("venus", "mars", "passion", 1.6),
    R("mars", "sun", "passion", 0.9),
    R("mars", "mars", "passion", 0.8),
    R("mars", "moon", "passion", 0.6),
    R("pluto", "venus", "passion", 1),
    R("pluto", "mars", "passion", 0.9),
    ...SHARED,
  ],
  friends: [
    R("mercury", "mercury", "talk", 1.4),
    R("mercury", "sun", "talk", 1.1),
    R("mercury", "moon", "talk", 0.9),
    R("mercury", "jupiter", "talk", 0.8),
    R("mercury", "uranus", "talk", 0.5),
    R("jupiter", "sun", "fun", 1.2),
    R("jupiter", "moon", "fun", 1),
    R("jupiter", "venus", "fun", 1),
    R("sun", "sun", "fun", 1),
    R("venus", "venus", "fun", 0.7),
    R("mars", "sun", "fun", 0.6),
    R("uranus", "sun", "fun", 0.5),
    R("moon", "moon", "loyalty", 1.2),
    R("sun", "moon", "loyalty", 1),
    R("saturn", "sun", "loyalty", 0.8),
    R("saturn", "moon", "loyalty", 0.8),
    R("venus", "moon", "loyalty", 0.9),
    R("saturn", "venus", "loyalty", 0.7),
    R("saturn", "mercury", "loyalty", 0.5),
    R("jupiter", "saturn", "loyalty", 0.5),
    R("sun", "venus", "loyalty", 0.6),
    ...SHARED,
  ],
};

const STRETCH: Record<CompatMode, [number, number]> = { lovers: [25, 75], friends: [25, 72] };
const SLOW: Body[] = ["uranus", "neptune", "pluto", "node"];
const tierOf = (n: number): Tier["level"] => (n >= 80 ? 4 : n >= 65 ? 3 : n >= 50 ? 2 : n >= 35 ? 1 : 0);
const scale = (raw: number) => Math.round(Math.min(97, Math.max(4, 100 * (1 - Math.exp(-raw / 1.5)))));

/** The two elements read together count a little on the dials too. */
function elementBonus(a: string, b: string): number {
  const easy = a === b || [a, b].sort().join("-") === "Air-Fire" || [a, b].sort().join("-") === "Earth-Water";
  return easy ? 0.6 : 0.15;
}

/** Score two charts as lovers or as friends. `a` is the first person, `b` the second. */
export function compatMatch(a: Chart, b: Chart, mode: CompatMode, names: { a: string; b: string }, lifePathScore: 0 | 1 | 2): Match {
  const moonUnsure = !!(a.moonRange || b.moonRange);
  const keys = MODE_AXES[mode];
  const raw: Record<string, number> = Object.fromEntries(keys.map((k) => [k, 0]));
  const why: Record<string, { w: number; text: string }[]> = Object.fromEntries(keys.map((k) => [k, []]));

  // every contact from b's planets to a's, generational outer-to-outer ones left out
  const syn = aspectsBetween(b.points, a.points, 0.7).filter((x) => x.type.tone !== "minor" && !(SLOW.includes(x.a) && SLOW.includes(x.b)));
  const contacts: Contact[] = syn.map((x) => {
    const close = Math.max(0.35, 1 - x.orb / 8);
    const moonish = moonUnsure && (x.a === "moon" || x.b === "moon") ? 0.5 : 1;
    let best: { axis: AxisKey; v: number } | null = null;
    for (const r of RULES[mode]) {
      if (!((r.x === x.a && r.y === x.b) || (r.x === x.b && r.y === x.a))) continue;
      // the node opposite a planet puts it on the south node: karmic rather than fated
      const axis: AxisKey = r.axis === "fated" && (x.a === "node" || x.b === "node") && x.type.name === "Opposition" ? "karmic" : r.axis;
      if (!keys.includes(axis)) continue;
      const v = r.w * TONE[axis][x.type.tone as "soft" | "hard" | "neutral"] * close * moonish;
      raw[axis] += v;
      why[axis].push({ w: v, text: `${names.b}’s ${BODY_LABEL[x.a]} ${x.type.name.toLowerCase()} ${names.a}’s ${BODY_LABEL[x.b]}` });
      if (!best || v > best.v) best = { axis, v };
    }
    return { ...x, line: `${names.b}’s ${BODY_LABEL[x.a]} ${x.type.name.toLowerCase()} ${names.a}’s ${BODY_LABEL[x.b]}`, feeds: best?.axis ?? null };
  });

  // the elements of the Suns (and, for lovers, Venus and Mars) and the life paths add a little
  const pt = (c: Chart, k: Body) => c.points.find((p) => p.body === k)!;
  const sunBonus = elementBonus(pt(a, "sun").sign.element, pt(b, "sun").sign.element);
  if (mode === "lovers") {
    raw.friendship += sunBonus;
    raw.romance += elementBonus(pt(a, "moon").sign.element, pt(b, "moon").sign.element) * (moonUnsure ? 0.5 : 1);
    raw.passion += (elementBonus(pt(a, "venus").sign.element, pt(b, "mars").sign.element) + elementBonus(pt(b, "venus").sign.element, pt(a, "mars").sign.element)) / 2;
  } else {
    raw.talk += elementBonus(pt(a, "mercury").sign.element, pt(b, "mercury").sign.element);
    raw.fun += sunBonus;
    raw.loyalty += elementBonus(pt(a, "moon").sign.element, pt(b, "moon").sign.element) * (moonUnsure ? 0.5 : 1);
  }
  raw.fated += lifePathScore * 0.35;

  const axes: Axis[] = keys.map((k) => ({
    key: k,
    ...AXIS_LOOK[k],
    score: scale(raw[k]),
    why: why[k].sort((p, q) => q.w - p.w).slice(0, 3).map((x) => x.text),
  }));
  const by = Object.fromEntries(axes.map((x) => [x.key, x.score])) as Record<AxisKey, number>;
  const blend = mode === "lovers" ? 0.3 * by.romance + 0.25 * by.passion + 0.2 * by.friendship + 0.15 * by.fated + 0.1 * by.karmic : 0.3 * by.talk + 0.3 * by.fun + 0.25 * by.loyalty + 0.15 * by.fated;
  // averaging bunches the blend in the middle, so it is stretched: over 2,000 random pairs this gives
  // roughly a tenth in the lowest tier, a quarter, a third, a quarter, and the top tenth
  const [lo, hi] = STRETCH[mode];
  const overall = Math.round(Math.min(99, Math.max(3, (100 * (blend - lo)) / (hi - lo))));
  const level = tierOf(overall);
  const [name, line] = TIERS[mode][level];
  const lead = [...axes].sort((p, q) => q.score - p.score)[0];

  const pairOf = (label: string, ka: Body, kb: Body): Pair => {
    const pa = pt(a, ka), pb = pt(b, kb);
    return { label, a: pa, b: pb, text: elementPair(pa.sign.element, pb.sign.element) };
  };
  const pairs =
    mode === "lovers"
      ? [pairOf("Suns · who you are", "sun", "sun"), pairOf("Moons · feeling at home", "moon", "moon"), pairOf(`${names.a}’s Venus × ${names.b}’s Mars`, "venus", "mars"), pairOf(`${names.a}’s Mars × ${names.b}’s Venus`, "mars", "venus")]
      : [pairOf("Suns · who you are", "sun", "sun"), pairOf("Moons · feeling safe", "moon", "moon"), pairOf("Mercuries · how you talk", "mercury", "mercury"), pairOf("Jupiters · how you have fun", "jupiter", "jupiter")];

  return { mode, axes, overall, tier: { level, name, line }, lead, pairs, contacts, moonUnsure };
}
