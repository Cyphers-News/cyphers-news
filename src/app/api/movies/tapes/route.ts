import { NextResponse, type NextRequest } from "next/server";
import stock from "@/content/movies/stock.json";
import { trustedJsonPost } from "@/lib/http/guard";
import { retryAfter, withinLimit } from "@/lib/http/rate-limit";
import { isFilmType } from "@/lib/movies/film-type";
import { parseFilmLink, slugOf } from "@/lib/movies/link";
import { isWhole, lookupFilm, SORRY, trailerOf } from "@/lib/movies/lookup";
import { POINTS } from "@/lib/movies/points";
import { sameFilm, yearOf } from "@/lib/movies/same";
import type { SharedTape } from "@/lib/movies/shared";
import { SHELVES, type Film, type LookupCode } from "@/lib/movies/types";
import { chart } from "@/lib/news/charts";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";

/**
 * Puts a film on the video store's shelves for everyone, in the name of the
 * signed-in member. JSON body: { link }, whatever they pasted.
 *
 * What goes on the tape is never the browser's word: the film is looked up
 * here (lib/movies/lookup.ts) and written with the service key, through the
 * one function that can (movie_tape_add, migration 20261223120000), which
 * checks the member's account and keeps the pace, 10 a day.
 * A tape is written once and kept, so a film that came back without its
 * director and minutes (Wikidata did not answer) waits for another try. Its
 * trailer does not: a tape without one looks again each time it is opened
 * (/api/movies/trailer).
 *
 * Answers { tape, isNew, points }: a film a member has already added comes
 * back as it is, for no points, and one off the shop's own new releases goes
 * up for no points, because it was in the shop already. Otherwise
 * { error, code } in words for the member, the codes of /api/movies and these:
 *   signed-out   401
 *   not-allowed  403   sent from another site, or the account is banned
 *   not-stocked  403   also when an administrator took the film down before,
 *                      or its title holds a slur
 *   in-stock     409   the film came with the shop, so it earns nothing
 *   busy         429   too many at once, or in a day
 *                503   Wikipedia is, or only half of the film came
 *   not-ready    503   the table is not there yet, or no service key is set:
 *                      the page keeps the film in the browser instead
 */

type Code = LookupCode | "signed-out" | "not-allowed" | "in-stock" | "not-ready";

const MAX_BODY = 4 * 1024;
const LONGEST_LINK = 400;
const A_MINUTE = 10;

const STATUS: Record<Code, number> = {
  "bad-link": 400,
  "signed-out": 401,
  "not-allowed": 403,
  "not-stocked": 403,
  "not-found": 404,
  "in-stock": 409,
  "not-a-film": 422,
  upstream: 502,
  busy: 503,
  "not-ready": 503,
};

/** The films that came with the site, by article title, and by IMDb number for the day Wikipedia renames one. */
const STOCK = new Set((stock as { films: { wiki: string; imdb?: string | null }[] }).films.flatMap((f) => (f.imdb ? [f.wiki, f.imdb] : [f.wiki])));

function refuse(error: string, code: Code, status = STATUS[code]) {
  const wait = status === 429 || code === "busy";
  return NextResponse.json({ error, code }, { status, headers: { "cache-control": "no-store", ...(wait ? { "retry-after": retryAfter(60_000) } : {}) } });
}
// shared.ts knows these words (sharedMissing)
const notReady = () => refuse("The shared shelves are not available right now.", "not-ready");

export async function POST(req: NextRequest) {
  if (!trustedJsonPost(req)) return refuse("Not allowed.", "not-allowed");
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  const uid = data.user?.id;
  if (!uid) return refuse("Log in to put a film on the shelves.", "signed-out");

  const sent = Number(req.headers.get("content-length") ?? "0") > MAX_BODY ? null : await req.text().catch(() => "");
  if (sent === null || sent.length > MAX_BODY) return refuse("That's too long to be a link to a film.", "bad-link", 413);
  const link = linkIn(sent);
  if (!link) return refuse("Paste a film's Wikipedia or IMDb link, or type its name.", "bad-link");
  if (link.length > LONGEST_LINK) return refuse("That's too long to be a link to a film.", "bad-link");
  const ref = parseFilmLink(link);
  if (!ref) return refuse(SORRY["bad-link"], "bad-link");
  if (!withinLimit(`movie-tapes:${uid}`, A_MINUTE, 60_000)) return refuse("That's a lot of films at once. Give it a minute.", "busy", 429);

  const service = supabaseService();
  if (!service) return notReady();

  // the chart never fails, it is only empty: then a new release counts as new to the shop
  const [answer, out] = await Promise.all([lookupFilm(ref), chart("movies")]);
  if ("error" in answer) return refuse(answer.error, answer.code);
  if (!isWhole(answer)) return refuse("Only half of that film came back from Wikipedia. Try again in a minute.", "busy");
  const facts = factsOf(answer.film);
  if (STOCK.has(facts.wiki) || (facts.imdb && STOCK.has(facts.imdb))) return refuse("That film is on the shelves already.", "in-stock");
  const earns = !out.items.some((x) => sameFilm({ title: answer.film.title, year: facts.year }, { title: x.title, year: yearOf(x.released) }));

  // nor does this: no trailer, or nobody to ask, is a tape without one
  const { id: trailer } = await trailerOf(answer, uid);

  const { data: added, error } = await service.rpc("movie_tape_add", { member: uid, facts: { ...facts, trailer, earns } });
  if (error) {
    // these of the database's own sentences are meant for the member; the rest is for the log
    if (/^That is a lot of films/.test(error.message)) return refuse(`${error.message}.`, "busy", 429);
    if (/^This account is/.test(error.message)) return refuse("Your account can't add films right now.", "not-allowed");
    if (/^(An administrator took that film|That title cannot go)/.test(error.message)) return refuse(`${error.message}.`, "not-stocked");
    console.error("movies/tapes:", error.code, error.message);
    return /does not exist|schema cache|permission denied/i.test(error.message) ? notReady() : refuse("The film could not be put on the shelf. Try again in a minute.", "upstream");
  }
  const { is_new: isNew, earns: paid, ...tape } = added as SharedTape & { is_new: boolean; earns: boolean };
  return NextResponse.json({ tape, isNew, points: isNew && paid ? POINTS.tape : 0 }, { headers: { "cache-control": "no-store" } });
}

function linkIn(body: string): string {
  try {
    const { link } = JSON.parse(body) as { link?: unknown };
    return typeof link === "string" ? link.trim() : "";
  } catch {
    return "";
  }
}

/** The film as the table takes it. A fact that would not fit is left off the tape rather than keep the film off the shelf. */
function factsOf(film: Film) {
  const text = (t: string | null | undefined, max: number) => [...(t ?? "").replace(/\s+/g, " ").trim()].slice(0, max).join("").trim() || null;
  const whole = (n: number | null | undefined, min: number, max: number) => (typeof n === "number" && Number.isInteger(n) && n >= min && n <= max ? n : null);
  const like = (t: string | null | undefined, shape: RegExp, max: number) => (t && t.length <= max && shape.test(t) ? t : null);
  return {
    wiki: slugOf(film.wiki),
    title: text(film.title, 200),
    year: whole(film.year, 1870, 2100),
    director: text(film.director, 200),
    minutes: whole(film.minutes, 1, 60_000),
    imdb: like(film.imdb, /^tt[0-9]{7,9}$/, 11),
    poster: like(film.poster, /^https:\/\/upload\.wikimedia\.org\/[^\s<>"]+$/, 600),
    blurb: text(film.blurb, 400),
    shelf: SHELVES.find((s) => s.id === film.shelf)?.id ?? null,
    type: isFilmType(film.type) ? film.type : null,
  };
}
