import type { Post } from "@/lib/community/posts";

export const reactions = [
  ["💚", "Like"],
  ["🔥", "Fire"],
  ["🤯", "Mind blown"],
  ["👁️", "I see it"],
  ["😂", "Funny"],
  ["🛸", "Out there"],
] as const;
export type Note = { id: string; body: string; at: string; parent?: string; heart?: boolean };
export type Activity = { repostedAt?: number; reaction?: number; saved?: boolean; vote?: number; notes?: Note[] };
export type Entry = Post & { choices?: string[]; quote?: string; url?: string; local?: boolean };
export type Review = { entries: Entry[]; activity: Record<string, Activity> };
export function webLink(value: string) {
  try {
    const url = new URL(value);
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url;
  } catch {
    /* Incomplete URL */
  }
  return null;
}

export function readReview(key: string): Review {
  try {
    const stored = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (Array.isArray(stored?.entries) && stored.activity) return stored;
  } catch {
    /* Storage may be unavailable. */
  }
  return { entries: [], activity: {} };
}

export function readActivity(store: Review, uid: string, id: string): Activity {
  if (store.activity[id]) return store.activity[id];
  // Preserve comments and likes from the earlier local feedback test.
  try {
    const old = JSON.parse(sessionStorage.getItem("cyphers.preview.feedback." + uid + "." + id) ?? "null");
    if (Array.isArray(old?.replies))
      return {
        reaction: old.liked ? 0 : undefined,
        notes: old.replies
          .map((r: { id: string; body: string; created_at: string }) => ({ id: r.id, body: r.body, at: r.created_at }))
          .reverse(),
      };
  } catch {
    /* Nothing to restore. */
  }
  return {};
}
