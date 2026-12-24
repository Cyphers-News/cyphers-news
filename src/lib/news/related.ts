const skip = new Set(
  "a an and are as at be but by for from has have how in is it its of on or that the their this to was were what when who why will with".split(
    " ",
  ),
);
const key = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export type IndexPhrase = { phrase: string; n: number; topic?: string };
export type Related = {
  phrase: string;
  words: string[];
  index: number[];
  hits: string[];
  topic?: string;
};

export function rankRelated(
  pick: string,
  database: string[],
  numeric: { phrase: string; hits: string[] }[],
  index: IndexPhrase[],
  hitsFor: (p: string) => string[],
  primary?: string,
) {
  const self = key(pick);
  const terms = new Set(
    self.split(" ").filter((t) => t.length >= 2 && !skip.has(t)),
  );
  const rows = new Map<string, Related>();
  function add(phrase: string, n?: number, hits?: string[], topic?: string) {
    const name = key(phrase);
    if (!name || name === self) return;
    let row = rows.get(name);
    if (!row) {
      const words = [...new Set(name.split(" ").filter((t) => terms.has(t)))];
      if (!n && !hits && !words.length) return;
      row = { phrase, words, index: [], hits: hits ?? hitsFor(phrase) };
      rows.set(name, row);
    }
    if (topic && !row.topic) row.topic = topic;
    if (n && !row.index.includes(n)) row.index.push(n);
  }
  for (const r of numeric) add(r.phrase, undefined, r.hits);
  for (const r of index) add(r.phrase, r.n, undefined, r.topic);
  const needles = [...terms];
  if (needles.length)
    for (const phrase of database) {
      const lower = phrase.toLowerCase();
      if (needles.some((w) => lower.includes(w))) add(phrase);
    }
  // Promote verified equalities curated in the Index. Prefer a similar
  // phrase length and the first active cypher within that group.
  const wordCount = self.split(" ").length;
  const score = (r: Related) => {
    const match = r.hits.length > 0;
    return (
      (match ? 1000 : 0) +
      (match && r.index.length ? 500 : 0) +
      (primary && r.hits.includes(primary) ? 200 : 0) +
      (match && r.phrase.split(/\s+/).length === wordCount ? 90 : 0) +
      Math.min(r.words.length, 4) * 40 +
      r.hits.length * 8 +
      r.index.length * 6
    );
  };
  return [...rows.values()].sort(
    (a, b) =>
      score(b) - score(a) ||
      a.phrase.length - b.phrase.length ||
      a.phrase.localeCompare(b.phrase),
  );
}
