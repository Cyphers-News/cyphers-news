import { slugOf } from "./link.ts";
import { find, makeIndex, type Index, type Named } from "./match.ts";
import { IN_PARTS } from "./stocked.ts";
import { isSpare, wordsOf } from "./words.ts";

/**
 * The video store's search: what somebody typed in, the films they most
 * likely mean out. Looks in the list scripts/movies/films.ts makes
 * (src/content/movies/films.json), which is handed to it, so that this file
 * stays pure and the check script can run it with node as it is.
 *
 * Used on the server only: the list is far too big to send to a page. How a
 * name is matched is in match.ts, which the page uses for its own tapes.
 */

/** One film as the list keeps it, best known first; what comes after the director is left out when there is nothing to say. */
export type FilmRow = [
  title: string,
  year: number | null,
  /** Its place in `directors`, or -1. */
  director: number,
  /** The Wikipedia article's title where it is not the film's: whole, or with a space in front the part that follows the title (" (1982 film)"). */
  article?: string,
  /** The series it is in, as places in `series`, each followed by the film's number in it (0 for none). */
  series?: number[],
  /** Other names people know it by. */
  names?: string[],
];
export type FilmList = { directors: string[]; series: string[]; films: FilmRow[] };

/** A film as the search gives it: `wiki` is its English Wikipedia article, underscores for spaces. */
export type FoundFilm = {
  wiki: string;
  title: string;
  year: number | null;
  director: string | null;
  /** What was typed is this film's name, whole. */
  exact?: true;
};

export type OpenList = { index: Index; list: FilmList };

/** How well known the film at this place in the list is, on a scale where ten times further down is one less. The first thirty are about the same. */
const fame = (at: number) => Math.log10(25_000 / (at + 30));

const articleOf = ([title, , , article]: FilmRow) => (!article ? title : article.startsWith(" ") ? title + article : article);

/** Wikidata counts the films in parts as series, so they are not in the list: they go at its end. */
function withParts({ directors, series, films }: FilmList): FilmList {
  const known = new Set(films.map(articleOf));
  const more = Object.entries(IN_PARTS).filter(([article]) => !known.has(article));
  return {
    directors: [...directors, ...more.map(([, p]) => p.director)],
    series,
    films: [...films, ...more.map(([article, p], i): FilmRow => [p.title, p.year, directors.length + i, article === p.title ? "" : article.replace(p.title, "")])],
  };
}

/** Gets the list ready to be searched: about a fifth of a second, once. */
export function openList(given: FilmList): OpenList {
  const list = withParts(given);
  const things = list.films.map((row): Named => {
    const [title, year, director, article, series, names] = row;
    return {
      // the article's own title when it is another name, not the title with "(film)" after it
      names: [title, ...(article && !article.startsWith(" ") ? [article] : []), ...(names ?? [])],
      makers: list.directors[director] ?? null,
      year,
      series: series && Array.from({ length: series.length / 2 }, (_, i): [string, number] => [list.series[series[i * 2]], series[i * 2 + 1]]),
    };
  });
  return { index: makeIndex(things, fame), list };
}

/** Whether it is a word of some film's name, and so very likely typed to its end. */
export const isWord = ({ index }: OpenList, word: string) => index.spelt.includes(word);

/** A film from outside the list, with the first lines of its article. */
export type OtherFilm = FoundFilm & { about: string };

type Ranked = { film: FoundFilm; score: number; good: boolean };

const rank = (index: Index, typed: string, most: number, film: (at: number) => FoundFilm): Ranked[] =>
  find(index, typed, most).map(({ at, score, good, exact }) => ({ film: { ...film(at), ...(exact ? { exact: true as const } : {}) }, score, good }));

/** Films, best first, and how many of them are good: every word found, none of them spelt wrong. The good ones come before the rest. */
export type Films = { films: FoundFilm[]; good: number };

const inList = ({ index, list }: OpenList, typed: string, most: number) =>
  rank(index, typed, most, (at) => {
    const row = list.films[at];
    return { wiki: slugOf(articleOf(row)), title: row[0], year: row[1], director: list.directors[row[2]] ?? null };
  });

const asFilms = (ranked: Ranked[]): Films => ({ films: ranked.map((r) => r.film), good: ranked.filter((r) => r.good).length });

/** The best matches in the list. */
export const searchList = (open: OpenList, typed: string, most = 8): Films => asFilms(inList(open, typed, most));

/**
 * The best matches with these other films among them, which Wikipedia found
 * for the same words. The ones with that name take their place, as the least
 * known of all, or they would be in the list. When nothing has that name,
 * the ones whose first lines have every word come first: "tom cruise" is no
 * film, but he is at the top of a good many.
 */
export function searchAlso(open: OpenList, typed: string, others: OtherFilm[], most = 8): Films {
  const found = inList(open, typed, most);
  const rest = others.filter((o) => !found.some((r) => r.film.wiki === o.wiki));
  const plain = ({ wiki, title, year, director }: OtherFilm): FoundFilm => ({ wiki, title, year, director });
  const named = rank(makeIndex(rest.map((o) => ({ names: [o.title], makers: o.director, year: o.year }))), typed, most, (at) => plain(rest[at]));
  // the very film is there: what the list had guessed at instead ("The Cider House Rules" for "2000 mules") can go
  const guesses = named.some((r) => r.film.exact) ? found.filter((r) => r.good) : found;
  const all = [...guesses, ...named].sort((a, b) => Number(b.good) - Number(a.good) || b.score - a.score);
  if (all.some((r) => r.good)) return asFilms(all.slice(0, most));

  const words = wordsOf(typed).filter((w) => !isSpare(w));
  const about = rest.filter((o) => {
    const said = wordsOf(`${o.title} ${o.about}`);
    return words.length > 0 && words.every((w, i) => said.includes(w) || (i === words.length - 1 && said.some((s) => s.startsWith(w))));
  });
  const films = [...about.map(plain), ...all.map((r) => r.film)];
  return { films: films.filter((f, i) => films.findIndex((g) => g.wiki === f.wiki) === i).slice(0, most), good: 0 };
}
