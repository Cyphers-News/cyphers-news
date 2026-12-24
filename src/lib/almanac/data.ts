/**
 * The Almanac's content, read from the JSON in src/content/almanac. In this
 * copy of the code that is a small sample of three numbers: the site's own
 * entries are not given away with it. To add one, write
 * entries/<number>.json in the shape below, its line in index.json and its
 * number in numbers.json. Server side only: the files live outside public/,
 * so the member sections are never served as static files.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

export type AlmanacKind = "number" | "key" | "date";
export type Fact = { label: string; head: string; text: string };
export type Callout = { title: string; text: string };
export type Decode = { phrase: string; cipher: string };
export type KeyDecode = Decode & { topic: string };
export type CipherBlock = { cipher: string; phrases: string[] };
export type BandBlock = { band: string; ciphers: CipherBlock[] };

export type AlmanacEntry = {
  n: number;
  kind: AlmanacKind;
  words: string;
  tagline: string;
  factors: string;
  divisorCount: string;
  digitRoot: string;
  roman: string;
  binary: string;
  coprimes: string;
  divisors: number[];
  facts: Fact[];
  callouts: Callout[];
  breakdowns: Decode[];
  seeAlso: { n: number; text: string }[];
  topMatches: { phrase: string; ciphers: string[] }[];
  keyDecodes: KeyDecode[];
  bands: BandBlock[];
};

export type IndexEntry = {
  n: number;
  kind: AlmanacKind;
  words: string;
  tagline: string;
  facts: string[];
  counts: { top: number; key: number; phrases: number };
  topics: Record<string, number>;
};

export type CipherInfo = { name: string; band: string; label: string };

export type AlmanacIndex = {
  builtAt: string;
  source: { pages: number; bytes: number; sha256: string };
  topics: string[];
  bands: string[];
  ciphers: Record<string, CipherInfo>;
  entries: IndexEntry[];
};

const ROOT = path.join(process.cwd(), "src", "content", "almanac");

/**
 * The index: every entry in the book's order, the topics, the ciphers.
 * Cached: the content changes only when the site deploys, so the read happens once and is part of the static shell.
 */
export async function almanacIndex(): Promise<AlmanacIndex> {
  "use cache";
  return JSON.parse(await readFile(path.join(ROOT, "index.json"), "utf8")) as AlmanacIndex;
}

/** One entry in full, or null when the book has none for the number. */
export async function almanacEntry(n: number): Promise<AlmanacEntry | null> {
  "use cache";
  if (!Number.isInteger(n) || n < 0 || n > 99999) return null;
  try {
    return JSON.parse(await readFile(path.join(ROOT, "entries", `${n}.json`), "utf8")) as AlmanacEntry;
  } catch {
    return null;
  }
}

/** The entries either side of n in the book's order. */
export function neighbours(index: AlmanacIndex, n: number): { prev: IndexEntry | null; next: IndexEntry | null } {
  const i = index.entries.findIndex((e) => e.n === n);
  if (i < 0) return { prev: null, next: null };
  return { prev: index.entries[i - 1] ?? null, next: index.entries[i + 1] ?? null };
}

/** The same number for everyone on a given day: a hash of the date over the numbers 1 to 333. */
export function numberOfTheDay(index: AlmanacIndex, date: Date): IndexEntry {
  const key = date.toISOString().slice(0, 10);
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  const numbers = index.entries.filter((e) => e.kind === "number");
  return numbers[h % numbers.length];
}

export const KIND_LABEL: Record<AlmanacKind, string> = { number: "Number", key: "Key number", date: "Date" };

/** The calculator's name for a book cipher code, falling back to the code. */
export function cipherName(index: AlmanacIndex, code: string): string {
  return index.ciphers[code]?.name ?? code;
}
