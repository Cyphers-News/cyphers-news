import { colourOf } from "./brand";
import { CYPHER_TABLES, type CypherDef } from "./tables";

/**
 * How digits count when a cypher has no entry for them: not at all, a run of
 * digits as one number (1984 adds 1984), or each digit on its own (1984 adds
 * 22). "reduced" is the calculator's default.
 */
export type NumberMode = "off" | "full" | "reduced";

export type Breakdown = {
  words: { glyphs: { ch: string; value: number | null }[]; sum: number }[];
  total: number;
  letters: number;
};

const DIGIT_ONE = 49;
const COMMENT = /\[[^\]]*\]/g;
const MARKS = /[̀-ͯ]/g;

export class Cypher {
  readonly name: string;
  readonly cat: string;
  readonly colour: string;
  readonly latin: boolean;
  readonly base: boolean;
  private readonly map: Map<number, number>;
  private readonly ownDigits: boolean;
  private readonly fold: boolean;
  private readonly cs: boolean;

  constructor(def: CypherDef) {
    this.name = def.name;
    this.cat = def.cat;
    this.colour = colourOf(def);
    this.latin = def.latin;
    this.base = def.base;
    this.fold = def.fold;
    this.cs = def.cs;
    this.map = new Map();
    def.chars.forEach((code, i) => this.map.set(code, def.values[i]));
    this.ownDigits = this.map.has(DIGIT_ONE);
  }

  /** Bracketed comments are dropped; accents and case fold as the cypher says. */
  normalise(phrase: string): string {
    let p = phrase.replace(COMMENT, "").trim();
    if (this.fold) p = p.normalize("NFD").replace(MARKS, "");
    if (!this.cs) p = p.toLowerCase();
    return p;
  }

  value(phrase: string, mode: NumberMode = "reduced"): number {
    const p = this.normalise(phrase);
    let sum = 0;
    for (let i = 0; i < p.length; i++) {
      const v = this.map.get(p.charCodeAt(i));
      if (v !== undefined) sum += v;
    }
    if (!this.ownDigits && mode !== "off") sum += digitSum(p, mode);
    return sum;
  }

  /** The phrase word by word, each glyph with the value it carries. */
  breakdown(phrase: string, mode: NumberMode = "reduced"): Breakdown {
    const p = this.normalise(phrase);
    const words: Breakdown["words"] = [];
    let letters = 0;
    for (const word of p.split(/\s+/).filter(Boolean)) {
      const glyphs: { ch: string; value: number | null }[] = [];
      let sum = 0;
      let run = "";
      const flushRun = () => {
        if (!run) return;
        if (mode === "full") {
          const n = Number(run);
          glyphs.push({ ch: run, value: n });
          sum += n;
        } else {
          for (const d of run) {
            const n = mode === "reduced" ? Number(d) : null;
            glyphs.push({ ch: d, value: n });
            if (n !== null) sum += n;
          }
        }
        run = "";
      };
      for (let i = 0; i < word.length; i++) {
        const code = word.charCodeAt(i);
        const ch = word[i];
        const v = this.map.get(code);
        if (v !== undefined) {
          flushRun();
          glyphs.push({ ch, value: v });
          sum += v;
          letters++;
        } else if (!this.ownDigits && code >= 48 && code <= 57) {
          run += ch;
        } else {
          flushRun();
          glyphs.push({ ch, value: null });
        }
      }
      flushRun();
      words.push({ glyphs, sum });
    }
    return { words, total: words.reduce((t, w) => t + w.sum, 0), letters };
  }
}

function digitSum(p: string, mode: NumberMode): number {
  let sum = 0;
  if (mode === "reduced") {
    for (let i = 0; i < p.length; i++) {
      const c = p.charCodeAt(i);
      if (c >= 48 && c <= 57) sum += c - 48;
    }
    return sum;
  }
  // full: consecutive digits are one number; a comma inside a number is a separator, not a break
  let run = "";
  for (let i = 0; i <= p.length; i++) {
    const c = i < p.length ? p.charCodeAt(i) : -1;
    if (c >= 48 && c <= 57) run += p[i];
    else if (run && c !== 44) {
      sum += Number(run);
      run = "";
    }
  }
  return sum;
}

/*
 * The order the list is shown in, the same as the original calculator's:
 * the main branches first, then the grab-bag categories, the experimental
 * ones, and the languages; grab-bag categories read alphabetically; and a few
 * cyphers lead their category whatever the table order.
 */
const CATEGORY_ORDER = [
  "Base-4", "CCRU", "CCRU Extra", "Gematria", "Reverse",
  "Alphanumeric", "Archaic", "Extra", "Illuminati", "Latin", "Maths", "Thelemic",
  "Alchemology", "Cryptography", "Experimental", "Polygonal",
  "Languages", "Hebrew", "Greek",
];
const ALPHABETICAL = new Set(["Languages", "Extra", "Experimental", "Maths", "Polygonal", "Archaic", "Cryptography", "Alphanumeric", "Alchemology", "CCRU Extra"]);
const LEADERS: Record<string, string[]> = {
  Gematria: ["Single Reduction", "KV Exception", "SKV Exception", "Capitals Added"],
  CCRU: ["Alphanumeric Qabbala", "Synx", "Standard", "Based Atlanteanism", "Based Atlanteanism Denovated"],
  Alphanumeric: ["Archaic Alphanumeric"],
};

function inShownOrder(list: Cypher[]): Cypher[] {
  const rank = (c: Cypher) => {
    const i = CATEGORY_ORDER.indexOf(c.cat);
    return i < 0 ? CATEGORY_ORDER.length : i;
  };
  const out = list.map((c, idx) => ({ c, idx })).sort((a, b) => rank(a.c) - rank(b.c) || a.idx - b.idx).map((x) => x.c);
  const rearrange = (cat: string, order: (items: Cypher[]) => Cypher[]) => {
    const slots: number[] = [];
    out.forEach((c, i) => {
      if (c.cat === cat) slots.push(i);
    });
    const items = order(slots.map((i) => out[i]));
    slots.forEach((s, j) => (out[s] = items[j]));
  };
  for (const cat of ALPHABETICAL) rearrange(cat, (items) => [...items].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })));
  for (const [cat, names] of Object.entries(LEADERS)) {
    rearrange(cat, (items) => {
      const lead = names.map((n) => items.find((c) => c.name === n)).filter((c): c is Cypher => c !== undefined);
      return [...lead, ...items.filter((c) => !lead.includes(c))];
    });
  }
  return out;
}

export const CYPHERS: Cypher[] = inShownOrder(CYPHER_TABLES.map((d) => new Cypher(d)));
export const CYPHER_BY_NAME = new Map(CYPHERS.map((c) => [c.name, c]));
export const CATEGORIES: string[] = [...new Set(CYPHERS.map((c) => c.cat))];
/** The fixed base set: Default always means these four, never "what was on last time". */
export const DEFAULT_SET: string[] = CYPHERS.filter((c) => c.base).map((c) => c.name);

/** The cyphers named, in the order the list shows them, whatever order they were turned on in. */
export function cyphersNamed(names: readonly string[]): Cypher[] {
  const want = new Set(names);
  return CYPHERS.filter((c) => want.has(c.name));
}
