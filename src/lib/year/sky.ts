import {
  NextGlobalSolarEclipse,
  NextLunarEclipse,
  NextMoonQuarter,
  SearchGlobalSolarEclipse,
  SearchLunarEclipse,
  SearchMoonQuarter,
  Seasons,
  type AstroTime,
} from "astronomy-engine";
import { degreeInSign, signOf } from "@/lib/astro/chart";
import { BODY_COLOUR } from "@/lib/astro/colours";
import { BODY_GLYPH, BODY_LABEL, longitudeOf, type Body } from "@/lib/astro/ephemeris";
import { dayOf } from "./types";

/*
 * The sky's own dates, the same for everyone: new and full moons, eclipses,
 * the equinoxes and solstices, and the days Mercury, Venus and Mars appear
 * to stop and turn. All from astronomy-engine (the moons, eclipses and
 * seasons to the minute; the stations to about ten minutes), in UTC, and
 * placed on the browser's local day. Worked out once per calendar year.
 */

export type SkyEvent = {
  key: string;
  kind: "moon" | "eclipse" | "station" | "season";
  at: Date;
  title: string;
  short: string;
  glyph: string;
  colour: string;
  /** Where in the zodiac it happens (tropical), for eclipses and moons. */
  longitude?: number;
  fact: string;
  reading?: string;
  tier: 1 | 2;
  /** Penumbral lunar eclipses are faint even to the eye; they stay out of "Key dates". */
  faint?: boolean;
};

/** A planet's apparent backward run, from the station retrograde to the station direct. */
export type RetroSpan = { key: string; body: Body; start: Date; end: Date };

export const ICE = "#9cc8ff";
export const MINT = "#6dffb8";

const MOON_LINE = "Astronomy. New for starting, full for finishing is folk tradition.";
const ECLIPSE_LINE = "Visibility where you live is not worked out here. Tradition reads eclipses as turning points; they cause nothing.";
const STATION_LINE = "The apparent backward motion seen from Earth is real; 'bad for contracts' is modern pop astrology.";

const cache = new Map<number, { events: SkyEvent[]; spans: RetroSpan[] }>();

const inYear = (d: Date, year: number) => d.getFullYear() === year;
const startOf = (year: number) => new Date(Date.UTC(year, 0, 1) - 2 * 86400000);
const wrap = (x: number) => ((x + 540) % 360) - 180;

function moons(year: number): SkyEvent[] {
  const out: SkyEvent[] = [];
  let mq = SearchMoonQuarter(startOf(year));
  for (let guard = 0; guard < 60 && mq.time.date.getFullYear() <= year; guard++) {
    const at = mq.time.date;
    if ((mq.quarter === 0 || mq.quarter === 2) && inYear(at, year)) {
      const full = mq.quarter === 2;
      const lon = longitudeOf("moon", at);
      const sign = signOf(lon);
      out.push({
        key: `moon:${at.toISOString()}`,
        kind: "moon",
        at,
        title: `${full ? "Full" : "New"} moon in ${sign.name}`,
        short: `${full ? "Full" : "New"} moon`,
        glyph: full ? "●" : "○",
        colour: ICE,
        longitude: lon,
        fact: `${full ? "The Moon opposite the Sun" : "The Moon and the Sun together"}, at ${degreeInSign(lon)} ${sign.name}.`,
        reading: MOON_LINE,
        tier: 2,
      });
    }
    mq = NextMoonQuarter(mq);
  }
  return out;
}

function eclipses(year: number): SkyEvent[] {
  const out: SkyEvent[] = [];
  const add = (peak: AstroTime, kind: string, solar: boolean) => {
    const at = peak.date;
    if (!inYear(at, year)) return;
    const lon = longitudeOf(solar ? "sun" : "moon", at);
    const sign = signOf(lon);
    const name = `${kind[0].toUpperCase()}${kind.slice(1)} ${solar ? "solar" : "lunar"} eclipse`;
    out.push({
      key: `eclipse:${at.toISOString()}`,
      kind: "eclipse",
      at,
      title: `${name} in ${sign.name}`,
      short: `${solar ? "Solar" : "Lunar"} eclipse`,
      glyph: "◐",
      colour: ICE,
      longitude: lon,
      fact: `${name}, greatest at this moment (seen from somewhere on Earth), at ${degreeInSign(lon)} ${sign.name}.`,
      reading: ECLIPSE_LINE,
      tier: 2,
      faint: !solar && kind === "penumbral",
    });
  };
  let lunar = SearchLunarEclipse(startOf(year));
  for (let guard = 0; guard < 8 && lunar.peak.date.getFullYear() <= year; guard++) {
    add(lunar.peak, lunar.kind, false);
    lunar = NextLunarEclipse(lunar.peak);
  }
  let solar = SearchGlobalSolarEclipse(startOf(year));
  for (let guard = 0; guard < 8 && solar.peak.date.getFullYear() <= year; guard++) {
    add(solar.peak, solar.kind, true);
    solar = NextGlobalSolarEclipse(solar.peak);
  }
  return out;
}

function seasons(year: number): SkyEvent[] {
  const s = Seasons(year);
  const list: [AstroTime, string, string][] = [
    [s.mar_equinox, "March equinox", "The Sun crosses the celestial equator going north: day and night about equal."],
    [s.jun_solstice, "June solstice", "The Sun at its furthest north: the longest day in the north, the shortest in the south."],
    [s.sep_equinox, "September equinox", "The Sun crosses the celestial equator going south: day and night about equal."],
    [s.dec_solstice, "December solstice", "The Sun at its furthest south: the shortest day in the north, the longest in the south."],
  ];
  return list
    .filter(([t]) => inYear(t.date, year))
    .map(([t, title, fact]) => ({ key: `season:${t.date.toISOString()}`, kind: "season" as const, at: t.date, title, short: title.split(" ")[1], glyph: "✳", colour: MINT, fact, tier: 2 as const }));
}

/** How fast a body moves along the zodiac at t, degrees a day (negative when it appears to go backwards). */
const speed = (body: Body, t: number) => wrap(longitudeOf(body, new Date(t + 3600000)) - longitudeOf(body, new Date(t - 3600000))) * 12;

/** Every station of the body between two instants, refined to about ten minutes. */
function stationsBetween(body: Body, from: number, to: number): { at: Date; retro: boolean }[] {
  const out: { at: Date; retro: boolean }[] = [];
  const DAY = 86400000;
  let prevT = from;
  let prev = speed(body, prevT);
  for (let t = from + DAY; t <= to; t += DAY) {
    const v = speed(body, t);
    if (Math.sign(v) !== Math.sign(prev) && prev !== 0) {
      let lo = prevT;
      let hi = t;
      const loV = prev;
      for (let k = 0; k < 14; k++) {
        const mid = (lo + hi) / 2;
        const mv = speed(body, mid);
        if (Math.sign(mv) === Math.sign(loV)) lo = mid;
        else hi = mid;
      }
      out.push({ at: new Date((lo + hi) / 2), retro: loV > 0 });
    }
    prevT = t;
    prev = v;
  }
  return out;
}

function stations(year: number): { events: SkyEvent[]; spans: RetroSpan[] } {
  const events: SkyEvent[] = [];
  const spans: RetroSpan[] = [];
  // a wide window, so a backward run that starts or ends in the next or last year still has both ends
  const from = Date.UTC(year, 0, 1) - 120 * 86400000;
  const to = Date.UTC(year + 1, 0, 1) + 120 * 86400000;
  for (const body of ["mercury", "venus", "mars"] as Body[]) {
    const list = stationsBetween(body, from, to);
    list.forEach((s, i) => {
      if (s.retro) {
        const end = list.slice(i + 1).find((x) => !x.retro);
        if (end && (inYear(s.at, year) || inYear(end.at, year) || (s.at.getFullYear() < year && end.at.getFullYear() > year))) spans.push({ key: `retro:${body}:${s.at.toISOString()}`, body, start: s.at, end: end.at });
      }
      if (!inYear(s.at, year)) return;
      const lon = longitudeOf(body, s.at);
      const sign = signOf(lon);
      events.push({
        key: `station:${body}:${s.at.toISOString()}`,
        kind: "station",
        at: s.at,
        title: `${BODY_LABEL[body]} stations ${s.retro ? "retrograde" : "direct"} in ${sign.name}`,
        short: `${BODY_LABEL[body]} ${s.retro ? "℞" : "direct"}`,
        glyph: `${BODY_GLYPH[body]}${s.retro ? "℞" : "D"}`,
        colour: BODY_COLOUR[body],
        longitude: lon,
        fact: `${BODY_LABEL[body]} appears to stand still at ${degreeInSign(lon)} ${sign.name}, then ${s.retro ? "seems to run backwards" : "goes forwards again"}.`,
        reading: STATION_LINE,
        tier: body === "mercury" ? 1 : 2,
      });
    });
  }
  return { events, spans };
}

/** The sky's dates for one calendar year (local), worked out once. */
export function skyYear(year: number): { events: SkyEvent[]; spans: RetroSpan[] } {
  const hit = cache.get(year);
  if (hit) return hit;
  const st = stations(year);
  const result = { events: [...moons(year), ...eclipses(year), ...seasons(year), ...st.events].sort((a, b) => a.at.getTime() - b.at.getTime()), spans: st.spans };
  cache.set(year, result);
  return result;
}

/** The sky's dates between two local days, inclusive. */
export function skyBetween(from: string, to: string): { events: SkyEvent[]; spans: RetroSpan[] } {
  const events: SkyEvent[] = [];
  const spans = new Map<string, RetroSpan>();
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
    const s = skyYear(y);
    for (const e of s.events) {
      const day = dayOf(e.at);
      if (day >= from && day <= to) events.push(e);
    }
    for (const sp of s.spans) if (dayOf(sp.end) >= from && dayOf(sp.start) <= to) spans.set(sp.key, sp);
  }
  return { events, spans: [...spans.values()] };
}
