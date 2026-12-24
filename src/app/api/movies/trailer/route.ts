import { connection, NextResponse, type NextRequest } from "next/server";
import { clientKey, retryAfter, withinLimit } from "@/lib/http/rate-limit";
import { parseFilmLink, titleOf } from "@/lib/movies/link";
import { isWhole, lookupFilm, trailerOf } from "@/lib/movies/lookup";

/**
 * A trailer for a tape that has none written on it: a new release off the
 * chart, a film nobody has put up yet, one a member added before there was
 * a trailer to be had. `?wiki=They_Live` or `?link=They Live (1988)`, as
 * /api/movies takes them; the film's record is read at the same moment, and
 * the two share one look-up.
 *
 * Answers { trailer, sure }: a YouTube video's id or null
 * (lib/movies/trailers.ts), and whether that is worth remembering. It is
 * not when somebody could not be asked: then nobody keeps it. Otherwise it
 * is public data, a trailer the CDN's to keep for a day, "none" for a few
 * hours, because a film that is still to come gets one sooner or later.
 */

const LONGEST_LINK = 400;
const LONGEST_TITLE = 200;
const A_MINUTE = 20;

function say(trailer: string | null, keep: string | null, status = 200) {
  return NextResponse.json({ trailer, sure: !!keep }, { status, headers: { "cache-control": keep ?? "no-store", ...(status === 429 ? { "retry-after": retryAfter(60_000) } : {}) } });
}

export async function GET(request: NextRequest) {
  await connection();
  const link = request.nextUrl.searchParams.get("link")?.trim() ?? "";
  const wiki = request.nextUrl.searchParams.get("wiki")?.trim() ?? "";
  if (link.length > LONGEST_LINK || wiki.length > LONGEST_TITLE) return say(null, null, 400);
  const ref = wiki ? { kind: "wiki" as const, lang: "en", title: titleOf(wiki) } : parseFilmLink(link);
  if (!ref) return say(null, null, 400);
  // one count with /api/movies: both ask Wikipedia, which has had enough for everybody after 150 questions in a minute
  const asker = clientKey(request);
  if (!withinLimit(`movies:${asker}`, A_MINUTE, 60_000)) return say(null, null, 429);

  const answer = await lookupFilm(ref);
  const { id, sure } = await trailerOf(answer, asker);
  return say(id, id ? "public, s-maxage=86400, stale-while-revalidate=2592000" : sure && isWhole(answer) ? "public, s-maxage=21600, stale-while-revalidate=86400" : null);
}
