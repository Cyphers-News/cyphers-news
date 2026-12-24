/**
 * The Index's drawers: ways to group its numbers, each labelled with what
 * it rests on. A mathematical drawer is true of the
 * number itself; a tradition is a convention of numerology; a modern
 * belief is recent and popular, not established; the Almanac's own
 * drawers are how this book files its entries.
 *
 * The society numbers (Jesuit, Masonic, Skull and Bones, Project Blue
 * Beam) and the CCRU's are cards of their own on the Index, each number
 * with what it rests on: societies.ts.
 */

export type Basis = "maths" | "tradition" | "modern" | "almanac";

export const BASIS: Record<Basis, { label: string; text: string }> = {
  maths: { label: "Mathematical fact", text: "True of the number itself: anyone can check it." },
  tradition: { label: "Numerology tradition", text: "A convention of numerology, not a fact about the number." },
  modern: { label: "Modern belief", text: "A recent, popular belief: interesting, not established." },
  almanac: { label: "From the Almanac", text: "How the Cyphers News Almanac files its entries." },
};

/** What a drawer needs of an entry. */
export type Filed = { n: number; kind: "number" | "key" | "date"; phrases: number };

export type DrawerKey = "most" | "quiet" | "primes" | "squares" | "cubes" | "triangles" | "fibonacci" | "mirrors" | "repeats" | "masters" | "keys" | "dates" | "all";

export type Drawer = {
  key: DrawerKey;
  label: string;
  glyph: string;
  /** Its light: the cards, the lit stars on the spiral. Never purple, orange or brown. */
  colour: string;
  basis: Basis;
  blurb: string;
  /** The entries in it, in the order they are shown. */
  pick: (all: readonly Filed[]) => Filed[];
};

export function isPrime(n: number): boolean {
  if (n < 2 || !Number.isInteger(n)) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}
export const isSquare = (n: number) => n > 0 && Number.isInteger(Math.sqrt(n));
export const isCube = (n: number) => n > 0 && Math.round(Math.cbrt(n)) ** 3 === n;
/** n = k(k+1)/2 for a whole k: 8n + 1 is an odd square. */
export const isTriangular = (n: number) => n > 0 && isSquare(8 * n + 1);
/** A Fibonacci number: 5n² ± 4 is a square. */
export const isFibonacci = (n: number) => n > 0 && (isSquare(5 * n * n + 4) || isSquare(5 * n * n - 4));
export const isMirror = (n: number) => n >= 10 && String(n) === [...String(n)].reverse().join("");
export const isRepeat = (n: number) => n >= 11 && /^(\d)\1+$/.test(String(n));
export const MASTERS = [11, 22, 33];

/** The numbers and the key numbers: a date's figure is a year, not a quantity, so the maths drawers leave dates out. */
const quantities = (all: readonly Filed[]) => all.filter((e) => e.kind !== "date");
const byN = (a: Filed, b: Filed) => a.n - b.n;
/** How many a drawer of "most" or "fewest" holds. */
const FEATURED = 24;

const DRAWER_LIST: Drawer[] = [
  {
    key: "most",
    label: "Most decoded",
    glyph: "✦",
    colour: "#a2ff57",
    basis: "almanac",
    blurb: "The numbers with the most phrases in the Almanac: where the database agrees the loudest. Shown in number order.",
    pick: (all) => all.filter((e) => e.kind === "number").sort((a, b) => b.phrases - a.phrases || a.n - b.n).slice(0, FEATURED).sort(byN),
  },
  {
    // still "quiet" in the address (?drawer=quiet), so old links open it; renamed Fewest 16 Dec
    key: "quiet",
    label: "Fewest",
    glyph: "☾",
    colour: "#bfe6ff",
    basis: "almanac",
    blurb: "The numbers with the fewest phrases so far: the least explored, with room to find something new. Shown in number order.",
    pick: (all) => all.filter((e) => e.kind === "number").sort((a, b) => a.phrases - b.phrases || a.n - b.n).slice(0, FEATURED).sort(byN),
  },
  {
    key: "primes",
    label: "Primes",
    glyph: "△",
    colour: "#7dff8a",
    basis: "maths",
    blurb: "Divisible only by 1 and themselves: 2, 3, 5, 7, 11… On the spiral they gather along diagonals, a pattern Stanisław Ulam noticed in 1963.",
    pick: (all) => quantities(all).filter((e) => isPrime(e.n)).sort(byN),
  },
  {
    key: "squares",
    label: "Squares",
    glyph: "□",
    colour: "#7fe7ff",
    basis: "maths",
    blurb: "A whole number times itself: 4, 9, 16… 144 is 12 × 12.",
    pick: (all) => quantities(all).filter((e) => isSquare(e.n)).sort(byN),
  },
  {
    key: "cubes",
    label: "Cubes",
    glyph: "◫",
    colour: "#3ae1da",
    basis: "maths",
    blurb: "A whole number times itself twice: 8, 27, 64… 1331 is 11 × 11 × 11.",
    pick: (all) => quantities(all).filter((e) => isCube(e.n)).sort(byN),
  },
  {
    key: "triangles",
    label: "Triangles",
    glyph: "▲",
    colour: "#8dffd2",
    basis: "maths",
    blurb: "Dots that stack into a triangle, 1 + 2 + 3 + …: 1, 3, 6, 10… 666 is the 36th.",
    pick: (all) => quantities(all).filter((e) => isTriangular(e.n)).sort(byN),
  },
  {
    key: "fibonacci",
    label: "Fibonacci",
    glyph: "φ",
    colour: "#ffd36b",
    basis: "maths",
    blurb: "Each is the two before it added: 1, 2, 3, 5, 8, 13… Named after Leonardo of Pisa, whose Liber Abaci (1202) brought the sequence to Europe.",
    pick: (all) => quantities(all).filter((e) => isFibonacci(e.n)).sort(byN),
  },
  {
    key: "mirrors",
    label: "Mirrors",
    glyph: "⇋",
    colour: "#e6eef9",
    basis: "maths",
    blurb: "Read the same both ways: 121, 202, 313. Mathematicians call them palindromes.",
    pick: (all) => quantities(all).filter((e) => isMirror(e.n)).sort(byN),
  },
  {
    key: "repeats",
    label: "Angel numbers",
    glyph: "✧",
    colour: "#9fd8ff",
    basis: "modern",
    blurb: "One digit repeated: 11, 22… 111, 222, 333. Calling them angel numbers is a modern New Age belief from the 2000s, not an old tradition.",
    pick: (all) => quantities(all).filter((e) => isRepeat(e.n)).sort(byN),
  },
  {
    key: "masters",
    label: "Master numbers",
    glyph: "✶",
    colour: "#ff8ad8",
    basis: "tradition",
    blurb: "11, 22 and 33: in modern numerology they are left unreduced and read as heightened. A convention of the 20th century, not of Pythagoras.",
    pick: (all) => all.filter((e) => e.kind === "number" && MASTERS.includes(e.n)).sort(byN),
  },
  {
    key: "keys",
    label: "Key numbers",
    glyph: "⚿",
    colour: "#7dff8a",
    basis: "almanac",
    blurb: "The Almanac's key numbers past 333: 369, 444, 555… 1331.",
    pick: (all) => all.filter((e) => e.kind === "key").sort(byN),
  },
  {
    key: "dates",
    label: "Dates",
    glyph: "⌛",
    colour: "#3ae1da",
    basis: "almanac",
    blurb: "The years the Almanac files, from 1492 on.",
    pick: (all) => all.filter((e) => e.kind === "date").sort(byN),
  },
  {
    key: "all",
    label: "1 to 333",
    glyph: "∴",
    colour: "#a2ff57",
    basis: "almanac",
    blurb: "The numbers from 1 to 333 that have an entry, in order.",
    pick: (all) => all.filter((e) => e.kind === "number").sort(byN),
  },
];

/** The drawers in A to Z order of their names, "1 to 333" first. The Index still opens on Most decoded. */
export const DRAWERS: Drawer[] = [...DRAWER_LIST].sort((a, b) => a.label.localeCompare(b.label, "en-GB", { numeric: true }));

/**
 * Where n sits on an Ulam spiral: 1 in the middle, then right, up, left,
 * down in growing arms. x to the right, y up, in cells.
 */
export function spiral(n: number): { x: number; y: number } {
  if (n <= 1) return { x: 0, y: 0 };
  // the ring k holds the numbers past (2k-1)² up to (2k+1)²
  const k = Math.ceil((Math.sqrt(n) - 1) / 2);
  const side = 2 * k;
  const end = (2 * k + 1) ** 2;
  const t = end - n; // steps back from the ring's last number, which sits at (k, -k)
  if (t < side) return { x: k - t, y: -k }; // bottom edge, running left from the corner
  if (t < 2 * side) return { x: -k, y: -k + (t - side) }; // left edge, running up
  if (t < 3 * side) return { x: -k + (t - 2 * side), y: k }; // top edge, running right
  return { x: k, y: k - (t - 3 * side) }; // right edge, running down
}
