import { BODY_LABEL, type Body } from "./ephemeris";
import type { Chart } from "./chart";

/*
 * The big shapes in a chart: aspect patterns that join three or four planets
 * (a Yod, a Grand Trine, a T-Square, a Grand Cross, a Kite) and a stellium,
 * three or more planets in one sign. Only the ten planets count, not the
 * nodes or the extra points, and only the aspects the chart already found
 * (so the same orbs). The names and readings are modern Western astrology
 * conventions, mostly 20th-century, not part of traditional astrology.
 */

export type PatternKind = "yod" | "grand-cross" | "kite" | "grand-trine" | "t-square" | "stellium";

export type Pattern = {
  id: string;
  kind: PatternKind;
  name: string;
  /** Its nickname, said plainly. */
  nick: string;
  bodies: Body[];
  /** The planet the pattern points at, for a Yod or T-Square. */
  apex: Body | null;
  /** The pairs to draw, with the aspect each makes. */
  lines: { a: Body; b: Body; aspect: string }[];
  /** The sign a stellium sits in, or the element a grand trine shares. */
  sign: string | null;
  says: string;
};

const PLANETS: Body[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];

const SAYS: Record<PatternKind, { name: string; nick: string; says: string }> = {
  yod: { name: "Yod", nick: "Finger of fate", says: "Two planets in easy contact both point awkwardly at a third, the apex. It’s read as a calling that keeps nudging you until you adjust." },
  "grand-cross": { name: "Grand Cross", nick: "Pulled four ways", says: "Four planets locked in squares and oppositions: tension in every direction, and serious staying power once you stop fighting it." },
  kite: { name: "Kite", nick: "Talent with a direction", says: "A Grand Trine with a fourth planet opposite one corner: the easy gift gets a string to fly on." },
  "grand-trine": { name: "Grand Trine", nick: "Natural gift", says: "Three planets in an easy triangle: something flows so smoothly for you that you could coast on it. Use it on purpose." },
  "t-square": { name: "T-Square", nick: "Pressure into drive", says: "Two planets pulling against each other both press on a third, the apex: friction that turns into ambition. The apex is where it lets off steam." },
  stellium: { name: "Stellium", nick: "One sign turned up loud", says: "Three or more planets in one sign: that sign’s style runs through a lot of your life." },
};

/** Every pattern in a chart, the rarest first. */
export function findPatterns(chart: Chart): Pattern[] {
  const pts = chart.points.filter((p) => PLANETS.includes(p.body));
  const bodies = pts.map((p) => p.body);
  const kind = new Map<string, string>();
  for (const a of chart.aspects) {
    if (!PLANETS.includes(a.a) || !PLANETS.includes(a.b)) continue;
    kind.set(`${a.a}|${a.b}`, a.type.name);
    kind.set(`${a.b}|${a.a}`, a.type.name);
  }
  const is = (a: Body, b: Body, name: string) => kind.get(`${a}|${b}`) === name;
  const out: Pattern[] = [];
  const make = (k: PatternKind, bs: Body[], apex: Body | null, lines: Pattern["lines"], sign: string | null = null) =>
    out.push({ id: `${k}:${[...bs].sort().join("-")}${apex ? `:${apex}` : ""}`, kind: k, ...SAYS[k], bodies: bs, apex, lines, sign });

  const trines: Body[][] = [];
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++)
      for (let k = j + 1; k < bodies.length; k++) {
        const [a, b, c] = [bodies[i], bodies[j], bodies[k]];
        if (is(a, b, "Trine") && is(b, c, "Trine") && is(a, c, "Trine")) trines.push([a, b, c]);
      }

  // a Yod: a sextile, and a third planet quincunx both ends
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      const [a, b] = [bodies[i], bodies[j]];
      if (!is(a, b, "Sextile")) continue;
      for (const c of bodies) {
        if (c === a || c === b) continue;
        if (is(c, a, "Quincunx") && is(c, b, "Quincunx")) make("yod", [c, a, b], c, [{ a, b, aspect: "Sextile" }, { a: c, b: a, aspect: "Quincunx" }, { a: c, b, aspect: "Quincunx" }]);
      }
    }

  // a Grand Cross: two oppositions, every cross-pair square
  const opps: [Body, Body][] = [];
  for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) if (is(bodies[i], bodies[j], "Opposition")) opps.push([bodies[i], bodies[j]]);
  const inCross = new Set<string>();
  for (let i = 0; i < opps.length; i++)
    for (let j = i + 1; j < opps.length; j++) {
      const [a, b] = opps[i];
      const [c, d] = opps[j];
      if (new Set([a, b, c, d]).size < 4) continue;
      if (is(a, c, "Square") && is(a, d, "Square") && is(b, c, "Square") && is(b, d, "Square")) {
        make("grand-cross", [a, c, b, d], null, [
          { a, b, aspect: "Opposition" },
          { a: c, b: d, aspect: "Opposition" },
          { a, b: c, aspect: "Square" },
          { a: c, b, aspect: "Square" },
          { a: b, b: d, aspect: "Square" },
          { a: d, b: a, aspect: "Square" },
        ]);
        [a, b, c, d].forEach((x) => inCross.add(x));
      }
    }

  // a Kite: a grand trine, plus a fourth planet opposite one corner and sextile the other two
  const kited = new Set<string>();
  for (const [a, b, c] of trines)
    for (const d of bodies) {
      if ([a, b, c].includes(d)) continue;
      for (const [x, y, z] of [[a, b, c], [b, a, c], [c, a, b]] as Body[][]) {
        if (is(d, x, "Opposition") && is(d, y, "Sextile") && is(d, z, "Sextile")) {
          make("kite", [x, y, z, d], x, [
            { a: x, b: y, aspect: "Trine" },
            { a: y, b: z, aspect: "Trine" },
            { a: z, b: x, aspect: "Trine" },
            { a: d, b: x, aspect: "Opposition" },
            { a: d, b: y, aspect: "Sextile" },
            { a: d, b: z, aspect: "Sextile" },
          ]);
          kited.add([a, b, c].sort().join("-"));
        }
      }
    }

  // a Grand Trine, unless it's already part of a kite; named for its element when all three share one
  for (const t of trines) {
    if (kited.has([...t].sort().join("-"))) continue;
    const els = new Set(t.map((b) => pts.find((p) => p.body === b)!.sign.element));
    make("grand-trine", t, null, [{ a: t[0], b: t[1], aspect: "Trine" }, { a: t[1], b: t[2], aspect: "Trine" }, { a: t[2], b: t[0], aspect: "Trine" }], els.size === 1 ? [...els][0] : null);
  }

  // a T-Square: an opposition and a third planet square both ends (not already part of a grand cross)
  for (const [a, b] of opps)
    for (const c of bodies) {
      if (c === a || c === b) continue;
      if (inCross.has(a) && inCross.has(b) && inCross.has(c)) continue;
      if (is(c, a, "Square") && is(c, b, "Square")) make("t-square", [c, a, b], c, [{ a, b, aspect: "Opposition" }, { a: c, b: a, aspect: "Square" }, { a: c, b, aspect: "Square" }]);
    }

  // a stellium: three or more planets in one sign
  const bySign = new Map<string, Body[]>();
  for (const p of pts) bySign.set(p.sign.name, [...(bySign.get(p.sign.name) ?? []), p.body]);
  for (const [sign, bs] of bySign) if (bs.length >= 3) make("stellium", bs, null, [], sign);

  return out;
}

/** "Saturn, Uranus and Neptune". */
export function bodyList(bs: Body[]): string {
  const n = bs.map((b) => BODY_LABEL[b]);
  return n.length < 2 ? n.join("") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
}
