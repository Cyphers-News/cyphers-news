/**
 * Date numerology: the numbers a calendar date carries, the way the gematria
 * community works them. A date is read five ways, each a sum of its parts:
 * the full date (day + month + century + short year), the reduced year
 * (day + month + the year's digits), every digit, the short year (day +
 * month + two-digit year) and the short year's digits; the whole year
 * (day + month + four-digit year) is given too. Each sum is also reduced to
 * a root, keeping the master numbers 11, 22 and 33. Beside those: the day of
 * the year and the days left, the week, the weekday, the universal year,
 * month and day, and the date in words for the cyphers. Two dates give the
 * span between them in days, weeks, months and years. No imports: the whole
 * file is arithmetic on {y, m, d}, with the calendar done through Date.UTC
 * so no time zone or daylight change can shift a day.
 */

export type Ymd = { y: number; m: number; d: number };

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ORDINALS = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth", "twenty-first", "twenty-second", "twenty-third", "twenty-fourth", "twenty-fifth", "twenty-sixth", "twenty-seventh", "twenty-eighth", "twenty-ninth", "thirtieth", "thirty-first"];
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

export const MASTERS = [11, 22, 33];

// ---- the calendar ----------------------------------------------------------

export function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

export function daysInYear(y: number): number {
  return isLeap(y) ? 366 : 365;
}

/** YYYY-MM-DD to a date, or null when it is not one (the 31st of April is not). */
export function parseIso(s: string | null | undefined): Ymd | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? "");
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return { y, m: mo, d };
}

export function toIso(a: Ymd): string {
  return `${String(a.y).padStart(4, "0")}-${String(a.m).padStart(2, "0")}-${String(a.d).padStart(2, "0")}`;
}

/** Today where the reader is: the browser's local date. */
export function localToday(now = new Date()): Ymd {
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

function epochDay(a: Ymd): number {
  return Math.round(Date.UTC(a.y, a.m - 1, a.d) / 86400000);
}

/** Days from a to b: positive when b is later. */
export function daysBetween(a: Ymd, b: Ymd): number {
  return epochDay(b) - epochDay(a);
}

export function addDays(a: Ymd, n: number): Ymd {
  const t = new Date(Date.UTC(a.y, a.m - 1, a.d) + n * 86400000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

/** 0 Sunday … 6 Saturday. */
export function weekday(a: Ymd): number {
  return new Date(Date.UTC(a.y, a.m - 1, a.d)).getUTCDay();
}

export function dayOfYear(a: Ymd): number {
  return daysBetween({ y: a.y, m: 1, d: 1 }, a) + 1;
}

/** The ISO week (Monday first, week 1 holds the first Thursday), with the year it belongs to. */
export function isoWeek(a: Ymd): { week: number; year: number } {
  const t = new Date(Date.UTC(a.y, a.m - 1, a.d));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const year = t.getUTCFullYear();
  const first = Date.UTC(year, 0, 1);
  return { week: Math.ceil(((t.getTime() - first) / 86400000 + 1) / 7), year };
}

export function sameDay(a: Ymd, b: Ymd): boolean {
  return a.y === b.y && a.m === b.m && a.d === b.d;
}

/** "Saturday 13 December 2026" */
export function longDate(a: Ymd): string {
  return `${WEEKDAYS[weekday(a)]} ${a.d} ${MONTHS[a.m - 1]} ${a.y}`;
}

/** "13 Dec 2026" */
export function shortDate(a: Ymd): string {
  return `${a.d} ${MONTHS[a.m - 1].slice(0, 3)} ${a.y}`;
}

// ---- the numbers -----------------------------------------------------------

export function digitSum(n: number | string): number {
  let s = 0;
  for (const ch of String(n)) if (ch >= "0" && ch <= "9") s += Number(ch);
  return s;
}

/** The digits joined with +: "1+3+1+2+2+0+2+6". */
export function digitTerms(n: number | string): string {
  return String(n).split("").join(" + ");
}

/** Reduce to a root, stopping on a master number (11, 22, 33) unless `plain`. */
export function reduce(n: number, plain = false): number {
  let x = Math.abs(Math.trunc(n));
  while (x > 9) {
    if (!plain && MASTERS.includes(x)) return x;
    x = digitSum(x);
  }
  return x;
}

export type DateSum = {
  key: "full" | "reducedYear" | "digits" | "short" | "shortDigits" | "whole";
  label: string;
  /** How the sum is built, day first: "13 + 12 + 20 + 26". */
  terms: string;
  total: number;
  reduced: number;
};

/** The ways a date is summed: the first five are the community's standard five, the sixth the whole year. */
export function dateSums(a: Ymd): DateSum[] {
  const yy = a.y % 100;
  const cc = Math.floor(a.y / 100);
  const mk = (key: DateSum["key"], label: string, terms: string, total: number): DateSum => ({ key, label, terms, total, reduced: reduce(total) });
  return [
    mk("full", "Full date", `${a.d} + ${a.m} + ${cc} + ${yy}`, a.d + a.m + cc + yy),
    mk("reducedYear", "Reduced year", `${a.d} + ${a.m} + ${digitTerms(a.y)}`, a.d + a.m + digitSum(a.y)),
    mk("digits", "Every digit", digitTerms(`${a.d}${a.m}${a.y}`), digitSum(`${a.d}${a.m}${a.y}`)),
    mk("short", "Short year", `${a.d} + ${a.m} + ${yy}`, a.d + a.m + yy),
    mk("shortDigits", "Short digits", digitTerms(`${a.d}${a.m}${yy}`), digitSum(`${a.d}${a.m}${yy}`)),
    mk("whole", "Whole year", `${a.d} + ${a.m} + ${a.y}`, a.d + a.m + a.y),
  ];
}

/** The universal year, month and day: the year reduced, the month added and reduced, the day added and reduced. */
export function universal(a: Ymd): { year: number; month: number; day: number } {
  const year = reduce(a.y);
  const month = reduce(year + a.m);
  const day = reduce(month + a.d);
  return { year, month, day };
}

// ---- the date in words -----------------------------------------------------

function tensWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = TENS[Math.floor(n / 10)];
  return n % 10 ? `${t}-${ONES[n % 10]}` : t;
}

/** A year said aloud: "twenty twenty-six", "nineteen eighty-four", "two thousand and nine", "ten sixty-six", "one thousand". */
export function yearWords(y: number): string {
  if (y < 1000 || y > 9999) return String(y);
  const hi = Math.floor(y / 100), lo = y % 100;
  const round = hi % 10 === 0; // 1000, 2000: "one thousand", not "ten hundred"
  if (lo === 0) return round ? `${ONES[hi / 10]} thousand` : `${tensWords(hi)} hundred`;
  if (lo < 10) return round ? `${ONES[hi / 10]} thousand and ${ONES[lo]}` : `${tensWords(hi)} oh ${ONES[lo]}`;
  return `${tensWords(hi)} ${tensWords(lo)}`;
}

export type DatePhrase = { key: string; label: string; text: string };

/** The date as it is said: the weekday, the month, the day and month, and the whole thing. */
export function datePhrases(a: Ymd): DatePhrase[] {
  const month = MONTHS[a.m - 1];
  const ord = ORDINALS[a.d];
  return [
    { key: "weekday", label: "The weekday", text: WEEKDAYS[weekday(a)] },
    { key: "month", label: "The month", text: month },
    { key: "dayMonth", label: "Day and month", text: `${month} ${ord}` },
    { key: "monthFirst", label: "Said the other way", text: `${ord} of ${month}` },
    { key: "whole", label: "The whole date", text: `${month} ${ord} ${yearWords(a.y)}` },
  ];
}

// ---- two dates -------------------------------------------------------------

export type Span = {
  /** Signed days from the first to the second. */
  days: number;
  /** The same counted with both ends in. */
  inclusive: number;
  weeks: number;
  weekDays: number;
  /** Calendar months and the days over. */
  months: number;
  monthDays: number;
  /** Calendar years, months and days. */
  years: number;
  yearMonths: number;
  yearDays: number;
  hours: number;
  minutes: number;
};

/** The span from a to b. The calendar parts are counted forward from the earlier date. */
export function span(a: Ymd, b: Ymd): Span {
  const days = daysBetween(a, b);
  const abs = Math.abs(days);
  const [lo, hi] = days >= 0 ? [a, b] : [b, a];
  // whole months counted forward from the earlier date (31 January + 1 month is 28 February), then the days over
  let months = (hi.y - lo.y) * 12 + (hi.m - lo.m);
  if (months > 0 && daysBetween(offsetDate(lo, { y: 0, m: months, w: 0, d: 0 }), hi) < 0) months -= 1;
  const d = daysBetween(offsetDate(lo, { y: 0, m: months, w: 0, d: 0 }), hi);
  return {
    days,
    inclusive: abs + 1,
    weeks: Math.floor(abs / 7),
    weekDays: abs % 7,
    months,
    monthDays: d,
    years: Math.floor(months / 12),
    yearMonths: months % 12,
    yearDays: d,
    hours: abs * 24,
    minutes: abs * 1440,
  };
}

/** Each number of `marks` as a date that many days from `a`, forward or back. */
export function distances(a: Ymd, marks: Iterable<number>, back = false): { n: number; date: Ymd }[] {
  return [...marks].sort((x, y) => x - y).map((n) => ({ n, date: addDays(a, back ? -n : n) }));
}

// ---- the date calculator ---------------------------------------------------

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st, 347th. */
export function nth(n: number): string {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** A date moved by calendar years and months (the day held, or the month's last day when it is shorter), then by weeks and days. */
export function offsetDate(a: Ymd, o: { y: number; m: number; w: number; d: number }): Ymd {
  const months = a.m - 1 + o.m + o.y * 12;
  const y = a.y + Math.floor(months / 12);
  const m = (((months % 12) + 12) % 12) + 1;
  if (y < 1 || y > 9999) return a;
  const moved = { y, m, d: Math.min(a.d, daysInMonth(y, m)) };
  return addDays(moved, o.w * 7 + o.d);
}

/**
 * The span between two dates said every way the date calculator says it, as
 * lines of [value, unit] pairs, the longest units first: years, months, weeks
 * and days; years, months and days; … down to the plain days. A line is left
 * out when it would only repeat a shorter one. `edge` is the calculator's
 * Include End Date (+1) or Exclude Start Date (−1).
 */
export function spanLines(a: Ymd, b: Ymd, edge: -1 | 0 | 1 = 0): [number, string][][] {
  const days = Math.abs(daysBetween(a, b)) + edge;
  if (days <= 0) return [[[0, "days"]]];
  const [lo] = daysBetween(a, b) >= 0 ? [a, b] : [b, a];
  const hi = addDays(lo, days);
  const s = span(lo, hi);
  const unit = (n: number, one: string) => [n, n === 1 ? one : `${one}s`] as [number, string];
  const lines: [number, string][][] = [];
  // a line drops its empty parts ("1 year", not "1 year, 0 days"); one that says only days is the last line's job
  const keep = (parts: [number, string][]) => {
    const line = parts.filter(([n]) => n !== 0);
    const key = line.map((p) => p.join(" ")).join(",");
    if (line.length === 0 || (line.length === 1 && /^day/.test(line[0][1]))) return;
    if (!lines.some((l) => l.map((p) => p.join(" ")).join(",") === key)) lines.push(line);
  };
  const ymDays = s.yearDays;
  if (s.years > 0) {
    keep([unit(s.years, "year"), unit(s.yearMonths, "month"), unit(Math.floor(ymDays / 7), "week"), unit(ymDays % 7, "day")]);
    keep([unit(s.years, "year"), unit(s.yearMonths, "month"), unit(ymDays, "day")]);
    const afterYears = daysBetween({ y: lo.y + s.years, m: lo.m, d: Math.min(lo.d, daysInMonth(lo.y + s.years, lo.m)) }, hi);
    keep([unit(s.years, "year"), unit(Math.floor(afterYears / 7), "week"), unit(afterYears % 7, "day")]);
    keep([unit(s.years, "year"), unit(afterYears, "day")]);
  }
  if (s.months > 0) {
    keep([unit(s.months, "month"), unit(Math.floor(s.monthDays / 7), "week"), unit(s.monthDays % 7, "day")]);
    keep([unit(s.months, "month"), unit(s.monthDays, "day")]);
  }
  if (s.weeks > 0) keep([unit(Math.floor(days / 7), "week"), unit(days % 7, "day")]);
  lines.push([unit(days, "day")]);
  return lines;
}
