/**
 * What the lists in Saved say about themselves, kept apart from the lists so
 * a test can read it (tests/saved-words.test.mjs). Nothing is imported here.
 */

export const count = (n: number) => n.toLocaleString("en-GB");

/**
 * A search in the all-time history, while there are older phrases in the
 * account that are not here yet: how far it has looked, and never that a
 * phrase of yours is not there.
 */
export function lookedSoFar({ found, here, of, looking }: { found: number; here: number; of: number; looking: boolean }): string {
  if (looking) return `Looking further back: ${count(here)} of ${count(of)}…`;
  return `${found ? `${count(found)} found` : "Nothing"} in the newest ${count(here)} of your ${count(of)} phrases.`;
}

/** What can go wrong with the all-time history, which is in the account, said for what was being done. */
export const DID_NOT = {
  load: "Your all-time history did not come.",
  more: "The older phrases did not come.",
  forget: "That phrase was not taken out.",
  enable: "All-time history was not turned on.",
  erase: "All-time history was not turned off.",
};

/** The number typed in the box of My numbers, if it is one that can be caught: whole, of up to 7 digits. */
export function numberIn(typed: string): number | null {
  const t = typed.trim();
  return /^\d{1,7}$/.test(t) ? Number(t) : null;
}

/**
 * Why that box would not take what is in it, said beside it: a button that
 * stays grey gives no reason. The first number has the box to itself; from
 * then on it searches too, where only a number that is too long is a mistake.
 */
export function whyNot(typed: string, first: boolean): string | null {
  const t = typed.trim();
  if (first) return t === "" || numberIn(t) !== null ? null : "A whole number, up to 7 digits.";
  return /^\d{8,}$/.test(t) ? "A number to catch has up to 7 digits." : null;
}
