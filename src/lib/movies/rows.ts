import type { FilmType, ShelfId } from "./types.ts";

/**
 * Where a film stands in the shop: in the arch of its decade, on the shelf
 * for its type. The arches never change; which shelves an arch has follows
 * from what is in it, because the films are not spread evenly (the eighties
 * have twenty-one, the seventies four). Small types that sit well together
 * share a shelf, and the shelf is named after everything on it, so a name
 * never says one thing over another.
 *
 * Pure: the plan of the shop (store3d/scene.ts) and the page both go by it.
 */

/** The shelves of an arch, and how many tapes stand side by side on one. */
export const PLACES = { shelves: 4, across: 6 } as const;

/** A decade's arch: its name, the same name as it is broken over the neon, and the first year in it. */
export type Decade = { id: string; name: string; lines: string[]; from: number };
/** Oldest first. The first takes everything before 1940, the last everything since it began. */
export const DECADES: Decade[] = [
  { id: "20s-30s", name: "Before 1940", lines: ["Before", "1940"], from: 0 },
  ...[1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020].map((from) => ({ id: `${from}s`, name: `${from}s`, lines: [`${from}s`], from })),
];
/** The decade a year is in, or null for a film nobody has the year of. */
export const decadeOf = (year: number | null | undefined): Decade | null => (year ? (DECADES.findLast((d) => year >= d.from) ?? null) : null);

/** Every type, in the order the shelves of an arch are in from the top down, and its name on one. */
export const TYPES: { id: FilmType; name: string }[] = [
  { id: "action", name: "Action" },
  { id: "war", name: "War" },
  { id: "spy", name: "Spies" },
  { id: "scifi", name: "Sci-fi" },
  { id: "horror", name: "Horror" },
  { id: "comedy", name: "Comedy" },
  { id: "family", name: "Family" },
  { id: "drama", name: "Drama" },
  { id: "documentary", name: "Documentaries" },
];
const PLACE = new Map<string, number>(TYPES.map((t, i) => [t.id, i]));

/** What a film with no type is likeliest to be, by its theme. */
const BY_THEME = new Map<string, FilmType>([["spies", "spy"], ["cold-war", "spy"], ["military", "war"], ["wartime", "war"]] satisfies [ShelfId, FilmType][]);

type Known = { type?: string | null; shelf?: string | null };
/** A film's type. One without, or with a word that is not on the list, goes by its theme, and failing that it is a drama. */
export function typeOf(f: Known): FilmType {
  if (f.type && PLACE.has(f.type)) return f.type as FilmType;
  return BY_THEME.get(f.shelf ?? "") ?? "drama";
}

/** "War, spies & documentaries". */
export function shelfName(types: FilmType[]): string {
  const names = types.map((t, i) => (i ? TYPES[PLACE.get(t)!].name.toLowerCase() : TYPES[PLACE.get(t)!].name));
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} & ${names.at(-1)}` : (names[0] ?? "");
}

/** One shelf: its name, the types on it, and its films. */
export type Row<T> = { name: string; types: FilmType[]; films: T[] };

/** How far apart two types are, for sharing a shelf: a war film stands well beside a spy, a cartoon beside a horror film does not. */
const APART: Record<string, number> = {
  "action war": 1, "action spy": 1.3, "action scifi": 1.8, "action horror": 3, "action comedy": 3, "action family": 4, "action drama": 3, "action documentary": 5,
  "war spy": 1.2, "war scifi": 4, "war horror": 5, "war comedy": 5, "war family": 5, "war drama": 2.2, "war documentary": 1.5,
  "spy scifi": 3, "spy horror": 4, "spy comedy": 3.5, "spy family": 4.5, "spy drama": 2, "spy documentary": 2.5,
  "scifi horror": 1, "scifi comedy": 3.5, "scifi family": 2.5, "scifi drama": 3, "scifi documentary": 5,
  "horror comedy": 4, "horror family": 6, "horror drama": 2.5, "horror documentary": 4,
  "comedy family": 1, "comedy drama": 1.6, "comedy documentary": 4,
  "family drama": 2.2, "family documentary": 3.5,
  "drama documentary": 1.8,
};

/** Films of one type that keep together: at most a shelf of them. */
type Lot = { type: FilmType; many: number };

/** The best way to share the shelves out among the lots, or null when they cannot be fitted without breaking one up. */
function share(lots: Lot[]): Lot[][] | null {
  let best: Lot[][] | null = null;
  let least = Infinity;
  const shelves: Lot[][] = [];
  const go = (i: number, cost: number) => {
    if (cost >= least) return;
    if (i === lots.length) {
      // of two that are as good, the one with the films spread more evenly
      const even = shelves.reduce((n, s) => n + s.reduce((m, l) => m + l.many, 0) ** 2, 0) * 0.002;
      if (cost + even < least) [best, least] = [shelves.map((s) => [...s]), cost + even];
      return;
    }
    const lot = lots[i];
    for (const s of shelves) {
      if (s.reduce((n, l) => n + l.many, lot.many) > PLACES.across) continue;
      s.push(lot);
      go(i + 1, cost + s.slice(0, -1).reduce((n, l) => n + (APART[`${l.type} ${lot.type}`] ?? 0), 0));
      s.pop();
    }
    if (shelves.length < PLACES.shelves) {
      shelves.push([lot]);
      go(i + 1, cost);
      shelves.pop();
    }
  };
  go(0, 0);
  return best;
}

/**
 * The shelves of an arch from the top down. The films come in the order they
 * matter, and keep it on their shelf; the ones past the last place are left
 * out, for the search to find.
 */
export function rowsOf<T extends Known>(films: T[]): Row<T>[] {
  const by = new Map<FilmType, T[]>(TYPES.map((t) => [t.id, []]));
  for (const f of films.slice(0, PLACES.shelves * PLACES.across)) by.get(typeOf(f))!.push(f);
  // more than a shelf of one type: whole shelves of it, and the rest may share one
  const lots = TYPES.flatMap(({ id }) => {
    const many = by.get(id)!.length;
    return Array.from({ length: Math.ceil(many / PLACES.across) }, (_, k): Lot => ({ type: id, many: Math.min(PLACES.across, many - k * PLACES.across) }));
  });
  const shares = share(lots);
  const out: Row<T>[] = [];
  /** Puts a shelf up with the next so many of each type. */
  const put = (take: Lot[]) => out.push({ name: shelfName(take.map((l) => l.type)), types: take.map((l) => l.type), films: take.flatMap((l) => by.get(l.type)!.splice(0, l.many)) });
  if (shares) {
    // two shelves of one type and nothing else on them: as many on the one as on the other
    for (const { id } of TYPES) {
      const own = shares.filter((s) => s.length === 1 && s[0].type === id).map((s) => s[0]);
      const many = own.reduce((n, l) => n + l.many, 0);
      own.forEach((l, k) => (l.many = Math.ceil((many - k) / own.length)));
    }
    const first = (s: Lot[]) => PLACE.get(s[0].type)! * 10 + s.length;
    shares.sort((a, b) => first(a) - first(b)).forEach(put);
  } else {
    // so many of everything that no sharing fits: one long line of them in the order of the types, cut where a shelf ends
    const line = TYPES.flatMap(({ id }) => by.get(id)!.map(() => id));
    for (let i = 0; i < line.length; i += PLACES.across) {
      const shelf = line.slice(i, i + PLACES.across);
      put([...new Set(shelf)].map((type) => ({ type, many: shelf.filter((t) => t === type).length })));
    }
  }
  return out;
}
