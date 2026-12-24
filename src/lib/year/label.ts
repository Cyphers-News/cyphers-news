/*
 * A calendar note's label, as kept with the Dates page's kept dates (and on
 * the account, which keeps a day and up to 80 characters of label, nothing
 * else). Two optional markers go in front of the words:
 *
 *   "→2026-12-24 " the last day of a note that covers several days
 *   "09:30 "       the note's time
 *
 * so "→2026-12-24 09:30 Rome trip" is a trip from the note's own day to
 * 24 December, starting at half nine. Kept in the label so a note over
 * several days needs no new column and syncs like any other.
 */

const END = /^→(\d{4}-\d{2}-\d{2}) /;
const TIME = /^([01]\d|2[0-3]):([0-5]\d) /;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export type NoteLabel = { end?: string; time?: string; text: string };

/** The longest a note can run: a year (a longer stretch is a kept date, not a note). */
export const MAX_SPAN_DAYS = 366;

export function readLabel(label: string): NoteLabel {
  let rest = label;
  let end: string | undefined;
  const e = END.exec(rest);
  if (e) {
    end = e[1];
    rest = rest.slice(e[0].length);
  }
  const m = TIME.exec(rest);
  if (m) return { end, time: `${m[1]}:${m[2]}`, text: rest.slice(6) };
  return { end, text: rest };
}

export function writeLabel(text: string, time?: string, end?: string): string {
  const e = end && DAY.test(end) ? `→${end} ` : "";
  const t = time && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? `${time} ` : "";
  return `${e}${t}${text.trim()}`.slice(0, 80);
}

/** How many characters the words of a note can have, after its markers. */
export const textRoom = (time?: string, end?: string) => 80 - (time ? 6 : 0) - (end ? 12 : 0);

/** Whole days from one YYYY-MM-DD to another (noon to noon, so a clock change can't make it 0.96). */
export function daysFrom(a: string, b: string): number {
  const at = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return new Date(y, m - 1, day, 12).getTime();
  };
  return Math.round((at(b) - at(a)) / 86_400_000);
}

/** The last day of a note starting on `day`, if its label gives one that comes after it and within a year; otherwise none. */
export function spanEnd(day: string, end: string | undefined): string | undefined {
  if (!end || !DAY.test(end) || !DAY.test(day) || end <= day) return undefined;
  return daysFrom(day, end) <= MAX_SPAN_DAYS ? end : undefined;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A label as a list shows it (the Dates page): the time kept in front as before, the last day said in words. */
export function shownLabel(label: string, day: string): string {
  const { end, time, text } = readLabel(label);
  const last = spanEnd(day, end);
  const to = last ? ` → ${Number(last.slice(8, 10))} ${MON[Number(last.slice(5, 7)) - 1]}${last.slice(0, 4) !== day.slice(0, 4) ? ` ${last.slice(0, 4)}` : ""}` : "";
  return `${time ? `${time} ` : ""}${text}${to}`;
}
