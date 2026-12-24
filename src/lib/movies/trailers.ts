import { withinLimit } from "../http/rate-limit.ts";
import { isVideoId } from "./video-id.ts";

/**
 * A film's trailer on YouTube, for the television in its tape. Server only.
 *
 * Two places know of them, and neither wants a key:
 *
 *   Wikidata's entry for the film, which lookup.ts has read anyway. A
 *   YouTube number there only counts with the note "trailer" on it: the
 *   ones without a note are nearly always the whole film, for rent.
 *
 *   KinoCheck, a site of film trailers, by the film's IMDb number. Its API
 *   is made for other people's websites, takes 1000 questions a day without
 *   a key, and wants us to say who is asking (its terms are at
 *   kinocheck.com/api-terms-of-use, read 23 Dec 2026). It knows newer films
 *   far better than old ones.
 *
 * Then YouTube says whether the video is still there and may be shown on
 * another site. Nobody is told anything about the visitor.
 *
 * Never throws, and gives up after a few seconds: a film without a trailer
 * is still a film.
 *
 * Imports end in .ts so that scripts/movies/check-new-film.ts can run this
 * file with node as it is.
 */

const UA = "Mozilla/5.0 (compatible; CyphersNews/1.0; +https://github.com/Cyphers-News/cyphers-news)";
/** Everything together: somebody is waiting for the tape. */
const BUDGET = 6000;
const TIMEOUT = 4000;
/** Under KinoCheck's 1000 a day, counted by the hour because the count forgets a longer time (rate-limit.ts), and what one visitor or member may take of it. */
const AN_HOUR = 40;
const A_SHARE = 10;
/** Questions to YouTube in a minute, everybody's together. */
const YOUTUBE_A_MINUTE = 60;
/** An honest answer is a few thousand bytes. */
const MOST_BYTES = 1024 * 1024;
const HOUR = 60 * 60 * 1000;
const KEEP = 24 * HOUR;
const MOST_KEPT = 400;

/** One YouTube number from a Wikidata entry, with the notes on it, by their numbers there. */
export type Noted = { id: unknown; roles: string[]; languages: string[]; minutes: number | null };
/** `sure` is false when somebody could not be asked: then it is worth asking again. */
export type Found = { id: string | null; sure: boolean };

const TRAILER = "Q622550";
/** Teasers, and the trailers that go by another name: an announcement, a release date. */
const NEARLY = ["Q2422553", "Q110996780", "Q65552947", "Q110153033"];
const ENGLISH = "Q1860";
/** Minutes. Past this it is no trailer, whatever the note says. */
const LONGEST = 10;

/** The numbers marked as trailers, the best first: a trailer before a teaser, and one in English before the rest. */
export function marked(all: Noted[]): string[] {
  const rank = (n: Noted) => (n.roles.includes(TRAILER) ? 0 : 2) + (!n.languages.length || n.languages.includes(ENGLISH) ? 0 : 1);
  return all
    .filter((n) => n.roles.some((r) => r === TRAILER || NEARLY.includes(r)) && (n.minutes === null || n.minutes <= LONGEST))
    .sort((a, b) => rank(a) - rank(b))
    .map((n) => n.id)
    .filter(isVideoId);
}

/** Words in so many titles that they say nothing about which film it is. */
const COMMON = new Set(["from", "into", "over", "that", "this", "they", "what", "when", "with", "your", "film", "movie"]);
const wordsOf = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** Whether a video's title names the film: with any word of its title that says something, or any at all when it has none. "War Games" names WarGames too. */
export function names(video: string, film: string): boolean {
  const all = wordsOf(film.replace(/\s*\([^()]*\)\s*$/, ""));
  const run = all.join("");
  if (run.length > 4 && wordsOf(video).join("").includes(run)) return true;
  const telling = all.filter((w) => (w.length > 3 && !COMMON.has(w)) || /^\d+$/.test(w));
  const said = new Set(wordsOf(video));
  return (telling.length ? telling : all).some((w) => said.has(w));
}

/** A body as JSON, as long as it has a sensible end. */
async function read(res: Response): Promise<unknown> {
  const parts: Uint8Array[] = [];
  let size = 0;
  // leaving the loop early lets the rest of it go
  for await (const part of (res.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    size += part.length;
    if (size > MOST_BYTES) throw new Error("That is no answer");
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}

/** An answer in JSON, or its status when it is not a good one. */
async function ask(url: string, by: number): Promise<{ status: number; data: unknown }> {
  const res = await fetch(url, {
    headers: { "user-agent": UA, accept: "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(Math.max(1, Math.min(TIMEOUT, by - Date.now()))),
  });
  if (res.ok) return { status: res.status, data: await read(res) };
  res.body?.cancel().catch(() => {});
  return { status: res.status, data: null };
}

/** The title of a video YouTube shows on other people's sites, or null: its oEmbed address answers 200, or 401 (its owner says no), 403, 404 or 400. */
async function shown(id: string, by: number): Promise<string | null> {
  if (!withinLimit("youtube", YOUTUBE_A_MINUTE, 60_000)) throw new Error("YouTube has had enough");
  const { status, data } = await ask(`https://www.youtube.com/oembed?${new URLSearchParams({ format: "json", url: `https://www.youtube.com/watch?v=${id}` })}`, by);
  if (status === 429 || status >= 500) throw new Error("YouTube did not say");
  const title = (data as { title?: unknown } | null)?.title;
  return status === 200 ? (typeof title === "string" ? title : "") : null;
}

/** Told that we ask too much, we ask nothing for an hour. */
let restUntil = 0;

/** Its best trailer for the film, or none. */
async function atKinoCheck(imdb: string, by: number, asker: string): Promise<string[]> {
  // the asker's own share first: what it refuses takes nothing from the others
  if (Date.now() < restUntil || !withinLimit(`kinocheck:${asker}`, A_SHARE, HOUR) || !withinLimit("kinocheck", AN_HOUR, HOUR)) throw new Error("KinoCheck has had enough");
  const { status, data } = await ask(`https://api.kinocheck.com/movies?${new URLSearchParams({ imdb_id: imdb, language: "en", categories: "Trailer" })}`, by);
  if (status === 429) restUntil = Date.now() + HOUR;
  if (status === 429 || status >= 500) throw new Error("KinoCheck did not say");
  // a film it does not know is an ordinary answer with an error in it
  const id = (data as { trailer?: { youtube_video_id?: unknown } | null } | null)?.trailer?.youtube_video_id;
  return isVideoId(id) ? [id] : [];
}

async function find(film: Sought): Promise<Found> {
  const by = Date.now() + BUDGET;
  let sure = true;
  /** The first of them that may be shown here and is about the film. */
  const playable = async (ids: string[] | Promise<string[]>, fits: (title: string) => boolean): Promise<string | null> => {
    try {
      for (const id of await ids) {
        const title = await shown(id, by);
        if (title !== null && fits(title)) return id;
      }
    } catch {
      sure = false;
    }
    return null;
  };
  // anybody can mark any video on Wikidata, and it would play for whoever opens the tape: so its title has to name the film
  const id = (await playable(marked(film.noted).slice(0, 3), (title) => names(title, film.title))) ?? (film.imdb ? await playable(atKinoCheck(film.imdb, by, film.asker), () => true) : null);
  return { id, sure: !!id || sure };
}

const kept = new Map<string, { until: number; found: Promise<Found> }>();

/** A film as a trailer is looked for: its article and title on Wikipedia, its IMDb number, what Wikidata has of it, and on whose account we ask. */
export type Sought = { wiki: string; title: string; imdb: string | null; noted: Noted[]; asker: string };

/** The trailer of a film, kept a day by its article. People asking at the same moment share one search. */
export function findTrailer(film: Sought): Promise<Found> {
  const { wiki } = film;
  const had = kept.get(wiki);
  if (had && Date.now() < had.until) return had.found;
  const found = find(film);
  kept.delete(wiki);
  kept.set(wiki, { until: Date.now() + KEEP, found });
  void found.then((f) => {
    if (!f.sure && kept.get(wiki)?.found === found) kept.delete(wiki);
  });
  for (const old of kept.keys()) {
    if (kept.size <= MOST_KEPT) break;
    kept.delete(old);
  }
  return found;
}
