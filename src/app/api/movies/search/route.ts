import { connection, NextResponse, type NextRequest } from "next/server";
import { clientKey, retryAfter, withinLimit } from "@/lib/http/rate-limit";
import { titleOf } from "@/lib/movies/link";
import { A_VISITOR, coversOf, filmsOnWikipedia } from "@/lib/movies/more-films";
import { isWord, openList, searchAlso, searchList, type FilmList, type OpenList } from "@/lib/movies/search";
import { askable } from "@/lib/movies/stocked";
import { wordsOf } from "@/lib/movies/words";

/**
 * The video store's search box. Two questions:
 *
 *   ?q=back to the f    → { films: [{ wiki, title, year, director, exact? }], sure }
 *       At most eight, best first; `wiki` is the film's article, as
 *       /api/movies?wiki= takes it, and `exact` is there when what was typed
 *       is its whole name. `sure` is false when no film has every word as it
 *       was typed, and these are guesses. They come from our own list of
 *       22,000, in a few milliseconds. When that has fewer than three good
 *       ones, Wikipedia is asked as well, for two and a half seconds at the
 *       most. &quick=1 leaves Wikipedia out, and the answer says
 *       `more: true` when the same question without it might bring up others.
 *   ?covers=Jaws_(film)|They_Live    → { covers: { "They_Live": "https://upload.wikimedia.org/…" } }
 *       Small pictures of their posters, for at most eight; one that has
 *       none, or that Wikipedia was too busy to give, is not in the answer.
 *
 * Public data, the same for everybody: a full answer is the CDN's to keep
 * for a week, and to go on showing while it asks again. One that Wikipedia
 * did not get to says `busy: true`, and is not kept.
 */

const LONGEST = 100;
const MOST_COVERS = 8;
const LONGEST_TITLE = 200;
/** A quick typist asks about five times a second at the very most, and never for long. */
const SEARCHES_A_MINUTE = 200;
/** A search takes a few milliseconds. One put together to take fifty counts as ten, or one visitor could keep a server busy. */
const A_SEARCH = 5;
const COVERS_A_MINUTE = 60;

/** Read once, by the first search on each server: a fifth of a second. */
let opened: Promise<OpenList> | null = null;
const theList = () => (opened ??= import("@/content/movies/films.json").then((m) => openList(m.default as unknown as FilmList)));

function answer(body: object, whole = true) {
  return NextResponse.json(whole ? body : { ...body, busy: true }, { headers: { "cache-control": whole ? "public, s-maxage=604800, stale-while-revalidate=2592000" : "no-store" } });
}
function refuse(error: string, status: 400 | 429) {
  return NextResponse.json({ error }, { status, headers: { "cache-control": "no-store", ...(status === 429 ? { "retry-after": retryAfter(60_000) } : {}) } });
}

/** What one visitor may ask Wikipedia through here, films and covers together; past it the answer is our own list's. */
const share = (request: NextRequest) => () => withinLimit(`movies-wikimedia:${clientKey(request)}`, A_VISITOR, 60_000);

export async function GET(request: NextRequest) {
  await connection();
  const asked = request.nextUrl.searchParams;
  const names = asked.get("covers");
  return names === null ? films(request, asked.get("q")?.trim() ?? "", asked.has("quick")) : covers(request, names.split("|"));
}

async function films(request: NextRequest, q: string, quick: boolean) {
  // letters, figures, marks and spaces: nothing that does not show
  if (!q || q.length > LONGEST || !/^[\p{L}\p{M}\p{N}\p{P}\p{S}\p{Zs}]+$/u.test(q)) return refuse("Type the name of a film.", 400);
  const count = () => withinLimit(`movies-search:${clientKey(request)}`, SEARCHES_A_MINUTE, 60_000);
  if (!count()) return refuse("That's a lot of searches at once. Give it a minute.", 429);
  if (!wordsOf(q).length) return answer({ films: [], sure: false });

  const list = await theList();
  const began = performance.now();
  const ours = searchList(list, q);
  for (let over = performance.now() - began - A_SEARCH; over > 0; over -= A_SEARCH) count();
  const enough = ours.good >= 3;
  const others = enough || quick ? null : await filmsOnWikipedia(q, (word) => isWord(list, word), share(request));
  const { films, good } = others ? searchAlso(list, q, others) : ours;
  return answer({ films, sure: good > 0, ...(quick && !enough ? { more: true } : {}) }, enough || quick || !!others);
}

async function covers(request: NextRequest, names: string[]) {
  if (names.length > MOST_COVERS || names.some((n) => n.length > LONGEST_TITLE || !askable(titleOf(n)))) return refuse("Those are not the names of films.", 400);
  if (!withinLimit(`movies-covers:${clientKey(request)}`, COVERS_A_MINUTE, 60_000)) return refuse("That's a lot of covers at once. Give it a minute.", 429);
  const { covers, whole } = await coversOf(names, share(request));
  return answer({ covers }, whole);
}
