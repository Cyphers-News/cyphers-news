import type { ChartItem } from "@/lib/news/charts";
import type { Mine } from "@/lib/movies/mine";
import { DECADES, decadeOf, PLACES, rowsOf, shelfName, typeOf, type Row } from "@/lib/movies/rows";
import { sameFilm, withoutYear, yearOf } from "@/lib/movies/same";
import type { SharedSegment, SharedTape, Who } from "@/lib/movies/shared";
import { slugOf } from "@/lib/movies/link";
import { SHELVES, type Film, type FilmType, type RecordLine, type Scene, type Segment } from "@/lib/movies/types";
import type { Print } from "@/lib/store3d/art";

/**
 * Everything on the store's shelves, from its four places: the stock that
 * comes with the site, the films members added, the ones wrapped in this
 * browser, and the film chart. One film is one tape, whoever wrote about it.
 *
 * It stands in the arch of its decade, on the shelf for its type
 * (lib/movies/rows.ts). What a film is propaganda for, its theme ("Cold
 * War", "They told you"), is on the tape and in its facts, and can be
 * searched for.
 */

export type Part = Segment & {
  /** The database's id, for one a member wrote. */
  id?: string;
  /** The member who wrote it. */
  by?: string;
  /** Its place in this browser's own list, for one written without an account. */
  mineAt?: number;
};

export type Tape = Omit<Film, "segments"> & {
  id: string;
  parts: Part[];
  /** The member who added it, null when they have left; undefined when it came with the store. */
  by?: string | null;
  addedAt?: string;
  tapeId?: string;
  /** "link" is one somebody was sent the address of: in their hand, not on a shelf. */
  from: "stock" | "members" | "mine" | "chart" | "link";
  /** The chart's own page for it. */
  href?: string;
};

/** What the film's article says, by film: read when a case is opened, "loading" on the way, or why it could not be. */
export type Records = Record<string, RecordLine[] | "loading" | { error: string }>;

/** A film as the site looks it up, keyed the way the shelves key it: They_Live. */
export const keyed = <F extends Film>(f: F): F => ({ ...f, wiki: slugOf(f.wiki) });

/** What to ask for the article by: its title, or for a film off the chart its name and year. */
export const askFor = (t: Tape) => t.wiki || `${t.title}${t.year ? ` (${t.year})` : ""}`;

/** How far through a film a segment sits, 0 to 1, or null for one that runs all through it. */
const PLACE: Record<Scene, number | null> = { Opening: 0.03, "First half": 0.25, Middle: 0.5, "Second half": 0.74, Ending: 0.97, "All the way through": null, "Behind the scenes": null };

export function seconds(at: string | null): number | null {
  if (!at) return null;
  const p = at.split(":").map(Number);
  if (p.some((n) => !Number.isFinite(n))) return null;
  // "12:30" is minutes and seconds; "1:02:30" has the hour first
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
}

export function placeOf(p: Segment, minutes?: number | null): number | null {
  const s = seconds(p.at);
  if (s !== null) return Math.min(1, s / ((minutes || 120) * 60));
  return PLACE[p.scene];
}

/** In the order they come in the film, the ones that run all through it after them. */
export function inOrder(parts: Part[], minutes?: number | null): Part[] {
  return parts
    .map((p, i) => ({ p, i, at: placeOf(p, minutes) ?? (p.scene === "Behind the scenes" ? 3 : 2) }))
    .sort((a, b) => a.at - b.at || a.i - b.i)
    .map((x) => x.p);
}

/** "0:12:30", or where in the film it is when nobody has given the time. */
export const whenOf = (p: Segment) => p.at ?? p.scene;

/** The new release a film is, when it is one: the chart knows it by its name and year only. */
export const onChart = (all: Map<string, Tape>, f: { title: string; year: number | null }): Tape | undefined => [...all.values()].find((t) => t.from === "chart" && sameFilm(t, f));

/** It stands on a shelf, rather than on the chart or in somebody's hand. */
export const shelved = (t: Tape) => t.from !== "chart" && t.from !== "link";

/** What the film chart calls a film ("Kids & Family", "Sci-Fi & Fantasy"), as one of the shop's types. */
const CHART_TYPES: [RegExp, FilmType][] = [
  [/documentar/i, "documentary"],
  [/horror/i, "horror"],
  [/sci-?fi|science fiction/i, "scifi"],
  [/kids|family/i, "family"],
  [/comedy/i, "comedy"],
  [/military|\bwar\b/i, "war"],
  [/action|western/i, "action"],
];

export function gather(stock: Film[], tapes: SharedTape[], segments: SharedSegment[], own: Mine, chart: ChartItem[], sent: Film | null = null): Map<string, Tape> {
  const all = new Map<string, Tape>();
  for (const f of stock) all.set(f.wiki, { ...f, id: f.wiki, parts: [...f.segments], from: "stock" });
  for (const t of tapes) {
    const had = all.get(t.wiki);
    if (had) {
      had.tapeId = t.id;
      continue;
    }
    all.set(t.wiki, { id: t.wiki, wiki: t.wiki, title: t.title, year: t.year, director: t.director, minutes: t.minutes, imdb: t.imdb, poster: t.poster, blurb: t.blurb, shelf: t.shelf ?? undefined, type: t.type, trailer: t.trailer, parts: [], by: t.added_by, addedAt: t.created_at, tapeId: t.id, from: "members" });
  }
  for (const t of own.tapes) if (!all.has(t.wiki)) all.set(t.wiki, { ...t, id: t.wiki, parts: [], addedAt: t.at, from: "mine" });
  if (sent && !all.has(sent.wiki)) all.set(sent.wiki, { ...sent, id: sent.wiki, parts: [], from: "link" });
  for (const s of segments) all.get(s.wiki)?.parts.push({ id: s.id, by: s.user_id, title: s.title, scene: s.scene, at: s.at, kind: s.kind, what: s.what, message: s.message, sourceUrl: s.source_url ?? undefined });
  for (const [wiki, parts] of Object.entries(own.parts)) all.get(wiki)?.parts.push(...parts.map((p, i) => ({ ...p, yours: true, mineAt: i })));
  for (const t of all.values()) t.parts = inOrder(t.parts, t.minutes);

  // the chart, less what is already on a shelf
  const have = [...all.values()];
  for (const c of chart) {
    const film = { title: withoutYear(c.title), year: yearOf(c.released) };
    if (have.some((t) => sameFilm(t, film))) continue;
    all.set(`chart:${c.id}`, { id: `chart:${c.id}`, wiki: "", ...film, director: c.by || null, poster: c.art, type: CHART_TYPES.find(([r]) => r.test(c.kind ?? ""))?.[1], parts: [], from: "chart", href: c.href });
  }
  return all;
}

const SIGN = new Map<string, string>(SHELVES.map((s) => [s.id, s.sign]));
/** What a film is propaganda for, in two words: "Cold War". Null for one nobody has said it of. */
export const themeOf = (t: Tape): string | null => SIGN.get(t.shelf ?? "") ?? null;

/** The lines printed on its back: what somebody marked, then what the article has on it. */
function backLines(t: Tape, record: Records[string] | undefined): Print["lines"] {
  const marked = t.parts.map((p) => ({ title: p.title, when: whenOf(p), message: p.message }));
  const read = Array.isArray(record) ? record.map((r) => ({ title: r.text, when: r.kind, message: r.section, quoted: true })) : [];
  return [...marked, ...read];
}

export function printOf(t: Tape, value: (text: string) => number, who: Map<string, Who>, record?: Records[string]): Print {
  return {
    id: t.id,
    title: t.title,
    year: t.year,
    director: t.director,
    minutes: t.minutes,
    blurb: t.blurb,
    poster: t.poster,
    number: value(t.title),
    shelf: t.from === "chart" ? "New release" : (themeOf(t) ?? (t.type ? shelfName([typeOf(t)]) : "Movies")),
    lines: backLines(t, record),
    by: byLine(t, who),
    credit: t.from === "chart" ? "apple" : t.from === "stock" ? "stock" : "wikipedia",
  };
}

/** The name that goes on the tape, or null for one that came with the store. */
export function byLine(t: Tape, who: Map<string, Who>): string | null {
  if (t.from === "mine") return "you";
  if (t.from !== "members") return null;
  return t.by ? (who.get(t.by)?.name ?? "A member") : "A member";
}

/** Under its title in Find and over a tape you point at: "1988 · They told you · 4 segments · added by Ann". */
export function factsOf(t: Tape, who: Map<string, Who>): string {
  const by = byLine(t, who);
  return [t.year, themeOf(t), t.parts.length ? `${t.parts.length} segment${t.parts.length === 1 ? "" : "s"}` : null, by && `added by ${by === "A member" ? "a member" : by}`].filter(Boolean).join(" · ");
}

/** Places always left empty on New releases and Just in: a shop with every shelf full looks like nobody has been. */
const GAPS = 4;
/** And on Just in, room for a blank case or two, for the films nobody has brought yet. */
const LEFT_BLANK = 2;
const ROOM = PLACES.shelves * PLACES.across - GAPS;

const newest = (a: Tape, b: Tape) => (b.addedAt ?? "").localeCompare(a.addedAt ?? "");
/** Along a shelf, the oldest on the left. */
const inTime = (a: Tape, b: Tape) => (a.year ?? 0) - (b.year ?? 0) || a.title.localeCompare(b.title, "en");

/** Which films stand in which arch: its shelves from the top down. */
export type Racks = Record<string, Row<Tape>[]>;

/**
 * There is one tape of each film in the whole shop, so what stands on Just
 * in is not in its decade's arch as well: it goes there when newer ones have
 * come in after it. Any there is no room for are a search away, and come
 * down out of the sky.
 */
export function racksOf(all: Map<string, Tape>): Racks {
  const tapes = [...all.values()];
  // what has been brought in, your own among it. One without a year has no arch to go on to, so it is sure of a place here
  const brought = tapes.filter((t) => t.from === "members" || t.from === "mine").sort(newest);
  const undated = brought.filter((t) => !decadeOf(t.year));
  const justIn = new Set([...undated, ...brought.filter((t) => decadeOf(t.year))].slice(0, ROOM - LEFT_BLANK));
  const racks: Racks = {
    "just-in": [{ name: "", types: [], films: brought.filter((t) => justIn.has(t)) }],
    // the ones the chart has first come first on each shelf
    new: rowsOf(tapes.filter((t) => t.from === "chart").slice(0, ROOM)),
  };
  for (const d of DECADES) {
    // the most marked matter most; the store's own are written best known first, and stay in that order
    const films = tapes.filter((t) => shelved(t) && !justIn.has(t) && decadeOf(t.year) === d).sort((a, b) => b.parts.length - a.parts.length);
    racks[d.id] = rowsOf(films).map((r) => ({ ...r, films: r.films.sort(inTime) }));
  }
  return racks;
}

/** A decade in the list of all tapes, with its films under the names its shelves have. */
export type Listed = { id: string; name: string; rows: Row<Tape>[] };

/**
 * Every film on the shelves, decade by decade and type by type. Here a film
 * is always in its own decade, also while it stands on Just in, or on no
 * shelf because its arch is full.
 */
export function listOf(all: Map<string, Tape>, racks: Racks): Listed[] {
  const tapes = [...all.values()].filter(shelved).sort(inTime);
  const under = (id: string, name: string, films: Tape[]): Listed => {
    const rows = (racks[id] ?? []).map((r) => ({ ...r, films: [] as Tape[] }));
    for (const t of films) {
      const type = typeOf(t);
      let row = rows.find((r) => r.types.includes(type));
      if (!row) rows.push((row = { name: shelfName([type]), types: [type], films: [] }));
      row.films.push(t);
    }
    return { id, name, rows: rows.filter((r) => r.films.length) };
  };
  return [...DECADES.map((d) => under(d.id, d.name, tapes.filter((t) => decadeOf(t.year) === d))), under("undated", "Year unknown", tapes.filter((t) => !decadeOf(t.year)))].filter((d) => d.rows.length);
}

/** The ones you brought, newest first. */
export const yoursOf = (all: Map<string, Tape>, userId: string | null): Tape[] => [...all.values()].filter((t) => t.from === "mine" || (userId && t.by === userId)).sort(newest);

/** A type the way people type it, where that is not the name on its shelf. */
const IN_A_WORD: Partial<Record<FilmType, string>> = { spy: "spy", scifi: "science fiction", documentary: "documentary" };
/** What else a film can be looked for by on the shelves: its theme, its type and its decade ("cold war", "spies", "80s"). */
export function alsoKnownAs(t: Tape): [string, number][] {
  const ten = t.year ? `${Math.floor(t.year / 10)}0s` : null;
  const type = t.type ? typeOf(t) : null;
  return [themeOf(t), type && shelfName([type]), (type && IN_A_WORD[type]) ?? null, ten && `${ten} / ${ten.slice(2)}`].flatMap((name) => (name ? [[name, 0] as [string, number]] : []));
}

/** What the arch's neon reads, on the page. */
export function archName(id: string): string {
  if (id === "just-in") return "Just in";
  if (id === "yours") return "Your tapes";
  if (id === "new") return "New releases";
  return DECADES.find((d) => d.id === id)?.name ?? "Movies";
}
