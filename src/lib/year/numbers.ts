import { dateNumbers, MEANING } from "@/lib/numerology/core";
import { dateOf, dayOf } from "./types";

/*
 * The numbers on the calendar: the personal day, month and year as this
 * site counts them (src/lib/numerology/core.ts turns the personal year on
 * the birthday). A theme to think with, not a forecast.
 */

export const NUMBERS_LINE = "Numerology as this site counts it: a theme to think with, not a forecast.";

/** One colour per number, from the site's palette; the master numbers share gold. */
export const NUMBER_COLOUR: Record<number, string> = {
  1: "#a2ff57",
  2: "#9cc8ff",
  3: "#ffd447",
  4: "#6dffb8",
  5: "#3ae1da",
  6: "#ff8fc8",
  7: "#5cc8ff",
  8: "#ff5a6e",
  9: "#f6ffee",
  11: "#ffd65c",
  22: "#ffd65c",
  33: "#ffd65c",
};
export const isMaster = (n: number) => n === 11 || n === 22 || n === 33;

export type DayNumbers = { day: number; month: number; year: number; lifePath: number };

/** The personal numbers in force on a local day. */
export function numbersOn(birthIso: string, day: string): DayNumbers | null {
  const n = dateNumbers(birthIso, dateOf(day));
  return n ? { day: n.personalDay, month: n.personalMonth, year: n.personalYear, lifePath: n.lifePath } : null;
}

export const meaningOf = (n: number) => MEANING[n] ?? MEANING[((n - 1) % 9) + 1];

/** The days in [from, to] the personal year changes on, as dateNumbers decides it (29 Feb births turn on 1 March in common years). */
export function yearTurns(birthIso: string, from: string, to: string): { day: string; year: number }[] {
  const out: { day: string; year: number }[] = [];
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthIso);
  if (!m) return out;
  const month = Number(m[2]);
  const date = Number(m[3]);
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
    // the first day on or after the birthday in year y; 29 Feb in a common year falls through to 1 March
    const candidate = new Date(y, month - 1, date, 12);
    const day = dayOf(candidate);
    if (day < from || day > to) continue;
    const n = dateNumbers(birthIso, candidate);
    if (n) out.push({ day, year: n.personalYear });
  }
  return out;
}

/** The local birthday in year y (29 Feb on 28 Feb in a common year, the way most people keep it). */
export function birthdayIn(birthIso: string, y: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthIso);
  if (!m) return null;
  const month = Number(m[2]);
  let date = Number(m[3]);
  const last = new Date(y, month, 0).getDate();
  if (date > last) date = last;
  return `${y}-${m[2]}-${String(date).padStart(2, "0")}`;
}
