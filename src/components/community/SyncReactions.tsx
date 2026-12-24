"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { given, nothing, send, type Own, type Press } from "@/lib/community/reactions";
import { saveReaction, type EmojiCount } from "@/lib/community/sync-details";
import { reactionKey } from "@/lib/community/types";
import { ReactionBoxes } from "./ReactionBoxes";

const none: EmojiCount[] = [];
/** Offered first. A post has its heart in the bar already. */
const FIRST = ["🔥", "😂", "🤯", "👀", "👍", "💯"].map(reactionKey);
const FIRST_ON_COMMENTS = ["❤️", "🔥", "😂", "🤯", "👀", "👍"].map(reactionKey);

/** What was pressed here, by member and post or comment. Not kept on the page: a comment that is hidden and shown again still has what it was just given, and hears how that ended. */
const own = new Map<string, Own>();
const unpressed: Press[] = [];
const watching = new Set<() => void>();
const watch = (changed: () => void) => {
  watching.add(changed);
  return () => void watching.delete(changed);
};
const tell = () => watching.forEach((changed) => changed());

/**
 * The reactions on a post or a comment on Sync, several from one member. A
 * press shows at once and is saved behind it; when the database says no, it
 * goes back and says why. `since` is when `counts` and `like` were asked for:
 * what was pressed after that is newer than what they say.
 */
export function SyncReactions({
  id,
  userId,
  counts = none,
  like,
  since = 0,
  lead,
}: {
  id: string;
  userId: string;
  counts?: EmojiCount[];
  /** A post's likes: they are its hearts. A comment has none, and a heart on it is an emoji like any other. */
  like?: { liked: boolean; likes: number };
  since?: number;
  lead?: ReactNode;
}) {
  const name = `${userId} ${id}`;
  const pressed = useSyncExternalStore(watch, () => own.get(name)?.pressed ?? unpressed, () => unpressed);
  /** The boxes keep their places: a new one goes to the end, never under a finger. */
  const [places, setPlaces] = useState<string[]>([]);

  const list = given(counts, like, pressed.filter((p) => p.at > since), places);
  const added = list.map((r) => r.key).filter((key) => !places.includes(key));
  if (added.length) setPlaces([...places, ...added]);

  function react(key: string, on: boolean) {
    const mine = own.get(name) ?? nothing();
    own.set(name, mine);
    return send(mine, key, on, () => saveReaction({ id, userId, comment: !like, key, on }), tell);
  }

  return <ReactionBoxes post={!!like} sync lead={lead} list={list} quick={() => (like ? FIRST : FIRST_ON_COMMENTS)} onReact={react} />;
}
