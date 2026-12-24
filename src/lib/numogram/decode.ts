import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { lemurFor, quasiName, reduce, reduceSteps, syzygyOf, trace, type Lemur, type Trace } from "./model";

/**
 * Decoding a name onto the Numogram, as the calculator's divination does
 * (public/calc/numogram.js): a name is summed in a cypher and the total
 * reduced to its digital root, which is a zone. Two names give two zones,
 * and the pair of zones is one of the forty-five Lemurs.
 *
 * Nothing here is a new rule. The cypher total is the cypher's own (AQ is
 * attested for the CCRU circle); landing a total on a zone by its digital
 * root is this site's reading, marked experimental on the page; the Lemur
 * for a pair of zones, and everything said about it, is CCRU's own.
 */

/** The cypher the CCRU circle used, so it is picked first: 0–9 as themselves, A = 10 to Z = 35. */
export const AQ = "Alphanumeric Qabbala";
export const NAME_MAX = 200;

export type Decoded = {
  text: string;
  /** a run of digits is traced as that number, not summed in the cypher */
  number: boolean;
  value: number;
  steps: { from: string; to: number }[];
  zone: number;
};

export type Problem = { error: string };

/** One name, phrase or number: its value and the zone it lands on; a problem for the field; null for nothing typed. */
export function decodeOne(raw: string, cypherName: string): Decoded | Problem | null {
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text) return null;
  if (/^\d+$/.test(text)) {
    const digits = text.replace(/^0+(?=\d)/, "");
    if (digits.length > 15) return { error: "Up to 15 digits." };
    const value = Number(digits);
    return { text, number: true, value, steps: reduceSteps(value), zone: reduce(value) };
  }
  const cy = CYPHER_BY_NAME.get(cypherName);
  if (!cy) return { error: "Pick a cypher." };
  const value = cy.value(text);
  if (value === 0 && cy.breakdown(text).letters === 0) return { error: `No letters ${cy.name} counts.` };
  return { text, number: false, value, steps: reduceSteps(value), zone: reduce(value) };
}

export type Reading =
  /** one name: the zone it lands on, traced */
  | { kind: "one"; a: Decoded; trace: Trace }
  /** two names on one zone: no span, so no Lemur */
  | { kind: "same"; a: Decoded; b: Decoded; zone: number }
  /** two names on two zones: their Lemur, and whether the zones are twins */
  | { kind: "pair"; a: Decoded; b: Decoded; lemur: Lemur; quasi: string; lo: number; hi: number; twins: boolean; current: string | null; difference: number };

export function read(a: Decoded, b: Decoded | null): Reading {
  if (!b) return { kind: "one", a, trace: trace(a.value) };
  if (a.zone === b.zone) return { kind: "same", a, b, zone: a.zone };
  const lo = Math.min(a.zone, b.zone);
  const hi = Math.max(a.zone, b.zone);
  const lemur = lemurFor(lo, hi)!;
  const twins = lo + hi === 9;
  return { kind: "pair", a, b, lemur, quasi: quasiName(lemur), lo, hi, twins, current: twins ? syzygyOf(lo).current : null, difference: hi - lo };
}

/** The reduction as one line: 1998 → 27 → 9. A cypher that counts below zero shows the sign going: −27 → 27 → 9. */
export const chain = (d: Decoded) => [d.value, ...(d.value < 0 ? [Math.abs(d.value)] : []), ...d.steps.map((s) => s.to)].map((n) => n.toLocaleString()).join(" → ");

/** The reduction with its sums, spelled out: 1 + 9 + 9 + 8 = 27, 2 + 7 = 9. */
export const working = (d: Decoded) => (d.value < 0 ? "sign dropped, " : "") + (d.steps.length ? d.steps.map((s) => `${s.from} = ${s.to}`).join(", ") : "a single digit already");
