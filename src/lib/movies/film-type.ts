import type { FilmType } from "./types.ts";

/**
 * Which row of the shop a film goes on, read from what is known about it
 * anyway: Wikidata's genres, Wikipedia's short description ("1984 action
 * film directed by John Milius") and the article's categories ("1980s spy
 * thriller films").
 *
 * They rarely agree: a war film is a drama and an action film too, and a
 * cartoon about space is science fiction. So every word is a vote. Each of
 * the three has the same say however much it lists, and the rarer kinds
 * count for more, because "spy" says more about a film than "drama" does.
 *
 * A film nobody says anything about is a drama, the widest row.
 *
 * No imports but a type, so that scripts/movies/check-type.ts can hold it
 * against the shop's own films, which were sorted by hand.
 */
export type KnownAs = {
  /** Wikidata's genres, in words: "spy film", "action film". */
  genres: string[];
  /** Wikipedia's short description. */
  about: string;
  categories: string[];
};

/** What says so, and how much it counts. Of two with the same votes, the first. */
const SAYS: [FilmType, RegExp, number][] = [
  ["documentary", /\bdocumentar|\b(?:instructional|training|educational) film|\bsocial guidance\b/i, 5],
  ["family", /\bchildren's (?:[\w-]+ ){0,3}film|\bfamily (?:[\w-]+ )?films?\b|\bfairy tale\b/i, 4],
  ["family", /(?<![\w-])animated (?:[\w-]+ )?films?\b/i, 2.4],
  ["spy", /\b(?:spy|spies|espionage|James Bond)\b/i, 3],
  // the ones about plots and governments stand beside the spies
  ["spy", /\bpolitical (?:action |thriller )film/i, 1.3],
  ["horror", /\b(?:horror|zombie|slasher|splatter|satanic|giallo)\b/i, 1.7],
  // not the Cold War, which is spies more often than soldiers
  ["war", /(?<!\b(?:cold|star) )\bwar (?!games\b|on\b)|\bWorld War I{1,3}\b/i, 2.4],
  ["scifi", /\b(?:science[- ]fiction|sci-fi|dystopian|cyberpunk|time[- ]travel|post-apocalyptic|kaiju|alien invasion)\b/i, 1.8],
  ["comedy", /(?<!\b(?:black|crime) )\bcomed(?:y|ies)\b(?![- ]drama)|\b(?:parody|slapstick|mockumentary)\b/i, 1.7],
  // told as a drama or a crime film as often as for laughs, unless it laughs at a war
  ["comedy", /\b(?:black comedy|satir(?:e|ical))\b/i, 0.7],
  ["comedy", /\b(?:war|military|army) comed(?:y|ies)\b|\bcomed(?:y|ies) .*\bwar\b/i, 2.4],
  ["action", /\b(?:action|superhero|martial arts|swashbuckler|Western)\b/i, 1.4],
  ["drama", /\b(?:drama|romance|romantic|biographical|crime|gangster|melodrama)\b/i, 1],
];
/** A cartoon that is not for children, whatever else is said about cartoons. */
const GROWN_UP = /\badult animated\b|\bnuclear war\b/i;

export const isFilmType = (t: unknown): t is FilmType => SAYS.some(([known]) => known === t);

/** Every type's votes, for the check script to show its working. */
export function votes({ genres, about: said, categories }: KnownAs): Record<FilmType, number> {
  // a description is a line; one of a hundred thousand letters would keep the rules busy for seconds
  const about = said.slice(0, 500);
  const out = Object.fromEntries(SAYS.map(([t]) => [t, 0])) as Record<FilmType, number>;
  // "Films set in …" and "Films directed by …" say where and who, not what
  const sorts = categories.filter((c) => /\bfilms\b/i.test(c) && !/^Films (?!about\b)|\bAward|\blanguage films$/.test(c));
  for (const list of [genres, about ? [about] : [], sorts]) {
    const heard = list.map((words) => SAYS.filter(([, r]) => r.test(words))).filter((s) => s.length);
    for (const s of heard) for (const [t, , weight] of s) out[t] += weight / heard.length;
  }
  if ([...genres, ...categories].some((c) => GROWN_UP.test(c))) out.family = 0;
  return out;
}

export function typeOf(known: KnownAs): FilmType {
  const count = votes(known);
  let best: FilmType = "drama";
  for (const [t] of SAYS) if (count[t] > count[best]) best = t;
  return best;
}
