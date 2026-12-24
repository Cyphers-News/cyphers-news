import { badges } from "@/components/community/badges-store";
import { socialNotices } from "./api";
import { earned, lineFor, type Earned } from "./points-line";

/*
 * Thanks earned, said at once:
 *
 *   sayEarned(at)
 *
 * Call it once, after something a member wrote has gone up: a post, a story,
 * a comment, a note. `at` is the new row's created_at as the database gave
 * it, or a promise of it where only an id came back. When the database paid
 * for it, the member sees how much (components/community/EarnedPop.tsx) and
 * the bell in the top bar rings. When it did not, or `at` is not known,
 * nothing is said: nobody is told of Thanks they did not get. The count on
 * the bell is brought up to date either way, so it takes the place of
 * badges.refresh(). There is nothing to wait for, and it never throws.
 */
export function sayEarned(at: string | null | undefined | Promise<string | null | undefined>): void {
  badges.refresh();
  void tell(at).catch(() => undefined);
}

/** What was earned, and when it came up here (performance.now()). */
export type Win = Earned & { line: string; came: number };

let win: Win | null = null;
/** The last line shown: two things that went up together find the same one. */
let told = "";
const listeners = new Set<() => void>();

/** For useSyncExternalStore. */
export const earnedNow = () => win;
export function onEarned(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function closeEarned(): void {
  show(null);
}
function show(next: Win | null) {
  if (win === next) return;
  win = next;
  for (const fn of listeners) fn();
}

/** The bell in the top bar listens for this on its window (components/TopBar.tsx). */
export const BELL_RINGS = "cyphers:bell-rings";

async function tell(at: Parameters<typeof sayEarned>[0]) {
  const when = await at;
  if (!when) return;
  // rung a moment ago, it is among the first: a few more are asked for in case others rang with it
  const line = lineFor(await socialNotices.list(12), when);
  if (!line || line.created_at === told) return;
  const what = earned(line.detail);
  if (!what.got) return;
  told = line.created_at;
  show({ ...what, line: line.created_at, came: performance.now() });
  window.dispatchEvent(new Event(BELL_RINGS));
  // a page open in the panel over the calculator: its bell is in the bar outside
  if (window.parent !== window) {
    try {
      window.parent.dispatchEvent(new Event(BELL_RINGS));
    } catch {
      /* a foreign frame */
    }
  }
}
