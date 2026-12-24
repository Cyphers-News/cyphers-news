import type { Birth } from "@/components/astro/birth-store";
import { aspectsBetween, houseOf, signOf, type Chart, type ChartPoint } from "@/lib/astro/chart";
import { BODY_LABEL, positions, type Body } from "@/lib/astro/ephemeris";
import { HOUSE_TEXT, SIGN_TEXT, type Role } from "@/lib/astro/text";
import { MEANING, nameNumbers, type NameNumbers } from "@/lib/numerology/core";

export type Section = { heading: string; paragraphs?: string[]; bullets?: string[]; table?: { head: string[]; rows: string[][] } };
export type Report = { kind: string; title: string; subtitle: string; sections: Section[] };

export const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;

export function point(chart: Chart, body: Body): ChartPoint {
  return chart.points.find((p) => p.body === body)!;
}

/** "Venus in Libra, 7th house (partners, marriage…)" */
export function where(p: ChartPoint, withHouse = true): string {
  const h = withHouse && p.house ? `, ${ordinal(p.house)} house` : "";
  return `${BODY_LABEL[p.body]} in ${p.sign.name}${h}${p.retrograde && p.body !== "node" ? ", retrograde" : ""}`;
}

export function roleText(p: ChartPoint, role: Role): string {
  return SIGN_TEXT[p.sign.name]?.[role] ?? "";
}

export function houseLine(n: number): string {
  return `The ${ordinal(n)} house holds ${HOUSE_TEXT[n - 1]}.`;
}

/** Planets sitting in the given houses, when the houses are known. */
export function occupants(chart: Chart, houses: number[]): string[] {
  if (!chart.cusps) return [];
  return chart.points.filter((p) => p.house !== null && houses.includes(p.house)).map((p) => `${where(p)}: ${HOUSE_TEXT[p.house! - 1]}.`);
}

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const SLOW: Body[] = ["jupiter", "saturn", "uranus", "neptune", "pluto"];

export type TransitHit = { month: string; line: string; key: string };

/**
 * The slow planets against the natal chart, month by month for the next
 * `months`. Each aspect is reported once, with the month it first comes
 * within orb and the month it leaves.
 */
export function transitScan(natal: Chart, from: Date, months = 12, targets?: Body[]): { label: string; lines: string[] }[] {
  const seen = new Map<string, { first: string; last: string; line: string }>();
  const order: string[] = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + i, 15, 12));
    const label = `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    const sky = positions(d).filter((p) => SLOW.includes(p.body));
    const hits = aspectsBetween(sky, natal.points, 0.5).filter((a) => a.type.tone !== "minor" && (!targets || targets.includes(a.b)));
    for (const a of hits) {
      const key = `${a.a}-${a.type.name}-${a.b}`;
      const line = `${BODY_LABEL[a.a]} ${a.type.name.toLowerCase()} your ${BODY_LABEL[a.b]}${natal.cusps ? ` (${ordinal(point(natal, a.b).house!)} house)` : ""}`;
      const s = seen.get(key);
      if (s) s.last = label;
      else {
        seen.set(key, { first: label, last: label, line });
        order.push(key);
      }
    }
  }
  const byMonth = new Map<string, string[]>();
  for (const k of order) {
    const s = seen.get(k)!;
    const text = s.first === s.last ? s.line : `${s.line}, through ${s.last}`;
    const list = byMonth.get(s.first) ?? [];
    list.push(text);
    byMonth.set(s.first, list);
  }
  return [...byMonth.entries()].map(([label, lines]) => ({ label, lines }));
}

/** Where Jupiter and Saturn sit this year, by sign and natal house. */
export function slowPlanetsNow(natal: Chart, on: Date): string[] {
  const sky = positions(on);
  return (["jupiter", "saturn"] as Body[]).map((b) => {
    const p = sky.find((s) => s.body === b)!;
    const house = natal.cusps ? houseOf(p.longitude, natal.cusps) : null;
    const sign = signOf(p.longitude);
    return `${BODY_LABEL[b]} is in ${sign.name}${house ? `, your ${ordinal(house)} house: ${HOUSE_TEXT[house - 1]}` : ""}. ${b === "jupiter" ? "Where Jupiter sits is where the year opens up; say yes there." : "Where Saturn sits is where the year asks for work, and pays for it slowly."}`;
  });
}

/** Planetary returns in the coming year: a transiting body back on its natal degree. */
export function returnsAhead(natal: Chart, from: Date, months = 12): string[] {
  const out: string[] = [];
  const check: [Body, number, string][] = [
    ["jupiter", 4, "Jupiter return: a twelve-year cycle begins again. Growth, luck and appetite; the year to expand."],
    ["saturn", 4, "Saturn return: the thirty-year reckoning. What is real stays, what is not goes; take it seriously and it is the making of you."],
  ];
  for (const [body, orb, text] of check) {
    const natalLon = point(natal, body).longitude;
    let hit: string | null = null;
    for (let i = 0; i < months && !hit; i++) {
      const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + i, 15, 12));
      const lon = positions(d).find((p) => p.body === body)!.longitude;
      const sep = Math.abs(((lon - natalLon + 540) % 360) - 180);
      if (sep <= orb) hit = `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    }
    if (hit) out.push(`${text} Exact around ${hit}.`);
  }
  // Uranus opposition and other long-cycle markers by age
  return out;
}

/** The next time the Sun returns to its natal degree: the solar return. */
export function solarReturn(natal: Chart, from: Date): Date {
  const target = point(natal, "sun").longitude;
  const birthMonth = natal.input.when.getUTCMonth(), birthDay = natal.input.when.getUTCDate();
  let year = from.getUTCFullYear();
  let guess = new Date(Date.UTC(year, birthMonth, birthDay, 12));
  if (guess.getTime() < from.getTime() - 86400000) guess = new Date(Date.UTC(++year, birthMonth, birthDay, 12));
  // walk hourly within ±3 days to the closest approach
  let best = guess, bestSep = 999;
  for (let h = -72; h <= 72; h++) {
    const d = new Date(guess.getTime() + h * 3600000);
    const lon = positions(d).find((p) => p.body === "sun")!.longitude;
    const sep = Math.abs(((lon - target + 540) % 360) - 180);
    if (sep < bestSep) {
      bestSep = sep;
      best = d;
    }
  }
  return best;
}

export function fmtDate(d: Date): string {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function personName(b: Birth, fallback: string): string {
  return b.name.trim() || fallback;
}

/** The name's numbers, or null when there is no name or none of its letters are A to Z (a name in another alphabet). */
export function nameNums(b: Birth): NameNumbers | null {
  if (!b.name.trim()) return null;
  const nn = nameNumbers(b.name);
  return nn.letters > 0 ? nn : null;
}

const NO_LETTERS: Record<"expression" | "soulUrge" | "personality", string> = {
  expression: "Name numbers count the letters A to Z, and this name has none, so there is no expression number.",
  soulUrge: "The soul urge counts the vowels of the name from A to Z, and this name has none to count.",
  personality: "The personality number counts the consonants of the name from A to Z, and this name has none to count.",
};

/**
 * One name number's line: its meaning, the "add your name" prompt when there
 * is no name, or why there is no such number (a name like "Io" has no
 * consonants, so its personality number would be 0, which means nothing).
 */
export function nameNumberLine(
  b: Birth,
  nn: NameNumbers | null,
  which: "expression" | "soulUrge" | "personality",
  line: (n: number, m: { title: string; text: string }) => string,
  noName: string,
): string {
  const n = nn?.[which];
  const m = n !== undefined ? MEANING[n] : undefined;
  if (n !== undefined && m) return line(n, m);
  return b.name.trim() ? NO_LETTERS[which] : noName;
}

export const PY_LOVE: Record<number, string> = {
  1: "A year to begin: new people, a new chapter in an old bond, or finally asking.",
  2: "The year of the pair. Patience, partnership, slow closeness; let it come to you.",
  3: "Social and light. Flirtation, friends, fun; keep it playful and it goes well.",
  4: "A year for the foundations of love: commitment, routine, the unglamorous work.",
  5: "Change in love. Attraction is strong and restless; hold loosely, decide late.",
  6: "The home year. Marriage, family, responsibility to the people you love; a strong year to commit.",
  7: "Inward. Fewer people, more honesty; a year to know your own heart before sharing it.",
  8: "Love and power. Ambition and partnership meet; the relationship that helps you both rise.",
  9: "Endings and forgiveness. Release what is finished so the next cycle has room.",
};
export const PY_WORK: Record<number, string> = {
  1: "Launch. Start the business, take the job, put your name on it.",
  2: "Partnerships and patience. Negotiate, cooperate, wait for the right moment.",
  3: "Visibility. Pitch, publish, present; the year for the work to be seen.",
  4: "Build. Systems, qualifications, the slow graft that pays later.",
  5: "Change of direction. New field, new city, new way of working; stay flexible.",
  6: "Responsibility. Promotion to lead, service, work with and for the family.",
  7: "Study and strategy. Research, retrain, think; not the year for the big launch.",
  8: "Harvest. Money, authority and recognition; the results year of the cycle.",
  9: "Completion. Finish the project, close the chapter, clear the decks.",
};
export const plainYear = (py: number) => (py > 9 ? ({ 11: 2, 22: 4, 33: 6 } as Record<number, number>)[py] : py);
