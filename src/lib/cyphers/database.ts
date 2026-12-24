import type { Cypher, NumberMode } from "./engine";

/**
 * The phrase database: one phrase per line, fetched once on the first Query
 * and kept for the session. Values per cypher are computed on demand and
 * cached, so a repeat query in the same cypher is a plain scan.
 */
const HEADER = "CREATE_GEMATRO_DB";
let phrases: string[] | null = null;
let pending: Promise<string[]> | null = null;
const valueCache = new Map<string, Int32Array>();

export function loadDatabase(): Promise<string[]> {
  if (phrases) return Promise.resolve(phrases);
  if (!pending) {
    pending = fetch("/db.txt")
      .then((r) => {
        if (!r.ok) throw new Error(`database: ${r.status}`);
        return r.text();
      })
      .then((text) => {
        const seen = new Set<string>();
        const out: string[] = [];
        for (const raw of text.split("\n")) {
          const line = raw.replace(/\r$/, "").trim();
          if (!line || line === HEADER) continue;
          const key = line.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          out.push(line);
        }
        phrases = out;
        return out;
      })
      .catch((e) => {
        pending = null;
        throw e;
      });
  }
  return pending;
}

export function databaseSize(): number | null {
  return phrases ? phrases.length : null;
}

function valuesFor(cypher: Cypher, mode: NumberMode, list: string[]): Int32Array {
  const key = `${cypher.name}|${mode}`;
  let arr = valueCache.get(key);
  if (!arr) {
    arr = new Int32Array(list.length);
    for (let i = 0; i < list.length; i++) arr[i] = cypher.value(list[i], mode);
    valueCache.set(key, arr);
  }
  return arr;
}

export type MatchRow = { phrase: string; hits: string[] };
export type QueryResult = { rows: MatchRow[]; total: number; targets: Record<string, number> };

/** Every database phrase that lands on the same value as `phrase` in any of the given cyphers. */
export async function queryMatches(
  phrase: string,
  cyphers: Cypher[],
  mode: NumberMode,
  limit = 400,
): Promise<QueryResult> {
  const list = await loadDatabase();
  const self = phrase.trim().toLowerCase();
  const found = new Map<number, string[]>();
  const targets: Record<string, number> = {};
  for (const c of cyphers) {
    const target = c.value(phrase, mode);
    targets[c.name] = target;
    if (target === 0) continue;
    const values = valuesFor(c, mode, list);
    for (let i = 0; i < values.length; i++) {
      if (values[i] !== target) continue;
      if (list[i].toLowerCase() === self) continue;
      const hits = found.get(i);
      if (hits) hits.push(c.name);
      else found.set(i, [c.name]);
    }
  }
  const rows = [...found.entries()]
    .map(([i, hits]) => ({ phrase: list[i], hits }))
    .sort(byHits);
  return { rows: rows.slice(0, limit), total: rows.length, targets };
}

const subsets = new Map<string, Promise<Int32Array>>();

/**
 * The indices of the database phrases that contain any of the terms, case
 * ignored: a subset to run `matchesIn` over. Computed once per term list
 * and kept, so a page can ask about hundreds of texts against the same
 * subset for the price of one scan.
 */
export function subsetContaining(terms: readonly string[]): Promise<Int32Array> {
  const key = terms.join("\u0000");
  let p = subsets.get(key);
  if (!p) {
    p = loadDatabase().then((list) => {
      const needles = terms.map((t) => t.toLowerCase());
      const idx: number[] = [];
      for (let i = 0; i < list.length; i++) {
        const l = list[i].toLowerCase();
        if (needles.some((n) => l.includes(n))) idx.push(i);
      }
      return Int32Array.from(idx);
    });
    subsets.set(key, p);
  }
  return p;
}

/** The phrases of a subset (from `subsetContaining`) that share `phrase`'s value in any of the cyphers, most cyphers first. */
export async function matchesIn(subset: Int32Array, phrase: string, cyphers: Cypher[], mode: NumberMode): Promise<MatchRow[]> {
  const list = await loadDatabase();
  const self = phrase.trim().toLowerCase();
  const found = new Map<number, string[]>();
  for (const c of cyphers) {
    const target = c.value(phrase, mode);
    if (target === 0) continue;
    const values = valuesFor(c, mode, list);
    for (const i of subset) {
      if (values[i] !== target || list[i].toLowerCase() === self) continue;
      const hits = found.get(i);
      if (hits) hits.push(c.name);
      else found.set(i, [c.name]);
    }
  }
  return [...found.entries()].map(([i, hits]) => ({ phrase: list[i], hits })).sort(byHits);
}

/** Most cyphers first; of those alike, the shorter phrase (the iconic ones are short), then A to Z. */
function byHits(a: MatchRow, b: MatchRow): number {
  return b.hits.length - a.hits.length || a.phrase.length - b.phrase.length || a.phrase.localeCompare(b.phrase);
}

/** Every database phrase whose value in `cypher` is exactly `target`, A to Z. For the encoder. */
export async function phrasesWithValue(cypher: Cypher, mode: NumberMode, target: number, limit = 500): Promise<{ rows: string[]; total: number }> {
  const list = await loadDatabase();
  const values = valuesFor(cypher, mode, list);
  const rows: string[] = [];
  let total = 0;
  for (let i = 0; i < values.length; i++) {
    if (values[i] !== target) continue;
    total++;
    if (rows.length < limit) rows.push(list[i]);
  }
  rows.sort((a, b) => a.localeCompare(b));
  return { rows, total };
}
