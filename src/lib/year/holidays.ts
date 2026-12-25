import { seasonOf } from "./fx";
import { addDays, type CalItem } from "./types";

/*
 * The holidays the calendar shows, worked out here with no outside source:
 * the bank holidays of England and Wales (with the substitute weekday when
 * one falls on a weekend) and the days many people in the UK mark anyway
 * (Valentine's, Mother's Day, Halloween, Bonfire Night…). Easter comes from
 * the Gregorian computus. One-off bank holidays (a coronation, a jubilee)
 * are announced by the government and are not here.
 */

export type Holiday = { day: string; name: string; bank: boolean };

/** Holidays wear rose red on the calendar (no purple, orange or brown). */
export const HOLIDAY_COLOUR = "#ff5c7a";
export const HOLIDAY_GLYPH = "✱";

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
/** 0 = Sunday … 6 = Saturday */
const weekdayOf = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, 12).getDay();
};

/** Easter Sunday in year y (Gregorian, the anonymous computus). */
export function easter(y: number): string {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(y, month, day);
}

/** The nth given weekday of a month (n = -1: the last). */
function nthWeekday(y: number, m: number, weekday: number, n: number): string {
  if (n > 0) {
    const first = iso(y, m, 1);
    return addDays(first, ((weekday - weekdayOf(first) + 7) % 7) + 7 * (n - 1));
  }
  const last = iso(y, m, new Date(y, m, 0).getDate());
  return addDays(last, -((weekdayOf(last) - weekday + 7) % 7));
}

const isWeekend = (day: string) => {
  const w = weekdayOf(day);
  return w === 0 || w === 6;
};

/**
 * Fixed-date bank holidays: each takes its own day if that is a weekday not
 * already taken, else the next weekday that is free (Christmas on a Saturday
 * makes Monday the 27th and Boxing Day Tuesday the 28th).
 */
function fixed(dates: { day: string; name: string }[]): Holiday[] {
  const taken = new Set<string>();
  const out: Holiday[] = [];
  for (const { day, name } of dates) {
    let d = day;
    while (isWeekend(d) || taken.has(d)) d = addDays(d, 1);
    taken.add(d);
    if (d === day) out.push({ day, name, bank: true });
    else out.push({ day, name, bank: false }, { day: d, name: `${name} (bank holiday)`, bank: true });
  }
  return out;
}

/** Every holiday in year y, in date order. */
export function holidaysIn(y: number): Holiday[] {
  const e = easter(y);
  const list: Holiday[] = [
    ...fixed([{ day: iso(y, 1, 1), name: "New Year's Day" }]),
    { day: iso(y, 2, 14), name: "Valentine's Day", bank: false },
    { day: addDays(e, -47), name: "Pancake Day", bank: false },
    { day: iso(y, 3, 17), name: "St Patrick's Day", bank: false },
    { day: addDays(e, -21), name: "Mother's Day", bank: false },
    { day: addDays(e, -2), name: "Good Friday", bank: true },
    { day: e, name: "Easter Sunday", bank: false },
    { day: addDays(e, 1), name: "Easter Monday", bank: true },
    { day: nthWeekday(y, 5, 1, 1), name: "Early May bank holiday", bank: true },
    { day: nthWeekday(y, 5, 1, -1), name: "Spring bank holiday", bank: true },
    { day: nthWeekday(y, 6, 0, 3), name: "Father's Day", bank: false },
    { day: nthWeekday(y, 8, 1, -1), name: "Summer bank holiday", bank: true },
    { day: iso(y, 10, 31), name: "Halloween", bank: false },
    { day: iso(y, 11, 5), name: "Bonfire Night", bank: false },
    { day: iso(y, 12, 24), name: "Christmas Eve", bank: false },
    ...fixed([
      { day: iso(y, 12, 25), name: "Christmas Day" },
      { day: iso(y, 12, 26), name: "Boxing Day" },
    ]),
    { day: iso(y, 12, 31), name: "New Year's Eve", bank: false },
  ];
  return list.sort((a, b) => a.day.localeCompare(b.day) || Number(b.bank) - Number(a.bank));
}

/** The next n holidays from a day (that day included). */
export function holidaysFrom(today: string, n: number): Holiday[] {
  const y = Number(today.slice(0, 4));
  return [...holidaysIn(y), ...holidaysIn(y + 1)].filter((h) => h.day >= today).slice(0, n);
}

/** Whole days from today to a holiday, said plainly. */
export function untilWords(today: string, day: string): string {
  const [a, b] = [today, day].map((d) => {
    const [y, m, dd] = d.split("-").map(Number);
    return new Date(y, m - 1, dd, 12).getTime();
  });
  const n = Math.round((b - a) / 86_400_000);
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-");

/** The holidays between two days as calendar items, on their own layer. */
export function holidayItems(from: string, to: string): CalItem[] {
  const out: CalItem[] = [];
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
    for (const h of holidaysIn(y)) {
      if (h.day < from || h.day > to) continue;
      out.push({
        key: `holiday:${h.day}:${slug(h.name)}`,
        kind: "holiday",
        layer: "holidays",
        day: h.day,
        title: h.name,
        short: h.name.replace(" (bank holiday)", "").replace(" bank holiday", ""),
        glyph: HOLIDAY_GLYPH,
        colour: HOLIDAY_COLOUR,
        fx: seasonOf(h.name) ?? undefined,
        tier: 1,
        fact: h.bank ? "A bank holiday in England and Wales." : "A day many people in the UK mark. Not a bank holiday.",
        movable: false,
        source: null,
      });
    }
  }
  return out;
}
