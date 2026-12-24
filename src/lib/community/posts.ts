"use client";

import type { Tag } from "./mentions";
import {syncDetails,type SyncDetails} from "./sync-details";
import { supabaseBrowser } from "@/lib/supabase/client";
import { shrinkImage } from "@/lib/community/image";
import { extrasOf, type Extra, type NewExtra } from "@/lib/community/extras";
import { members } from "@/lib/community/api";
import { newestUnder, PEEKS, READ_AHEAD } from "@/lib/community/peeks";
import { namesFor, type Who } from "@/lib/community/profile-extras";
import { uploadPicture } from "@/lib/uploads/client";
import { piecesOf } from "@/lib/community/hashtags";

/*
 * Updates: a member's short posts, a line of text, a photo, or both. They
 * live in public.posts (supabase/migrations/20261213190000_posts_and_links.sql):
 * every member reads every post, a member writes and deletes only their own.
 * The photo goes in the avatars bucket under the member's own folder, in
 * posts/, which the avatar housekeeping leaves alone. Names come through
 * member_profile, so a private member's post still says "A member".
 * A post can also carry a find from the Log, a link or a video
 * (extras.ts): sync_post() makes those, and the feed asks what each carries.
 */

// Explicitly opt into tab-only interactions while reviewing the feed locally.
export const previewFeedback = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_LOCAL_FEEDBACK === "1";

type Feedback = { likes: number; liked: boolean; comments: number };
export type Post = SyncDetails & {
  mentions?: Tag[];
  feedback?: Feedback;
  feed_at?: string;
  shared_by?: string | null;
  shared_name?: string;
  reposted?: boolean;
  original?: Post | null;
  /** What it carries besides its words and photo. A video's still picture is the post's photo_url. */
  extra?: Extra;
  /** Its newest comments, to be seen before anybody opens them. Not there when they could not be read. */
  peeks?: Peek[];
  /** Who wrote each of its comments of the last day, as far as they were read: a member is only paid for so many. */
  lately?: string[];
  /** When it was asked for (performance.now()): what somebody did here since then is newer than what it says. */
  asked?: number;
  id: string;
  user_id: string;
  body: string;
  photo_url: string | null;
  created_at: string;
  author_name: string;
  author_avatar: string | null;
};

type Row = Pick<Post, "id" | "user_id" | "body" | "photo_url" | "created_at">;
/** A comment, with who said it. */
export type Peek = Omit<Row, "photo_url"> & Who & { photo_url?: string | null };

const BUCKET = "avatars";
const COLUMNS = "id, user_id, body, photo_url, created_at, mentions";

/** A piece of text as a LIKE pattern fragment: its own %, _ and \ made literal. */
const likeSafe = (t: string) => t.replace(/[\\%_]/g, (c) => `\\${c}`);

/** The longest update. */
export const MAX_POST = 1000;

/** What the feed knows of some posts' comments before anybody opens them, by post. */
export type Peeks = Map<string, Pick<Post, "peeks" | "lately">>;
/** How long the posts wait for their newest comments, so that these don't push the page about a moment later. */
const PATIENCE = 300;
/** How long a commenter's name is good for. A live feed asks every half minute, and one question a name adds up. */
const NAME_KEPT = 10 * 60_000;
/** Those names, by who asked and who it is: a private member's is not for everyone. */
const met = new Map<string, Who & { at: number }>();

/**
 * Why Sync did not take some words, fit to show: the database's own reasons,
 * with the ones that puzzle people put plainly. `out` is what to do about a
 * web address in the words, `press` the button to press again.
 */
export function whyRefused(e: { code?: string; message: string }, { out = "Take it out and send it again.", press = "Post" } = {}): string {
  const why = e.message;
  if (/failed to fetch|load failed|network/i.test(why)) return `That did not reach Sync. Check your connection and press ${press} again.`;
  // logged out in another tab, or for too long: the database then knows nobody here
  if (/jwt|permission denied/i.test(why)) return `Your log-in ran out. Log in again, then press ${press}.`;
  if (/row-level security/i.test(why)) return "Your account can't do that right now. Reload the page and try again.";
  if (/links are not allowed/i.test(why)) return `A web address can't go in the words. ${out}`;
  // the chat rules take "saw this on TikTok" for a wish to talk there instead
  if (/moving to another app/i.test(why)) return `The words can't name some other apps, such as TikTok or Instagram. Take the name out and press ${press} again.`;
  return why;
}

/** True when the posts table is not there yet. */
export function postsMissing(message: string): boolean {
  return /relation .*posts.* does not exist|schema cache|not available right now|could not find the table/i.test(message);
}

async function withAuthors(rows: Row[]): Promise<Post[]> {
  const who = await namesFor([...new Set(rows.map((r) => r.user_id))]);
  return rows.map((r) => ({
    ...r,
    author_name: who.get(r.user_id)?.name ?? "A member",
    author_avatar: who.get(r.user_id)?.avatar ?? null,
  }));
}

/** Who commented, as `viewer` may see them. Their own name and picture are asked for every time: they may have just changed them. */
async function commenters(ids: string[], viewer: string): Promise<Map<string, Who>> {
  const who = new Map<string, Who>();
  await Promise.all(
    [...new Set(ids)].map(async (id) => {
      const had = met.get(viewer + id);
      if (had && had.at > Date.now() - NAME_KEPT) return who.set(id, { name: had.name, avatar: had.avatar });
      // one that could not be asked for is not remembered as nobody
      const m = await members.profile(id).catch(() => undefined);
      if (m === undefined) return;
      const found = { name: m?.display_name ?? "A member", avatar: m?.avatar ?? null };
      who.set(id, found);
      if (id !== viewer) met.set(viewer + id, { ...found, at: Date.now() });
    }),
  );
  return who;
}

/**
 * The newest comments under each of these posts; `authors` are the names the
 * page asks for anyway, so only the others are asked for here. Null when they
 * can't be read: the posts do without.
 */
async function peeksFor(ids: string[], authors: Promise<Map<string, Who>>, viewer: string): Promise<Peeks | null> {
  try {
    const under = await newestUnder(ids, async (some) => {
      const { data, error } = await supabaseBrowser()
        .from("sync_comments")
        .select("id, post_id, user_id, body, photo_url, created_at")
        .in("post_id", some)
        .order("created_at", { ascending: false })
        .order("id")
        .limit(READ_AHEAD);
      if (error) throw error;
      return data as (Row & { post_id: string })[];
    });
    const known = await authors;
    const others = await commenters([...under.values()].flatMap((rows) => rows.slice(0, PEEKS)).flatMap((c) => (known.has(c.user_id) ? [] : [c.user_id])), viewer);
    const named = (c: Row): Peek => ({ ...c, ...(known.get(c.user_id) ?? others.get(c.user_id) ?? { name: "A member", avatar: null }) });
    const dayAgo = Date.now() - 86_400_000;
    return new Map(
      [...under].map(([id, rows]) => [id, { peeks: rows.slice(0, PEEKS).map(named), lately: rows.flatMap((c) => (Date.parse(c.created_at) > dayAgo ? [c.user_id] : [])) }]),
    );
  } catch {
    return null;
  }
}

function storagePath(url: string): string | null {
  const i = url.indexOf(`/object/public/${BUCKET}/`);
  return i < 0 ? null : decodeURIComponent(url.slice(i + `/object/public/${BUCKET}/`.length));
}

export const posts = {
  /**
   * Newest first; `before` pages on from the last row's created_at; `author`
   * keeps to one member; `tag` to the posts carrying that hashtag (found by
   * the text, then checked as a whole tag, so #truth does not bring #truthful);
   * `text` to the posts containing those words. With `later` the posts don't
   * wait for comments that are slow to come: it is called with those, and
   * with the `asked` of the posts they belong to. `viewer` is who is looking.
   */
  async list(
    opts: {
      postId?: string;
      author?: string | null;
      before?: string | null;
      limit?: number;
      tag?: string | null;
      text?: string | null;
      viewer?: string;
      later?: (asked: number, found: Peeks) => void;
    } = {},
  ): Promise<Post[]> {
    let q = supabaseBrowser()
      .from("posts")
      .select(COLUMNS)
      .order("created_at", { ascending: false })
      .limit(opts.limit ?? 20);
    if (opts.postId) q = q.eq("id", opts.postId);
    if (opts.author) q = q.eq("user_id", opts.author);
    if (opts.before) q = q.lt("created_at", opts.before);
    if (opts.tag) q = q.ilike("body", `%#${likeSafe(opts.tag)}%`);
    if (opts.text) q = q.ilike("body", `%${likeSafe(opts.text)}%`);
    const asked = performance.now();
    const { data, error } = previewFeedback
      ? await q
      : await supabaseBrowser().rpc("sync_feed", {
          member_id: opts.author ?? null,
          older_than: opts.before ?? null,
          page_size: opts.limit ?? 20,
          single_id: opts.postId ?? null,
          search_term: opts.tag ? "#" + opts.tag : opts.text || null,
        });
    if (error) throw new Error(error.message);
    type FeedRow = Row & { feed_at?: string; shared_by?: string | null; reposted?: boolean; original?: Row | null };
    let rows = (data ?? []) as FeedRow[];
    if (opts.tag) rows = rows.filter((r) => piecesOf(r.body).some((p) => typeof p !== "string" && p.tag === opts.tag));
    if (!rows.length) return [];
    if (previewFeedback) return withAuthors(rows);
    const ids = rows.flatMap((r) => [
      r.user_id,
      ...(r.shared_by ? [r.shared_by] : []),
      ...(r.original ? [r.original.user_id] : []),
    ]);
    // One batch per page. Keep posts readable during a staged migration.
    const tagged = rows.flatMap((r) => [r, r.original]).filter((r) => r?.body.includes("@")).map((r) => r!.id);
    const authors = namesFor(ids);
    // a post by itself has its comments open
    const ahead = opts.postId ? null : peeksFor(rows.map((r) => r.id), authors, opts.viewer ?? "");
    const [who, result, details, tags, extras] = await Promise.all([
      authors,
      supabaseBrowser().rpc("sync_feedback", { ids: rows.map((r) => r.id) }),
      syncDetails(rows.map(r=>r.id)),
      tagged.length ? supabaseBrowser().from("posts").select("id, mentions").in("id", tagged) : null,
      extrasOf(rows.flatMap((r) => (r.original ? [r.id, r.original.id] : [r.id]))),
    ]);
    const { later } = opts;
    const peeks = later && ahead ? await Promise.race([ahead, new Promise<undefined>((r) => setTimeout(r, PATIENCE))]) : await ahead;
    // a moment after they came, so never before the posts themselves are on the page
    if (later && peeks === undefined) void ahead?.then((found) => found && setTimeout(() => later(asked, found)));
    const byPost = new Map<string, Tag[]>((tags?.data ?? []).map((r: { id: string; mentions: Tag[] }) => [r.id, r.mentions]));
    const signed = (r: Row) => ({
      mentions: byPost.get(r.id),
      extra: extras.get(r.id),
      ...r,
      author_name: who.get(r.user_id)?.name ?? "A member",
      author_avatar: who.get(r.user_id)?.avatar ?? null,
    });
    const posts: Post[] = rows.map((r) => ({
      ...signed(r),
      ...details.get(r.id),
      asked,
      ...peeks?.get(r.id),
      shared_name: r.shared_by ? who.get(r.shared_by)?.name : undefined,
      original: r.original ? signed(r.original) : null,
    }));
    if (result.error) return posts;
    const stats = new Map((result.data as (Feedback & { post_id: string })[]).map((r) => [r.post_id, r]));
    return posts.map((p) => ({ ...p, feedback: stats.get(p.id) }));
  },

  /** The words of the newest posts from the last `days` days, up to `limit`, for the trending tags; no names needed. */
  async recentText(days = 7, limit = 200): Promise<{ user_id: string; body: string }[]> {
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const { data, error } = await supabaseBrowser()
      .from("posts")
      .select("user_id, body")
      .gte("created_at", since)
      .like("body", "%#%")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []) as { user_id: string; body: string }[];
  },

  /**
   * Publish an update: text, a picture, or both, and what it carries (a
   * find, a link or a video; a video's picture is its own still). The
   * picture is shrunk in the browser first.
   */
  async create(userId: string, body: string, file: File | null, mentions: Tag[] = [], extra: NewExtra | null = null): Promise<Post> {
    const text = body.trim();
    if (!text && !file && !extra) throw new Error("Write something or add a picture.");
    if (text.length > MAX_POST) throw new Error(`Keep it under ${MAX_POST} characters.`);
    const sb = supabaseBrowser();
    let photo_url: string | null = null;
    let path: string | null = null;
    if (file) {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error("Use a PNG, JPEG, WebP or GIF.");
      const { blob } = await shrinkImage(file, 1600);
      // checked, cleaned and moderated on the server before it is stored
      const stored = await uploadPicture("post", blob);
      path = stored.path;
      photo_url = stored.url;
    }
    if (extra) {
      const { data, error } = await sb.rpc("sync_post", { words: text, photo: photo_url, tags: mentions, ...extra });
      if (error || !data) {
        if (path) void sb.storage.from(BUCKET).remove([path]);
        throw new Error(
          !error
            ? "That did not post. Try again."
            : /could not find the function|schema cache/i.test(error.message)
              ? "Links and videos are not switched on yet. Post your words on their own for now."
              : whyRefused(error, { out: "Use + Link for one from YouTube, X or Instagram." }),
        );
      }
      // it is up whatever happens now: when it cannot be read back, it is shown without its card
      const id = data as string;
      const made = await posts.list({ postId: id }).catch(() => []);
      if (made[0]) return made[0];
      const row = { id, user_id: userId, body: text, photo_url, created_at: new Date().toISOString() };
      return { ...(await withAuthors([row]))[0], mentions, feedback: { likes: 0, liked: false, comments: 0 } };
    }
    const { data, error } = await sb
      .from("posts")
      .insert({ user_id: userId, body: text, photo_url, mentions })
      .select(COLUMNS)
      .single();
    if (error) {
      if (path) void sb.storage.from(BUCKET).remove([path]);
      throw new Error(whyRefused(error, { out: "Use + Link for one from YouTube, X or Instagram." }));
    }
    return { ...(await withAuthors([data as Row]))[0], feedback: { likes: 0, liked: false, comments: 0 } };
  },

  /** When a post went up, by the database's clock, for where only its id is known: sync_post() and sync_quote() answer with no more. */
  async timeOf(id: string): Promise<string | undefined> {
    const { data } = await supabaseBrowser().from("posts").select("created_at").eq("id", id).maybeSingle();
    return (data as { created_at: string } | null)?.created_at;
  },

  /** Take an update down; its picture goes with it. */
  async remove(post: Post): Promise<void> {
    const sb = supabaseBrowser();
    const { error } = await sb.from("posts").delete().eq("id", post.id);
    if (error) throw new Error(error.message);
    const path = post.photo_url ? storagePath(post.photo_url) : null;
    if (path) void sb.storage.from(BUCKET).remove([path]);
  },
};
