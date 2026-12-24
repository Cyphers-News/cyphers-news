import { connection, NextResponse, type NextRequest } from "next/server";
import { clientKey, retryAfter, withinLimit } from "@/lib/http/rate-limit";
import { parseFilmLink, titleOf } from "@/lib/movies/link";
import { isWhole, lookupFilm, SORRY } from "@/lib/movies/lookup";
import type { LookupCode } from "@/lib/movies/types";

/**
 * A film for the video store: `?link=` is whatever somebody pasted (a
 * Wikipedia link in any language, an IMDb link, or the film's name),
 * `?wiki=They Live` is an article the store already knows, asked for when
 * its case is opened. Answers { film } with what the article puts on the
 * record, or { error, code } in words for the visitor
 * (lib/movies/lookup.ts). Public data: a film read in full is kept a day by
 * the server and by the CDN, which goes on showing the old one for a month
 * while it asks again; an error, or a film whose second half is still
 * to come, is not the CDN's to keep.
 */

const LONGEST_LINK = 400;
const LONGEST_TITLE = 200;
const A_MINUTE = 20;

const STATUS: Record<LookupCode, number> = {
  "bad-link": 400,
  "not-found": 404,
  "not-a-film": 422,
  "not-stocked": 403,
  busy: 503,
  upstream: 502,
};

function refuse(error: string, code: LookupCode, status = STATUS[code]) {
  const wait = status === 429 || status === 503;
  return NextResponse.json({ error, code }, { status, headers: { "cache-control": "no-store", ...(wait ? { "retry-after": retryAfter(60_000) } : {}) } });
}

export async function GET(request: NextRequest) {
  await connection();
  const link = request.nextUrl.searchParams.get("link")?.trim();
  const wiki = request.nextUrl.searchParams.get("wiki")?.trim();
  if (!link && !wiki) return refuse("Paste a film's Wikipedia or IMDb link, or type its name.", "bad-link");
  if ((link && link.length > LONGEST_LINK) || (wiki && wiki.length > LONGEST_TITLE)) return refuse("That's too long to be a link to a film.", "bad-link");

  const ref = wiki ? { kind: "wiki" as const, lang: "en", title: titleOf(wiki) } : parseFilmLink(link!);
  if (!ref) return refuse(SORRY["bad-link"], "bad-link");
  if (!withinLimit(`movies:${clientKey(request)}`, A_MINUTE, 60_000)) return refuse("That's a lot of films at once. Give it a minute.", "busy", 429);

  const answer = await lookupFilm(ref);
  if ("error" in answer) return refuse(answer.error, answer.code);
  return NextResponse.json(answer, {
    headers: { "cache-control": isWhole(answer) ? "public, s-maxage=86400, stale-while-revalidate=2592000" : "no-store" },
  });
}
