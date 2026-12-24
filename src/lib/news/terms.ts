/**
 * The terms in a batch of headlines: the names (people, places, outfits),
 * found as runs of capitalised words, joined across the small words that
 * sit inside names ("Bank of England"). Two things make this harder than
 * it sounds, and the batch is what solves them: the first word of any
 * headline is capitalised whatever it is, and some outlets (the NYT) put
 * every word in capitals. So a capitalised word in either place counts
 * only when it is an acronym, or when some other headline, written in
 * sentence case, carries it capitalised mid-sentence.
 *
 * Runs on the client, over the headlines the server read: nothing here
 * touches the network.
 */

export type Term = {
  /** As first written. */
  text: string;
  /** How many headlines name it. */
  n: number;
  /** Those headlines, by index into the list given. */
  heads: number[];
};

/** Words that are capitalised for grammar, not because they are names; applied in any position. */
const STOP = new Set(
  (
    "a an the and or but so yet nor as at by for from in into of off on onto out over to up with without within about above after against along among " +
    "around before behind below beneath beside between beyond despite down during except inside near outside since through throughout till toward towards " +
    "under until upon via i me my we our us you your he him his she her it its they them their this that these those who whom whose what which when where why " +
    "how is are was were be been being am do does did done have has had having will would shall should can could may might must not no yes if then than there here " +
    "now more most less least very just also only even still back again amid amidst per vs versus " +
    "live breaking watch video update updates exclusive analysis opinion explained explainer review podcast quiz pictures gallery " +
    "says said say tells told asks warns warned urges reveals revealed " +
    "monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december " +
    "mr mrs ms dr sir"
  ).split(" "),
);

/** Fine inside a name ("Church of England"), never a name on their own. */
const INNER = new Set(["of", "the", "de", "del", "da", "di", "du", "la", "le", "al", "el", "van", "von", "bin", "ibn"]);

/** A name when joined to another word ("North Korea"), not on its own. */
const WEAK = new Set(["new", "former", "first", "last", "top", "big", "latest", "old", "young", "major", "minor", "high", "low", "early", "late", "great", "little", "north", "south", "east", "west", "central", "upper", "lower", "greater", "royal", "national", "united", "world", "day", "week", "year", "christmas", "easter"]);

const CAP = /^\p{Lu}/u;
const ACRONYM = /^[A-Z][A-Z0-9&.]{1,5}$/;

function words(title: string): string[] {
  return title
    .split(/[\s–—]+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/['’]s$/u, ""))
    .filter(Boolean);
}

/** True when most of the longer words are capitalised: an outlet that capitalises every word. */
function titleCased(ws: string[]): boolean {
  const long = ws.filter((w) => w.length >= 4);
  if (long.length < 3) return false;
  return long.filter((w) => CAP.test(w)).length / long.length >= 0.7;
}

/** The terms of each headline (in order, as written), and every term of the batch, most-named first. */
export function extractTerms(titles: string[]): { perTitle: string[][]; terms: Term[] } {
  const split = titles.map(words);
  const cased = split.map(titleCased);

  // a word seen capitalised inside a sentence-case headline is a name wherever else it turns up
  const known = new Set<string>();
  split.forEach((ws, i) => {
    if (cased[i]) return;
    ws.forEach((w, j) => {
      if (j > 0 && CAP.test(w) && !STOP.has(w.toLowerCase())) known.add(w.toLowerCase());
    });
  });

  const qualifies = (ws: string[], i: number, j: number): boolean => {
    const w = ws[j];
    const lw = w.toLowerCase();
    if (STOP.has(lw) || !CAP.test(w)) return false;
    if (ACRONYM.test(w)) return true;
    if (cased[i] || j === 0) return known.has(lw);
    return true;
  };

  const perTitle: string[][] = split.map((ws, i) => {
    const out: string[] = [];
    let run: string[] = [];
    const flush = () => {
      if (run.length === 1 && WEAK.has(run[0].toLowerCase())) run = [];
      if (run.length && run.join(" ").length >= 2 && !/^\d+$/.test(run.join(" "))) out.push(run.join(" "));
      run = [];
    };
    ws.forEach((w, j) => {
      if (qualifies(ws, i, j)) run.push(w);
      else if (run.length && INNER.has(w.toLowerCase()) && j + 1 < ws.length && qualifies(ws, i, j + 1)) run.push(w);
      else flush();
    });
    flush();
    return out;
  });

  const byKey = new Map<string, Term>();
  perTitle.forEach((ts, i) => {
    for (const t of new Set(ts)) {
      const key = t.toLowerCase();
      const cur = byKey.get(key);
      if (cur) {
        cur.n++;
        cur.heads.push(i);
      } else byKey.set(key, { text: t, n: 1, heads: [i] });
    }
  });
  const terms = [...byKey.values()].sort((a, b) => b.n - a.n || a.text.localeCompare(b.text));
  return { perTitle, terms };
}
