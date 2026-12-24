/**
 * Whose data this browser's synced stores hold.
 *
 * Birth details, goals and the calculator's history live in the browser and
 * are copied to the signed-in account. Without knowing whose copy the browser
 * holds, the next person to sign in on a shared device had the last person's
 * copy pushed into their account, and a sign-in link someone else sent (a
 * confirmation or magic link for their account) carried this browser's copy
 * into theirs.
 *
 * So each store records the account it last synced with. When a store loads
 * for a signed-in account its copy is either the member's own, or it is
 * foreign: then it is never pushed, and the account's copy replaces it. A
 * copy that nobody has claimed yet (made while signed out) is adopted only
 * when this browser started a sign-in itself within the last day, through
 * the sign-in or sign-up form or a Discord or Google button (noted under
 * INTENT by public/auth/auth.js and, on the site, noteSignInIntent()).
 *
 * Another store's mark for the same account is deliberately NOT taken as
 * proof: every store marks the account it loaded for, all of them load
 * together on sign-in, so the first to finish would vouch for the rest, and
 * a link someone else sent would carry this browser's unclaimed copies into
 * their account. A store that gets its table later than the others (the
 * Log) is covered instead by claiming its copy while the table is missing
 * (src/lib/account-lists/sync.ts) and by running the table's migration
 * before the code that uses it goes live.
 */

export type LocalStore = "birth" | "planner" | "history" | "dex" | "dates" | "reports" | "log" | "saved";

const OWNER = (store: LocalStore) => `cyphers.owner.${store}.v1`;
/** Written by public/auth/auth.js when this browser starts a sign-in: a time in ms. */
const INTENT = "cyphers.signin.intent.v1";
const INTENT_MS = 24 * 60 * 60 * 1000;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function signInStartedHere(): boolean {
  const at = Number(read(INTENT));
  return Number.isFinite(at) && at > 0 && Date.now() - at < INTENT_MS;
}

/** Notes that this browser is starting a sign-in itself (a form or button here), so a copy kept while signed out is adopted by the account that results. Same key auth.js writes. */
export function noteSignInIntent(): void {
  try {
    window.localStorage.setItem(INTENT, String(Date.now()));
  } catch {
    // without storage there is no copy to adopt
  }
}

/**
 * "own" when the store's copy may be merged into and pushed to this account;
 * "foreign" when it must not be: the account's copy replaces it instead.
 *
 * `hasLocal` says whether the browser holds anything (nothing is nobody's to
 * leak). `syncedBefore` says whether the store had synced before owners were
 * recorded, which counts as the member's own the first time.
 */
export function claimLocal(store: LocalStore, uid: string, opts: { hasLocal: boolean; syncedBefore?: boolean }): "own" | "foreign" {
  const owner = read(OWNER(store));
  if (owner === uid) return "own";
  if (owner) return "foreign";
  if (!opts.hasLocal || opts.syncedBefore || signInStartedHere()) return "own";
  return "foreign";
}

/** Records that the store's copy is now this account's: after it has loaded and settled. */
export function markLocalOwner(store: LocalStore, uid: string): void {
  try {
    window.localStorage.setItem(OWNER(store), uid);
  } catch {
    // without storage nothing outlives the page, so nothing can be carried over
  }
}
