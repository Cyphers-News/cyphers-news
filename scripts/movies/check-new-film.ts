/**
 * Checks what a film is given when it goes on the shelves: its type
 * (src/lib/movies/film-type.ts), on the words that Wikidata and Wikipedia
 * have for some well-known films, and its trailer (trailers.ts), against a
 * pretend KinoCheck and a pretend YouTube kept in this file. Prints how many
 * checks passed, and ends with an error code when one did not.
 *
 *   node --no-warnings scripts/movies/check-new-film.ts          no network
 *   node --no-warnings scripts/movies/check-new-film.ts --live   also looks up a few real films, slowly, and prints what they were given
 */
import { withinLimit } from "../../src/lib/http/rate-limit.ts";
import { isFilmType, typeOf, votes } from "../../src/lib/movies/film-type.ts";
import { marked, names, type Found, type Noted } from "../../src/lib/movies/trailers.ts";
import type { FilmType } from "../../src/lib/movies/types.ts";
import { isVideoId } from "../../src/lib/movies/video-id.ts";

let passed = 0;
const failed: string[] = [];
function check(what: string, got: unknown, want: unknown) {
  const [g, w] = [JSON.stringify(got), JSON.stringify(want)];
  if (g === w) passed++;
  else failed.push(`${what}\n     got  ${g}\n     want ${w}`);
}

/* -------------------------------------------------------------------- type */

/** Wikidata's genres, Wikipedia's short description, the article's categories: read 23 Dec 2026. */
const FILMS: [title: string, want: FilmType, genres: string, about: string, categories: string][] = [
  ["The Atomic Cafe", "documentary", "film, documentary film", "1982 documentary film", "1980s satirical films; 1982 documentary films; American documentary films; American films with live action and animation; Cold War films; Documentary films about nuclear war and weapons; Documentary films about the Cold War"],
  ["The Social Dilemma", "documentary", "film, documentary film, drama film", "2020 American docudrama film by Jeff Orlowski", "2020 documentary films; American documentary films; Documentary films about the Internet; Netflix original documentary films"],
  ["Shrek", "family", "animated film, fantasy film, buddy film, fantasy comedy, adventure film, cinematic fairy tale", "2001 DreamWorks Animation film", "2000s children's adventure films; 2000s parody films; 2001 American animated films; 2001 adventure comedy films; 2001 children's animated films; 2001 children's comedy films; 2001 computer-animated films; American adventure comedy films"],
  ["Abominable", "family", "animated film, adventure film, action film, fantasy film, comedy film", "Film by Jill Culton", "2019 American animated films; 2019 adventure comedy films; 2019 computer-animated films; 2019 fantasy comedy films; 2019 teen comedy films; 3D animated films; American animated adventure films; American animated comedy films"],
  // a cartoon, and not for children
  ["South Park: Bigger, Longer & Uncut", "comedy", "film, musical film, animated film with LGBT character(s), comedy film", "1999 film directed by Trey Parker", "1990s musical comedy films; 1990s political comedy films; 1990s war comedy films; 1999 American animated films; 1999 black comedy films; 1999 computer-animated films; Adult animated comedy films"],
  ["Akira", "scifi", "anime film, science fiction film, cyberpunk, post-apocalyptic film, dystopian film, action film", "1988 Japanese animated film by Katsuhiro Otomo", "1980s dystopian films; 1980s science fiction action films; 1988 science fiction films; Adult animated science fiction films; Animated cyberpunk films; Animated dystopian films"],
  ["Thunderball", "spy", "film, spy film, action film, thriller film", "1965 James Bond spy film by Terence Young", "1960s spy thriller films; 1965 action films; 1965 action thriller films; 1965 spy films; Cold War spy films; Films about nuclear war and weapons; James Bond films"],
  // the Cold War is not the army's
  ["Big Jim McLain", "spy", "film, spy film, propaganda film, drama film, political thriller film", "1952 film by Edward Ludwig", "1950s spy films; American political thriller films; American spy films; Cold War films; Cold War spy films"],
  ["Full Metal Jacket", "war", "film, war film, drama film", "1987 war film by Stanley Kubrick", "1987 war drama films; American war drama films; Anti-war films about the Vietnam War; Vietnam War films"],
  // it laughs at a war
  ["Dr. Strangelove", "comedy", "film, black comedy film, comedy film, war film", "1964 film directed by Stanley Kubrick", "1960s political satire films; 1960s war comedy films; 1964 black comedy films; 1964 war films; American black comedy films; Anti-war comedy films; British black comedy films"],
  ["Get Out", "horror", "film, horror film, mystery film, comedy horror, thriller film", "2017 film by Jordan Peele", "2010s satirical films; 2017 horror thriller films; 2017 psychological horror films; African-American horror films; American horror thriller films; American satirical films"],
  ["World War Z", "horror", "film, action film, adventure film, zombie film, thriller film, science fiction film, post-apocalyptic film, drama film, horror film", "2013 film by Marc Forster", "2010s action horror films; 2010s techno-thriller films; 2010s zombie films; 2013 action thriller films; American action horror films; American zombie films"],
  ["They Live", "scifi", "film, action film, science fiction film, dystopian film, thriller film, science fiction action film, black comedy film, adventure film", "1988 film by John Carpenter", "1980s action horror films; 1980s dystopian films; 1980s satirical films; 1980s science fiction action films; 1980s science fiction horror films; 1988 action films; 1988 science fiction films"],
  ["WarGames", "scifi", "film, thriller film, drama film", "1983 science-fiction film directed by John Badham", "1980s science fiction thriller films; 1983 drama films; 1983 thriller films; American science fiction thriller films; Films about World War III; Films about nuclear war and weapons"],
  ["Meet the Parents", "comedy", "film, romantic comedy film, comedy film", "2000 film by Jay Roach", "2000 comedy films; American comedy films; American interfaith romance films"],
  ["Iron Man", "action", "film, action film, science fiction film, adventure film, superhero film", "Marvel Studios film", "2000s action adventure films; 2000s science fiction adventure films; 2008 science fiction action films; 2008 superhero films; American action adventure films"],
  ["Die Hard", "action", "film, action film, action thriller, Christmas film, heist film", "1988 film by John McTiernan", "1988 action films; American action films"],
  ["The Godfather", "drama", "film, epic film, gangster film, crime film, drama film, crime drama film, historical film, thriller film", "1972 film by Francis Ford Coppola", "1972 crime films; American crime drama films; American crime films; Films about organized crime in the United States"],
  ["Fight Club", "drama", "film, flashback film, drama film, thriller film, psychological thriller", "1999 American film by David Fincher", "1990s satirical films; American satirical films"],
];
const known = (genres: string, about: string, categories: string) => ({ genres: genres.split(", ").filter(Boolean), about, categories: categories.split("; ").filter(Boolean) });
for (const [title, want, genres, about, categories] of FILMS) {
  const k = known(genres, about, categories);
  const got = typeOf(k);
  check(`${title} is ${want} ${got === want ? "" : JSON.stringify(votes(k))}`, got, want);
}
check("one that nobody says anything about", typeOf(known("", "", "")), "drama");
check("nor anything useful", typeOf(known("film", "1974 film", "1974 films; Films set in Ohio; Films shot in Ohio")), "drama");
check("where it was shot does not say what it is", typeOf(known("", "1999 film", "1999 comedy films; Films shot at a war museum; Films directed by a spy")), "comedy");
check("every type is one the site knows", [["war", "scifi", "documentary"].every(isFilmType), isFilmType("western"), isFilmType(null), isFilmType("__proto__")], [true, false, false, false]);

/* ----------------------------------------------------------------- trailer */

const [TRAILER, TEASER, CLIP] = ["Q622550", "Q2422553", "Q1361932"];
const [ENGLISH, GERMAN] = ["Q1860", "Q188"];
const noted = (id: unknown, roles: string[], languages: string[] = [], minutes: number | null = null): Noted => ({ id, roles, languages, minutes });
const V = (n: number) => `video-${String(n).padStart(5, "0")}`;

for (const [id, want] of [["YLorLVa95Xo", true], ["HSzx-zryEgM", true], ["2AZrRP_BRls", true], ["YLorLVa95X", false], ["YLorLVa95Xo1", false], ["YLorLVa95X?", false], ["../../embed", false], ["YLorLVa95Xo\n", false], ["", false], [null, false], [12345678901, false]] as const)
  check(`${JSON.stringify(id)} ${want ? "is" : "is not"} a video's id`, isVideoId(id), want);
check("only what is marked as a trailer: without a note it is the whole film", marked([noted(V(1), []), noted(V(2), [CLIP]), noted(V(3), [TRAILER])]), [V(3)]);
check("a trailer before a teaser, and one in English first", marked([noted(V(1), [TEASER]), noted(V(2), [TRAILER], [GERMAN]), noted(V(3), [TRAILER], [ENGLISH])]), [V(3), V(2), V(1)]);
check("an hour and a half is no trailer", marked([noted(V(1), [TRAILER], [], 94), noted(V(2), [TRAILER], [], 2.4)]), [V(2)]);
check("nor is an id that is none", marked([noted("https://evil", [TRAILER]), noted(undefined, [TRAILER])]), []);

for (const [video, film, want] of [
  ["They Live Official Trailer #1 - Keith David Movie (1988) HD", "They Live", true],
  ["War Games (1983) Official Trailer", "WarGames", true],
  ["Le fabuleux destin d'Amelie Poulain - trailer", "Amélie", true],
  ["1984 - Trailer", "1984 (1984 film)", true],
  ["UP | Official trailer", "Up (2009 film)", true],
  ["Top Gun trailer", "Top Gun", true],
  ["Ten hours of something quite different", "They Live", false],
  ["They came from outer space", "They Live", false],
  ["Ten hours of rain, a film for sleeping", "The Thing (1982 film)", false],
  ["", "Jaws (film)", false],
] as const)
  check(`"${video}" ${want ? "is" : "is not"} about ${film}`, names(video, film), want);
check("a description without an end takes no time", [performance.now(), typeOf(known("", "war comedy ".repeat(20_000), "")), performance.now()].map((x, i, all) => (i === 2 ? (x as number) - (all[0] as number) < 500 : i === 1 ? x : 0)), [0, "comedy", true]);

let asked: { url: URL; init: RequestInit }[] = [];
/** What the pretend services say this time. */
let world: { kino?: unknown; kinoStatus?: number; shows?: Record<string, number>; calls?: Record<string, string>; down?: RegExp } = {};
/** The film that is being looked for: the pretend YouTube has it in every title, unless `calls` says otherwise. */
let film = "";
globalThis.fetch = (async (input: string, init: RequestInit) => {
  const url = new URL(input);
  asked.push({ url, init });
  if (world.down?.test(url.hostname)) throw new TypeError("fetch failed");
  if (url.hostname === "api.kinocheck.com") return new Response(JSON.stringify(world.kino ?? { error: "Error", message: "movie not found" }), { status: world.kinoStatus ?? 200 });
  const id = new URL(url.searchParams.get("url")!).searchParams.get("v")!;
  return new Response(JSON.stringify({ title: world.calls?.[id] ?? `${film} - Official Trailer` }), { status: world.shows?.[id] ?? 200 });
}) as typeof fetch;
let films = 0;
let finder = await import("../../src/lib/movies/trailers.ts");
const everyRequest: typeof asked = [];
/** One film nobody has asked about before: what came back, and whom it took. */
async function look(all: Noted[], imdb: string | null, now: typeof world, wiki = `Film ${++films}`, asker = `visitor ${films}`): Promise<[Found, string]> {
  world = now;
  film = wiki;
  asked = [];
  const found = await finder.findTrailer({ wiki, title: wiki, imdb, noted: all, asker });
  everyRequest.push(...asked);
  return [found, asked.map(({ url }) => (url.hostname === "api.kinocheck.com" ? "kino" : "youtube")).join()];
}
/** Forgets how often KinoCheck was asked (the count is kept in rate-limit.ts, for every copy of the finder), but for the asking of this. */
let later = 0;
const anHourLater = () => {
  later += 2 * 3_600_000;
  for (const k of ["kinocheck", "youtube"]) withinLimit(k, 40, 3_600_000, Date.now() + later);
};
const kino = (id: unknown) => ({ imdb_id: "tt1234567", trailer: { youtube_video_id: id, language: "en", categories: ["Trailer"] } });

check("Wikidata's trailer, when YouTube shows it: KinoCheck is not asked", await look([noted(V(1), [TRAILER])], "tt1234567", {}), [{ id: V(1), sure: true }, "youtube"]);
check("one that may not be shown here: the next", await look([noted(V(1), [TRAILER]), noted(V(2), [TEASER])], null, { shows: { [V(1)]: 401 } }), [{ id: V(2), sure: true }, "youtube,youtube"]);
check("one marked by somebody with a grudge does not play: KinoCheck's instead", await look([noted(V(1), [TRAILER])], "tt1234567", { calls: { [V(1)]: "Ten hours of something quite different" }, kino: kino(V(9)) }), [{ id: V(9), sure: true }, "youtube,kino,youtube"]);
check("KinoCheck is taken at its word: it may have the film under another name", await look([], "tt1234567", { calls: { [V(9)]: "Der Untergang" }, kino: kino(V(9)) }), [{ id: V(9), sure: true }, "kino,youtube"]);
check("none there: KinoCheck's", await look([noted(V(1), [])], "tt1234567", { kino: kino(V(9)) }), [{ id: V(9), sure: true }, "kino,youtube"]);
check("KinoCheck's, taken down since", await look([], "tt1234567", { kino: kino(V(9)), shows: { [V(9)]: 404 } }), [{ id: null, sure: true }, "kino,youtube"]);
check("a film it does not know", await look([], "tt1234567", {}), [{ id: null, sure: true }, "kino"]);
check("a film it knows without a trailer", await look([], "tt1234567", { kino: { trailer: null } }), [{ id: null, sure: true }, "kino"]);
check("an id that is none goes nowhere", await look([], "tt1234567", { kino: kino('"><script>') }), [{ id: null, sure: true }, "kino"]);
check("no number, nobody to ask", await look([], null, { kino: kino(V(9)) }), [{ id: null, sure: true }, ""]);
check("KinoCheck out of reach: none, for now", await look([], "tt1234567", { down: /kinocheck/ }), [{ id: null, sure: false }, "kino"]);
check("YouTube out of reach: none, for now", await look([noted(V(1), [TRAILER])], null, { down: /youtube/ }), [{ id: null, sure: false }, "youtube"]);
check("a broken answer: none, for now", await look([], "tt1234567", { kinoStatus: 500 }), [{ id: null, sure: false }, "kino"]);
{
  await look([noted(V(1), [TRAILER])], null, {}, "Kept");
  check("asked again the same day, nobody is asked", await look([], null, {}, "Kept"), [{ id: V(1), sure: true }, ""]);
  await look([], "tt1234567", { down: /./ }, "Not kept");
  check("unless there was nobody to say", await look([], "tt1234567", { kino: kino(V(9)) }, "Not kept"), [{ id: V(9), sure: true }, "kino,youtube"]);
  world = {};
  asked = [];
  film = "Together";
  const both = { wiki: "Together", title: "Together", imdb: null, noted: [noted(V(1), [TRAILER])], asker: "somebody" };
  await Promise.all([finder.findTrailer(both), finder.findTrailer(both)]);
  check("two people at the same moment share one question", asked.length, 1);
}
{
  // each in a copy of its own, as on a server that has just started
  const usual = finder;
  finder = (await import(`../../src/lib/movies/trailers.ts?${"told"}`)) as typeof finder;
  await look([], "tt1234567", { kinoStatus: 429 });
  check("told that we ask too much, KinoCheck is left alone", await look([], "tt1234567", { kino: kino(V(9)) }), [{ id: null, sure: false }, ""]);
  finder = usual;
  anHourLater();
  let times = 0;
  for (let i = 0; i < 60; i++) times += (await look([], "tt1234567", {}))[1] === "kino" ? 1 : 0;
  check("and is not asked more than forty times in an hour", times, 39);
  anHourLater();
  times = 0;
  for (let i = 0; i < 25; i++) times += (await look([], "tt1234567", {}, undefined, "one of them"))[1] === "kino" ? 1 : 0;
  check("ten times for one person", times, 10);
  check("and somebody else still gets an answer", (await look([], "tt1234567", { kino: kino(V(9)) }))[0], { id: V(9), sure: true });
  anHourLater();
  times = 0;
  for (let i = 0; i < 80; i++) times += (await look([noted(V(1), [TRAILER])], null, {}))[1] === "youtube" ? 1 : 0;
  check("nor YouTube more than sixty times in a minute", times, 59);
  anHourLater();
}
{
  // an answer without an end is let go of
  let sent = 0;
  const usual = globalThis.fetch;
  globalThis.fetch = (async () => new Response(new ReadableStream({ pull: (c) => c.enqueue(new Uint8Array(64 * 1024).fill((sent++, 32))) }))) as typeof fetch;
  check("an answer without an end: none, for now", await finder.findTrailer({ wiki: "Endless", title: "Endless", imdb: "tt1234567", noted: [], asker: "endless" }), { id: null, sure: false });
  check("and no more of it is taken than a sensible one has", sent < 40, true);
  globalThis.fetch = usual;
}
check(
  "every question went to one of the two, by name, and may not be sent elsewhere or wait for ever",
  everyRequest.every(({ url, init }) => url.protocol === "https:" && ["api.kinocheck.com/movies", "www.youtube.com/oembed"].includes(url.host + url.pathname) && init.redirect === "error" && init.signal instanceof AbortSignal && /CyphersNews/.test((init.headers as Record<string, string>)["user-agent"])),
  true,
);

/* ---------------------------------------------------------------- for real */

if (process.argv.includes("--live")) {
  // a plain name for ourselves here, and a rest between the questions
  const network = (await import("node:https")).get;
  globalThis.fetch = ((url: string) =>
    new Promise((done, fail) =>
      setTimeout(
        () =>
          network(url, { headers: { "user-agent": "film-notes/1.0", accept: "application/json" } }, (res) => {
            let text = "";
            res.setEncoding("utf8").on("data", (d: string) => (text += d));
            res.on("end", () => done(new Response(text, { status: res.statusCode })));
          }).on("error", fail),
        1500,
      ),
    )) as typeof fetch;
  const { lookupFilm, trailerOf } = await import("../../src/lib/movies/lookup.ts?live" as "../../src/lib/movies/lookup.ts");
  const given = process.argv.slice(2).filter((x) => !x.startsWith("--"));
  for (const title of given.length ? given : ["Barbie (film)", "Oppenheimer (film)", "Dune: Part Two", "Jaws (film)", "The Conversation", "Paddington 2"]) {
    const a = await lookupFilm({ kind: "wiki", lang: "en", title });
    console.log("film" in a ? `${a.film.title} (${a.film.year}): ${a.film.type}, ${JSON.stringify(await trailerOf(a, "the check script"))}` : `${title}: ${a.error}`);
  }
}

/* -------------------------------------------------------------------- result */

for (const f of failed) console.log(`FAILED ${f}`);
console.log(`${passed} of ${passed + failed.length} checks passed`);
if (failed.length) process.exitCode = 1;
