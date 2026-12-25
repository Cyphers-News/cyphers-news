import type { DayFx } from "./fx";

/*
 * The Year ahead calendar's one shape for everything it places on a day:
 * the member's own notes and plans, the numbers, and the sky. Days are
 * local calendar days, YYYY-MM-DD; instants are placed on the browser's
 * local day and keep their time for the day panel.
 */

export type Layer = "numbers" | "moon" | "planets" | "eclipses" | "holidays" | "mine";

export type CalKind =
  | "note"
  | "yearly"
  | "kept"
  | "goal"
  | "person"
  | "birthday"
  | "year-turn"
  | "solar-return"
  | "return"
  | "transit"
  | "moon"
  | "eclipse"
  | "station"
  | "season"
  | "holiday";

/** Where an item of the member's own lives, so it can be moved, removed or given a colour. */
export type Source = { type: "kept"; id: string } | { type: "goal"; id: string } | null;

export type CalItem = {
  key: string;
  kind: CalKind;
  layer: Layer;
  /** YYYY-MM-DD, local. */
  day: string;
  /** The last day, YYYY-MM-DD, of a note that covers several days (it is drawn as a bar from day to end). */
  end?: string;
  /** HH:MM local, when the item has a time. */
  time?: string;
  title: string;
  /** A shorter title for a calendar cell. */
  short: string;
  glyph: string;
  colour: string;
  /** The name of the brand whose colour it wears, when it wears one's. */
  brand?: string;
  /** The little animation it plays on its day (see ./fx). */
  fx?: DayFx;
  /** 1 = a key date, shown in the "Key dates" view; 2 = only under "Everything". */
  tier: 1 | 2;
  /** What it is, plainly: the computed fact, or whose note it is. */
  fact?: string;
  /** How it is read, labelled as a reading, never as a forecast. */
  reading?: string;
  /** One-off notes and dated plans can move; the sky and the numbers can't. */
  movable: boolean;
  source: Source;
  done?: boolean;
  /** Shown faintly (an anniversary of a kept date, a finished plan). */
  faint?: boolean;
  /** A transit's kind of aspect, for its glow. */
  tone?: "soft" | "hard" | "neutral";
};

/** A slow transit's time within orb, drawn as a lane across the days it covers. */
export type Lane = {
  key: string;
  title: string;
  glyph: string;
  colour: string;
  /** The natal body's colour, for the far end of the lane's gradient. */
  colourTo: string;
  start: string;
  end: string;
  /** The exact days (a planet turning back can make it exact two or three times). */
  exact: string[];
  tier: 1 | 2;
  fact: string;
  reading?: string;
};

/** A day as YYYY-MM-DD in local time. */
export function dayOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The local Date at noon of a YYYY-MM-DD day (noon keeps daylight-saving shifts off the day). */
export function dateOf(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

/** A real day from 1900 to 2199 as YYYY-MM-DD: where the calendar lets a note or a plan go (no 31 Feb, no year 0002 from half-typed input). */
export function isPlainDay(day: string | null | undefined): day is string {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const y = Number(day.slice(0, 4));
  return y >= 1900 && y <= 2199 && dayOf(dateOf(day)) === day;
}

export function addDays(day: string, n: number): string {
  const d = dateOf(day);
  d.setDate(d.getDate() + n);
  return dayOf(d);
}

/** HH:MM local for an instant. */
export function timeOf(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** YYYY-MM for a day or a date. */
export const monthKey = (day: string) => day.slice(0, 7);

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

/** Same day of the month in another month, clamped to its length. */
export function sameDayIn(day: string, month: string): string {
  const d = Math.min(Number(day.slice(8, 10)), daysInMonth(month));
  return `${month}-${String(d).padStart(2, "0")}`;
}

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "Tuesday 2 March 2027" */
export function longDay(day: string): string {
  const d = dateOf(day);
  return `${WEEKDAYS[(d.getDay() + 6) % 7]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Tue 2 Mar" */
export function shortDay(day: string): string {
  const d = dateOf(day);
  return `${WEEKDAYS[(d.getDay() + 6) % 7].slice(0, 3)} ${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)}`;
}

/** "March 2027" */
export function monthTitle(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}
