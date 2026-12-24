import { withinLimit } from "../http/rate-limit.ts";
import { isBanned } from "../news/banned.ts";
import { typeOf } from "./film-type.ts";
import { isLang, type FilmRef } from "./link.ts";
import { readRecord, sentences } from "./record.ts";
import { askable, FILM_KIND, IN_PARTS, isFilmByPage, listed, makerIn, OTHER, saysFilm, shown, unwanted, yearIn } from "./stocked.ts";
import { findTrailer, type Found, type Noted } from "./trailers.ts";
import type { LookupAnswer, LookupCode } from "./types.ts";

/**
 * A film looked up for the video store, from what somebody pasted (link.ts
 * reads the text, this finds the film). Server only.
 *
 * Talks to Wikipedia and Wikidata and to nobody else (a film's trailer is
 * trailers.ts's to find, when it is asked for): every address is built
 * here on a fixed host, nothing from the link is ever used as one, and an
 * answer that sends us to another host is an error. No key, no account.
 *
 *   an IMDb number   → Wikidata knows which article is about it
 *   another language → that Wikipedia knows its English article
 *   a plain name     → the titles such a film would have, then a search
 *
 * and then, whichever way it came, the same three questions: the English
 * article (its text, minutes, cover and categories), its Wikidata entry
 * (what it is, the date, the director, the IMDb number, its genres), and
 * the names behind that entry's numbers. A link always wins as given: the
 * article "Red Dawn" is the 1984 film even if somebody meant the other one.
 *
 * Kept a day in memory, refusals a few minutes, and people asking for the
 * same film at the same moment share one read. Everybody's questions leave
 * by one gate, a few at a time, which closes when Wikipedia says it has had
 * enough. Never throws.
 * Checked against the live services on 23 Dec 2026.
 *
 * Imports end in .ts so that scripts/movies/check-lookup.ts can run this
 * file with node as it is.
 */

const UA = "Mozilla/5.0 (compatible; CyphersNews/1.0; +https://github.com/Cyphers-News/cyphers-news)";
const TIMEOUT = 8000;
/** Wikidata's search by IMDb number has taken nine seconds to give its first answer. */
const SLOW = 12_000;
/** The whole lookup: somebody is standing at the counter. */
const BUDGET = 28_000;

const KEEP = 24 * 60 * 60 * 1000;
const KEEP_REFUSED = 5 * 60 * 1000;
/** Wikipedia busy, or a film boxed without its Wikidata half: worth asking again soon. */
const KEEP_SHORT = 60 * 1000;
const MOST_KEPT = 400;
const MOST_REFUSED = 200;

/** What the shop says when there is no tape. */
export const SORRY: Record<LookupCode, string> = {
  "bad-link": "That link isn't a film on Wikipedia or IMDb.",
  "not-found": "We couldn't find that film. Check the spelling, or paste its Wikipedia or IMDb link.",
  "not-a-film": "That page isn't a film, so there's no tape for it.",
  "not-stocked": "We don't stock that one.",
  busy: "Wikipedia is busy right now. Try again in a minute.",
  upstream: "We couldn't reach Wikipedia just now. Try again in a minute.",
};
const NOT_IN_ENGLISH = "That film has no page on the English Wikipedia yet.";

/** A lookup that ends without a film, and what to tell the visitor. */
class Stop extends Error {
  code: LookupCode;
  constructor(code: LookupCode, said: string = SORRY[code]) {
    super(said);
    this.code = code;
  }
}

/* -------------------------------------------------------------- the memory */

type Read = { answer: LookupAnswer; keep: number };
type Kept = Map<string, { until: number; answer: LookupAnswer }>;
/** Apart, so that a run of nonsense names cannot push the films out. */
const films: Kept = new Map();
const refused: Kept = new Map();
const pending = new Map<string, Promise<LookupAnswer>>();
/** Films boxed from Wikipedia alone, because Wikidata did not answer: no director or minutes yet. */
const halves = new WeakSet<LookupAnswer>();

/** Whether an answer is a film with everything we could have found, so that a CDN may keep it for a day too. */
export const isWhole = (answer: LookupAnswer) => "film" in answer && !halves.has(answer);

/** What Wikidata has of each film on YouTube, for whoever wants its trailer. */
const videos = new WeakMap<LookupAnswer, Noted[]>();

/**
 * The trailer of a film that was looked up (trailers.ts). Asked for on its
 * own, when a tape is put up or opened without one, because it takes other
 * people's sites: a film's record is read far more often. `asker`: the
 * visitor or member it is for, who has a share of those questions. Never
 * rejects. Of a film that came back only half we don't know the videos
 * either: a "none" from it would stand for a day.
 */
export async function trailerOf(answer: LookupAnswer, asker: string): Promise<Found> {
  if (!("film" in answer) || !isWhole(answer)) return { id: null, sure: false };
  const { wiki, title, imdb } = answer.film;
  return findTrailer({ wiki, title, imdb: imdb ?? null, noted: videos.get(answer) ?? [], asker });
}

const keyOf = (ref: FilmRef) =>
  ref.kind === "wiki" ? `${ref.lang}:${ref.title}` : ref.kind === "imdb" ? ref.id : `name:${ref.title.toLowerCase()}|${ref.year ?? ""}`;

function keep(key: string, answer: LookupAnswer, ms: number) {
  films.delete(key);
  refused.delete(key);
  const [shelf, most] = "film" in answer ? [films, MOST_KEPT] : [refused, MOST_REFUSED];
  shelf.set(key, { until: Date.now() + ms, answer });
  // the oldest go first
  for (const old of shelf.keys()) {
    if (shelf.size <= most) break;
    shelf.delete(old);
  }
}

/** The film a reference is for, boxed and ready for the shelf, or why there is none. Never rejects. */
export function lookupFilm(ref: FilmRef): Promise<LookupAnswer> {
  const key = keyOf(ref);
  const c = films.get(key) ?? refused.get(key);
  if (c && Date.now() < c.until) return Promise.resolve(c.answer);
  let p = pending.get(key);
  if (!p) {
    p = find(ref, Date.now() + BUDGET)
      .catch((e: unknown): Read => {
        const { code, message } = e instanceof Stop ? e : new Stop("upstream");
        const passing = code === "busy" || code === "upstream";
        // Wikipedia out of reach: yesterday's box is better than none
        if (passing && c && "film" in c.answer) return { answer: c.answer, keep: KEEP_SHORT };
        return { answer: { error: message, code }, keep: passing ? KEEP_SHORT : KEEP_REFUSED };
      })
      .then((r) => {
        keep(key, r.answer, r.keep);
        // found by its number or by name: its own article's page is then answered too
        if ("film" in r.answer) keep(keyOf({ kind: "wiki", lang: "en", title: r.answer.film.wiki }), r.answer, r.keep);
        return r.answer;
      })
      .finally(() => pending.delete(key));
    pending.set(key, p);
  }
  return p;
}

async function find(ref: FilmRef, by: number): Promise<Read> {
  if (ref.kind === "imdb") return byNumber(ref.id, by);
  if (ref.kind === "title") return box(await byName(ref.title, ref.year, by), by);
  if (!askable(ref.title)) throw new Stop("bad-link");
  if (ref.lang !== "en") return box(await inEnglish(ref.lang, ref.title, by), by);
  return box(ref.title, by).catch((e: unknown) => {
    // "Have you seen …/wiki/They_Live?" The mark may be the title's ("Airplane!") or the sentence's, and only Wikipedia knows
    const bare = ref.title.replace(/[!?]+$/, "").trim();
    if (!(e instanceof Stop) || e.code !== "not-found" || bare === ref.title || !askable(bare)) throw e;
    return box(bare, by);
  });
}

/* ------------------------------------------------------------- asking them */

const ENGLISH = "https://en.wikipedia.org/w/api.php";
const WIKIDATA = "https://www.wikidata.org/w/api.php";
/** The API's own words for "not now", which arrive as an ordinary 200. */
const BUSY = /ratelimited|too-busy|maxlag|readonly|timeout/;

/**
 * One gate for everybody's questions. Wikimedia allows a visitor like this
 * server three at a time and 200 a minute over all its sites together, and
 * wants silence for as long as it says once it has had enough (its API
 * rules, read 23 Dec 2026). A film found by name costs five questions, so
 * thirty people in one minute could spend it all, and without the gate a
 * "not now" to one of them would be answered by the questions of the rest.
 * Like the limit per visitor, the count is each server instance's own.
 */
const AT_ONCE = 3;
const A_MINUTE = 150;
/** More people in line than would be served in time: better told at once. */
const MOST_WAITING = 40;
/** A wait somebody at the counter does not mind. */
const SHORT_WAIT = 3000;
const LONGEST_CLOSED = 10 * 60 * 1000;
let asking = 0;
const line: (() => void)[] = [];
let closedUntil = 0;

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A turn at the gate, waited for until `by`. */
async function turn(by: number): Promise<void> {
  if (asking < AT_ONCE) {
    asking++;
    return;
  }
  if (line.length >= MOST_WAITING) throw new Stop("busy");
  await new Promise<void>((go, stop) => {
    const mine = () => {
      clearTimeout(late);
      go();
    };
    const late = setTimeout(
      () => {
        line.splice(line.indexOf(mine), 1);
        stop(new Stop("busy"));
      },
      Math.max(0, by - Date.now()),
    );
    line.push(mine);
  });
}
/** The turn given back: to the next in line, when somebody is waiting. */
function turnOver() {
  const next = line.shift();
  if (next) next();
  else asking--;
}

/**
 * One question to one of the two services, answered before `by`. Asked to
 * slow down, it waits the seconds it was told (when they are few) and asks
 * once more. A redirect is an error: neither service sends one, and
 * following it could lead anywhere.
 */
async function ask<T>(api: string, params: Record<string, string>, by: number, timeout = TIMEOUT): Promise<T> {
  const url = `${api}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  await turn(by);
  try {
    for (let again = false; ; again = true) {
      // told "not now", this question or somebody else's
      const shut = closedUntil - Date.now();
      if (shut > SHORT_WAIT || (shut > 0 && closedUntil > by)) throw new Stop("busy");
      if (shut > 0) await pause(shut);
      const left = by - Date.now();
      if (left < 250) throw new Stop("upstream");
      if (!withinLimit("wikimedia", A_MINUTE, 60_000)) throw new Stop("busy");
      const res = await fetch(url, {
        headers: { "user-agent": UA, accept: "application/json" },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(Math.min(timeout, left)),
      });
      if (res.ok) {
        const data = (await res.json()) as T & { error?: { code?: string } };
        if (!data.error) return data;
        if (!BUSY.test(data.error.code ?? "")) throw new Stop("upstream");
      } else {
        res.body?.cancel().catch(() => {});
        if (res.status !== 429 && res.status !== 503) throw new Stop("upstream");
      }
      const told = Number(res.headers.get("retry-after"));
      const wait = (told > 0 ? told : 1) * 1000;
      // 429 is about us, and shuts the gate; 503 is about them, that one service at that one moment
      if (res.status === 429) closedUntil = Math.max(closedUntil, Date.now() + Math.min(wait, LONGEST_CLOSED));
      if (again || wait > SHORT_WAIT || Date.now() + wait > by) throw new Stop("busy");
      await pause(wait);
    }
  } finally {
    turnOver();
  }
}

type Picture = { source: string; width: number; height: number };
type Page = {
  title: string;
  ns?: number;
  missing?: boolean;
  invalid?: boolean;
  description?: string;
  extract?: string;
  pageimage?: string;
  thumbnail?: Picture;
  original?: Picture;
  pageprops?: { wikibase_item?: string; disambiguation?: string };
  categories?: { title: string }[];
  templates?: { title: string }[];
  langlinks?: { title: string }[];
  revisions?: { slots?: { main?: { content?: string } } }[];
};
type Pages = { query?: { pages?: Page[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] } };
type Hits = { query?: { search?: { title: string; redirecttitle?: string }[]; searchinfo?: { suggestion?: string } } };

/** One statement of a Wikidata entry: the director, a date, what the thing is. */
type Claim = { rank?: string; mainsnak?: { datavalue?: { value?: unknown } }; qualifiers?: Record<string, { datavalue?: { value?: unknown } }[]> };
type Entry = { id: string; claims?: Record<string, Claim[]>; sitelinks?: { enwiki?: { title: string } }; labels?: { en?: { value: string } } };

async function entries(ids: string[], props: "claims|sitelinks" | "labels", by: number): Promise<Entry[]> {
  const wanted = [...new Set(ids)].filter((id) => /^Q\d+$/.test(id)).slice(0, 50);
  if (!wanted.length) return [];
  const more: Record<string, string> = props === "labels" ? { languages: "en", languagefallback: "1" } : { sitefilter: "enwiki" };
  const data = await ask<{ entities?: Record<string, Entry> }>(WIKIDATA, { action: "wbgetentities", ids: wanted.join("|"), props, ...more }, by);
  return Object.values(data.entities ?? {});
}

/** A statement's values: the ones Wikidata marks as best when it marks any, never the ones it has withdrawn. */
function values(e: Entry | null, property: string): unknown[] {
  const all = (e?.claims?.[property] ?? []).filter((c) => c.rank !== "deprecated" && c.mainsnak?.datavalue);
  const best = all.filter((c) => c.rank === "preferred");
  return (best.length ? best : all).map((c) => c.mainsnak?.datavalue?.value);
}
const idsOf = (e: Entry | null, property: string) => values(e, property).flatMap((v) => (v as { id?: string } | undefined)?.id ?? []);

/* ----------------------------------------------- from a link to an article */

/** The English article for another language's one. */
async function inEnglish(lang: string, title: string, by: number): Promise<string> {
  // letters and hyphens only: this is the one thing from the outside that goes into an address
  if (!isLang(lang)) throw new Stop("bad-link");
  const data = await ask<Pages>(
    `https://${lang}.wikipedia.org/w/api.php`,
    { action: "query", titles: title, redirects: "1", converttitles: "1", prop: "langlinks", lllang: "en" },
    by,
  ).catch((e: unknown) => {
    // no Wikipedia in that language: the name does not even exist
    if ((e as { cause?: { code?: string } }).cause?.code === "ENOTFOUND") throw new Stop("bad-link");
    throw e;
  });
  const page = data.query?.pages?.[0];
  // "Spezial:Suche", "Datei:Plakat.jpg": link.ts knows these by their English names only
  if (page?.ns) throw new Stop("not-a-film");
  if (!page || page.missing || page.invalid) throw new Stop("not-found");
  const there = page.langlinks?.[0]?.title.replace(/#.*$/, "").trim();
  if (!there || !askable(there)) throw new Stop("not-found", NOT_IN_ENGLISH);
  return there;
}

/** A film by its IMDb number: Wikidata's search first, and when that is too slow or knows nothing, the articles that carry the number in their source. */
async function byNumber(id: string, by: number): Promise<Read> {
  if (!/^tt\d{7,10}$/.test(id)) throw new Stop("bad-link");
  const has = (e: Entry) => values(e, "P345").includes(id);

  const known = await ask<Hits>(WIKIDATA, { action: "query", list: "search", srsearch: `haswbstatement:P345=${id}`, srlimit: "5", srprop: "", srinfo: "" }, by, SLOW)
    .then((d) => entries((d.query?.search ?? []).map((h) => h.title), "claims|sitelinks", by))
    .catch(() => []);
  const item = known.find((e) => has(e) && e.sitelinks?.enwiki) ?? null;
  if (item?.sitelinks?.enwiki) return box(item.sitelinks.enwiki.title, by, item, id);

  // articles write the number with its "tt" or, more often, without
  for (const written of [id.slice(2), id]) {
    const data = await ask<Pages>(
      ENGLISH,
      { action: "query", generator: "search", gsrsearch: `insource:"${written}"`, gsrlimit: "5", prop: "pageprops", ppprop: "wikibase_item" },
      by,
    );
    const pages = data.query?.pages ?? [];
    const theirs = await entries(pages.flatMap((p) => p.pageprops?.wikibase_item ?? []), "claims|sitelinks", by);
    // other articles mention the number too (a list, a sequel): it has to be the film's own, or the only article there is about a film nobody has numbered
    const own = theirs.find((e) => has(e) && e.sitelinks?.enwiki) ?? (pages.length === 1 && theirs.length === 1 && !values(theirs[0], "P345").length ? theirs[0] : null);
    if (own?.sitelinks?.enwiki) return box(own.sitelinks.enwiki.title, by, own, id);
  }
  throw new Stop("not-found", known.some(has) ? NOT_IN_ENGLISH : "We couldn't find that IMDb page on Wikipedia. Try the film's Wikipedia link.");
}

/* -------------------------------------------------------- from a plain name */

/** Enough to tell a film from the rest without opening the article: its description, and whether it carries the box every film's article has. */
const GLANCE = { prop: "description|pageprops|templates", ppprop: "disambiguation", tltemplates: "Template:Infobox film", tllimit: "max" };

/** The article a plain name most likely means: the titles Wikipedia would give such a film, then its search, then its search with the spelling it suggests. */
async function byName(name: string, year: number | null, by: number): Promise<string> {
  // "They Live movie" is They Live, once it is clear that there is no film called that, as there is a "Scary Movie"
  const names = [...new Set([name, name.replace(/\s+(?:the )?(?:movie|film)$/i, "").trim() || name])];
  const tried = await candidates(names.flatMap((n) => [...(year ? [`${n} (${year} film)`, `${n} ${year}`] : []), `${n} (film)`, n]), by);
  for (const n of names) {
    const first = best(tried, n, year);
    if (first?.sure) return first.title;
  }

  const bare = names.at(-1)!;
  const found = await search(bare, year, by);
  const second = best([...tried, ...found.pages], bare, year);
  if (second) return second.title;

  if (found.suggestion && plain(found.suggestion) !== plain(bare)) {
    const third = best((await search(found.suggestion, year, by)).pages, found.suggestion, year);
    if (third) return third.title;
  }
  throw new Stop("not-found");
}

/** A page at a glance, and every name it was reached by ("Se7en" for "Seven (1995 film)"). */
type Candidate = { title: string; names: string[]; about: string };

async function candidates(titles: string[], by: number, reached: Map<string, string> = new Map()): Promise<Candidate[]> {
  const wanted = titles.filter(askable);
  if (!wanted.length) return [];
  const { query } = await ask<Pages>(ENGLISH, { action: "query", titles: wanted.join("|"), redirects: "1", ...GLANCE }, by);
  const from = [...(query?.redirects ?? [])];
  const pages = (query?.pages ?? []).filter((p) => !p.missing && !p.invalid && !p.ns && p.pageprops?.disambiguation === undefined && (p.templates?.length || saysFilm(p.description ?? "")));
  // the answer comes back in its own order; the order asked in is the order of trust
  const at = (p: Page) => wanted.findIndex((t) => t === p.title || from.some((r) => r.from === t && r.to === p.title));
  return pages
    .sort((a, b) => at(a) - at(b))
    .map((p) => ({ title: p.title, names: [p.title, ...from.filter((r) => r.to === p.title).map((r) => r.from), ...(reached.has(p.title) ? [reached.get(p.title)!] : [])], about: p.description ?? "" }));
}

async function search(name: string, year: number | null, by: number): Promise<{ pages: Candidate[]; suggestion: string | null }> {
  // letters and figures only: marks and capitals mean something to the search ("insource:", "OR", "-word")
  const words = name.toLowerCase().replace(/[^\p{L}\p{N}'’&.\s]+/gu, " ").replace(/\s+/g, " ").trim();
  if (!words) return { pages: [], suggestion: null };
  const data = await ask<Hits>(ENGLISH, { action: "query", list: "search", srsearch: `${words}${year ? ` ${year}` : ""} film`, srlimit: "10", srprop: "redirecttitle", srinfo: "suggestion" }, by);
  const hits = data.query?.search ?? [];
  const reached = new Map(hits.flatMap((h) => (h.redirecttitle ? [[h.title, h.redirecttitle] as [string, string]] : [])));
  const suggestion = data.query?.searchinfo?.suggestion?.replace(/\s+film$/i, "").replace(new RegExp(`\\s+${year ?? "$"}$`), "").trim();
  return { pages: await candidates(hits.map((h) => h.title), by, reached), suggestion: suggestion || null };
}

/** The candidate most like the name, with the year breaking a tie between two of the same name; null when none is like it. */
function best(list: Candidate[], name: string, year: number | null): { title: string; sure: boolean } | null {
  const want = plain(name);
  let top: { title: string; sure: boolean } | null = null;
  let most = 0;
  list.forEach((c, i) => {
    const names = c.names.map((n) => plain(shown(n)));
    // "Wonder Woman 1984" reads as a name and a year, and is a name
    const like = Math.max(...names.map((n) => (year && n === plain(`${name} ${year}`) ? 130 : likeness(n, want))));
    if (!like) return;
    const made = yearIn(c.title, c.about);
    const when = !year || !made || like === 130 ? 0 : made === year ? 30 : Math.abs(made - year) === 1 ? 20 : -40;
    const score = like + when - i;
    if (score > most) {
      most = score;
      top = { title: c.title, sure: like === 130 || (like === 100 && when >= 0) };
    }
  });
  return top;
}

/** How near two names are: 100 the same, less for a part of a longer title or a slip of the finger, 0 for something else. */
function likeness(has: string, want: string): number {
  if (!has || !want) return 0;
  if (has === want) return 100;
  if (has.startsWith(`${want} `)) return 60;
  const words = want.split(" ");
  if (words.length > 1 && words.every((w) => ` ${has} `.includes(` ${w} `))) return 50;
  if (slips(has, want) <= Math.floor(want.length / 5)) return 45;
  return words.length === 1 && want.length > 4 && ` ${has} `.includes(` ${want} `) ? 40 : 0;
}

/** Letters to add, drop or change to turn one name into the other. */
function slips(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 4) return 99;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** A name for comparing: small letters, no accents, no marks, and no "The" in front. */
const plain = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’.]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(?:the|an?) (?=\S)/, "");

/* -------------------------------------------------------------- the box */

/** An article read as a film and boxed. `known` is its Wikidata entry when the way here already read it, `imdb` the number it was asked by. */
async function box(title: string, by: number, known: Entry | null = null, imdb: string | null = null): Promise<Read> {
  if (!askable(title)) throw new Stop("not-found");
  const { query } = await ask<Pages>(
    ENGLISH,
    {
      action: "query",
      titles: title,
      redirects: "1",
      // the source of the article's first part too: its box has the running time
      prop: "extracts|pageimages|pageprops|description|info|categories|revisions",
      explaintext: "1",
      exsectionformat: "wiki",
      piprop: "thumbnail|original|name",
      pithumbsize: String(COVER),
      pilicense: "any",
      ppprop: "wikibase_item|disambiguation",
      cllimit: "max",
      clshow: "!hidden",
      rvprop: "content",
      rvslots: "main",
      rvsection: "0",
    },
    by,
  );
  const page = query?.pages?.[0];
  if (!page || page.missing || page.invalid) throw new Stop("not-found");
  if (page.ns) throw new Stop("not-a-film");
  if (page.pageprops?.disambiguation !== undefined) throw new Stop("not-a-film", "That name could be several things. Paste the link to the film itself.");
  const categories = (page.categories ?? []).map((c) => c.title.replace(/^Category:/, ""));
  if (categories.some(unwanted)) throw new Stop("not-stocked");

  // Wikidata's half. A film can go on the shelf without it (Wikipedia says what it is and who made it), to be asked for again soon.
  const id = page.pageprops?.wikibase_item;
  let entry = known && known.id === id ? known : null;
  let names = new Map<string, string>();
  let missed: unknown = null;
  try {
    if (id && !entry) entry = (await entries([id], "claims|sitelinks", by))[0] ?? null;
    const labels = await entries([...idsOf(entry, "P31"), ...idsOf(entry, "P57").slice(0, 4), ...idsOf(entry, "P136")], "labels", by);
    names = new Map(labels.flatMap((l) => (l.labels?.en ? [[l.id, l.labels.en.value] as [string, string]] : [])));
  } catch (e) {
    missed = e;
  }

  const about = page.description ?? "";
  const kinds = idsOf(entry, "P31").flatMap((k) => names.get(k) ?? []);
  if (kinds.some((k) => /\bporn/i.test(k))) throw new Stop("not-stocked");
  const parts = IN_PARTS[page.title];
  if (!parts && !isFilm(kinds, about, categories)) {
    if (missed) throw missed;
    throw new Stop("not-a-film", [...kinds, about].flatMap((k) => OTHER.find(([r]) => r.test(k))?.[1] ?? [])[0]);
  }

  const text = page.extract ?? "";
  const name = parts?.title ?? shown(page.title);
  const directors = idsOf(entry, "P57");
  const answer: LookupAnswer = {
    film: {
      wiki: page.title,
      title: tidy(name, 200),
      year: parts?.year ?? yearIn(page.title, about) ?? firstShown(entry) ?? yearOfCategory(categories),
      director: tidy(listed(directors.flatMap((d) => names.get(d) ?? []), directors.length) ?? makerIn(about) ?? "", 200) || null,
      minutes: minutesIn(page.revisions?.[0]?.slots?.main?.content ?? "") ?? minutesOf(entry),
      imdb: imdb ?? values(entry, "P345").find((v): v is string => typeof v === "string" && /^tt\d{7,10}$/.test(v)) ?? null,
      poster: coverOf(page),
      blurb: opening(text, name) ?? inShort(about),
      type: typeOf({ genres: [...kinds, ...idsOf(entry, "P136").flatMap((g) => names.get(g) ?? [])], about, categories }),
      segments: [],
      record: readRecord(text),
    },
  };
  if (missed) halves.add(answer);
  videos.set(answer, videosIn(entry));
  return { answer, keep: missed ? KEEP_SHORT : KEEP };
}

/** Wikidata's word first, for or against; then Wikipedia's description; then its categories ("1988 films"). */
function isFilm(kinds: string[], about: string, categories: string[]): boolean {
  if (kinds.some((k) => FILM_KIND.test(k))) return true;
  if (kinds.some((k) => OTHER.some(([r]) => r.test(k)))) return false;
  return isFilmByPage(about, categories);
}

/** The earliest date Wikidata has for it, to the year: "+1988-11-04T00:00:00Z". */
function firstShown(e: Entry | null): number | null {
  const years = values(e, "P577").flatMap((v) => {
    const d = v as { time?: string; precision?: number } | undefined;
    const y = /^\+(\d{4})-/.exec(d?.time ?? "")?.[1];
    return y && (d?.precision ?? 0) >= 9 ? [+y] : [];
  });
  return years.length ? Math.min(...years) : null;
}

function yearOfCategory(categories: string[]): number | null {
  const years = categories.flatMap((c) => /^(\d{4}) (?:[\w-]+ ){0,3}films$/.exec(c)?.[1] ?? []).map(Number);
  return years.length ? Math.min(...years) : null;
}

/** Cuts that are not the film people saw first. */
const OTHER_CUT = /\b(?:premi[eè]re|director['’]?s?|extended|restored|restoration|re-?release|roadshow|reconstructed|special edition|television|TV|video|DVD|Blu-ray)\b/i;

/**
 * The running time in the article's own box ("| runtime = 94 minutes"),
 * which is what somebody who opens the article will see. Asked before
 * Wikidata, whose number is now and then another cut's or another
 * country's: for 15 films of 34 it was not the article's (23 Dec 2026). Of
 * several cuts, the first that is no later one; of "133–193 minutes", none.
 */
function minutesIn(source: string): number | null {
  const at = source.search(/\|\s*runtime\s*=/i);
  if (at < 0) return null;
  const said = source
    .slice(at + 1, at + 1500)
    .replace(/&nbsp;|'{2,}/g, (mark) => (mark === "&nbsp;" ? " " : ""))
    .replace(/\{\{\s*duration\s*\|([^{}]*)\}\}/gi, (_, t: string) => `${/\bh\s*=\s*(\d+)/i.exec(t)?.[1] ?? 0} h ${/\bm\s*=\s*(\d+)/i.exec(t)?.[1] ?? 0} min`)
    // notes, in both their shapes, and whatever a cut-off one leaves behind
    .replace(/<!--[^]*?-->/g, " ")
    .replace(/<ref\b[^<>]*\/>|<ref\b[^<>]*>[^]*?<\/ref>/gi, " ")
    .split(/<!--|<ref\b|\n\s*\||\n\s*\}\}/i)[0];
  const cuts = said.split(/<br\s*\/?>|\n|\/|;/i).flatMap((cut) => {
    const m = /(?:(\d{1,2}) ?(?:hours?|hrs?|h)\b[\s,&]*(?:and )?)?(?<![\d–-])(\d{1,3})[\s-]*min(?:ute)?s?\b/i.exec(cut);
    const long = m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : 0;
    return long > 0 && long < 1000 ? [{ long, other: OTHER_CUT.test(cut) }] : [];
  });
  return (cuts.find((c) => !c.other) ?? cuts[0])?.long ?? null;
}

/** Wikidata gives a running time in minutes, hours or seconds. */
const IN_MINUTES: Record<string, number> = { Q7727: 1, Q25235: 60, Q11574: 1 / 60 };
function minutesOf(e: Entry | null): number | null {
  for (const v of values(e, "P2047")) {
    const { amount, unit } = (v ?? {}) as { amount?: string; unit?: string };
    const m = Number(amount) * (IN_MINUTES[unit?.split("/").at(-1) ?? ""] ?? NaN);
    if (m > 0 && m < 1000) return Math.max(1, Math.round(m));
  }
  return null;
}

/** The film's numbers on YouTube, with the notes on them: what each video is, its language, how long. Not the ones that are gone from there. */
function videosIn(e: Entry | null): Noted[] {
  return (e?.claims?.P1651 ?? []).flatMap((c) => {
    const notes = (property: string) => (c.qualifiers?.[property] ?? []).flatMap((q) => (q.datavalue?.value as { id?: string; amount?: string; unit?: string } | undefined) ?? []);
    if (c.rank === "deprecated" || notes("P582").length) return [];
    const ids = (property: string) => notes(property).flatMap((v) => v.id ?? []);
    const [long] = notes("P2047").map((v) => Number(v.amount) * (IN_MINUTES[v.unit?.split("/").at(-1) ?? ""] ?? NaN));
    return [{ id: c.mainsnak?.datavalue?.value, roles: ids("P3831"), languages: ids("P407"), minutes: long > 0 ? long : null }];
  });
}

/** Wide enough for the front of a VHS case, and one of the widths Wikimedia makes pictures in. */
const COVER = 500;

/** The article's picture, when it is a photograph of a poster: not a logo drawn in SVG, nor a film's own video. The original when it is small already, as most posters there are, otherwise the picture made at the width above. */
function coverOf(page: Page): string | null {
  if (!/\.(?:jpe?g|png|webp)$/i.test(page.pageimage ?? "")) return null;
  const source = page.original && page.original.width <= COVER ? page.original.source : (page.thumbnail ?? page.original)?.source;
  if (!source) return null;
  try {
    const u = new URL(source);
    // made-to-measure pictures are given out from thumb.wikimedia.org, and upload.wikimedia.org has the same file at the same path: the store needs to know one host only.
    // The API also adds a note of who asked, which the picture does not need.
    const theirs = u.protocol === "https:" && /^(?:upload|thumb)\.wikimedia\.org$/.test(u.hostname);
    // a long name in another alphabet is three times as long in an address, and twice in it: past this there is no room for it where films are kept
    return theirs && /\.(?:jpe?g|png|webp)$/i.test(u.pathname) && u.pathname.length <= 570 ? `https://upload.wikimedia.org${u.pathname}` : null;
  } catch {
    return null;
  }
}

const BLURB = 220;

/** Without the asides in brackets, "(Korean: 기생충)", nor a bracket inside one. The film's own stay: "(500) Days of Summer", "Birdman or (The Unexpected Virtue of Ignorance)". */
function withoutAsides(s: string, name: string): string {
  const own = s.startsWith(name) ? name : "";
  const aside = own ? /(?<!\b(?:or|and|of|the|in|to) ?)\s*\([^()]*\)/gi : /(?<!^ ?|\b(?:or|and|of|the|in|to) ?)\s*\([^()]*\)/gi;
  let rest = s.slice(own.length);
  for (let deep = 0; deep < 4 && rest.includes("("); deep++) rest = rest.replace(aside, "");
  return `${own}${rest}`.replace(/\s+([,.;])/g, "$1").trim();
}

/** The article's opening for the back of the box: its first sentence, and the next ones while they fit, without the asides in brackets. Like the rest of the site, nothing about children. */
function opening(text: string, name: string): string | null {
  const all = sentences(text.split(/\n=/)[0].slice(0, 5000).replace(/\s+/g, " ").trim());
  // a name with its own full stop or shout in it: "Borat! Cultural Learnings of America … is a 2006 …"
  while (all.length > 1 && !/\s(?:is|was|are|were)\s/.test(all[0])) all.splice(0, 2, `${all[0]} ${all[1]}`);
  const said = all.slice(0, 5).map((s) => withoutAsides(s, name));
  const fine = (s: string) => /[.!?]["'”’)]*$/.test(s) && !isBanned(s.split(name).join(" "));
  // the first or none: "The supporting cast includes …" opens nothing
  if (!said.length || !fine(said[0])) return null;
  let out = said[0].length <= BLURB ? said[0] : shortened(said[0]);
  if (!out) return null;
  for (const s of said.slice(1)) {
    if (!fine(s) || out.length + 1 + s.length > BLURB) break;
    out += ` ${s}`;
  }
  return tidy(out, 400);
}

/** Wikipedia's short description where the opening will not do: "2004 film by Mark Waters." */
const inShort = (about: string) => (saysFilm(about) && about.length < BLURB && !isBanned(about) ? `${tidy(about, 400).replace(/\.$/, "")}.` : null);

/** A first sentence too long for the box, ended where its list of names begins ("… directed by John Milius" of "… directed by John Milius, starring Patrick Swayze, …"), or at the last comma that fits and is not a date's ("November 4, 1988"). */
function shortened(s: string): string | null {
  // "written by and starring …" and "directed by, …" cannot end there
  const stars = s.search(/(?<!\b(?:by|with|from|of|and),?),? (?:and )?(?:(?:that|which) )?(?:starring|stars|featuring)\b/);
  const commas = [...s.slice(0, BLURB - 1).matchAll(/(?<!\b(?:by|with|from|of|and)), (?!\d{4}\b)/g)];
  const end = stars >= 40 && stars < BLURB ? stars : (commas.at(-1)?.index ?? -1);
  const out = `${s.slice(0, end)}.`;
  return end >= 40 && out.split('"').length % 2 ? out : null;
}

/** A line for the box: none of the marks that turn the text after them round or hide in it, and no longer than there is room for where films are kept (/api/movies/tapes). */
function tidy(s: string, most: number): string {
  const t = s.replace(/[\u0000-\u001f\u007f\u00ad\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]+/g, "").trim();
  // cut before half a letter, not after it
  return t.length <= most ? t : `${t.slice(0, most - 1).replace(/[\ud800-\udbff]$/, "").trimEnd()}…`;
}
