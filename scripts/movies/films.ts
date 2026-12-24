/**
 * Makes src/content/movies/films.json, the list the video store's search
 * looks in: the 20,000 or so films people are likely to look for, best known
 * first. How well known a film is, is how many Wikipedias have an article on
 * it. After those come some thousands of documentaries, which this shop is
 * asked for more than most: "Room 237" and "HyperNormalisation" were made in
 * English, and hardly any other Wikipedia has them.
 *
 *   node --no-warnings scripts/movies/films.ts           about eight minutes, nearly all of it waiting politely
 *   node --no-warnings scripts/movies/films.ts --again   without the answers kept from a run earlier today
 *
 * Run it a few times a year, for the new films, and scripts/movies/check-search.ts
 * after it, which knows what people type.
 *
 * The facts are Wikidata's (CC0), asked of QLever, the University of
 * Freiburg's copy of it, which answers in seconds what Wikidata's own
 * service takes too long over. The English Wikipedia is asked for two
 * things only: which films are in the categories the shop does not stock,
 * and what it says a film is, and from what year, where Wikidata is in two
 * minds. The tests are the shop's own (src/lib/movies/stocked.ts), so that
 * the search never offers a film the shop then turns away.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseFilmLink, slugOf } from "../../src/lib/movies/link.ts";
import type { FilmList, FilmRow } from "../../src/lib/movies/search.ts";
import { askable, isFilmByKind, listed, makerIn, OTHER, saysFilm, shown, unwanted, yearIn } from "../../src/lib/movies/stocked.ts";
import { wordsOf } from "../../src/lib/movies/words.ts";

const FILE = new URL("../../src/content/movies/films.json", import.meta.url);
const WIKIDATA = "https://qlever.dev/api/wikidata";
const WIKIPEDIA = "https://en.wikipedia.org/w/api.php";
const AGENT = { "user-agent": "film-notes/1.0" };

/** How many films the list holds, and how many are looked at to fill it: some turn out to be no film, or not one we stock. */
const HOLDS = 22_000;
const LOOKED_AT = 26_000;
/** The same for the documentaries besides. */
const DOCUMENTARIES = 5000;
const DOCUMENTARIES_LOOKED_AT = 6000;
/** Films asked about in one question. */
const AT_ONCE = 4000;
/** Between two questions to Wikipedia, which allows one computer about eight a minute. */
const PAUSE = 8000;

/* ------------------------------------------------------------- asking them */

const KEPT = join(tmpdir(), "film-notes");
const A_DAY = 24 * 60 * 60 * 1000;
mkdirSync(KEPT, { recursive: true });
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** An answer kept from earlier today, or a new one: a second run after a mistake asks nobody twice. */
async function kept<T>(question: string, ask: () => Promise<T>): Promise<T> {
  const file = join(KEPT, `${createHash("sha1").update(question).digest("hex")}.json`);
  if (!process.argv.includes("--again") && existsSync(file) && Date.now() - statSync(file).mtimeMs < A_DAY) return JSON.parse(readFileSync(file, "utf8")) as T;
  const answer = await ask();
  writeFileSync(file, JSON.stringify(answer));
  return answer;
}

/** Asked to slow down, waits as long as it was told and asks again. */
async function patiently(ask: () => Promise<Response>, wait: (r: Response) => Promise<number>): Promise<Response> {
  for (let n = 0; ; n++) {
    const r = await ask();
    if (r.ok) return r;
    if ((r.status !== 429 && r.status !== 503) || n === 8) throw new Error(`${new URL(r.url).host} answered ${r.status}`);
    const seconds = Math.min(90, await wait(r));
    console.log(`  asked to wait: ${seconds} s`);
    await sleep(seconds * 1000);
  }
}

type Row = Record<string, { value: string; "xml:lang"?: string } | undefined>;

const PREFIXES = Object.entries({
  wd: "http://www.wikidata.org/entity/",
  wdt: "http://www.wikidata.org/prop/direct/",
  p: "http://www.wikidata.org/prop/",
  ps: "http://www.wikidata.org/prop/statement/",
  psv: "http://www.wikidata.org/prop/statement/value/",
  pq: "http://www.wikidata.org/prop/qualifier/",
  wikibase: "http://wikiba.se/ontology#",
  schema: "http://schema.org/",
  rdfs: "http://www.w3.org/2000/01/rdf-schema#",
  skos: "http://www.w3.org/2004/02/skos/core#",
})
  .map(([name, at]) => `PREFIX ${name}: <${at}>\n`)
  .join("");

/** One question to Wikidata. QLever gives everybody half a minute of its time in every minute, and says how long to wait when that is used up. */
const wikidata = (question: string) =>
  kept(question, async () => {
    const r = await patiently(
      () => fetch(WIKIDATA, { method: "POST", headers: { ...AGENT, accept: "application/sparql-results+json" }, body: new URLSearchParams({ query: PREFIXES + question }) }),
      async (refused) => Number(/retry in (\d+)\s*s/i.exec(await refused.text())?.[1] ?? 14) + 1,
    );
    const { results } = (await r.json()) as { results: { bindings: Row[] } };
    await sleep(500);
    return results.bindings;
  });

/** One thing asked about many: `is` says how `?x` hangs on `?it`. */
async function about(ids: string[], is: string, vars = "?it ?x"): Promise<Row[]> {
  const rows: Row[] = [];
  for (let i = 0; i < ids.length; i += AT_ONCE) {
    const some = ids.slice(i, i + AT_ONCE).map((id) => `wd:${id}`);
    for (const row of await wikidata(`SELECT ${vars} WHERE { VALUES ?it { ${some.join(" ")} } ${is} }`)) rows.push(row);
  }
  return rows;
}

const idOf = (cell: Row[string]) => /(Q\d+)$/.exec(cell?.value ?? "")?.[1] ?? "";

/** Names in English. Most of the famous are now under "every language" instead, because they are the same in all of them. */
const IN_ENGLISH = 'FILTER(LANG(?x) = "en" || LANG(?x) = "mul")';
async function names(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const rows = await about(ids, `?it rdfs:label ?x . ${IN_ENGLISH}`);
  for (const lang of ["mul", "en"]) for (const r of rows) if (r.x?.["xml:lang"] === lang) out.set(idOf(r.it), r.x.value);
  return out;
}

/** Every value under the film it is about. */
function byFilm<T>(rows: Row[], value: (r: Row) => T): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const id = idOf(r.it);
    const had = out.get(id);
    if (had) had.push(value(r));
    else out.set(id, [value(r)]);
  }
  return out;
}

type Page = { title: string; pageid?: number; description?: string };
type Answer = { continue?: Record<string, string>; query?: { pages?: Page[]; search?: Page[]; normalized?: { from: string; to: string }[] } };

const wikipedia = (params: Record<string, string>) =>
  kept(JSON.stringify(params), async () => {
    const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params });
    const r = await patiently(
      () => fetch(`${WIKIPEDIA}?${q}`, { headers: AGENT }),
      async (refused) => Number(refused.headers.get("retry-after")) || 30,
    );
    await sleep(PAUSE);
    return (await r.json()) as Answer;
  });

/* --------------------------------------------------------- the best known */

console.log("the best-known films with an article on the English Wikipedia");
const onWikipedia = (which: string, most: number) =>
  wikidata(`SELECT ?it ?article (COUNT(DISTINCT ?site) AS ?n) WHERE {
  { SELECT DISTINCT ?it ?page WHERE { ${which} ?page schema:about ?it ; schema:isPartOf <https://en.wikipedia.org/> . } }
  ?page schema:name ?article . ?other schema:about ?it ; schema:isPartOf ?site . ?site wikibase:wikiGroup "wikipedia" .
} GROUP BY ?it ?article ORDER BY DESC(?n) LIMIT ${most}`);
const best = await onWikipedia("?it wdt:P31/wdt:P279* wd:Q11424 .", LOOKED_AT);
console.log("and the documentaries");
const documentaries = await onWikipedia("?it wdt:P31/wdt:P279* wd:Q11424 . ?it wdt:P31|wdt:P136 wd:Q93204 .", 30_000);

const articles = new Map([...best, ...documentaries].map((r) => [idOf(r.it), r.article!.value]));
const wikis = new Map([...best, ...documentaries].map((r) => [idOf(r.it), Number(r.n!.value)]));
const isDocumentary = new Set(documentaries.map((r) => idOf(r.it)));

/**
 * How well known: the Wikipedias that have an article on it, but no more
 * than the film catalogues that list it. Some films have a hundred articles
 * because somebody was keen, and are in hardly any catalogue.
 */
const catalogues = byFilm(await about([...articles.keys()], "?it wikibase:identifiers ?x ."), (r) => Number(r.x?.value));
const listedIn = (id: string) => catalogues.get(id)?.[0] ?? 0;
const known = (id: string) => Math.min(wikis.get(id)!, listedIn(id));
const byFame = (a: string, b: string) => known(b) - known(a) || listedIn(b) - listedIn(a) || Number(a.slice(1)) - Number(b.slice(1));

const wellKnown = new Set(best.map((r) => idOf(r.it)));
const besides = [...isDocumentary].filter((id) => !wellKnown.has(id)).sort(byFame);
const ids = [...wellKnown, ...besides.slice(0, DOCUMENTARIES_LOOKED_AT)];

console.log(`${wellKnown.size} films and ${besides.length} documentaries besides; what Wikidata has on ${ids.length} of them`);
const labels = await names(ids);
const aliases = byFilm(await about(ids, `?it skos:altLabel ?x . ${IN_ENGLISH}`), (r) => r.x!.value);
const originals = byFilm(await about(ids, "?it wdt:P1476 ?x ."), (r) => r.x!.value);
const descriptions = new Map((await about(ids, '?it schema:description ?x . FILTER(LANG(?x) = "en")')).map((r) => [idOf(r.it), r.x!.value]));
const firstYears = byFilm(
  // precision 9 is a year; anything vaguer is a decade or a century
  await about(ids, "?it p:P577 ?date . ?date a wikibase:BestRank ; psv:P577 ?v . ?v wikibase:timeValue ?t ; wikibase:timePrecision ?exact . FILTER(?exact >= 9) BIND(YEAR(?t) AS ?x)", "DISTINCT ?it ?x"),
  (r) => Number(r.x?.value),
);
const kinds = byFilm(await about(ids, "?it wdt:P31 ?x ."), (r) => idOf(r.x));
const directors = byFilm(await about(ids, "?it wdt:P57 ?x ."), (r) => idOf(r.x));
const inSeries = byFilm(await about(ids, "?it p:P179 ?in . ?in ps:P179 ?x . OPTIONAL { ?in pq:P1545 ?n }", "?it ?x ?n"), (r) => ({ id: idOf(r.x), number: Number(r.n?.value) || 0 }));
/** Articles that are only a redirect to another one, a section of a series' page mostly. */
const redirects = new Set((await about(ids, "?page schema:about ?it ; schema:isPartOf <https://en.wikipedia.org/> ; wikibase:badge ?x . VALUES ?x { wd:Q70893996 wd:Q70894304 }")).map((r) => idOf(r.it)));

const every = (lists: Map<string, string[]>) => [...new Set([...lists.values()].flat())].filter(Boolean);
const kindNames = await names(every(kinds));
const people = await names(every(directors));
const seriesNames = await names([...new Set([...inSeries.values()].flat().map((s) => s.id))].filter(Boolean));

/* ------------------------------------------------- what the shop refuses */

console.log("the categories the shop does not stock");
const search = async (params: Record<string, string>) => {
  const hits: Page[] = [];
  for (let more: Record<string, string> = {}; ; ) {
    const a = await wikipedia({ list: "search", srlimit: "500", srprop: "", srinfo: "", ...params, ...more });
    hits.push(...(a.query?.search ?? []));
    if (!a.continue) return hits;
    more = a.continue;
  }
};
const refused = new Set<string>();
const categories = (await search({ srnamespace: "14", srsearch: "intitle:/([Pp]ornograph|[Nn]azi|[Ss]emiti|[Hh]olocaust).*([Ff]ilm|[Ss]hort)|[Pp]ink film|[Rr]oman [Pp]orno|[Hh]entai|[Ll]olicon/" })).filter((c) => unwanted(c.title.replace(/^Category:/, "")));
for (let i = 0; i < categories.length; i += 90) {
  const some = categories.slice(i, i + 90).map((c) => `id:${c.pageid}`);
  for (const page of await search({ srnamespace: "0", srsearch: `incategory:${some.join("|")}` })) refused.add(page.title);
}
console.log(`  ${categories.length} categories, ${refused.size} pages in them`);

const kindsOf = (id: string) => (kinds.get(id) ?? []).flatMap((k) => kindNames.get(k) ?? []);
const yearFrom = (id: string) => (firstYears.has(id) ? Math.min(...firstYears.get(id)!) : null);

const candidates = ids.filter((id) => {
  const article = articles.get(id)!;
  return !redirects.has(id) && askable(article) && !refused.has(article) && isFilmByKind(kindsOf(id)) !== "no";
});

/* -------------------------------------------- where Wikidata is in doubt */

/** Wikidata's description gives a year too ("1988 film by John Carpenter"). Where that and its dates differ, or it cannot say the thing is a film, Wikipedia's own description decides, as it does when the shop boxes the film. */
const doubtful = candidates.filter((id) => {
  if (isFilmByKind(kindsOf(id)) === "ask") return true;
  const article = articles.get(id)!;
  if (yearIn(article, "")) return false;
  const said = yearIn(article, descriptions.get(id) ?? "");
  return !said || said !== yearFrom(id);
});
console.log(`${doubtful.length} films to ask Wikipedia about`);
for (let i = 0; i < doubtful.length; i += 50) {
  const some = new Map(doubtful.slice(i, i + 50).map((id) => [articles.get(id)!, id]));
  const { query } = await wikipedia({ prop: "description", titles: [...some.keys()].join("|") });
  for (const page of query?.pages ?? []) if (page.description && some.has(page.title)) descriptions.set(some.get(page.title)!, page.description);
}

/* ------------------------------------------------------ one line for each */

candidates.sort(byFame);

/** The directors as a person would say them, in the order the description has them when it names them all: "Lana and Lilly Wachowski". */
function directedBy(id: string): string | null {
  const said = descriptions.get(id) ?? "";
  const who = directors.get(id) ?? [];
  const at = (name: string) => said.indexOf(name.split(" ")[0]);
  const found = who.flatMap((d) => people.get(d) ?? []);
  if (found.every((name) => at(name) >= 0)) found.sort((a, b) => at(a) - at(b));
  return listed(found, who.length) ?? makerIn(said);
}

/** Series by the name people say: "list of Pixar films" is Pixar. */
const SERIES: Record<string, string> = {
  "Walt Disney Animation Studios feature film": "Walt Disney",
  "Marvel Cinematic Universe": "Marvel Cinematic Universe / MCU",
  "DC Extended Universe": "DC Extended Universe / DCEU",
  "DreamWorks Animation feature films": "DreamWorks",
  "Studio Ghibli Feature Films": "Studio Ghibli",
  "Eon James Bond series": "James Bond / Bond / 007",
  "The Lord of the Rings": "The Lord of the Rings / LOTR",
  "Bourne franchise": "Jason Bourne",
  "Peter Jackson's Middle-earth film series": "Middle-earth",
};
/** Lists that are not a series anybody would name, and slices of one that is here whole. */
const NO_SERIES = /100 greatest|\bPhase (?:One|Two|Three|Four|Five|Six)\b|(?:Infinity|Multiverse) Saga|Awards|Playhouse|medieval film|Elgin Hour|Family Classics/i;
function seriesOf(id: string): [name: string, number: number][] {
  const out = new Map<string, number>();
  for (const s of inSeries.get(id) ?? []) {
    const full = seriesNames.get(s.id);
    if (!full || NO_SERIES.test(full)) continue;
    const name = SERIES[full] ?? full.replace(/^list of (?:the )?/i, "").replace(/ (?:in film|films?(?: series)?|feature films|(?:animated )?film series|series|franchise|productions|shorts)$/i, "");
    // the James Bond films are numbered twice, with and without the ones by other studios: Eon's own numbers are the ones people know
    if (!out.get(name) || full in SERIES) out.set(name, s.number || out.get(name) || 0);
  }
  return [...out];
}

/** Written in letters an English keyboard has, give or take an accent. */
const inOurLetters = (s: string) => /[a-z0-9]/i.test(s) && !/[^\u0000-\u024f\u1e00-\u1eff\u2000-\u206f\u2070-\u209f\u2150-\u218f\u0300-\u036f]/.test(s);

/**
 * The other names worth keeping: ones with a word the title does not have,
 * since the rest are found by the title. The better known the film, the more
 * of them.
 */
function otherNames(id: string, title: string, place: number): string[] {
  const label = labels.get(id);
  const original = originals.get(id) ?? [];
  const all = [
    ...(label ? [label] : []),
    ...(aliases.get(id) ?? []).filter((n) => /[A-Z0-9]/.test(n)),
    // a film has one original title; where there are several they are translations somebody added
    ...(original.length < 3 ? original : []),
  ];
  const have = [new Set(wordsOf(title))];
  const out: string[] = [];
  for (const raw of all) {
    const name = shown(raw.replace(/\s+/g, " ").trim());
    const words = wordsOf(name);
    if (!words.length || name.length > 90 || !inOurLetters(name) || have.some((had) => words.every((w) => had.has(w)))) continue;
    // somebody's advertisement: a web address among the names
    if (parseFilmLink(name)?.kind !== "title") continue;
    have.push(new Set(words));
    out.push(name);
  }
  return out.slice(0, place < 3000 ? 8 : place < 10_000 ? 4 : 3);
}

/** Names people type that Wikidata does not have, by article. */
const SHORTHAND: Record<string, string[]> = {
  "Nineteen Eighty-Four (1984 film)": ["1984"],
};

const list: FilmList = { directors: [], series: [], films: [] };
const placeIn = (names: string[], places: Map<string, number>, name: string) => {
  if (!places.has(name)) places.set(name, names.push(name) - 1);
  return places.get(name)!;
};
/** A person, a book, an album: Wikidata sometimes has one of these as one thing with the film of that name, and then the article is about the other. */
const NOT_A_FILM = OTHER.flatMap(([r]) => (["human", "novel", "album"].some((other) => r.test(other)) ? [r] : []));
const directorPlaces = new Map<string, number>();
const seriesPlaces = new Map<string, number>();
const others: string[] = [];
const noYear: string[] = [];
let foreign = 0;
for (const id of candidates) {
  if (list.films.length >= HOLDS + DOCUMENTARIES) break;
  if (list.films.length >= HOLDS && !isDocumentary.has(id)) continue;
  const article = articles.get(id)!;
  const said = descriptions.get(id) ?? "";
  if (isFilmByKind(kindsOf(id)) === "ask" && !saysFilm(said)) continue;
  if (!saysFilm(said) && kindsOf(id).some((k) => NOT_A_FILM.some((r) => r.test(k)))) {
    others.push(article);
    continue;
  }
  // never shown to anybody, so far
  const year = yearIn(article, said) ?? yearFrom(id);
  if (!year) {
    noYear.push(article);
    continue;
  }
  // the page sends the shop a link made from this title: it has to come out the same at the other end
  const read = parseFilmLink(`https://en.wikipedia.org/wiki/${encodeURIComponent(slugOf(article)).replace(/\./g, "%2E").replace(/\*/g, "%2A")}`);
  if (read?.kind !== "wiki" || read.title !== article) {
    console.log("  cannot be linked to:", article);
    foreign++;
    continue;
  }
  const title = shown(article);
  const director = directedBy(id);
  const row: FilmRow = [
    title,
    year,
    director ? placeIn(list.directors, directorPlaces, director) : -1,
    article === title ? "" : article.startsWith(`${title} `) ? article.slice(title.length) : article,
    seriesOf(id).flatMap(([name, number]) => [placeIn(list.series, seriesPlaces, name), number]),
    [...(SHORTHAND[article] ?? []), ...otherNames(id, title, list.films.length)],
  ];
  // nothing to say at the end of the line: left out
  while (row.length > 3 && !(row.at(-1) as string | unknown[]).length) row.pop();
  list.films.push(row);
}

const lines = [
  `{"from":"Wikidata, CC0, ${new Date().toISOString().slice(0, 10)}",`,
  `"directors":${JSON.stringify(list.directors)},`,
  `"series":${JSON.stringify(list.series)},`,
  `"films":[`,
  list.films.map((f) => JSON.stringify(f)).join(",\n"),
  "]}\n",
];
writeFileSync(FILE, lines.join("\n"));
const missing = Object.keys(SHORTHAND).filter((a) => !list.films.some((f) => a === f[0] + (f[3] ?? "")));
if (missing.length) console.log("not in the list, for all their other names:", missing.join(", "));
console.log(`left out: ${others.length} that are something else (${others.join(", ")}), ${noYear.length} never shown (${noYear.join(", ")})`);
console.log(`${list.films.length} films by ${list.directors.length} directors, ${foreign} left out for their titles; ${Math.round(statSync(FILE).size / 1024)} KB`);
