"use client";

import { shrinkImage } from "@/lib/community/image";
import { PictureHeld, uploadPicture } from "@/lib/uploads/client";
import { call, callMade, NotSetUp } from "./api";

/*
 * Stories: 24-hour status and photo posts (migration
 * 20261216020000_social_stories.sql). Every call is a database function;
 * the tables are closed to the browser. A photo is checked and cleaned by
 * /api/upload/image (kind "story") before story_post will take it.
 *
 * Ring ordering stays local. The author can see unique viewers while a story is live.
 */
export type Viewer = { id: string; name: string | null; avatar: string | null; heart: boolean };
export const STORY_CHANGE = "cyphers:story-change";
function notifyStoryChange() {
  window.dispatchEvent(new Event(STORY_CHANGE));
  try { localStorage.setItem(STORY_CHANGE, String(Date.now())); } catch { /* local only */ }
}

export type Story = {
  id: string;
  user_id: string;
  author_name: string | null;
  author_avatar: string | null;
  friend: boolean;
  mine: boolean;
  body: string | null;
  photo_url: string | null;
  bg: Background;
  audience: "members" | "friends";
  created_at: string;
  expires_at: string;
  /** Hidden from everyone else while a moderator looks (only ever true on your own). */
  held: boolean;
};

/** One member's stories, oldest first, the way they play. */
export type StoryGroup = {
  userId: string;
  name: string;
  avatar: string | null;
  friend: boolean;
  mine: boolean;
  stories: Story[];
};

export const MAX_WORDS = 200;
/** How long one story stays on screen, in seconds. */
export const STORY_SECONDS = 6;

/**
 * A comment under a story (20261223210000_social_round.sql). Everybody who
 * can see the story sees them. `can_remove`: your own, anybody's under your
 * own story, or an administrator's call.
 */
export type StoryComment = {
  id: string;
  user_id: string;
  name: string | null;
  avatar: string | null;
  body: string;
  created_at: string;
  mine: boolean;
  can_remove: boolean;
};
export const MAX_COMMENT = 140;
/** The database answers with the newest this many. */
export const COMMENTS_SHOWN = 100;
/** What the database will keep of a comment: one line, single spaces. */
export const tidyComment = (text: string) => text.replace(/[\s\p{Cc}]+/gu, " ").trim();

/** The backgrounds a words-only story can have. The database checks the same list. */
export const BACKGROUNDS = [
  { key: "night", label: "Night" },
  { key: "ice", label: "Ice" },
  { key: "silver", label: "Silver" },
  { key: "sea", label: "Sea" },
  { key: "gold", label: "Gold" },
  { key: "rose", label: "Rose" },
] as const;
export type Background = (typeof BACKGROUNDS)[number]["key"];

const PHOTO_TYPES = /^image\/(png|jpeg|webp)$/;

async function postJson<T = unknown>(url: string, body: object): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || "That did not work. Try again.");
  return data;
}

export const stories = {
  heart: (target: string, desired: boolean | null) => call<boolean | null>("story_heart", { target, desired }),
  opened: (target: string) => call<void>("story_open", { target }),
  viewers: (target: string) => call<Viewer[]>("story_viewers", { target }),
  liveUntil: (author: string | null) => call<string | null>("story_live_until", { author }),
  feed: () => call<Story[] | null>("stories_feed", { lim: 200 }).then((r) => r ?? []),
  /** Oldest first. Throws NotSetUp where the database has no comments under stories yet. */
  comments: (story: string) => call<StoryComment[] | null>("story_comments_list", { story }).then((r) => r ?? []),
  /** Say something under a story: resolves to the comment's id, or throws the reason it was refused. */
  comment: (story: string, words: string) => callMade("story_comment_add", { story, words }),
  uncomment: (comment: string) => call<void>("story_comment_remove", { comment }),
  /** When a story of one's own went up, by the database's clock: post() only answers with its id. */
  timeOf: async (id: string) => (await stories.feed()).find((s) => s.id === id)?.created_at,
  /** The same for a comment under a story. */
  commentedAt: async (story: string, comment: string) => (await stories.comments(story)).find((c) => c.id === comment)?.created_at,

  /** Post a story: words, a photo, or both. The photo is shrunk here, then checked and cleaned by the server. */
  async post(opts: { words: string; file: File | null; bg: Background; audience: "members" | "friends" }): Promise<string> {
    const words = opts.words.trim();
    if (!words && !opts.file) throw new Error("Add a photo or write something.");
    if (words.length > MAX_WORDS) throw new Error(`Keep it under ${MAX_WORDS} characters.`);
    let photo: { url: string; path: string } | null = null;
    if (opts.file) {
      if (!PHOTO_TYPES.test(opts.file.type)) throw new Error("Use a JPEG, PNG or WebP photo.");
      const { blob } = await shrinkImage(opts.file, 1600);
      try {
        photo = await uploadPicture("story", blob);
      } catch (e) {
        // story photos are never held for review: a borderline one is refused
        if (e instanceof PictureHeld) throw new Error("This photo can't be used for a story.");
        throw e;
      }
    }
    // if the story is refused, an uploaded photo is left with no story; the
    // daily clean-up deletes it (only the server may delete story photos)
    const id = await callMade("story_post", { words: words || null, photo: photo?.url ?? null, background: opts.bg, who: opts.audience });
    notifyStoryChange();
    return id;
  },

  /** Take your own story down; the server deletes its photo (or keeps it privately while a moderator looks). */
  async remove(id: string): Promise<void> {
    await postJson("/api/stories/delete", { id });
    notifyStoryChange();
  },

  /** Report another member's story. Resolves to a message fit to show. */
  async report(id: string, reason: string, detail: string | null): Promise<string> {
    const { result } = await postJson<{ result?: string }>("/api/stories/report", { id, reason, detail });
    if (result === "duplicate") return "You have already reported this story.";
    if (result === "limit") return "That is a lot of reports for now. Try again later.";
    return "Reported. A moderator will look at it.";
  },
};

let takes: Promise<boolean> | null = null;
/** Whether the database takes comments under stories yet (20261223210000_social_round.sql). Asked once, about a story that isn't there. */
export const takesComments = () =>
  (takes ??= stories.comments("00000000-0000-0000-0000-000000000000").then(
    () => true,
    (e) => {
      // a lost network is no answer: ask again next time
      if (!(e instanceof NotSetUp)) takes = null;
      return false;
    },
  ));

/**
 * Stories by member: yours first, then everyone with something you have not
 * seen (friends before others, newest first), then the ones you have seen.
 */
export function groupStories(rows: Story[], seen: ReadonlySet<string>): StoryGroup[] {
  const by = new Map<string, StoryGroup>();
  for (const r of [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    let g = by.get(r.user_id);
    if (!g) {
      g = { userId: r.user_id, name: r.author_name ?? "A member", avatar: r.author_avatar, friend: r.friend, mine: r.mine, stories: [] };
      by.set(r.user_id, g);
    }
    g.stories.push(r);
  }
  const latest = (g: StoryGroup) => g.stories[g.stories.length - 1].created_at;
  const fresh = (g: StoryGroup) => g.stories.some((s) => !seen.has(s.id));
  return [...by.values()].sort((a, b) => {
    if (a.mine !== b.mine) return a.mine ? -1 : 1;
    if (fresh(a) !== fresh(b)) return fresh(a) ? -1 : 1;
    if (a.friend !== b.friend) return a.friend ? -1 : 1;
    return latest(b).localeCompare(latest(a));
  });
}

// ---- seen, on this device only ----------------------------------------------

const SEEN_KEY = "cyphers.stories.seen.v1";
let seenCache: Map<string, number> | null = null;
let seenVersion = 0;
const seenListeners = new Set<() => void>();

function loadSeen(): Map<string, number> {
  if (seenCache) return seenCache;
  const now = Date.now();
  const out = new Map<string, number>();
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}") as Record<string, unknown>;
    for (const [id, until] of Object.entries(raw)) if (typeof until === "number" && until > now) out.set(id, until);
  } catch {
    // a broken entry is the same as none
  }
  seenCache = out;
  return out;
}

/** The ids of stories seen on this device that are still up. */
export function seenIds(): ReadonlySet<string> {
  if (typeof window === "undefined") return new Set();
  return new Set(loadSeen().keys());
}

/** Mark a story seen until it comes down. */
export function markSeen(story: Pick<Story, "id" | "expires_at">): void {
  const map = loadSeen();
  if (map.has(story.id)) return;
  map.set(story.id, Date.parse(story.expires_at) || Date.now() + 86_400_000);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(Object.fromEntries(map)));
  } catch {
    // private mode or full: the ring stays lit, nothing worse
  }
  seenVersion += 1;
  for (const fn of seenListeners) fn();
}

/** For useSyncExternalStore: re-render when a story is marked seen. */
export function subscribeSeen(fn: () => void): () => void {
  seenListeners.add(fn);
  return () => seenListeners.delete(fn);
}
export const seenSnapshot = () => seenVersion;
export const seenServerSnapshot = () => -1;
