import { withinLimit } from "../http/rate-limit.ts";
import { slugOf, titleOf } from "./link.ts";
import type { OtherFilm } from "./search.ts";
import { IN_PARTS, isFilmByPage, makerIn, shown, unwanted, yearIn } from "./stocked.ts";
import { isSpare, wordsOf } from "./words.ts";

/**
 * What the search box asks Wikipedia for: films that are not among the
 * twenty thousand in our own list, and small pictures of the covers. Server
 * only.
 *
 * Neither may keep anybody waiting. An answer gets two and a half seconds;
 * after that, or when Wikipedia says it is busy, the answer is null and the
 * box makes do with what it has. Questions leave one at a time, and stop
 * well before the number a minute that lookup.ts keeps to, because boxing
 * the film somebody has picked matters more than offering another.
 *
 * Kept a day in memory. Never throws. Imports end in .ts so that
 * scripts/movies/check-search.ts can run this file with node as it is.
 */

const API = "https://en.wikipedia.org/w/api.php";
const UA = "Mozilla/5.0 (compatible; CyphersNews/1.0; +https://github.com/Cyphers-News/cyphers-news)";
const PATIENCE = 2500;
/** Of the 150 a minute lookup.ts allows this server for everything it asks Wikimedia; both count under the same name. */
const A_MINUTE = 100;
/** Of those, how many one visitor may spend, or one of them could leave everybody else on this server with our own list alone. */
export const A_VISITOR = 50;
const KEEP = 24 * 60 * 60 * 1000;
const MOST_KEPT = 1500;

/* ------------------------------------------------------------- asking them */

type Page = {
  pageid?: number;
  title: string;
  index?: number;
  description?: string;
  extract?: string;
  categories?: { title: string }[];
  pageimage?: string;
  thumbnail?: { source: string };
};
type Renamed = { from: string; to: string }[];
type Answer = { error?: { code?: string }; continue?: { clcontinue?: string }; query?: { pages?: Page[]; normalized?: Renamed; redirects?: Renamed } };

/** The question before this one: the next leaves when it is done. */
let last: Promise<unknown> = Promise.resolve();
/** Told "not now", nobody is asked until then. */
let quietUntil = 0;

/** Whether whoever is asking has a question left; counts it. */
type May = () => boolean;
const anybody: May = () => true;

/** One question to Wikipedia, answered in time or not at all. */
async function ask(params: Record<string, string>, may: May, by = Date.now() + PATIENCE): Promise<Answer | null> {
  const before = last;
  let done = () => {};
  last = new Promise<void>((r) => (done = r));
  try {
    await Promise.race([before, new Promise((r) => setTimeout(r, by - Date.now() - 250))]);
    const left = by - Date.now();
    if (left < 300 || Date.now() < quietUntil || !may() || !withinLimit("wikimedia", A_MINUTE, 60_000)) return null;
    const res = await fetch(`${API}?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params })}`, {
      headers: { "user-agent": UA, accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(left),
    });
    if (!res.ok) {
      res.body?.cancel().catch(() => {});
      if (res.status === 429 || res.status === 503) quietUntil = Date.now() + Math.min(600, Number(res.headers.get("retry-after")) || 5) * 1000;
      return null;
    }
    const answer = (await res.json()) as Answer;
    // "search is currently too busy" comes as an ordinary 200
    return answer.error ? null : answer;
  } catch {
    return null;
  } finally {
    done();
  }
}

/** Answers kept a day, and people asking the same thing at the same moment share one. Null is not kept: it means nobody answered. */
function keeping<T>() {
  const kept = new Map<string, { until: number; value: T }>();
  const pending = new Map<string, Promise<T | null>>();
  const get = (key: string): T | undefined => {
    const k = kept.get(key);
    return k && Date.now() < k.until ? k.value : undefined;
  };
  const set = (key: string, value: T) => {
    kept.delete(key);
    kept.set(key, { until: Date.now() + KEEP, value });
    // the oldest go first
    if (kept.size > MOST_KEPT) kept.delete(kept.keys().next().value!);
  };
  const once = (key: string, find: () => Promise<T | null>): Promise<T | null> => {
    const had = get(key);
    if (had !== undefined) return Promise.resolve(had);
    let p = pending.get(key);
    if (!p) {
      p = find()
        .then((value) => {
          if (value !== null) set(key, value);
          return value;
        })
        .finally(() => pending.delete(key));
      pending.set(key, p);
    }
    return p;
  };
  return { get, set, once };
}

/* -------------------------------------------------------------- the films */

const searches = keeping<OtherFilm[]>();

/** Films Wikipedia finds for what somebody typed, in its order, with the first lines of each article; null when it did not answer in time. Only films the shop would box. `isWord` knows a word typed to its end from the beginning of one; `may` is the visitor's own share of the questions. */
export function filmsOnWikipedia(typed: string, isWord: (word: string) => boolean = () => false, may: May = anybody): Promise<OtherFilm[] | null> {
  const all = wordsOf(typed);
  const words = all.some((w) => !isSpare(w)) ? all.filter((w) => !isSpare(w)) : all;
  if (!words.length) return Promise.resolve([]);
  return searches.once(all.join(" "), async () => {
    const by = Date.now() + PATIENCE;
    const search = (gsrsearch: string) => ask({ generator: "search", gsrsearch, gsrnamespace: "0", gsrlimit: "10", gsrinfo: "", gsrprop: "", prop: "description|categories|extracts", clshow: "!hidden", cllimit: "max", exintro: "1", explaintext: "1", exlimit: "max" }, may, by);
    // the last word may be unfinished: "secret*" would bring up Secretariat before An Open Secret. Letters and figures only by now, so nothing typed is a command to the search
    const end = words[words.length - 1];
    const answer = await search(`${words.join(" ")}${/^\p{L}{4,}$/u.test(end) && !isWord(end) ? "*" : ""} hastemplate:"Infobox film"`);
    if (!answer) return null;
    const found = filmsIn(answer);
    if (found.some((f) => named(f.title, all))) return found;
    // some films' articles have no box ("Plandemic"), and the little words of some names count ("What Is a Woman?", "An Open Secret"): those are found by the name alone
    const last = all[all.length - 1];
    const byName = await search([all.length > 1 && `intitle:"${all.slice(0, -1).join(" ")}"`, `intitle:${last}${/^\p{L}{2,}$/u.test(last) ? "*" : ""}`].filter(Boolean).join(" "));
    return byName && [...filmsIn(byName).filter((f) => !found.some((g) => g.wiki === f.wiki)), ...found];
  });
}

/** Whether a title has every one of these words, the last of them perhaps unfinished. */
function named(title: string, words: string[]): boolean {
  const said = wordsOf(title);
  return words.every((w, i) => said.includes(w) || (i === words.length - 1 && said.some((s) => s.startsWith(w))));
}

/** What the shop would box out of what came back, by its own tests: it says it is a film, and nothing about it is on the list of things not stocked. */
function filmsIn({ query, continue: more }: Answer): OtherFilm[] {
  // too many categories for one answer: from this page on they are not all there, and one of the rest may be a reason to refuse it
  const known = more?.clcontinue ? Number(more.clcontinue.split("|")[0]) : Infinity;
  return (query?.pages ?? [])
    .toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .flatMap((page) => {
      const about = page.description ?? "";
      const categories = (page.categories ?? []).map((c) => c.title.replace(/^Category:/, ""));
      const parts = IN_PARTS[page.title];
      if ((!parts && !isFilmByPage(about, categories)) || (page.pageid ?? 0) >= known || /\bporn/i.test(about) || categories.some(unwanted)) return [];
      const years = categories.flatMap((c) => /^(\d{4}) (?:[\w-]+ ){0,3}films$/.exec(c)?.[1] ?? []).map(Number);
      return [
        {
          wiki: slugOf(page.title),
          title: parts?.title ?? shown(page.title),
          year: parts?.year ?? yearIn(page.title, about) ?? (years.length ? Math.min(...years) : null),
          director: parts?.director ?? makerIn(about)?.replace(/ & /g, " and ") ?? null,
          about: page.extract?.slice(0, 2000) ?? "",
        },
      ];
    });
}

/* ------------------------------------------------------------- the covers */

/** Three times as wide as it is shown, for the sharpest phones, and one of the widths Wikimedia makes pictures in. */
const WIDE = 120;
const pictures = keeping<string>();

/** Small covers for these articles, under the names they were asked by; an article with no picture is left out. `whole` is false when Wikipedia did not answer. */
export async function coversOf(names: string[], may: May = anybody): Promise<{ covers: Record<string, string>; whole: boolean }> {
  const wanted = names.filter((n) => pictures.get(n) === undefined);
  let whole = true;
  if (wanted.length) {
    const answer = await ask({ titles: wanted.map(titleOf).join("|"), redirects: "1", prop: "pageimages", piprop: "thumbnail|name", pithumbsize: String(WIDE), pilicense: "any", pilimit: "max" }, may);
    whole = !!answer;
    const { pages = [], normalized = [], redirects = [] } = answer?.query ?? {};
    if (answer) for (const name of wanted) {
      const to = (list: Renamed, title: string) => list.find((r) => r.from === title)?.to ?? title;
      const title = to(redirects, to(normalized, titleOf(name)));
      // none is worth remembering too
      pictures.set(name, coverIn(pages.find((p) => p.title === title)) ?? "");
    }
  }
  return { covers: Object.fromEntries(names.flatMap((n) => (pictures.get(n) ? [[n, pictures.get(n)!]] : []))), whole };
}

/** The article's picture when it is a poster: not a logo drawn in SVG, nor a film's own video. Always on the one host the page may load pictures from, as in lookup.ts. */
function coverIn(page: Page | undefined): string | null {
  if (!page?.thumbnail || !/\.(?:jpe?g|png|webp)$/i.test(page.pageimage ?? "")) return null;
  try {
    const u = new URL(page.thumbnail.source);
    const theirs = u.protocol === "https:" && /^(?:upload|thumb)\.wikimedia\.org$/.test(u.hostname);
    return theirs && /\.(?:jpe?g|png|webp)$/i.test(u.pathname) ? `https://upload.wikimedia.org${u.pathname}` : null;
  } catch {
    return null;
  }
}
