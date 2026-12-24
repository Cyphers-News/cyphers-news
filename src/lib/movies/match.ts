import { alsoMeans, isArticle, isSmall, isSpare, meaningOf, slipsBetween, wordsOf } from "./words.ts";

/**
 * Finds things by name in a list of them: films, for the video store's box.
 * The page looks through the shop's own tapes with it as a person types, the
 * server through its twenty thousand films (search.ts).
 *
 * Every word typed has to be somewhere: in one of the film's names, in its
 * director's name, in the year, or in the series it belongs to ("harry
 * potter 3"). The last word may be unfinished. Words run together or pulled
 * apart are the same words ("spiderman", "ghost busters"). Only when that
 * finds too little are slips of the finger forgiven, and only when that finds
 * nothing may one word be missing altogether.
 *
 * What comes back is in order of how much of the name was typed, and how well
 * known the film is. Both count, so "star" is Star Wars before it is a
 * musical called Star!, and "jaws" is Jaws.
 *
 * Pure. Twenty thousand films take one or two milliseconds.
 */

export type Named = {
  /** What it goes by: its own name first, then any others. */
  names: string[];
  /** Who made it: "Joel Coen and Ethan Coen". */
  makers?: string | null;
  year?: number | null;
  /** The series it is one of, and its number in it, 0 when it has none: ["Harry Potter", 3]. A series with two names has a stroke between them: "James Bond / 007". */
  series?: [name: string, number: number][];
};

export type Found = {
  /** Its place in the list that was looked through. */
  at: number;
  score: number;
  /** Every word typed was found as it is, without a slip or a missing word. */
  good: boolean;
  /** What was typed is one of its names, whole. */
  exact: boolean;
};

/* ------------------------------------------------------- the list, laid out */

/** What a word is to the name it stands in. */
const MATTERS = 1;
const ARTICLE = 2;
/** The first and last words of a part of a name: "Mission: Impossible – Fallout" has three parts. */
const OPENS = 4;
const CLOSES = 8;

export type Index = {
  fame: Float32Array;
  years: Int16Array;
  /** Every different word in the list, once. */
  spelt: string[];
  ids: Map<string, number>;
  /** The words that stand for the same thing: under "4" are "4", "iv", "four". */
  meaning: Map<string, number[]>;
  /** The words in alphabetical order, for finding what begins with "termi". */
  sorted: number[];
  /** Which letters a word has, a bit for each, and how many: tells most words apart without counting slips. */
  letters: Int32Array;
  lengths: Uint8Array;
  /** Film f has the names firstName[f] up to firstName[f + 1], and name n the words firstWord[n] up to firstWord[n + 1]. */
  firstName: Int32Array;
  firstWord: Int32Array;
  words: Int32Array;
  roles: Uint8Array;
  makers: Groups;
  series: Groups;
  makerOf: Int32Array;
  seriesOf: ([group: number, number: number][] | null)[];
  /** The films with this word in one of their names, by word; the films of this year, by year. */
  withWord: number[][];
  ofYear: Map<number, number[]>;
};

/** Directors, or series: each one a line of words, with which of them end a name in it. */
type Groups = {
  ids: Map<string, number>;
  words: number[][];
  ends: boolean[][];
  /** The groups with this word in them, by word. */
  withWord: Map<number, number[]>;
  /** The films of each. */
  films: number[][];
};

const PARTS = /:\s+|\s+[–—-]\s+|;\s+|\s+\/\s+/;

/** Lays a list out for find(). `fame` is how well known each is, best first in the list by default. */
export function makeIndex(things: Named[], fame: (at: number) => number = () => 0): Index {
  const spelt: string[] = [];
  const ids = new Map<string, number>();
  const meaning = new Map<string, number[]>();
  /** A word's number. A single letter that begins a name ("X-Men", "I, Robot") is kept apart from one that may be a numeral ("Fast X"). */
  const idOf = (word: string, begins: boolean): number => {
    const numeral = !begins && alsoMeans(word).length > 0;
    const key = numeral ? `${word}#` : word;
    let id = ids.get(key);
    if (id === undefined) {
      id = spelt.push(word) - 1;
      ids.set(key, id);
      under(meaning, meaningOf(word), id);
      if (numeral) for (const m of alsoMeans(word)) under(meaning, m, id);
    }
    return id;
  };

  const firstName = [0];
  const firstWord = [0];
  const words: number[] = [];
  const roles: number[] = [];
  const addName = (name: string) => {
    const from = words.length;
    for (const part of PARTS.test(name) ? name.split(PARTS) : [name]) {
      const said = wordsOf(part);
      said.forEach((w, i) => {
        words.push(idOf(w, words.length === from));
        roles.push((isSmall(w) ? 0 : MATTERS) | (isArticle(w) ? ARTICLE : 0) | (i ? 0 : OPENS) | (i < said.length - 1 ? 0 : CLOSES));
      });
    }
    // "Jaws 2" and "Back to the Future Part II": what stands before the number is a part of its own
    for (let i = words.length - 1; i > from; i--) {
      if (!isNumber(spelt[words[i]]) || !(roles[i] & CLOSES)) continue;
      const before = roles[i - 1] & MATTERS ? i - 1 : i - 2;
      if (before >= from && roles[before] & MATTERS) roles[before] |= CLOSES;
    }
    // a name of small words only, like "Of an Age" without the age: all of it matters
    if (!roles.slice(from).some((r) => r & MATTERS)) for (let i = from; i < roles.length; i++) roles[i] |= MATTERS;
    // more words than there are bits to count them with: the end of a very long name is not what people type
    if (words.length - from > 30) words.length = roles.length = from + 30;
    if (words.length > from) roles[roles.length - 1] |= CLOSES;
    firstWord.push(words.length);
  };

  const groups = (): Groups => ({ ids: new Map(), words: [], ends: [], withWord: new Map(), films: [] });
  /** The group with this name, a new one if there is none yet, with the film put in it. */
  const addTo = (to: Groups, line: string, split: RegExp, at: number): number => {
    const had = to.ids.get(line);
    if (had !== undefined) {
      to.films[had].push(at);
      return had;
    }
    const all: number[] = [];
    const ends: boolean[] = [];
    const last = new Set<string>();
    let family = false;
    for (const person of line.split(split)) {
      const said = wordsOf(person);
      said.forEach((w, i) => {
        all.push(idOf(w, false));
        ends.push(i === said.length - 1);
      });
      const surname = said.at(-1) ?? "";
      family ||= last.has(surname);
      last.add(surname);
    }
    // "coen brothers", "wachowski sisters"
    if (family) {
      for (const w of ["brothers", "bros", "sisters"]) {
        all.push(idOf(w, false));
        ends.push(false);
      }
    }
    const group = to.words.push(all) - 1;
    for (const id of new Set(all)) under(to.withWord, id, group);
    to.ends.push(ends);
    to.films.push([at]);
    to.ids.set(line, group);
    return group;
  };

  const makers = groups();
  const series = groups();
  const makerOf = new Int32Array(things.length).fill(-1);
  const seriesOf: Index["seriesOf"] = [];
  const ofYear = new Map<number, number[]>();
  const years = new Int16Array(things.length);
  const famous = new Float32Array(things.length);
  things.forEach((t, at) => {
    t.names.forEach(addName);
    firstName.push(firstWord.length - 1);
    years[at] = t.year ?? 0;
    famous[at] = fame(at);
    if (t.year) under(ofYear, t.year, at);
    if (t.makers) makerOf[at] = addTo(makers, t.makers, /,\s+| and (?:others$)?/, at);
    seriesOf.push(t.series?.length ? t.series.map(([name, n]) => [addTo(series, name, / \/ /, at), n]) : null);
  });

  const withWord: number[][] = spelt.map(() => []);
  for (let at = 0; at < things.length; at++) {
    for (let w = firstWord[firstName[at]]; w < firstWord[firstName[at + 1]]; w++) {
      const films = withWord[words[w]];
      if (films[films.length - 1] !== at) films.push(at);
    }
  }

  const sorted = spelt.map((_, i) => i).sort((a, b) => (spelt[a] < spelt[b] ? -1 : spelt[a] > spelt[b] ? 1 : 0));
  return {
    fame: famous,
    years,
    spelt,
    ids,
    meaning,
    sorted,
    letters: Int32Array.from(spelt, lettersOf),
    lengths: Uint8Array.from(spelt, (w) => Math.min(w.length, 255)),
    firstName: Int32Array.from(firstName),
    firstWord: Int32Array.from(firstWord),
    words: Int32Array.from(words),
    roles: Uint8Array.from(roles),
    makers,
    series,
    makerOf,
    seriesOf,
    withWord,
    ofYear,
  };
}

const isNumber = (word: string) => /^\d/.test(meaningOf(word));

/** Adds to the list kept under a key, starting one when there is none. */
function under<K>(lists: Map<K, number[]>, key: K, value: number) {
  const list = lists.get(key);
  if (list) list.push(value);
  else lists.set(key, [value]);
}

/** A bit for each letter a to z, one for figures and one for anything else. */
function lettersOf(word: string): number {
  let bits = 0;
  for (let i = 0; i < word.length; i++) {
    const c = word.charCodeAt(i);
    bits |= 1 << (c >= 97 && c <= 122 ? c - 97 : c >= 48 && c <= 57 ? 26 : 27);
  }
  return bits;
}

/** How many bits are set. */
function count(bits: number): number {
  let n = 0;
  for (let b = bits; b; b &= b - 1) n++;
  return n;
}

/* ----------------------------------------------- one typed word, everywhere */

/** How a typed word met a word in the list, the best way first. */
const SAME = 1;
/** Another way of writing it: "4" for "IV". */
const ALIKE = 2;
/** "aliens" for "Alien". */
const PLURAL = 3;
/** The last word, not finished yet. */
const BEGUN = 4;
/** An earlier word cut short: "schindler list". */
const SHORT = 5;
const SLIP = 6;
const BEGUN_SLIP = 7;
const SLIPS = 8;
/** What each costs in the score. */
const COST = [0, 0, 0.03, 1.2, 0.08, 0.35, 0.8, 1, 1.6];
/** What it costs more to take the last word for the beginning of a longer one, when it is a word already: "the thing" is not "Poor Things" yet. */
const COULD_BE_DONE = 0.25;

type Meeting = { how: Uint8Array; ids: number[]; done: boolean };

/** Every word in the list that a typed word could be. One that was pulled off a longer word (`piece`) has to be a word as it stands. */
function meet(index: Index, typed: string, begins: boolean, last: boolean, forgive: boolean, piece: boolean): Meeting {
  const { spelt, ids, meaning, sorted, letters, lengths } = index;
  const m: Meeting = { how: new Uint8Array(spelt.length), ids: [], done: false };
  const add = (id: number, how: number) => {
    if (!m.how[id]) m.ids.push(id);
    if (!m.how[id] || how < m.how[id]) m.how[id] = how;
  };

  for (const key of [typed, `${typed}#`]) if (ids.has(key)) add(ids.get(key)!, SAME);
  m.done = m.ids.length > 0;
  if (piece) return m;
  // "st" by itself is the start of Star Wars, not The Saint
  if (!(begins && last && /^[a-z]{1,2}$/.test(typed))) for (const what of [meaningOf(typed), ...(begins ? [] : alsoMeans(typed))]) for (const id of meaning.get(what) ?? []) add(id, ALIKE);
  if (typed.length > 3 && typed.endsWith("s")) for (const id of meaning.get(typed.slice(0, -1)) ?? []) add(id, PLURAL);
  if (last || typed.length > 2) for (let i = firstFrom(index, typed); i < sorted.length && spelt[sorted[i]].startsWith(typed); i++) add(sorted[i], last ? BEGUN : SHORT);

  if (forgive && typed.length > 3 && !/\d/.test(typed)) {
    const most = typed.length > 7 ? 2 : 1;
    const has = lettersOf(typed);
    for (let id = 0; id < spelt.length; id++) {
      const longer = lengths[id] - typed.length;
      // a slip can bring in one wrong letter, no more
      if (longer < -most || (longer > most && !last) || m.how[id] || count(has & ~letters[id]) > most) continue;
      const word = spelt[id];
      // in a word of four letters, one of them wrong is a lot: the first has to be right
      if (word.length < 3 || (typed.length === 4 && word[0] !== typed[0])) continue;
      const slips = slipsBetween(typed, word, most);
      if (slips <= most) add(id, slips > 1 ? SLIPS : SLIP);
      else if (last && typed.length > 4 && word.length > typed.length) {
        const near = Math.min(...[-1, 0, 1].map((d) => slipsBetween(typed, word.slice(0, typed.length + d), most)));
        if (near <= most) add(id, near > 1 ? SLIPS : BEGUN_SLIP);
      }
    }
  }
  return m;
}

/** Where the words beginning with these letters start in the alphabetical list. */
function firstFrom({ spelt, sorted }: Index, letters: string): number {
  let [from, to] = [0, sorted.length];
  while (from < to) {
    const mid = (from + to) >> 1;
    if (spelt[sorted[mid]] < letters) from = mid + 1;
    else to = mid;
  }
  return from;
}

const begun = (index: Index, letters: string) => {
  const i = firstFrom(index, letters);
  return i < index.sorted.length && index.spelt[index.sorted[i]].startsWith(letters);
};

/* --------------------------------------------------- what may have been meant */

/** One way of reading what was typed. `glued` words have to stand right after the one before: they were typed as one. */
type Way = { words: string[]; glued: boolean[] };

/** What was typed, as it is, and with words run together or pulled apart where that makes words the list knows. */
function waysToRead(index: Index, typed: string[]): Way[] {
  const known = (w: string) => index.ids.has(w) || index.ids.has(`${w}#`);
  // "rocky4" and "toystory3", but not "se7en"
  const words = typed.flatMap((w, i) => (/\d/.test(w) && /\p{L}/u.test(w) && !known(w) && !(i === typed.length - 1 && begun(index, w)) ? (w.match(/\d+|[^\d]+/g) ?? [w]) : [w]));
  const plain = words.map(() => false);
  const ways: Way[] = [{ words, glued: plain }];
  words.forEach((w, i) => {
    const last = i === words.length - 1;
    const next = words[i + 1];
    if (next !== undefined) {
      const both = w + next;
      if (known(both) || (i === words.length - 2 && both.length > 4 && begun(index, both))) ways.push({ words: [...words.slice(0, i), both, ...words.slice(i + 2)], glued: plain.slice(1) });
    }
    // "911" may be 9/11, but "19" is not 1 and 9, nor "ii" twice "i"
    if (isNumber(w) && !/^\d{3,}$/.test(w)) return;
    for (let cut = 1; cut < w.length && ways.length < 7; cut++) {
      const [a, b] = [w.slice(0, cut), w.slice(cut)];
      if (!known(a) || !(known(b) || (last && b.length > 1 && w.length > 4 && begun(index, b)))) continue;
      ways.push({ words: [...words.slice(0, i), a, b, ...words.slice(i + 1)], glued: [...plain.slice(0, i + 1), true, ...plain.slice(i + 1)] });
    }
  });
  return ways;
}

/* ----------------------------------------------------------- looking through */

/** More words than this and it is a sentence. */
const MOST_WORDS = 12;

/** What a name is worth when what was typed is all of it, all of one of its parts, its beginning, or somewhere in it. */
const WHOLE = 3.2;
const WHOLE_JUMBLED = 2.4;
const PART = 2.3;
const START = 1.2;
const INSIDE = 0.6;
const APART = 0.3;
const JUMBLED = 0.1;
/** And for how much of it was typed, on top of the last four. */
const SHARE = 0.9;
/** What a small word costs that was typed and is not in the name: "the", "of", and one at the end, which may be the start of another ("batman for"). */
const NO_ARTICLE = 0.6;
const NOT_THERE = 0.5;
const NOT_THERE_YET = 1;
/** What it costs to be found by another name than its own, the first. */
const OTHER_NAME = 0.3;

/** Found by its director, its series or its year and nothing else. */
const BY_MAKER = 1;
const BY_SERIES = 0.5;
const BY_WHOLE_SERIES = 1.7;
const BY_YEAR = 0.2;

/** What a year costs that is one out, or not typed to its end, by how many figures there are of it: the "2" in "spiderman 2" is Spider-Man 2 long before it is 2002. */
const NEAR = [0.1, 1.5, 0.3, 0.1];

/** A typed word nothing accounts for, when only that gives an answer at all: "jaws shark". */
const MISSING = 1.3;
/** How much worse than the best answer the others may be: a film whose name was typed whole is always shown, and one found by forgiving a slip has to be close. */
const FAR = 3.3;
const FAR_FOR_A_SLIP = 1.9;

/** The `most` best answers for what was typed, best first. */
export function find(index: Index, typed: string, most: number): Found[] {
  const words = wordsOf(typed).slice(0, MOST_WORDS);
  if (!words.length) return [];
  const ways = waysToRead(index, words);
  const met: Met = new Map();

  const found: Found[] = [];
  for (const way of ways) look(index, asked(index, way, false, met), 0, found, most);
  if (found.length < most) {
    const slipped: Found[] = [];
    look(index, asked(index, ways[0], true, met), 0, slipped, most);
    // what was typed right comes before what would have been typed wrong, unless hardly anybody knows it: "shinning"
    const right = found[0]?.score ?? Infinity;
    for (const f of slipped) if (!found.some((had) => had.at === f.at)) keep(found, f.score > right + 1 || right === Infinity ? f : { ...f, score: Math.min(f.score - 0.5, right - 0.01) }, most);
  }
  if (!found.length) for (const way of ways) look(index, asked(index, way, true, met), 1, found, most);
  return found.filter((f) => f.exact || f.score > found[0].score - (f.good ? FAR : FAR_FOR_A_SLIP));
}

/** What the words of one search have met so far: most of them are the same in every way of reading it. */
type Met = Map<string, Meeting>;

/** Puts one into the list if it is good enough for it: best first, each film once, no more than `most`. */
function keep(list: Found[], one: Found, most: number) {
  if (list.length >= most && one.score <= list[list.length - 1].score) return;
  const had = list.findIndex((f) => f.at === one.at);
  if (had >= 0) {
    if (list[had].score >= one.score) return;
    list.splice(had, 1);
  }
  let i = list.length;
  while (i && list[i - 1].score < one.score) i--;
  list.splice(i, 0, one);
  if (list.length > most) list.pop();
}

/** What was typed, read one way, with everything each of its words could be. Sets of typed words are kept as bits: 1 for the first, 2 for the second, 4 for the third. */
type Asked = {
  typed: string[];
  glued: boolean[];
  met: Meeting[];
  /** Which of the typed words each word in the list could be. */
  hits: Uint16Array;
  /** The typed words that have to be found; the others are "the", "of", "film". */
  must: number;
  /** The directors and series that are named, and by which of the typed words. */
  makers: Map<number, number>;
  series: Map<number, { by: number; whole: boolean }>;
  /** The same directors, going by words typed right alone. */
  surely: Map<number, number>;
  /** The number each typed word is, or -1. */
  numbers: number[];
  /** Those of them that could be years, and the beginning of a year at the end: "dune 20". */
  years: number[];
  yearBegun: string;
  /** Whether there is any number in it at all. */
  numbered: boolean;
};

function asked(index: Index, way: Way, forgive: boolean, before: Met): Asked {
  const { words: typed, glued } = way;
  const met = typed.map((w, i) => {
    const how = [i === 0, i === typed.length - 1, forgive, glued[i + 1] || (glued[i] && w.length < 2)] as const;
    const key = [w, ...how].join();
    const m = before.get(key) ?? meet(index, w, ...how);
    before.set(key, m);
    return m;
  });
  const hits = new Uint16Array(index.spelt.length);
  const sure = forgive ? new Uint16Array(index.spelt.length) : hits;
  met.forEach((m, i) => {
    for (const id of m.ids) {
      hits[id] |= 1 << i;
      if (m.how[id] < SLIP) sure[id] |= 1 << i;
    }
  });

  const spare = typed.map(isSpare);
  const last = typed.length - 1;
  const makers = makersNamed(index, met, hits, way);
  const numbers = typed.map((w, i) => Number([meaningOf(w), ...(i ? alsoMeans(w) : [])].find((m) => /^[1-9]\d{0,3}$/.test(m)) ?? -1));
  return {
    typed,
    glued,
    met,
    hits,
    // half of a word that was pulled apart is not a small word somebody added: "mat" is not M at anything
    must: bitsWhere(typed, (_, i) => !spare[i] || glued[i] || glued[i + 1] || spare.every(Boolean)),
    makers,
    surely: forgive ? makersNamed(index, met, sure, way) : makers,
    series: seriesNamed(index, met, sure, way),
    numbers,
    numbered: numbers.some((n) => n > 0),
    years: typed.map((w) => (/^(?:18[89]|19\d|20\d)\d$/.test(w) ? Number(w) : 0)),
    yearBegun: last > 0 && /^(?:1|2|18|19|20|18[89]|19\d|20\d)$/.test(typed[last]) ? typed[last] : "",
  };
}

const bitsWhere = (typed: string[], is: (word: string, i: number) => boolean) => typed.reduce((bits, w, i) => bits | (is(w, i) ? 1 << i : 0), 0);

/** Goes through every film with any of the typed words, and keeps the best, with so many of the words allowed to be missing. */
function look(index: Index, q: Asked, missing: number, out: Found[], most: number) {
  if (missing && count(q.must) < 2) return;
  const { firstName, firstWord, words, fame } = index;
  for (const at of filmsWith(index, q, missing)) {
    const besides = besidesNames(index, q, at);
    for (let name = firstName[at]; name < firstName[at + 1]; name++) {
      let inName = 0;
      for (let w = firstWord[name]; w < firstWord[name + 1]; w++) inName |= q.hits[words[w]];
      const lacking = count(q.must & ~(inName | besides.any));
      if (lacking > missing) continue;
      const fit = weigh(index, q, name, inName, besides, name === firstName[at]);
      // with a word missing, two others have to be right, or the one that is there be the whole name
      if (!fit || (lacking && !fit.exact && count(q.must) - lacking < 2)) continue;
      const score = fit.score + fame[at] - MISSING * lacking;
      if (out.length < most || score > out[out.length - 1].score) keep(out, { at, score, good: fit.good && !lacking, exact: fit.exact && !lacking }, most);
    }
  }
}

/**
 * The films worth a closer look. When every word has to be found, the ones
 * that have the rarest of them will do: any other film lacks that one.
 * Numbers are left out of that, because a year or a place in a series can
 * account for them too.
 */
function filmsWith(index: Index, q: Asked, missing: number): Set<number> {
  let fewest: number[][] | null = null;
  const all: number[][] = [];
  q.typed.forEach((_, i) => {
    const bit = 1 << i;
    if (!(q.must & bit)) return;
    const lists = q.met[i].ids.map((id) => index.withWord[id]);
    for (const [group, by] of q.makers) if (by & bit) lists.push(index.makers.films[group]);
    for (const [group, { by }] of q.series) if (by & bit) lists.push(index.series.films[group]);
    if (q.numbers[i] < 0 && (!fewest || sizeOf(lists) < sizeOf(fewest))) fewest = lists;
    if (q.years[i]) lists.push(index.ofYear.get(q.years[i]) ?? []);
    all.push(...lists);
  });
  return new Set((missing ? all : (fewest ?? all)).flat());
}
const sizeOf = (lists: number[][]) => lists.reduce((n, list) => n + list.length, 0);

/** Which typed words a film answers to without its name: its director's, its series', its number there, its year. `whole` is for a series named in full, `first` for the first film of one. */
type Besides = { any: number; maker: number; slipped: boolean; series: number; whole: boolean; first: boolean; place: number; year: number; near: number };

function besidesNames(index: Index, q: Asked, at: number): Besides {
  const maker = q.makers.get(index.makerOf[at]) ?? 0;
  const slipped = maker !== (q.surely.get(index.makerOf[at]) ?? 0);
  let series = 0;
  let whole = false;
  let first = false;
  let place = 0;
  for (const [group, number] of index.seriesOf[at] ?? []) {
    const named = q.series.get(group);
    if (!named) continue;
    series |= named.by;
    whole ||= named.whole;
    if (number === 1) first = true;
    if (number) q.numbers.forEach((n, i) => (place |= n === number ? 1 << i : 0));
  }
  let year = 0;
  let near = 0;
  const from = index.years[at];
  if (from) {
    q.years.forEach((y, i) => {
      if (y === from) year |= 1 << i;
      // a film is remembered by the year it came out here, which may be the one after
      else if (y && Math.abs(y - from) === 1 && q.typed.length > 1) near |= 1 << i;
    });
    if (q.yearBegun && String(from).startsWith(q.yearBegun)) near |= 1 << (q.typed.length - 1);
  }
  // half of a word that was pulled apart is no year and no place in a series
  for (const [i, is] of q.glued.entries()) {
    if (!is) continue;
    const apart = ~((1 << i) | (1 << (i - 1)));
    [place, year, near] = [place & apart, year & apart, near & apart];
  }
  return { any: maker | series | place | year | near, maker, slipped, series, whole, first, place, year, near };
}

type Fit = { score: number; good: boolean; exact: boolean };

/** What one of a film's names is worth against what was typed, before how well known the film is; null when the words do not fit after all. */
function weigh(index: Index, q: Asked, name: number, inName: number, besides: Besides, own: boolean): Fit | null {
  const put = inName ? putWords(index, q, name, inName, besides.any) : null;
  if (inName && !put) return null;
  let score = put ? put.score : 0;
  let exact = false;
  const bySeries = besides.whole ? BY_WHOLE_SERIES : BY_SERIES;
  if (put?.used) {
    const { worth, whole } = howMuch(index, q, name, put);
    // "harry potter": how much of each long name that is does not matter
    score += besides.whole && !(inName & ~besides.series & q.must) ? Math.max(worth, bySeries) : worth;
    score -= own ? 0 : OTHER_NAME;
    exact = whole && !put.slipped && !put.plural;
  } else if (!besides.any) return null;
  else score += besides.maker ? BY_MAKER : besides.series ? bySeries : BY_YEAR;

  // typed words that are not in the name, so say something more about the film
  const more = besides.any & ~inName & q.must;
  if (besides.year & more) score += 0.6;
  else if (besides.near & more) {
    score -= NEAR[q.yearBegun.length];
    exact = false;
  }
  if (besides.place & more) score += 1.4;
  // "harry potter": they are all wanted, and the first one first
  if (besides.first && besides.whole && !q.numbered) score += 0.5;
  if (besides.maker & more) score += (put?.used ? 0.4 : 0) - (besides.slipped ? COST[SLIP] : 0);
  return { score, good: !put?.slipped && !(besides.slipped && besides.maker & more), exact };
}

/** Which word of the name each typed word is. Words of the name are bits too. */
type Put = { score: number; used: number; short: number; where: number[]; first: number; end: number; ordered: boolean; slipped: boolean; plural: boolean };

function putWords(index: Index, q: Asked, name: number, inName: number, besides: number): Put | null {
  const from = index.firstWord[name];
  const to = index.firstWord[name + 1];
  const put: Put = { score: 0, used: 0, short: 0, where: [], first: to - from, end: -1, ordered: true, slipped: false, plural: false };
  let before = -1;
  for (let i = 0; i < q.typed.length; i++) {
    const bit = 1 << i;
    let spot = -1;
    if (inName & bit) {
      const { how } = q.met[i];
      let best = 99;
      for (let w = from; w < to; w++) {
        const h = how[index.words[w]];
        const j = w - from;
        if (!h || put.used & (1 << j) || (q.glued[i] && (put.where[i - 1] < 0 || j !== before + 1))) continue;
        // the nearest meeting, then the place right after the word before
        const rank = h * 4 + (j === before + 1 ? 0 : j > before ? 1 : 2);
        if (rank < best) [best, spot] = [rank, j];
      }
      const h = best >> 2;
      if (spot >= 0) {
        put.score -= COST[h] + (h === BEGUN && q.met[i].done ? COULD_BE_DONE : 0);
        put.used |= 1 << spot;
        if (h >= SLIP) put.slipped = true;
        if (h === PLURAL) put.plural = true;
        if (h === BEGUN || h === SHORT || h === BEGUN_SLIP) put.short |= 1 << spot;
        if (spot < before) put.ordered = false;
        if (spot < put.first) put.first = spot;
        if (spot > put.end) put.end = spot;
        before = spot;
      } else if (q.glued[i] || (q.must & bit && !(besides & bit))) return null; // a second "new york" for a name that has it once
    } else if (q.glued[i] && put.where[i - 1] >= 0) return null;
    if (spot < 0 && !(besides & bit)) put.score -= isArticle(q.typed[i]) ? NO_ARTICLE : i === q.typed.length - 1 ? NOT_THERE_YET : NOT_THERE;
    put.where.push(spot);
  }
  return put;
}

/** How much of the name was typed, and what that is worth. */
function howMuch(index: Index, q: Asked, name: number, put: Put): { worth: number; whole: boolean } {
  const { words, roles, spelt } = index;
  const from = index.firstWord[name];
  const to = index.firstWord[name + 1];
  let letters = 0;
  let typed = 0;
  let whole = true;
  let skipped = 0;
  let run = true;
  let starts = true;
  for (let w = from; w < to; w++) {
    const j = w - from;
    const matters = roles[w] & MATTERS;
    const length = spelt[words[w]].length;
    if (put.used & (1 << j)) {
      const share = put.short & (1 << j) ? Math.min(1, q.typed[put.where.indexOf(j)].length / length) : 1;
      if (share < 1) whole = false;
      if (matters) {
        letters += length;
        typed += length * share;
      }
    } else if (matters) {
      letters += length;
      whole = false;
      if (j < put.first) starts = false;
      else if (j < put.end) run = false;
    } else if (!(roles[w] & ARTICLE)) skipped++;
  }
  // "the batman" and "batman", to the letter
  const nicety = put.where[0] === 0 ? 0.06 : 0;
  if (whole) return { worth: nicety + (put.ordered ? WHOLE - 0.2 * skipped : WHOLE_JUMBLED), whole: put.ordered };
  if (run && put.ordered && !put.short && isPart(index, from, put)) return { worth: nicety + PART, whole: false };
  const place = !put.ordered ? JUMBLED : !run ? APART : starts ? START : INSIDE;
  return { worth: nicety + place + (SHARE * typed) / letters, whole: false };
}

/** What was typed is one or more whole parts of the name: "The Two Towers" of The Lord of the Rings, or "Jaws" of Jaws 2. */
function isPart({ words, roles, spelt }: Index, from: number, { first, end }: Put): boolean {
  let a = from + first;
  while (!(roles[a] & OPENS)) if (roles[--a] & MATTERS) return false;
  let b = from + end;
  while (!(roles[b] & CLOSES)) if (roles[++b] & MATTERS) return false;
  // a number alone is not a name: "2" is no part of "Kill Bill: Volume 2", nor "V" of "Episode V"
  const word = spelt[words[from + first]];
  return first !== end || !(isNumber(word) || (first > 0 && alsoMeans(word).length));
}

/** Three letters of a name before it counts by itself. */
const firmly = (typed: string[]) => bitsWhere(typed, (w) => w.length > 2);
/** The groups that have any of the typed words in them. */
const touched = (groups: Groups, met: Meeting[]) => new Set(met.flatMap((m) => m.ids.flatMap((id) => groups.withWord.get(id) ?? [])));

/** Leaves out words that were typed as one and are not side by side in this name: "a" and "melie" are no Georges Méliès. */
function sideBySide(words: number[], hits: Uint16Array, glued: boolean[], bits: number): number {
  glued.forEach((is, i) => {
    const both = (1 << i) | (1 << (i - 1));
    if (is && (bits & both) !== 0 && !words.some((id, k) => k > 0 && hits[id] & (1 << i) && hits[words[k - 1]] & (1 << (i - 1)))) bits &= ~both;
  });
  return bits;
}

/**
 * Which directors the typed words name, and with which words. A surname
 * does, or two of somebody's names, or one that hardly anybody else has
 * ("bong"); a first name alone does not, or "john" would find half the list.
 */
function makersNamed({ makers, spelt }: Index, met: Meeting[], hits: Uint16Array, { words: typed, glued }: Way): Map<number, number> {
  const firm = firmly(typed);
  const out = new Map<number, number>();
  for (const group of touched(makers, met)) {
    const words = makers.words[group];
    let all = 0;
    let theirs = 0;
    let sure = false;
    words.forEach((id, i) => {
      const ends = makers.ends[group][i];
      let hit = hits[id];
      // "james c" is James Cameron, and "back to the f" is not Frédéric Back
      if (!ends && hit & ~firm) hit &= firm | bitsWhere(typed, (w) => w === spelt[id]);
      theirs |= hit;
      if (hit & firm && (ends || makers.withWord.get(id)!.length < 4)) sure = true;
      if (!ends && i < words.length - 1) return;
      // "brothers" stands after the last of them, and belongs to them all
      if (sure || (count(theirs) > 1 && theirs & firm) || (!ends && all)) all |= theirs;
      theirs = 0;
      sure = false;
    });
    all = sideBySide(words, hits, glued, all);
    if (all) out.set(group, all);
  }
  return out;
}

/** Which series the typed words name: by the first word of its name, by two of them, or by one that hardly any other has ("bond", but not "man"). `whole` is for the ones named in full. */
function seriesNamed({ series, spelt }: Index, met: Meeting[], hits: Uint16Array, { words: typed, glued }: Way): Map<number, { by: number; whole: boolean }> {
  const firm = firmly(typed);
  const out = new Map<number, { by: number; whole: boolean }>();
  for (const group of touched(series, met)) {
    let all = 0;
    let whole = false;
    let name: number[] = [];
    series.words[group].forEach((id, i) => {
      name.push(id);
      if (!series.ends[group][i]) return;
      const words = name.filter((w) => !isSpare(spelt[w]));
      const named = words.filter((w) => hits[w] & firm);
      if (named.length > 1 || (named.length && (named[0] === words[0] || series.withWord.get(named[0])!.length < 4))) {
        for (const w of words) all |= hits[w];
        whole ||= named.length === words.length;
      }
      name = [];
    });
    all = sideBySide(series.words[group], hits, glued, all);
    if (all) out.set(group, { by: all, whole });
  }
  return out;
}
