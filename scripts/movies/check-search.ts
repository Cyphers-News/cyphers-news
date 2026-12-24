/**
 * Checks the video store's search (src/lib/movies/search.ts) with what
 * people really type: whole names, half names, slips of the finger, numbers
 * written every way there is. Also that its list (src/content/movies/films.json)
 * only has films the shop then boxes, that its answers come at once, and
 * that what it brings from Wikipedia is read right. Prints how many checks
 * passed, and ends with an error code when one did not.
 *
 *   node --no-warnings scripts/movies/check-search.ts                    no network
 *   node --no-warnings scripts/movies/check-search.ts "harry potter 3"   what one search brings up, to be read
 *
 * To be run after scripts/movies/films.ts has made a new list: films become
 * better known, and an answer here may be right to change.
 */
import { readFileSync, statSync } from "node:fs";
import { parseFilmLink, slugOf } from "../../src/lib/movies/link.ts";
import { coversOf, filmsOnWikipedia } from "../../src/lib/movies/more-films.ts";
import { openList, searchAlso, searchList, type FilmList, type OtherFilm } from "../../src/lib/movies/search.ts";
import { slipsBetween, wordsOf } from "../../src/lib/movies/words.ts";

let passed = 0;
const failed: string[] = [];
function check(what: string, got: unknown, want: unknown) {
  const [g, w] = [JSON.stringify(got), JSON.stringify(want)];
  if (g === w) passed++;
  else failed.push(`${what}\n     got  ${g}\n     want ${w}`);
}

const FILE = new URL("../../src/content/movies/films.json", import.meta.url);
const list = JSON.parse(readFileSync(FILE, "utf8")) as FilmList;
const open = openList(list);
/** What comes up, as "Jaws (1975)", best first. */
const ask = (typed: string) => searchList(open, typed).films.map((f) => `${f.title} (${f.year})`);

if (process.argv[2]) {
  const { films, good } = searchList(open, process.argv[2]);
  for (const f of films) console.log(`${f.exact ? "=" : " "} ${f.title} (${f.year}) ${f.director ?? ""}  ${f.wiki}`);
  console.log(`${films.length} films, ${good} good`);
  process.exit();
}

/* ------------------------------------------------------- what must be first */

/** What is typed, and what has to come up on top, in this order. */
const FIRST: [string, ...string[]][] = [
  ["jaws", "Jaws (1975)", "Jaws 2 (1978)"],
  ["JAWS", "Jaws (1975)"],
  ["back to the f", "Back to the Future (1985)", "Back to the Future Part II (1989)", "Back to the Future Part III (1990)"],
  ["termnator 2", "Terminator 2: Judgment Day (1991)"],
  ["kubrick", "2001: A Space Odyssey (1968)", "The Shining (1980)"],
  // slips
  ["the matrx", "The Matrix (1999)"],
  ["goodfelas", "Goodfellas (1990)"],
  ["psyco", "Psycho (1960)"],
  ["shashank redemption", "The Shawshank Redemption (1994)"],
  ["figth club", "Fight Club (1999)"],
  ["inglorious basterds", "Inglourious Basterds (2009)"],
  ["farenheit 451", "Fahrenheit 451 (1966)"],
  ["openheimer", "Oppenheimer (2023)"],
  ["the shinning", "The Shining (1980)"],
  ["scorcese", "The Departed (2006)"],
  ["my neighbour totoro", "My Neighbor Totoro (1988)"],
  // not finished
  ["they li", "They Live (1988)"],
  ["godf", "The Godfather (1972)"],
  ["the godf", "The Godfather (1972)"],
  ["clockwork o", "A Clockwork Orange (1971)"],
  ["one flew over", "One Flew Over the Cuckoo's Nest (1975)"],
  ["harry potter and the ch", "Harry Potter and the Chamber of Secrets (2002)"],
  ["star w", "Star Wars (1977)"],
  ["st", "Star Wars (1977)"],
  // marks, accents and small words
  ["se7en", "Seven (1995)"],
  ["wall e", "WALL-E (2008)"],
  ["walle", "WALL-E (2008)"],
  ["amelie", "Amélie (2001)"],
  ["et", "E.T. the Extra-Terrestrial (1982)"],
  ["m.a.s.h.", "M*A*S*H (1970)"],
  ["jfk", "JFK (1991)"],
  ["rosemarys baby", "Rosemary's Baby (1968)"],
  ["silence of lambs", "The Silence of the Lambs (1991)"],
  ["wizard of oz", "The Wizard of Oz (1939)"],
  ["fast and furious", "The Fast and the Furious (2001)"],
  ["fast & furious", "The Fast and the Furious (2001)"],
  ["o brother where art thou", "O Brother, Where Art Thou? (2000)"],
  ["mr smith goes to washington", "Mr. Smith Goes to Washington (1939)"],
  ["doctor strangelove", "Dr. Strangelove (1964)"],
  ["dr strange", "Doctor Strange (2016)"],
  // words run together, and pulled apart
  ["starwars", "Star Wars (1977)"],
  ["spiderman", "Spider-Man (2002)"],
  ["xmen", "X-Men (2000)"],
  ["ghost busters", "Ghostbusters (1984)", "Ghostbusters (2016)"],
  ["god father", "The Godfather (1972)"],
  ["old boy", "Oldboy (2003)"],
  // numbers, however they are written
  ["rocky 4", "Rocky IV (1985)"],
  ["rocky iv", "Rocky IV (1985)"],
  ["rocky four", "Rocky IV (1985)"],
  ["rocky4", "Rocky IV (1985)"],
  ["the godfather 2", "The Godfather Part II (1974)"],
  ["dune 2", "Dune: Part Two (2024)", "Dune (2021)"],
  ["kill bill 2", "Kill Bill: Volume 2 (2004)"],
  ["12 angry men", "12 Angry Men (1957)"],
  ["twelve angry men", "12 Angry Men (1957)"],
  ["101 dalmatians", "One Hundred and One Dalmatians (1961)", "101 Dalmatians (1996)"],
  ["8 1/2", "8½ (1963)"],
  ["3rd man", "The Third Man (1949)"],
  ["alien³", "Alien 3 (1992)"],
  ["1984", "Nineteen Eighty-Four (1984)"],
  ["2001", "2001: A Space Odyssey (1968)"],
  ["1917", "1917 (2019)"],
  ["fahrenheit 911", "Fahrenheit 9/11 (2004)"],
  // a year, or a director, or both
  ["dune 2021", "Dune (2021)"],
  ["dune 1984", "Dune (1984)"],
  ["dune lynch", "Dune (1984)"],
  ["the thing carpenter", "The Thing (1982)"],
  ["kubrick 1980", "The Shining (1980)"],
  ["ridley scott 1982", "Blade Runner (1982)"],
  ["hitchcock birds", "The Birds (1963)"],
  ["coen brothers", "No Country for Old Men (2007)", "Fargo (1996)"],
  ["james cameron", "Avatar (2009)", "Titanic (1997)"],
  ["bong joon ho", "Parasite (2019)"],
  // a film in a series, by its place there
  ["star wars 5", "The Empire Strikes Back (1980)"],
  ["harry potter 3", "Harry Potter and the Prisoner of Azkaban (2004)"],
  ["mission impossible 4", "Mission: Impossible – Ghost Protocol (2011)"],
  ["bond 3", "Goldfinger (1964)"],
  ["lotr", "The Lord of the Rings: The Fellowship of the Ring (2001)"],
  ["harry potter", "Harry Potter and the Philosopher's Stone (2001)"],
  ["james bond", "Dr. No (1962)"],
  ["two towers", "The Lord of the Rings: The Two Towers (2002)"],
  ["endgame", "Avengers: Endgame (2019)"],
  // short names, and names that begin longer ones
  ["m", "M (1931)"],
  ["it", "It (2017)"],
  ["up", "Up (2009)"],
  ["her", "Her (2013)"],
  ["us", "Us (2019)"],
  ["alien", "Alien (1979)"],
  ["aliens", "Aliens (1986)"],
  ["lion", "Lion (2016)", "The Lion King (1994)"],
  ["star", "Star Wars (1977)"],
  ["batman", "Batman (1989)"],
  ["the batman", "The Batman (2022)"],
  ["frozen", "Frozen (2013)", "Frozen 2 (2019)"],
  ["hunger", "Hunger (2008)"],
  // names in their own language, and the ones other countries gave them
  ["la vita e bella", "Life Is Beautiful (1997)"],
  ["cidade de deus", "City of God (2002)"],
  ["sorcerers stone", "Harry Potter and the Philosopher's Stone (2001)"],
  ["sen to chihiro", "Spirited Away (2001)"],
  // films this shop is about
  ["they live", "They Live (1988)"],
  ["eyes wide shut", "Eyes Wide Shut (1999)"],
  ["v for", "V for Vendetta (2005)"],
  ["truman show", "The Truman Show (1998)"],
  ["manchurian candidate", "The Manchurian Candidate (1962)", "The Manchurian Candidate (2004)"],
  ["top gun", "Top Gun (1986)", "Top Gun: Maverick (2022)"],
  ["red dawn", "Red Dawn (1984)", "Red Dawn (2012)"],
  ["all the presidents men", "All the President's Men (1976)"],
  ["3 days of the condor", "Three Days of the Condor (1975)"],
  ["birth of a nation", "The Birth of a Nation (1915)", "The Birth of a Nation (2016)"],
  // a word too many
  ["jaws shark", "Jaws (1975)"],
  ["the terminator movie", "The Terminator (1984)"],
];
for (const [typed, ...want] of FIRST) check(`"${typed}"`, ask(typed).slice(0, want.length), want);

/** Remakes with one name are all there. */
const ALL: [string, number[]][] = [
  ["a star is born", [1937, 1954, 1976, 2018]],
  ["king kong", [1933, 1976, 2005]],
  ["godzilla", [1954, 1998, 2014]],
  ["the thing", [1982, 2011]],
  ["nosferatu", [1922, 2024]],
  // the one of 1943 was made by the Nazis, and is not stocked
  ["titanic", [1953, 1997]],
];
for (const [typed, years] of ALL) {
  const same = searchList(open, typed).films.filter((f) => f.exact).map((f) => f.year);
  check(`"${typed}", every one of them`, years.filter((y) => !same.includes(y)), []);
}

/** Not found by half a word: "mat" is not the film M with an "at" after it. */
for (const typed of ["mat", "the mat", "a mat", "them at"]) check(`"${typed}" is not M`, searchList(open, typed, 20).films.filter((f) => f.title === "M").length, 0);

/** Nothing like it in the list: better nothing than something else, so that Wikipedia is asked. */
for (const typed of ["qwertyuiop", "zxcv 123", "", "   ", "!!!", "🎬", "%", "ー"]) check(`"${typed}" finds nothing`, ask(typed), []);
check("a whole paragraph is no harm", searchList(open, "the quick brown fox jumps over the lazy dog ".repeat(40)).films.length <= 8, true);

/* ------------------------------------------------------------------ words */

check("words of a name", wordsOf("The Lord of the Rings: Pt. II"), ["the", "lord", "of", "the", "rings", "pt", "ii"]);
check("words with accents and marks", wordsOf("Amélie & Ångström's Œuvre – E.T., 20,000 Alien³"), ["amelie", "and", "angstroms", "oeuvre", "et", "20000", "alien", "3"]);
check("slips", [slipsBetween("matrx", "matrix", 2), slipsBetween("figth", "fight", 2), slipsBetween("jaws", "jaws", 1), slipsBetween("jaws", "paris", 1)], [1, 1, 0, 2]);

/* --------------------------------------------------------------- the list */

const articleOf = ([title, , , article]: FilmList["films"][number]) => (!article ? title : article.startsWith(" ") ? title + article : article);
const articles = list.films.map(articleOf);
check("the list is long, and small enough to load", [list.films.length >= 20_000, statSync(FILE).size < 1_600_000], [true, true]);
check("no film twice", articles.length - new Set(articles).size, 0);
// one of them, 100 Years, is made and will be shown in 2115
check("every line is whole", list.films.filter(([title, year, director]) => !title || !(year! >= 1870 && year! <= 2150) || director >= list.directors.length).map((f) => f[0]), []);
check(
  "every film can be asked for by a link to its article",
  articles.filter((a) => {
    const read = parseFilmLink(`https://en.wikipedia.org/wiki/${encodeURIComponent(slugOf(a)).replace(/\./g, "%2E").replace(/\*/g, "%2A")}`);
    return read?.kind !== "wiki" || read.title !== a;
  }),
  [],
);
/** Films the shop turns away: what makes them so is in lookup.ts. */
const REFUSED = ["Triumph of the Will", "Jud Süß (1940 film)", "The Eternal Jew (film)", "Deep Throat (film)", "Debbie Does Dallas"];
check("nothing the shop turns away", REFUSED.filter((a) => articles.includes(a)), []);

/** The shop's own shelves, looked up by hand and by lookup.ts, against the list. A film may be a year older at home than abroad. */
type Stock = { films: { wiki: string; title: string; year: number | null }[] };
const stock = (JSON.parse(readFileSync(new URL("../../src/content/movies/stock.json", import.meta.url), "utf8")) as Stock).films;
const byArticle = new Map(list.films.map((f) => [slugOf(articleOf(f)), f]));
check("the years on the shelves are the years in the list", stock.flatMap((s) => (byArticle.has(slugOf(s.wiki)) && Math.abs(byArticle.get(slugOf(s.wiki))![1]! - s.year!) > 1 ? [`${s.title}: ${s.year} and ${byArticle.get(slugOf(s.wiki))![1]}`] : [])), []);
// the box would show it twice: on the shelves, and under "Not on the shelves yet"
check("none of them is in the list under another article", stock.filter((s) => !byArticle.has(slugOf(s.wiki)) && list.films.some((f) => f[0] === s.title && Math.abs(f[1]! - s.year!) < 2)).map((s) => s.title), []);
const there = stock.filter((s) => byArticle.has(slugOf(s.wiki)));
check("each of them is found by its name and year", there.filter((s) => searchList(open, `${s.title} ${s.year}`).films[0]?.wiki !== slugOf(s.wiki)).map((s) => s.title), []);

/* ------------------------------------------------------- films in parts */

check("a film in parts is one film here", ["loose change", "zeitgeist", "hidden colours"].map((typed) => { const [f] = searchList(open, typed).films; return `${f?.wiki} ${f?.year} ${f?.director}`; }), [
  "Loose_Change 2005 Dylan Avery",
  "Zeitgeist_(film_series) 2007 Peter Joseph",
  "Hidden_Colors 2011 Tariq Nasheed",
]);

/* ------------------------------------------------- what Wikipedia answers */

/** Stands in for Wikipedia: gives these answers, one a question, and keeps what it was asked. */
const asked: URLSearchParams[] = [];
const answers: (() => Response | Promise<Response>)[] = [];
globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
  asked.push(new URL(String(url)).searchParams);
  const next = answers.shift();
  if (next) return next();
  // nobody there: until the asker gives up
  return new Promise((_, stop) => init?.signal?.addEventListener("abort", () => stop(new Error("too late"))));
}) as typeof fetch;
const says = (body: object, status = 200, headers = {}) => answers.push(() => new Response(JSON.stringify(body), { status, headers }));
const page = (index: number, title: string, description: string, categories: string[] = [], more: object = {}) => ({ pageid: index * 100, index, title, ...(description ? { description } : {}), categories: categories.map((c) => ({ title: `Category:${c}` })), ...more });
const named = (films: OtherFilm[] | null) => films?.map((f) => `${f.wiki} | ${f.title} (${f.year}) ${f.director}`) ?? null;

says({
  continue: { clcontinue: "700|1990s_films" },
  query: {
    pages: [
      page(3, "Zeitgeist: The Movie", "", ["2007 documentary films", "American independent films"]),
      page(1, "Room 237", "2012 documentary film", ["2012 films"]),
      page(2, "Red Dawn (2012 film)", "2012 film by Dan Bradley"),
      page(4, "Rodney Ascher", "American film director", ["Living people"]),
      page(5, "Something Rude", "1974 film", ["1970s pornographic films"]),
      page(6, "Something Vile", "1940 film by Somebody", ["Nazi antisemitic propaganda films"]),
      page(7, "Cut Off Half Way", "1999 film by Somebody Else"),
    ],
  },
});
check("films out of Wikipedia's answer: only films, only what the shop stocks, and none whose categories were cut off", named(await filmsOnWikipedia("ROOM 237!")), [
  "Room_237 | Room 237 (2012) null",
  "Red_Dawn_(2012_film) | Red Dawn (2012) Dan Bradley",
  "Zeitgeist:_The_Movie | Zeitgeist: The Movie (2007) null",
]);
check("what it was asked", asked.at(-1)?.get("gsrsearch"), 'room 237 hastemplate:"Infobox film"');
check("asked again, it is remembered", [(await filmsOnWikipedia("room  237"))?.length, asked.length], [3, 1]);
says({ query: { pages: [] } });
says({ query: { pages: [] } });
await filmsOnWikipedia('intitle:/x/ -jaws "insource:hyperno');
check("nothing typed is a command to Wikipedia's search", asked.slice(-2).map((a) => a.get("gsrsearch")), ['intitle x jaws insource hyperno* hastemplate:"Infobox film"', 'intitle:"intitle x jaws insource" intitle:hyperno*']);
check("nothing to ask", [await filmsOnWikipedia("!!!"), asked.length], [[], 3]);

// an article without a film box, called neither film nor anything else by its description
says({ query: { pages: [page(1, "Lucky to Be a Woman", "1956 film")] } });
says({ query: { pages: [page(1, "What Is a Wombat?", "Video and films about a marsupial", ["2020 American films"]), page(2, "What Is a Wombat? (book)", "2019 book", ["2020 films"]), page(3, "Loose Change", "2005–2009 series of films by Dylan Avery", ["2005 films"])] } });
check("found by its name alone, when nothing with a film box has that name", named(await filmsOnWikipedia("what is a womb")), [
  "What_Is_a_Wombat? | What Is a Wombat? (2020) null",
  "Loose_Change | Loose Change (2005) Dylan Avery",
  "Lucky_to_Be_a_Woman | Lucky to Be a Woman (1956) null",
]);
check("and what was asked for it", asked.at(-1)?.get("gsrsearch"), 'intitle:"what is a" intitle:womb*');

const other = (wiki: string, title: string, year: number, director: string | null, about = ""): OtherFilm => ({ wiki, title, year, director, about });
const among = (typed: string, others: OtherFilm[]) => {
  const { films, good } = searchAlso(open, typed, others);
  return [films[0]?.wiki, films[0]?.exact ?? false, good, films.length <= 8, films.length === new Set(films.map((f) => f.wiki)).size];
};
// a film nobody made, so that no list will ever have it: only 9 and Nine are anything like it
check("the list has guesses at it", [searchList(open, "jawz nine").films.length > 0, searchList(open, "jawz nine").good], [true, 0]);
check("the very film, from Wikipedia, comes first", among("jawz nine", [other("Somebody_Else", "Somebody Else", 2020, null), other("Jawz_Nine", "Jawz Nine", 2039, null)]), ["Jawz_Nine", true, 1, true, true]);
check("a little word that was typed tells two films apart", among("an open secret", [other("Open_Secret", "Open Secret", 1948, "John Reinhardt"), other("An_Open_Secret", "An Open Secret", 2014, "Amy J. Berg")]).slice(0, 2), ["An_Open_Secret", true]);
says({ query: { pages: [page(1, "Watch the Wombat", "2030 film")] } });
await filmsOnWikipedia("watch wombat", (word) => word === "wombat");
check("a word typed to its end is asked for as it is", asked.at(-1)?.get("gsrsearch"), 'watch wombat hastemplate:"Infobox film"');
check("and what was only like it goes", searchAlso(open, "jawz nine", [other("Jawz_Nine", "Jawz Nine", 2039, null)]).films.map((f) => f.wiki), ["Jawz_Nine"]);
check("one that is in the list already is not there twice", among("jaws", [other("Jaws_(film)", "Jaws", 1975, "Steven Spielberg")]), ["Jaws_(film)", true, 4, true, true]);
check(
  "somebody's name brings the films that begin with it",
  searchAlso(open, "leonardo dicaprio", [other("Titanic_Town", "Titanic Town", 1998, null, "A film set in Belfast."), other("The_Beach_(film)", "The Beach", 2000, "Danny Boyle", "The Beach is a film starring Leonardo DiCaprio.")]).films[0]?.wiki,
  "The_Beach_(film)",
);

const picture = (name: string, host = "upload.wikimedia.org") => ({ pageimage: name.replace(/^.*px-/, ""), thumbnail: { source: `https://${host}/wikipedia/en/thumb/a/ab/x/${name}?utm=1` } });
says({
  query: {
    normalized: [{ from: "they Live", to: "They Live" }],
    redirects: [{ from: "Se7en", to: "Seven (1995 film)" }],
    pages: [
      { title: "They Live", ...picture("120px-They_Live.jpg") },
      { title: "Seven (1995 film)", ...picture("120px-Seven.jpg", "thumb.wikimedia.org") },
      { title: "A Logo", ...picture("120px-Logo.svg.png"), pageimage: "Logo.svg" },
      { title: "Elsewhere", ...picture("120px-Trap.jpg", "upload.wikimedia.org.example.com") },
      { title: "No Picture" },
    ],
  },
});
const thumb = (name: string) => `https://upload.wikimedia.org/wikipedia/en/thumb/a/ab/x/120px-${name}`;
check("covers, under the names they were asked by, and only posters on Wikipedia's own host", await coversOf(["they_Live", "Se7en", "A_Logo", "Elsewhere", "No_Picture"]), { covers: { they_Live: thumb("They_Live.jpg"), Se7en: thumb("Seven.jpg") }, whole: true });
check("covers asked for again are remembered, the missing ones too", [await coversOf(["Se7en", "No_Picture"]), asked.length], [{ covers: { Se7en: thumb("Seven.jpg") }, whole: true }, 7]);

says({ error: { code: "cirrussearch-too-busy-error", info: "Search is currently too busy." } });
check("too busy is no answer", await filmsOnWikipedia("zeitgeist"), null);
says({ query: { pages: [page(1, "Zeitgeist: The Movie", "2007 film")] } });
check("and it is asked again the next time", (await filmsOnWikipedia("zeitgeist"))?.length, 1);
const from = performance.now();
// node would leave while nothing but a deadline is being waited for
const awake = setInterval(() => {}, 1000);
check("Wikipedia out of reach: given up", await filmsOnWikipedia("nobody there"), null);
clearInterval(awake);
const waited = performance.now() - from;
check("within two and a half seconds", waited > 2000 && waited < 2800, true);
says({}, 429, { "retry-after": "30" });
check("told to slow down", await coversOf(["Jaws_(film)"]), { covers: {}, whole: false });
const before = asked.length;
check("nobody is asked for as long as it said", [await filmsOnWikipedia("something else"), asked.length - before], [null, 0]);

/* -------------------------------------------------------------- how quick */

/** Every search above, letter by letter as it is typed, the quickest of three goes at each: this computer may be busy with something else. */
const typing = [...new Set([...FIRST.map(([typed]) => typed), ...ALL.map(([typed]) => typed), ...list.films.filter((_, i) => i % 211 === 0).map((f) => f[0])].flatMap((t) => Array.from({ length: t.length }, (_, i) => t.slice(0, i + 1))))];
let slowest: [ms: number, typed: string] = [0, ""];
let all = 0;
for (const typed of typing) {
  let best = Infinity;
  for (let n = 0; n < 3; n++) {
    const from = performance.now();
    searchList(open, typed);
    best = Math.min(best, performance.now() - from);
  }
  all += best;
  if (best > slowest[0]) slowest = [best, typed];
}
console.log(`${typing.length} searches: ${(all / typing.length).toFixed(1)} ms each, the slowest ${slowest[0].toFixed(1)} ms ("${slowest[1]}")`);
check("no search takes longer than 25 ms", slowest[0] < 25, true);

/* -------------------------------------------------------------------- result */

for (const f of failed) console.log(`FAILED ${f}`);
console.log(`${passed} of ${passed + failed.length} checks passed; ${list.films.length} films`);
if (failed.length) process.exitCode = 1;
