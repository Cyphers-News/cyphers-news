import { CYPHERS, DEFAULT_SET } from "./engine";

/** A starter pack: a named set of cyphers to switch to in one press. "custom" is the set a member put together themselves. */
export type Pack = "base4" | "ccru" | "custom";

/**
 * The CCRU pack: the eight the original calculator at ciphers.news opens
 * with, except Ordinal, swapped for Based Atlanteanism Denovated so the
 * pack starts with Alphanumeric Qabbala (the list shows in its own order,
 * where Ordinal leads). Not the CCRU category: Satanic Gematria is in it. Kept in step with
 * ccruSwitchSet in public/calc/calc.js.
 */
export const CCRU_SET: string[] = ["Alphanumeric Qabbala", "Numeric QWERTY", "QWERTY", "Synx", "Satanic Gematria", "Based Atlanteanism", "Based Atlanteanism Denovated", "Standard"].filter((n) =>
  CYPHERS.some((c) => c.name === n),
);

export const PACKS: { id: Exclude<Pack, "custom">; label: string; set: string[] }[] = [
  { id: "base4", label: "Base-4", set: DEFAULT_SET },
  { id: "ccru", label: "CCRU", set: CCRU_SET },
];

export const PACK_LABEL: Record<Pack, string> = { base4: "Base-4", ccru: "CCRU", custom: "Custom" };

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && b.every((n) => a.includes(n));

/** The pack after `cur` when the button is pressed again: Base-4, CCRU, then Custom when there is one, and round. */
export function nextPack(cur: Pack, hasCustom: boolean): Pack {
  const order: Pack[] = hasCustom ? ["base4", "ccru", "custom"] : ["base4", "ccru"];
  return order[(order.indexOf(cur) + 1) % order.length];
}

/** Which pack the set on is: a named one when it matches exactly, otherwise custom. */
export function packOf(enabled: readonly string[]): Pack {
  for (const p of PACKS) if (sameSet(enabled, p.set)) return p.id;
  return "custom";
}
