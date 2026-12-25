/*
 * A calendar note's label, as kept with the Dates page's kept dates (and on
 * the account, which keeps a day and up to 80 characters of label, nothing
 * else). Optional markers go in front of the words, in this order:
 *
 *   "◈k7q*s "      its own look: a brand's key or a colour
 *                  (◈#ff5fae ), and an animation's letter (*s; *n for none);
 *                  either part can stand alone, see ./look and ./fx
 *   "→2026-12-24 " the last day of a note that covers several days
 *   "09:30 "       the note's time
 *
 * so "→2026-12-24 09:30 Rome trip" is a trip from the note's own day to
 * 24 December, starting at half nine. Kept in the label so none of it needs
 * a new column and it all syncs like any other note.
 */

// a brand's key is a letter, a digit and a letter: "◈the plan", "◈333 portal" and "◈5th house", typed by hand, are words
// (the space after it all goes when nothing follows: the store trims what it keeps)
const MARK = /^◈(?:([a-z]\d[a-z])|(#[0-9a-f]{6}))?(?:\*([bdshlpgtn]))?(?: |$)/;
const END = /^→(\d{4}-\d{2}-\d{2}) /;
const TIME = /^([01]\d|2[0-3]):([0-5]\d) /;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The most characters a label holds, markers and all. */
export const LABEL_MAX = 80;

/** An entry's own choice: a brand's key or a colour (never both), and an animation's letter ("n" = none). Nothing chosen: the words decide. */
export type Mark = { brand?: string; colour?: string; fx?: string };
export type NoteLabel = { mark?: Mark; end?: string; time?: string; text: string };

/** The longest a note can run: a year (a longer stretch is a kept date, not a note). */
export const MAX_SPAN_DAYS = 366;

/** The marker at the very start of a text, if a real one is there: anything but a strict match is just words. */
function markAt(label: string): { mark: Mark; length: number } | null {
  const m = MARK.exec(label);
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  const mark: Mark = {};
  if (m[1]) mark.brand = m[1];
  if (m[2]) mark.colour = m[2];
  if (m[3]) mark.fx = m[3];
  return { mark, length: m[0].length };
}

/** A look alone, as a plan's row keeps it (its table has no place for one); null when nothing is chosen or it isn't one. */
export function readMark(label: string): Mark | null {
  const own = markAt(label);
  return own && own.length >= label.length ? own.mark : null;
}

/** The marker for a look, with its space; "" when nothing is chosen (a key, colour or letter that isn't one counts as nothing). */
export function writeMark(mark: Mark | undefined): string {
  const colour = mark?.colour && /^#[0-9a-f]{6}$/.test(mark.colour) ? mark.colour : "";
  const brand = mark?.brand && /^[a-z]\d[a-z]$/.test(mark.brand) ? mark.brand : "";
  const fx = mark?.fx && /^[bdshlpgtn]$/.test(mark.fx) ? `*${mark.fx}` : "";
  const what = `${colour || brand}${fx}`;
  return what ? `◈${what} ` : "";
}

export function readLabel(label: string): NoteLabel {
  const own = markAt(label);
  let rest = own ? label.slice(own.length) : label;
  let end: string | undefined;
  const e = END.exec(rest);
  if (e) {
    end = e[1];
    rest = rest.slice(e[0].length);
  }
  const m = TIME.exec(rest);
  const read: NoteLabel = m ? { end, time: `${m[1]}:${m[2]}`, text: rest.slice(6) } : { end, text: rest };
  return own ? { mark: own.mark, ...read } : read;
}

export function writeLabel(text: string, time?: string, end?: string, mark?: Mark): string {
  const e = end && DAY.test(end) ? `→${end} ` : "";
  const t = time && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? `${time} ` : "";
  let words = text.trim();
  // words typed to look like a marker stay words
  if (markAt(words)) words = words.slice(1);
  return `${writeMark(mark)}${e}${t}${words}`.slice(0, LABEL_MAX);
}

/** How many characters the words of a note can have, after its markers. */
export const textRoom = (time?: string, end?: string, mark?: Mark) => LABEL_MAX - (time ? 6 : 0) - (end ? 12 : 0) - writeMark(mark).length;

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

/** A label as a list shows it (the Dates page): its look left out, the time kept in front as before, the last day said in words. */
export function shownLabel(label: string, day: string): string {
  const { end, time, text } = readLabel(label);
  const last = spanEnd(day, end);
  const to = last ? ` → ${Number(last.slice(8, 10))} ${MON[Number(last.slice(5, 7)) - 1]}${last.slice(0, 4) !== day.slice(0, 4) ? ` ${last.slice(0, 4)}` : ""}` : "";
  return `${time ? `${time} ` : ""}${text}${to}`;
}
