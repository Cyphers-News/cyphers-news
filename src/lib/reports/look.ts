/*
 * How a reading looks, shared by the page (ReportView), the library's covers
 * and the picture you can share, so the three always agree: each section's
 * colour and corner mark, and each reading's own small sky (a few stars, a
 * constellation and an orbit or two) drawn from its kind and title, so the
 * same reading always gets the same sky and two readings rarely share one.
 */

/** A section's colour and corner mark, by what it is about. */
const SECTION: [RegExp, string, string][] = [
  [/^Personal year|^This year/, "#ffd447", "✦"],
  [/^Month by month/, "#3ae1da", "☾"],
  [/friend/i, "#6dffb8", "⚇"],
  [/^What you value|^Shared money/, "#ffd447", "◈"],
  [/^Where it grows/, "#ffd447", "♃"],
  [/^Roots/, "#9cc8ff", "⌂"],
  [/^The Moon/, "#9cc8ff", "☽"],
  [/^Family/, "#9cc8ff", "♄"],
  [/^What you make/, "#ff5a6e", "✺"],
  [/^Your creative|^The core/, "#ffd447", "☉"],
  [/^Imagination/, "#9cc8ff", "♆"],
  [/^Your direction/, "#a2ff57", "☊"],
  [/^Calling/, "#f6ffee", "MC"],
  [/^Solar return|^Sun in/, "#ffd447", "☉"],
  [/slow planets/, "#9cc8ff", "♄"],
  [/love/i, "#ff8fc8", "♡"],
  [/^The numbers/, "#a2ff57", "#"],
  [/^Midheaven/, "#f6ffee", "MC"],
  [/work/i, "#3ae1da", "♂"],
  [/^Sun, Moon/, "#ffd447", "☉"],
  [/^Synastry/, "#ff8fc8", "⚭"],
  [/^What each brings/, "#6dffb8", "⇄"],
  [/^The record/, "#9cc8ff", "✦"],
  [/^The nodes/, "#a2ff57", "☊"],
  [/lesson/i, "#9cc8ff", "♄"],
  [/^Inner work/, "#6dffb8", "☽"],
  [/^The generation/, "#3ae1da", "♇"],
  [/^Houses/, "#f6ffee", "⌂"],
];
const CYCLE = ["#a2ff57", "#3ae1da", "#ff8fc8", "#9cc8ff", "#ffd447", "#6dffb8"];
export const tintOf = (heading: string, i: number) => SECTION.find(([re]) => re.test(heading))?.[1] ?? CYCLE[i % CYCLE.length];
export const markOf = (heading: string) => SECTION.find(([re]) => re.test(heading))?.[2] ?? "✦";

/** The seed a reading's sky grows from: its kind and title, so a cover, the open reading and its picture match. */
export const skySeed = (kind: string, title: string) => `${kind}|${title.trim().toLowerCase()}`;

/** A small steady random-number maker (mulberry32) seeded from a string. */
function seeded(seed: string): () => number {
  let a = 2166136261;
  for (const ch of seed) {
    a ^= ch.codePointAt(0) ?? 0;
    a = Math.imul(a, 16777619);
  }
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Star = { x: number; y: number; r: number; o: number };
export type Ring = { x: number; y: number; r: number; dashed: boolean };
/**
 * A reading's sky in a 160 × 100 box (scale it to any picture): faint dust,
 * a constellation of five to seven lit stars joined in a line, and one or
 * two orbits round where it sits. The constellation keeps to the right half,
 * just under a cover's top line (the kind and the date) and beside its
 * title, above the line of what the reading says.
 */
export type Sky = { dust: Star[]; lit: Star[]; rings: Ring[] };
export const SKY_W = 160;
export const SKY_H = 100;

export function skyOf(seed: string): Sky {
  const r = seeded(seed);
  const dust: Star[] = Array.from({ length: 18 }, () => ({ x: r() * SKY_W, y: r() * SKY_H, r: 0.25 + r() * 0.6, o: 0.15 + r() * 0.45 }));
  const cy = 36 + r() * 10;
  const n = 5 + Math.floor(r() * 3);
  const lit: Star[] = [];
  let x = 92 + r() * 20;
  let y = cy + (r() - 0.5) * 16;
  // the stars spread over what is left of the width, so none piles up at the edge
  const step = (SKY_W - 10 - x) / (n - 1);
  for (let i = 0; i < n; i++) {
    lit.push({ x, y, r: 0.7 + r() * 0.9, o: 0.6 + r() * 0.4 });
    // each next star a step on, rightwards, wandering up or down
    x += step * (0.75 + r() * 0.25);
    y = Math.max(28, Math.min(56, y + (r() - 0.5) * 18));
  }
  const cx = (lit[0].x + lit[n - 1].x) / 2;
  const rings: Ring[] = [{ x: cx, y: cy, r: 26 + r() * 18, dashed: false }];
  if (r() > 0.35) rings.push({ x: cx + (r() - 0.5) * 10, y: cy + (r() - 0.5) * 10, r: 46 + r() * 22, dashed: true });
  return { dust, lit, rings };
}
