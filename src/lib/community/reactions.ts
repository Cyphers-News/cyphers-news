import type { EmojiCount } from "./sync-details";
import { reactionKey, type MessageReaction } from "./types.ts";

/*
 * What stands in the reaction boxes: on messages (ReactionBoxes.tsx) and on
 * Sync's posts and comments (SyncReactions.tsx).
 */

/** With the viewer's own given or taken back; the same when it was so already. */
export function bump(list: MessageReaction[] = [], key: string, on: boolean): MessageReaction[] {
  const had = list.find((r) => r.key === key);
  if (!had) return on ? [...list, { key, count: 1, mine: true }] : list;
  if (had.mine === on) return list;
  return list.map((r) => (r === had ? { key, count: r.count + (on ? 1 : -1), mine: on } : r)).filter((r) => r.count > 0);
}

/** One press on Sync: `at` is when the database had it, Infinity while it is on its way. */
export type Press = { key: string; on: boolean; at: number };

/** Those so far with one more: only the last word on each emoji counts. */
export const press = (had: Press[], next: Press): Press[] => [...had.filter((p) => p.key !== next.key), next];

/**
 * What one member pressed on one post or comment: `pressed` shows over the
 * database's counts, `saved` is the last press on each emoji that got there,
 * `saving` the one on its way.
 */
export type Own = { pressed: Press[]; saved: Map<string, Press>; saving: Map<string, Promise<void>> };
export const nothing = (): Own => ({ pressed: [], saved: new Map(), saving: new Map() });

/**
 * One more press. It shows at once and is saved behind the one before it on
 * the same emoji, or a heart taken back at once could overtake itself. When
 * that fails, what was last saved stands again, and this rejects with why.
 */
export async function send(own: Own, key: string, on: boolean, save: () => Promise<void>, show: (pressed: Press[]) => void): Promise<void> {
  const put = (next: Press[]) => show((own.pressed = next));
  const mine: Press = { key, on, at: Infinity };
  put(press(own.pressed, mine));
  const before = own.saving.get(key)?.catch(() => undefined);
  const sent = Promise.resolve(before).then(save);
  own.saving.set(key, sent);
  try {
    await sent;
    const done = { ...mine, at: performance.now() };
    own.saved.set(key, done);
    put(own.pressed.map((p) => (p === mine ? done : p)));
  } catch (e) {
    const was = own.saved.get(key);
    put(own.pressed.flatMap((p) => (p !== mine ? [p] : was ? [was] : [])));
    throw e;
  }
}

/**
 * What to show on Sync: what the database counted, with what the viewer
 * pressed since, each emoji in the place it has had. The heart on a post is
 * its like; one that was given there as an emoji, from before that, counts
 * as a heart too.
 */
export function given(counts: EmojiCount[], like: { liked: boolean; likes: number } | undefined, since: Press[], places: string[]): MessageReaction[] {
  const by = new Map<string, MessageReaction>();
  if (like?.likes) by.set("heart", { key: "heart", count: like.likes, mine: like.liked });
  for (const { emoji, total, mine } of counts) {
    const key = reactionKey(emoji);
    const had = by.get(key);
    // the viewer's own two are one
    by.set(key, had ? { key, count: had.count + total - (had.mine && mine ? 1 : 0), mine: had.mine || mine } : { key, count: total, mine });
  }
  const place = (r: MessageReaction) => (places.includes(r.key) ? places.indexOf(r.key) : places.length);
  return since.reduce((list, p) => bump(list, p.key, p.on), [...by.values()]).sort((a, b) => place(a) - place(b));
}
