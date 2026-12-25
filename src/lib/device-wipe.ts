/**
 * The personal things this site keeps in the browser's storage. When a
 * member deletes their account, these copies go too, so the next person on
 * a shared computer does not find their birth details, planner, numbers, kept
 * dates, saved readings, journal, Akashic notebook or phrase history. Page choices (theme,
 * rain, sidebar) are not personal and stay.
 *
 * The original calculator keeps the same list in
 * public/auth/profile-features.js (ACCOUNT_DEVICE_KEYS); change both.
 */
export const PERSONAL_DEVICE_KEYS = [
  "cyphers.birth.v1",
  "cyphers.partner.v1",
  "cyphers.people.v1",
  "cyphers.birth.synced.v1",
  "cyphers.planner.v1",
  "cyphers.calc.v1",
  "cyphers.calc.bridge.v1",
  "cyphers.dex.v1",
  "cyphers.dates.v1",
  // brand names out of the calendar's notes, ticked in Colours and not kept yet
  "cyphers.year.ticked.v1",
  "cyphers.reports.v1",
  "cyphers.log.v1",
  "cyphers.saved-phrases.v1",
  "cyphers.akashic.v1",
  "cyphers.brand.v1",
  "cyphers.signin.intent.v1",
  "cyphers.sync.v1",
  // named collections, members hidden from suggestions, whose stories were watched, course progress
  "cyphers.tarot.collections.v1",
  "cyphers.reports.collections.v1",
  "cyphers.sync.hidden.v1",
  "cyphers.stories.seen.v1",
  "cyphers.academy.v1",
  // Encrypt drafts (lyrics, messages), your own Cryptogram cyphers, Legion combos
  "cyphers.encrypt.v1",
  "cyphers.cryptogram.v1",
  "cyphers.legion.combos.v1",
  // films wrapped in the video store without an account, and what was written about them
  "cyphers.movies.v1",
  "userCalcSettings",
  "numogramTraces",
] as const;

/** Prefixes of keys that hold an account id. */
const PERSONAL_PREFIXES = ["cyphers.seen.", "cyphers.owner.", "cyphers.dex.counts.", "frSeen:"];

export function wipeDeviceCopies(store: Pick<Storage, "length" | "key" | "removeItem"> = window.localStorage): number {
  const doomed = new Set<string>(PERSONAL_DEVICE_KEYS);
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k && PERSONAL_PREFIXES.some((p) => k.startsWith(p))) doomed.add(k);
  }
  let n = 0;
  for (const k of doomed) {
    try {
      store.removeItem(k);
      n++;
    } catch {
      // storage refused: nothing more to do
    }
  }
  try {
    window.sessionStorage.removeItem("cyphers.calc.handoff");
  } catch {
    // no session storage
  }
  return n;
}
