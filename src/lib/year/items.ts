import { SearchSunLongitude } from "astronomy-engine";
import type { Birth, Person } from "@/components/astro/birth-store";
import type { KeptDate } from "@/components/dates/kept-store";
import { degreeInSign, houseOf, separation, signOf, type Chart } from "@/lib/astro/chart";
import { BODY_COLOUR, GOLD } from "@/lib/astro/colours";
import { BODY_GLYPH, BODY_LABEL, type Body } from "@/lib/astro/ephemeris";
import { ageOn } from "@/lib/astro/from-birth";
import { PERSONAL_YEAR } from "@/lib/numerology/core";
import { ASKS } from "@/lib/planner/nudges";
import type { Goal } from "@/lib/planner/store";
import { ordinal } from "@/lib/reports/common";
import { daysFrom, readLabel, spanEnd } from "./label";
import { birthdayIn, yearTurns } from "./numbers";
import { ICE, skyBetween } from "./sky";
import { targetLabel, transitFact, transitTitle, type TransitHit } from "./transits";
import { addDays, dateOf, dayOf, shortDay, timeOf, type CalItem, type CalKind, type Lane, type Layer } from "./types";

/*
 * Everything the calendar places on a day, as one list of CalItems: the
 * member's own notes, kept dates, plans and People's birthdays; their
 * birthday, personal-year turn and solar return; the sky's dates; and the
 * slow planets' exact transits. Each source is its own function so the page
 * can show the member's own things at once and the sky as it is worked out.
 */

export const LIME = "#a2ff57";
export const TEAL = "#3ae1da";
export const PINK = "#ff8fc8";

/*
 * A key day fills its whole square with a colour by what it holds: gold for
 * a birthday (yours or someone in People), pink for what you wrote (notes,
 * plans, kept dates), ice blue for the sky's big dates (eclipses, Mercury's
 * stations, the slow planets' exact hits to your chart). No purple, orange
 * or brown.
 */
export type Fill = "birthday" | "note" | "sky";
export const FILLS: Fill[] = ["birthday", "note", "sky"];
export const FILL_COLOUR: Record<Fill, string> = { birthday: GOLD, note: PINK, sky: ICE };
/** The words for a fill: a day's ("a birthday"), and a month's count ("2 birthdays"). */
export const FILL_WORD: Record<Fill, { day: string; one: string; many: string }> = {
  birthday: { day: "a birthday", one: "birthday", many: "birthdays" },
  note: { day: "your own", one: "note or plan of yours", many: "notes and plans of yours" },
  sky: { day: "a sky date", one: "sky date", many: "sky dates" },
};

/** The fill one thing gives its day, if any (faint things, done plans and old anniversaries give none; nor do the moon's phases). */
export function fillOf(i: CalItem): Fill | null {
  // a note over several days is drawn as a bar across them, not as filled squares
  if (i.faint || isSpan(i)) return null;
  if (i.kind === "birthday" || i.kind === "person" || i.kind === "year-turn") return "birthday";
  if (i.layer === "mine") return "note";
  if (i.kind === "eclipse" || (i.tier === 1 && (i.layer === "planets" || i.layer === "eclipses"))) return "sky";
  return null;
}

/** A note that covers several days (drawn as a bar through them). */
export const isSpan = (i: CalItem): i is CalItem & { end: string } => !!i.end && i.end > i.day;

/** "Tue 22 Dec to Thu 24 Dec, 3 days" */
export function spanWords(day: string, end: string): string {
  const n = daysFrom(day, end) + 1;
  return `${shortDay(day)} to ${shortDay(end)}, ${n} days`;
}

/** What a day is filled with, in the order birthday, note, sky. */
export function fillsOf(items: CalItem[]): Fill[] {
  const has = new Set(items.map(fillOf));
  return FILLS.filter((f) => has.has(f));
}

/** The square's paint, as an image (so it can wash in): one colour, or hard diagonal bands when a day holds two or three kinds. */
export function fillPaint(fills: Fill[]): string | null {
  if (fills.length === 0) return null;
  if (fills.length === 1) return `linear-gradient(${FILL_COLOUR[fills[0]]}, ${FILL_COLOUR[fills[0]]})`;
  const step = 100 / fills.length;
  return `linear-gradient(135deg, ${fills.map((f, i) => `${FILL_COLOUR[f]} ${(i * step).toFixed(1)}% ${((i + 1) * step).toFixed(1)}%`).join(", ")})`;
}

/**
 * A day worth a little celebration on the calendar: a
 * birthday (yours, someone's from People, or a note of yours that says so)
 * or a romantic date (a note about a date night, an anniversary, a wedding,
 * or one with hearts in it). Faint things and done plans don't count.
 */
export type DayFx = "bday" | "love";
const BDAY_WORDS = /\b(birthday|bday|b-day)\b|🎂|🥳|🎈/iu;
const LOVE_WORDS = /\b(date night|first date|anniversary|valentines?|romantic|romance|wedding|honeymoon|propos(e|al)|engage(d|ment)|love|lover)\b|date with|❤|♥|💕|💖|💗|💘|💞|💍|😍|🥰|💋/iu;
export function fxOf(items: CalItem[]): DayFx[] {
  const on = new Set<DayFx>();
  for (const i of items) {
    if (i.faint || i.done) continue;
    if (i.kind === "birthday" || i.kind === "person") on.add("bday");
    if (i.layer !== "mine") continue;
    if (BDAY_WORDS.test(i.title)) on.add("bday");
    if (LOVE_WORDS.test(i.title)) on.add("love");
  }
  return (["bday", "love"] as const).filter((f) => on.has(f));
}

export const BIRTHDAY_LINE = "This site turns the year on your birthday; some schools use 1 January.";
export const SOLAR_LINE = "Astronomy: the Sun is back on its birth longitude. Reading the year from it is tradition.";

/** A one-off note on the calendar is a kept date with an "n-" id; a yearly one "y-". Kept dates made on the Dates page have plain ids. */
export const isNote = (id: string) => id.startsWith("n-");
export const isYearly = (id: string) => id.startsWith("y-");

/** A note's label carries its last day (a note over several days) and its time as markers in front: see ./label. */
export { daysFrom, MAX_SPAN_DAYS, readLabel, spanEnd, textRoom, writeLabel } from "./label";
/** A time at the start of a quick note: "9:30 dentist", "09.30 dentist", "2pm call", "2:15pm call". */
export function readQuick(raw: string): { time?: string; text: string } {
  const s = raw.trim();
  const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s+(.+)$/i.exec(s);
  if (m && (m[2] || m[3])) {
    let h = Number(m[1]);
    const min = Number(m[2] ?? "0");
    const ap = m[3]?.toLowerCase();
    if (ap && h >= 1 && h <= 12) h = (h % 12) + (ap === "pm" ? 12 : 0);
    else if (ap) h = -1;
    if (h >= 0 && h <= 23 && min <= 59) return { time: `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`, text: m[4].trim() };
  }
  return { text: s };
}

const ISO4 = /^\d{4}-\d{2}-\d{2}$/;

/** The day a date's month and day fall on in year y (29 February on the 28th in a common year). */
function onYear(iso: string, y: number): string {
  const month = Number(iso.slice(5, 7));
  const day = Math.min(Number(iso.slice(8, 10)), new Date(y, month, 0).getDate());
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
const yearsIn = (from: string, to: string) => {
  const out: number[] = [];
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) out.push(y);
  return out;
};

function mine(kind: CalKind, day: string, title: string, extra: Partial<CalItem> & Pick<CalItem, "key" | "glyph" | "colour" | "source" | "movable">): CalItem {
  return { kind, layer: "mine", day, title, short: title, tier: 1, ...extra };
}

/** The member's own: notes, kept dates (past ones as faint anniversaries), dated plans and People's birthdays. */
export function mineItems(kept: KeptDate[], goals: Goal[], people: Person[], from: string, to: string): CalItem[] {
  const out: CalItem[] = [];
  const years = yearsIn(from, to);
  for (const k of kept) {
    if (!ISO4.test(k.iso)) continue;
    const { time, text, end: marked } = readLabel(k.label);
    const source = { type: "kept" as const, id: k.id };
    // a note over several days: its last day (one that comes after its first, within a year)
    const end = isNote(k.id) || isYearly(k.id) ? spanEnd(k.iso, marked) : undefined;
    if (isNote(k.id)) {
      if ((end ?? k.iso) >= from && k.iso <= to) out.push(mine("note", k.iso, text || "Note", { key: `kept:${k.id}`, time, end, glyph: "✎", colour: PINK, source, movable: true, fact: end ? `Your note, ${spanWords(k.iso, end)}` : "Your note" }));
    } else if (isYearly(k.id)) {
      // every year: the same number of days from the day it falls on
      const len = end ? daysFrom(k.iso, end) : 0;
      for (const y of years) {
        const day = onYear(k.iso, y);
        const last = len ? addDays(day, len) : undefined;
        if ((last ?? day) >= from && day <= to) out.push(mine("yearly", day, text || "Every year", { key: `kept:${k.id}:${y}`, time, end: last, glyph: "↻", colour: PINK, source, movable: false, fact: last ? `Your note, every year: ${spanWords(day, last)}` : "Your note, every year on this day" }));
      }
    } else {
      if (k.iso >= from && k.iso <= to) out.push(mine("kept", k.iso, text || "Kept date", { key: `kept:${k.id}`, time, glyph: "◇", colour: PINK, source, movable: false, fact: "A date you keep on the Dates page" }));
      for (const y of years) {
        if (y <= Number(k.iso.slice(0, 4))) continue;
        const day = onYear(k.iso, y);
        if (day < from || day > to) continue;
        const n = y - Number(k.iso.slice(0, 4));
        out.push(mine("kept", day, `${text || "Kept date"} · ${n} year${n === 1 ? "" : "s"}`, { key: `kept:${k.id}:${y}`, glyph: "◇", colour: PINK, source, movable: false, faint: true, fact: `${n} year${n === 1 ? "" : "s"} since ${k.iso}, a date you keep on the Dates page` }));
      }
    }
  }
  for (const g of goals) {
    if (!g.targetDate || g.targetDate < from || g.targetDate > to) continue;
    const done = g.doneAt !== null;
    out.push(mine("goal", g.targetDate, g.title, { key: `goal:${g.id}`, glyph: done ? "✓" : "◎", colour: PINK, source: { type: "goal", id: g.id }, movable: !done, done, faint: done, fact: done ? "A plan you finished" : "A plan, due this day" }));
  }
  for (const p of people) {
    if (!ISO4.test(p.birth.date)) continue;
    const name = p.birth.name.trim() || "Someone";
    for (const y of years) {
      const day = birthdayIn(p.birth.date, y);
      if (!day || day < from || day > to) continue;
      const age = y - Number(p.birth.date.slice(0, 4));
      if (age < 0) continue; // not born yet
      out.push(mine("person", day, age === 0 ? `${name} is born` : `${name}'s birthday`, { key: `person:${p.id}:${y}`, short: name, glyph: "✧", colour: GOLD, source: null, movable: false, fact: `${age === 0 ? `${name} was born on this day.` : `${name} turns ${age}.`} From People, kept in this browser only.` }));
    }
  }
  return out;
}

/** "Europe/London", for the day panel's times. */
export function zoneName(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "local time";
  } catch {
    return "local time";
  }
}

/** The member's birthday, the personal-year turn and the solar return, in the range. */
export function selfItems(b: Birth, natal: Chart | null, from: string, to: string): CalItem[] {
  if (!ISO4.test(b.date)) return [];
  const out: CalItem[] = [];
  const turns = yearTurns(b.date, addDays(from, -2), addDays(to, 2));
  const sunLon = natal?.points.find((p) => p.body === "sun")?.longitude ?? null;
  // a year either side too: a 1 January birthday's solar return can fall on 31 December, a 31 December one's on 1 January
  const ys = yearsIn(from, to);
  for (const y of [ys[0] - 1, ...ys, ys[ys.length - 1] + 1]) {
    const bday = birthdayIn(b.date, y);
    if (!bday) continue;
    const turn = turns.find((t) => t.day.slice(0, 4) === String(y));
    const age = ageOn(b, dateOf(turn?.day ?? bday));
    // the solar return: the Sun back on its birth longitude, searched from three days before the birthday
    let sr: Date | null = null;
    if (sunLon !== null) {
      const t = SearchSunLongitude(sunLon, new Date(dateOf(bday).getTime() - 3 * 86400000), 7);
      sr = t ? t.date : null;
    }
    const srDay = sr ? dayOf(sr) : null;
    const srText = sr ? `The Sun is back on ${degreeInSign(sunLon!)} ${signOf(sunLon!).name}, where it was when you were born${b.timeKnown ? "" : ", give or take 12 hours (no birth time, so noon is used)"}.` : "";
    const merged = srDay !== null && (srDay === bday || srDay === addDays(bday, 1));
    const sameTurn = turn?.day === bday;
    if (bday >= from && bday <= to) {
      const bits = [age !== null && age > 0 ? `you turn ${age}` : null, sameTurn ? `personal year ${turn!.year} begins` : null, merged ? `solar return${srDay !== bday ? " the next day" : ""}` : null].filter(Boolean);
      out.push({
        key: `self:birthday:${y}`,
        kind: "birthday",
        layer: "mine",
        day: bday,
        time: merged && srDay === bday && sr ? timeOf(sr) : undefined,
        title: `Your birthday${bits.length ? `: ${bits.join(", ")}` : ""}`,
        short: "Birthday",
        glyph: "✦",
        colour: GOLD,
        tier: 1,
        fact: [sameTurn ? BIRTHDAY_LINE : null, merged ? `${srText} ${SOLAR_LINE}` : null].filter(Boolean).join(" ") || undefined,
        reading: sameTurn ? PERSONAL_YEAR[turn!.year] : undefined,
        movable: false,
        source: null,
      });
    }
    if (turn && !sameTurn && turn.day >= from && turn.day <= to) {
      out.push({ key: `self:turn:${y}`, kind: "year-turn", layer: "numbers", day: turn.day, title: `Personal year ${turn.year} begins`, short: `Year ${turn.year}`, glyph: String(turn.year), colour: GOLD, tier: 1, fact: BIRTHDAY_LINE, reading: PERSONAL_YEAR[turn.year], movable: false, source: null });
    }
    if (sr && srDay && !merged && srDay >= from && srDay <= to) {
      out.push({ key: `self:sr:${y}`, kind: "solar-return", layer: "planets", day: srDay, time: timeOf(sr), title: "Solar return", short: "Solar return", glyph: BODY_GLYPH.sun, colour: GOLD, tier: 1, fact: `${srText} ${SOLAR_LINE}`, movable: false, source: null });
    }
  }
  return out;
}

/** The next solar return on or after a day: the Sun back on its birth longitude. */
export function nextSolarReturn(b: Birth, natal: Chart, from: string): Date | null {
  const sunLon = natal.points.find((p) => p.body === "sun")?.longitude;
  if (sunLon === undefined || !ISO4.test(b.date)) return null;
  for (let y = Number(from.slice(0, 4)); y <= Number(from.slice(0, 4)) + 1; y++) {
    const bday = birthdayIn(b.date, y);
    if (!bday) continue;
    const t = SearchSunLongitude(sunLon, new Date(dateOf(bday).getTime() - 3 * 86400000), 7);
    if (t && dayOf(t.date) >= from) return t.date;
  }
  return null;
}

const NATAL_NEAR: Body[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];

/** The birth point within 3° of a longitude, for eclipses. */
function nearNatal(natal: Chart, lon: number): { label: string; orb: number } | null {
  let best: { label: string; orb: number } | null = null;
  for (const p of natal.points) {
    if (!NATAL_NEAR.includes(p.body) || (p.body === "moon" && !natal.input.timeKnown)) continue;
    const o = separation(lon, p.longitude);
    if (o <= 3 && (!best || o < best.orb)) best = { label: BODY_LABEL[p.body], orb: o };
  }
  for (const [label, l] of [
    ["Ascendant", natal.ascendant],
    ["Midheaven", natal.midheaven],
  ] as const) {
    if (l === null || !natal.cusps) continue;
    const o = separation(lon, l);
    if (o <= 3 && (!best || o < best.orb)) best = { label, orb: o };
  }
  return best;
}

/** The sky's dates in the range, read against the chart where there is one, and the backward runs as lanes. */
export function skyItems(natal: Chart | null, from: string, to: string): { items: CalItem[]; lanes: Lane[] } {
  const { events, spans } = skyBetween(from, to);
  const items: CalItem[] = events.map((e) => {
    let tier = e.tier;
    let fact = e.fact;
    if (e.kind === "moon" && natal?.cusps && e.longitude !== undefined) fact += ` In your ${ordinal(houseOf(e.longitude, natal.cusps))} house.`;
    if (e.kind === "eclipse" && e.longitude !== undefined && natal) {
      const near = e.faint ? null : nearNatal(natal, e.longitude);
      if (near) {
        tier = 1;
        fact += ` Within ${near.orb.toFixed(1)}° of your birth ${near.label}.`;
      }
    }
    const layer: Layer = e.kind === "moon" ? "moon" : e.kind === "station" ? "planets" : "eclipses";
    const kind: CalKind = e.kind;
    return { key: e.key, kind, layer, day: dayOf(e.at), time: timeOf(e.at), title: e.title, short: e.short, glyph: e.glyph, colour: e.colour, tier, fact, reading: e.reading, movable: false, source: null, faint: e.faint };
  });
  const lanes: Lane[] = spans.map((s) => ({
    key: s.key,
    title: `${BODY_LABEL[s.body]} retrograde`,
    glyph: `${BODY_GLYPH[s.body]}℞`,
    colour: BODY_COLOUR[s.body],
    colourTo: s.body === "mercury" ? ICE : BODY_COLOUR[s.body],
    start: dayOf(s.start),
    end: dayOf(s.end),
    exact: [],
    tier: s.body === "mercury" ? 1 : 2,
    fact: `${BODY_LABEL[s.body]} appears to run backwards from ${dayOf(s.start)} to ${dayOf(s.end)}, as the Earth overtakes it or it overtakes the Earth.`,
    reading: "The apparent backward motion seen from Earth is real; 'bad for contracts' is modern pop astrology.",
  }));
  return { items, lanes };
}

/** The exact transits as calendar items. */
export function transitItems(hits: TransitHit[]): CalItem[] {
  return hits.map((h) => ({
    key: h.key,
    kind: h.isReturn ? "return" : "transit",
    layer: "planets",
    day: dayOf(h.at),
    time: timeOf(h.at),
    title: `${transitTitle(h.mover, h.target, h.aspect)}${h.passes > 1 ? `, pass ${h.pass} of ${h.passes}` : ""}`,
    short: h.isReturn ? `${BODY_LABEL[h.mover]} return` : targetLabel(h.target),
    glyph: `${BODY_GLYPH[h.mover]}${h.aspect.glyph}`,
    colour: h.isReturn ? GOLD : BODY_COLOUR[h.mover],
    tier: h.tier,
    fact: `Calculation: ${transitFact(h)} What it means is tradition.`,
    reading: ASKS[h.mover][h.aspect.tone === "minor" ? "neutral" : h.aspect.tone],
    movable: false,
    source: null,
    tone: h.aspect.tone === "minor" ? "neutral" : h.aspect.tone,
  }));
}

/** Order within a day: yours, then birthdays and returns, eclipses, the big transits, stations, moons, seasons, the rest. */
export function rankOf(i: CalItem): number {
  switch (i.kind) {
    case "note":
    case "yearly":
    case "goal":
    case "kept":
    case "person":
      return 0;
    case "birthday":
    case "year-turn":
    case "solar-return":
    case "return":
    case "holiday":
      return 1;
    case "eclipse":
      return 2;
    case "transit":
      return i.tier === 1 ? 3 : 7;
    case "station":
      return 4;
    case "moon":
      return 5;
    case "season":
      return 6;
  }
}

export type Density = "key" | "all";

/** Whether an item shows under the chosen density and layers. Moons and your own things always count as key dates. */
export function shows(i: CalItem, density: Density, layers: Record<Layer, boolean>): boolean {
  if (!layers[i.layer]) return false;
  if (density === "all") return true;
  // an eclipse (not a faint penumbral one) is always a key date
  return i.tier === 1 || i.layer === "moon" || i.layer === "mine" || (i.kind === "eclipse" && !i.faint);
}

/** Items grouped by day, each day in rank order then by time. */
export function byDay(items: CalItem[]): Map<string, CalItem[]> {
  const map = new Map<string, CalItem[]>();
  const put = (day: string, i: CalItem) => {
    const list = map.get(day);
    if (list) list.push(i);
    else map.set(day, [i]);
  };
  for (const i of items) {
    // a note over several days is on each of them (the grid draws it once, as a bar)
    if (isSpan(i)) for (let d = i.day; d <= i.end; d = addDays(d, 1)) put(d, i);
    else put(i.day, i);
  }
  for (const list of map.values()) list.sort((a, b) => rankOf(a) - rankOf(b) || (a.time ?? "99").localeCompare(b.time ?? "99") || a.title.localeCompare(b.title));
  return map;
}
