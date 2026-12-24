/**
 * What the shop carries. lookup.ts puts every film through these tests
 * before it boxes it; the search needs the same answers without opening the
 * article, so that it never offers a film the shop then turns away. The list
 * it looks in (scripts/movies/films.ts) and what it brings back from
 * Wikipedia (more-films.ts) go by them as well. Pure, and no imports.
 */

/** A title that can be asked for: not empty, not too long, and none of the marks a title cannot hold ("|" would ask for two pages at once). */
export const askable = (title: string) => !!title.trim() && title.length <= 250 && !/[|#<>[\]{}\u0000-\u001f\u007f\ufffd]/.test(title);

/** Wikidata's words for one film of any sort: "film", "short film", "animated feature film", "television special". Not "film series", not "film director". */
export const FILM_KIND = /^(?!fictional).*(?:\b(?:film|movie|documentary|cartoon|featurette|newsreel|original video animation|mockumentary|(?:television|christmas|animated) special)|\bfilm (?:project|serial|adaptation))$/i;

/** What a page is when it is not a film, and what to do about it. */
export const OTHER: [RegExp, string][] = [
  // "human" and nothing more: a town is a "human settlement"
  [/^human$|\b(?:person|actor|actress|filmmaker|(?:film|television) (?:director|producer)|screenwriter|musician|singer|politician)\b/i, "That's a person, not a film. Paste one of their films."],
  [/\b(?:television|tv|web|streaming|anime|radio|animated|reality) (?:series|program|programme|show|sitcom|season|episode|serial|drama)\b|\bmini-?series\b|\bepisode\b|\bsoap opera\b|\bsitcom\b/i, "That's a TV series, and we only stock films."],
  [/\bfilm (?:series|trilogy|duology|tetralogy|franchise)\b|\bfranchise\b|\btrilogy\b|\bfictional universe\b|\bseries of films\b/i, "That's a whole series of films. Paste one of them."],
  [/\bvideo ?games?\b|\bboard game\b|\brole-playing game\b/i, "That's a game, not a film."],
  [/\b(?:novel|novella|book|literary work|written work|short story|comics?|comic book|manga|memoir|theatrical play|dramatic work|stage play)\b/i, "That's the book, not the film. Paste the film's own page."],
  [/\b(?:album|song|single|soundtrack|musical work|composition|band|musical (?:group|duo|ensemble))\b/i, "That's music, not a film."],
];

/**
 * Films made in parts that have one article between them, which calls them a
 * series. Everybody knows each as one film, so the shop does too.
 */
export const IN_PARTS: Record<string, { title: string; year: number; director: string }> = {
  "Loose Change": { title: "Loose Change", year: 2005, director: "Dylan Avery" },
  "Zeitgeist (film series)": { title: "Zeitgeist", year: 2007, director: "Peter Joseph" },
  "Hidden Colors": { title: "Hidden Colors", year: 2011, director: "Tariq Nasheed" },
};

/** Whether Wikipedia's short description is of a film: "1988 film by John Carpenter", "1943 Donald Duck cartoon". Only what comes before the "by" counts, so "American film director" does not. */
export function saysFilm(about: string): boolean {
  const head = about.split(/\s(?:by|directed|written|produced|starring|based|from|about|with|in|that|of|set)\s|[(,;–]/i)[0].trim();
  return /\b(?:film|movie|documentary|cartoon|featurette|mockumentary|(?:television|tv|christmas) special|animated short|short subject)$/i.test(head);
}

/** What the shop does not carry, by Wikipedia's own categories: pornography, drawn or filmed, and films made by the Nazis or their admirers to spread hatred of Jews. Films ABOUT either are welcome, and so is everything made against them. */
const UNWANTED =
  /\bpornographic\b.*\bfilms?\b|\bpink films?$|\broman porno\b|\bhentai\b|\blolicon\b|\bnazi (?:(?:anti-?semitic|short|documentary|world war (?:ii|2)|wartime) )*propaganda (?:short |documentary )?(?:films?|shorts?)\b|\bneo-nazi (?:propaganda )?films?\b|\banti-?semitic (?:propaganda )?films?\b|\bholocaust[- ]den(?:ial|ying) (?:propaganda )?films?\b/i;
export const unwanted = (category: string) => UNWANTED.test(category) && !/\babout\b|\banti-(?:nazi|fascist)\b|\bopposition\b/i.test(category);

/** "1988 films", "2020 American films". */
const FILM_CATEGORY = /^(?:\d{4}|Upcoming) (?:[\w-]+ ){0,3}films$/;
/** By its page alone: the description's word, and where that says neither this nor that ("2009 American thriller") the categories'. */
export const isFilmByPage = (about: string, categories: string[]) => saysFilm(about) || (!OTHER.some(([r]) => r.test(about)) && categories.some((c) => FILM_CATEGORY.test(c)));

/** What Wikidata says a thing is, for the shop: "yes" and "no" are certain, "ask" is for Wikipedia's own description to say. */
export function isFilmByKind(kinds: string[]): "yes" | "no" | "ask" {
  if (kinds.some((k) => /\bporn/i.test(k))) return "no";
  if (kinds.some((k) => FILM_KIND.test(k))) return "yes";
  return kinds.some((k) => OTHER.some(([r]) => r.test(k))) ? "no" : "ask";
}

/** A film's name without what Wikipedia adds to tell two apart: "Red Dawn (2012 film)" is "Red Dawn". Brackets of its own stay. */
export const shown = (wiki: string) => wiki.replace(/\s+\((?:[^()]*\s)?(?:film|movie|documentary|short|cartoon|special|serial)\)$/i, "").trim() || wiki;

/** The year in "(2012 film)", or at the head of "1988 film by John Carpenter". */
export function yearIn(wiki: string, about: string): number | null {
  const y = /\((\d{4})\b[^()]*\)$/.exec(wiki)?.[1] ?? /^\D{0,30}\b(\d{4})\b(?=.*\b(?:film|movie|documentary|cartoon|short|special|program)\b)/i.exec(about.split(/\s(?:by|about|based|directed|starring)\s|\(/i)[0])?.[1];
  return y && +y >= 1880 && +y <= 2100 ? +y : null;
}

/** "Joel Coen and Ethan Coen", "A, B and C", and past three "A, B and others". */
export function listed(given: string[], count: number): string | null {
  // "the Wachowskis" are not a third person beside Lana Wachowski
  const people = given.filter((n) => !n.startsWith("the "));
  const names = people.length ? people : given;
  const all = count - (given.length - names.length);
  if (!names.length) return null;
  if (all > 3) return `${names.slice(0, 2).join(", ")} and others`;
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** The director out of "1988 film by John Carpenter", for a film Wikidata has no director for yet. */
export function makerIn(about: string): string | null {
  const who = /\b(?:film|movie|documentary|cartoon|short) (?:(?:co-)?directed )?by ([^()]{3,80})$/i.exec(about)?.[1].trim();
  return who && /^\p{Lu}/u.test(who) ? who : null;
}
