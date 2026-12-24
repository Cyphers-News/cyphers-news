import { isArticle, meaningOf, wordsOf } from "./words.ts";

/** The film chart puts the year on a name that has been used before: "The Odyssey (2026)". */
export const withoutYear = (title: string) => title.replace(/\s*\((?:19|20)\d\d\)\s*$/, "");

/** A name as it is compared: "The Odyssey (2026)" and "Odyssey" are one, and so are "Rocky IV" and "Rocky 4". */
const bare = (title: string) =>
  wordsOf(withoutYear(title))
    .map(meaningOf)
    .filter((w, i) => i > 0 || !isArticle(w))
    .join(" ");

/**
 * The same film, as far as a name and a year can tell. The film chart gives
 * nothing else to go by, and its year is when a film came out to watch at
 * home, so one year apart is still the same film.
 */
export function sameFilm(a: { title: string; year: number | null }, b: { title: string; year: number | null }): boolean {
  return a.year !== null && b.year !== null && Math.abs(a.year - b.year) < 2 && bare(a.title) === bare(b.title);
}

/** The year at the head of a date: "2026-07-31T00:00:00-07:00". */
export const yearOf = (date: string | null | undefined) => Number(/^(\d{4})/.exec(date ?? "")?.[1]) || null;
