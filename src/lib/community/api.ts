"use client";

import { supabaseBrowser } from "@/lib/supabase/client";
import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { emptyTally, REACTION_BY_KEY } from "./types";
import type { BoardRow, BoardTop, CypherTagRow, ChatGroup, ChatMessage, ChatThread, ForumMessage, GroupMember, GroupMessage, ForumNotification, ForumTopic, FriendCounts, FriendRow, LeaderRow, MemberCard, MemberProfile, MessageReactions, Page, PhraseNotification, PhraseRow, ProfileSettings, Reaction, ReactionTally, RequestRow, RoleOption, TrendingRow, WeekTop } from "./types";
import { uploadPicture } from "@/lib/uploads/client";

/*
 * Thin wrappers over the shared project's functions and tables. Every call
 * runs as the signed-in member: Row Level Security and the functions' own
 * checks decide what is allowed, and an error here is the database's own
 * message, surfaced as an Error.
 */

type Rpc = Record<string, unknown>;

async function rpc<T>(name: string, args: Rpc = {}): Promise<T> {
  const { data, error } = await supabaseBrowser().rpc(name, args);
  if (error) throw new Error(friendly(error.message));
  return data as T;
}

function friendly(message: string): string {
  if (/not signed in|jwt|not authenticated/i.test(message)) return "Log in to do that.";
  if (/could not find the function|does not exist/i.test(message)) return "That feature is not available right now.";
  if (/failed to fetch|load failed|networkerror/i.test(message)) return "That did not go through. Check your connection and try again.";
  // the same words, or the same GIF, within a minute, in any chat
  if (/you have just sent that/i.test(message)) return "You sent the same thing a moment ago. Add a word, or wait a minute.";
  // what it was about has been deleted (a Lodge message, a chat message), or closed to this member
  if (/row-level security|foreign key constraint/i.test(message)) return "That is not there any more, or it is not open to you.";
  return message;
}

/** The counts of a page of messages (message_reaction_counts, forum_message_reaction_counts), by message, the most given first. */
function fold(rows: { message_id: string; reaction: string; cnt: number; mine: boolean }[] | null): MessageReactions {
  const out: MessageReactions = {};
  for (const r of rows ?? []) (out[r.message_id] ??= []).push({ key: r.reaction, count: r.cnt, mine: r.mine });
  for (const list of Object.values(out)) list.sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1));
  return out;
}

/**
 * Give a message a reaction, or take one back: your own row only. A database
 * from before 20261223210000_social_round.sql knows the four core kinds and
 * turns any other emoji away with a check (23514).
 */
async function reactTo(table: "message_reactions" | "forum_message_reactions", messageId: string, userId: string, key: string, on: boolean) {
  const rows = supabaseBrowser().from(table);
  const { error } = await (on ? rows.insert({ message_id: messageId, user_id: userId, reaction: key }) : rows.delete().eq("message_id", messageId).eq("user_id", userId).eq("reaction", key));
  if (!error || (on && error.code === "23505")) return;
  throw new Error(error.code === "23514" ? "Other emoji are not switched on yet." : friendly(error.message));
}

/** A piece of text as a LIKE pattern fragment: its own %, _ and \ made literal. */
function likeSafe(t: string) {
  return t.replace(/[\\%_]/g, (c) => `\\${c}`);
}

type PhraseFilter = {
  /** A PostgREST or-filter, as `.or()` takes it. */
  or?: string;
  /** The value must be one of these. */
  values?: number[];
  /** The phrase must match every one of these LIKE patterns, case ignored. */
  ilike?: string[];
};
type CountRow = { submission_id: string; heart_count: number; like_count: number; laugh_count: number; ccru_count: number; heart_mine: boolean; like_mine: boolean; laugh_mine: boolean; ccru_mine: boolean };
type TallyRow = { submission_id: string; reaction: string; n: number; mine: boolean };
type ProfileRow = { id: string; display_name: string; avatar: string | null };

/**
 * Every kind's count for some phrases, by id, and which the viewer gave,
 * from phrase_reaction_tally (one row per phrase and kind, any kind). A
 * phrase with no reactions has no entry. Should the function not be there
 * (the database before 20261213000000_more_reactions.sql), the four-column
 * phrase_reaction_counts stands in, so the four old kinds still count.
 */
export async function talliesFor(ids: string[]): Promise<Map<string, ReactionTally>> {
  const out = new Map<string, ReactionTally>();
  if (!ids.length) return out;
  const { data, error } = await supabaseBrowser().rpc("phrase_reaction_tally", { target_ids: ids });
  if (!error) {
    for (const t of (data ?? []) as TallyRow[]) {
      const k = t.reaction as Reaction;
      if (!REACTION_BY_KEY.has(k)) continue;
      const c = out.get(t.submission_id) ?? emptyTally();
      c[k] = t.n;
      if (t.mine) c.mine[k] = true;
      out.set(t.submission_id, c);
    }
    return out;
  }
  if (!/could not find the function|does not exist|schema cache/i.test(error.message)) throw new Error(friendly(error.message));
  for (const c of (await rpc<CountRow[]>("phrase_reaction_counts", { target_ids: ids })) ?? []) {
    const t = emptyTally();
    for (const k of ["heart", "like", "laugh", "ccru"] as const) {
      t[k] = c[`${k}_count`];
      if (c[`${k}_mine`]) t.mine[k] = true;
    }
    out.set(c.submission_id, t);
  }
  return out;
}

/** The four fixed count columns a feed's row carries, from a tally, and the tally itself. */
export function countColumns(t: ReactionTally | undefined) {
  const c = t ?? emptyTally();
  return { heart_count: c.heart, like_count: c.like, laugh_count: c.laugh, ccru_count: c.ccru, heart_mine: !!c.mine.heart, like_mine: !!c.mine.like, laugh_mine: !!c.mine.laugh, ccru_mine: !!c.mine.ccru, tally: c };
}

/** The most further cyphers a phrase can be tagged with; the database holds the same line. */
export const MAX_TAGS = 6;

/** A stored tag list as the page will show it: known cyphers only, each once, a whole number or no value, at most MAX_TAGS. Anything else is dropped. */
export function cleanTags(raw: unknown, primary?: string | null): CypherTagRow[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>(primary ? [primary] : []);
  const out: CypherTagRow[] = [];
  for (const t of raw) {
    if (!t || typeof t !== "object") continue;
    const { cipher, value } = t as { cipher?: unknown; value?: unknown };
    if (typeof cipher !== "string" || !CYPHER_BY_NAME.has(cipher) || seen.has(cipher)) continue;
    seen.add(cipher);
    out.push({ cipher, value: typeof value === "number" && Number.isInteger(value) ? value : null });
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

/**
 * The further cyphers each phrase was tagged with, by id. Empty when the
 * read fails or the database has no tags column yet (before
 * 20261214060000_phrase_cipher_tags.sql): tags are extra, never in the way.
 */
export async function tagsFor(ids: string[]): Promise<Map<string, CypherTagRow[]>> {
  const out = new Map<string, CypherTagRow[]>();
  if (!ids.length) return out;
  const { data, error } = await supabaseBrowser().from("phrase_submissions").select("id,cipher,tags").in("id", ids).not("tags", "is", null);
  if (error) return out;
  for (const r of (data ?? []) as { id: string; cipher: string | null; tags: unknown }[]) {
    const t = cleanTags(r.tags, r.cipher);
    if (t.length) out.set(r.id, t);
  }
  return out;
}

/** A feed's page with every kind counted (its rows carry the four core kinds, the tally adds the rest) and each phrase's further cyphers. Left as it came where either cannot be had. */
async function tallied(page: Page<PhraseRow>): Promise<Page<PhraseRow>> {
  if (!page) return page;
  const ids = (page.rows ?? []).map((r) => r.submission_id);
  const [by, tags] = await Promise.all([talliesFor(ids).catch(() => null), tagsFor(ids)]);
  return { ...page, rows: (page.rows ?? []).map((r) => ({ ...r, ...(by ? { tally: by.get(r.submission_id) ?? emptyTally() } : null), tags: tags.get(r.submission_id) })) };
}

/**
 * One page of published phrases read straight from the phrase table, with
 * the caller's filters, newest first, in the shape the database's own feeds
 * return: the reaction counts and the viewer's own reactions come from
 * talliesFor, the names and pictures from the public profiles. The cursor
 * is the offset into the matches.
 */
async function phraseQuery(filter: PhraseFilter, cursor: unknown, size: number): Promise<Page<PhraseRow>> {
  const from = typeof cursor === "number" ? cursor : 0;
  const sb = supabaseBrowser();
  let q = sb.from("phrase_submissions").select("id,phrase,cipher,value,user_id,created_at", { count: "exact" });
  if (filter.or) q = q.or(filter.or);
  if (filter.values?.length === 1) q = q.eq("value", filter.values[0]);
  else if (filter.values && filter.values.length > 1) q = q.in("value", filter.values);
  for (const p of filter.ilike ?? []) q = q.ilike("phrase", p);
  const { data, error, count } = await q.order("created_at", { ascending: false }).range(from, from + size - 1);
  if (error) throw new Error(friendly(error.message));
  const base = (data ?? []) as { id: string; phrase: string; cipher: string | null; value: number | null; user_id: string; created_at: string }[];
  const ids = base.map((r) => r.id);
  const userIds = [...new Set(base.map((r) => r.user_id))];
  const [byId, tags, profiles] = await Promise.all([
    talliesFor(ids),
    tagsFor(ids),
    // public_profiles is closed to the API (a 403, so every author read "Anonymous"): the names come through phrase_author_names() (20261217120000), the authors only, never email
    userIds.length ? sb.rpc("phrase_author_names", { ids: userIds }) : Promise.resolve({ data: [] as ProfileRow[] }),
  ]);
  const who = new Map(((profiles.data ?? []) as ProfileRow[]).map((p) => [p.id, p]));
  const rows: PhraseRow[] = base.map((r, i) => {
    const p = who.get(r.user_id);
    return {
      submission_id: r.id,
      phrase: r.phrase,
      cipher: r.cipher,
      value: r.value,
      user_id: r.user_id,
      contributor_name: p?.display_name ?? "Anonymous",
      contributor_avatar: p?.avatar ?? null,
      created_at: r.created_at,
      published_at: r.created_at,
      ...countColumns(byId.get(r.id)),
      tags: tags.get(r.id),
      rank: from + i + 1,
    };
  });
  const total = count ?? from + rows.length;
  return { rows, total_count: total, has_more: from + rows.length < total, next_cursor: from + rows.length, snapshot_at: new Date().toISOString() };
}

// ---- published phrases: the feed, the leaders, the contributors ----------

/** A topic's terms as filters on the phrase text, for PostgREST's or=(…): commas and brackets escaped. */
function topicFilters(terms: string[]): string[] {
  return terms.map((t) => `phrase.ilike.%${likeSafe(t).replace(/[,()]/g, (c) => `\\${c}`)}%`);
}
/** The week's entries are read this many at a time, at most this many times (Top this week's Entries board). */
const WEEK_PAGE = 1000;
const WEEK_PAGES = 10;
/** The whole Leaderboard is read this many at a time, at most this many times (standings.ts). */
const STANDINGS_PAGE = 100;
const STANDINGS_PAGES = 10;

/** Monday 00:00 in London this week, as an instant (it follows the clocks through BST), the week top_this_week counts. */
function londonWeekStart(now = new Date()): Date {
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", weekday: "short", hourCycle: "h23" });
  const wall = (t: Date) => {
    const p = Object.fromEntries(fmt.formatToParts(t).map((x) => [x.type, x.value]));
    return { p, ms: Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) };
  };
  const { p } = wall(now);
  const back = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday);
  const mondayAsUtc = Date.UTC(+p.year, +p.month - 1, +p.day - Math.max(back, 0));
  // London is UTC or an hour ahead; the clocks change at 01:00 UTC on a Sunday, so Monday 00:00 has one offset
  const offset = wall(new Date(mondayAsUtc)).ms - mondayAsUtc;
  return new Date(mondayAsUtc - offset);
}

/**
 * Names and pictures for some members: through phrase_author_names (the
 * phrase lists' way), then the leaderboard's pages for any still missing (a
 * database without that function yet). Never email.
 */
async function namesFor(ids: string[]): Promise<Map<string, ProfileRow>> {
  const who = new Map<string, ProfileRow>();
  if (!ids.length) return who;
  const named = await supabaseBrowser().rpc("phrase_author_names", { ids });
  if (!named.error) for (const p of (named.data ?? []) as ProfileRow[]) who.set(p.id, p);
  let cursor: unknown = null;
  for (let n = 0; n < 4 && ids.some((id) => !who.has(id)); n++) {
    const page = await rpc<Page<LeaderRow>>("leaderboard_top_page", { page_size: 25, page_cursor: cursor }).catch(() => null);
    if (!page) break;
    for (const r of page.rows ?? []) if (!who.has(r.user_id)) who.set(r.user_id, { id: r.user_id, display_name: r.display_name, avatar: r.avatar });
    if (!page.has_more) break;
    cursor = page.next_cursor;
  }
  return who;
}

/** How many of the latest 🛸-marked phrases Out there takes in (each goes in the request as an id). */
const OUT_THERE_MARKED = 100;

/** What contributor_phrases_page calls the orders. */
const OF_ONE = { recent: "recent", top: "popular", az: "az", value: "valueAsc" } as const;

export const phrases = {
  // The database's feeds count the four core kinds in their rows; tallied adds the rest.
  newest: (cursor: unknown = null, size = 40) => rpc<Page<PhraseRow>>("newest_phrases_page", { page_size: size, page_cursor: cursor }).then(tallied),
  /** One reaction's phrases, any of the eight (the database took the four core kinds only until 20261217110000_reaction_feed_all_kinds.sql). */
  byReaction: (reaction: Reaction, order: "recent" | "top" | "az" | "value" = "recent", cursor: unknown = null, size = 40) =>
    rpc<Page<PhraseRow>>("phrases_by_reaction_page", { reaction_type: reaction, order_mode: order, page_size: size, page_cursor: cursor }).then(tallied),
  byContributor: (userId: string, order: "recent" | "top" | "az" | "value" = "recent", cursor: unknown = null, size = 40) =>
    rpc<Page<PhraseRow>>("contributor_phrases_page", { target_user_id: userId, order_mode: OF_ONE[order], page_size: size, page_cursor: cursor }).then(tallied),
  leaderboard: (cursor: unknown = null, size = 25) => rpc<Page<LeaderRow>>("leaderboard_top_page", { page_size: size, page_cursor: cursor }),
  /** Everybody on the Leaderboard, for the boards that rank them by one kind (standings.ts): its first thousand. */
  standings: async (): Promise<LeaderRow[]> => {
    const rows: LeaderRow[] = [];
    let cursor: unknown = null;
    for (let n = 0; n < STANDINGS_PAGES; n++) {
      const page = await rpc<Page<LeaderRow>>("leaderboard_top_page", { page_size: STANDINGS_PAGE, page_cursor: cursor });
      rows.push(...(page.rows ?? []));
      if (!page.has_more) break;
      cursor = page.next_cursor;
    }
    return rows;
  },
  /**
   * Top this week: members by reactions from others on their phrases since
   * Monday 00:00 UK time, with your own place. Null where the database does
   * not have the function yet (20261214080000_legion_top_this_week.sql not
   * run), so the strip stays hidden rather than showing an error.
   */
  weekTop: async (top = 5): Promise<WeekTop | null> => {
    const { data, error } = await supabaseBrowser().rpc("top_this_week", { top_n: top });
    if (error) {
      if (/could not find the function|does not exist|schema cache/i.test(error.message)) return null;
      throw new Error(friendly(error.message));
    }
    return (data as WeekTop | null) ?? null;
  },
  weekReactors: (top: number) => rpc<BoardTop>("top_reactors", { top_n: top }),
  /**
   * Weekly entries board: members by entries published since
   * Monday 00:00 UK time (the week top_this_week counts), most first, a tie
   * going to whoever got there first, with the caller's own place. Counted
   * here from the published entries the member can already read (the
   * phrase lists read the same rows), so it needs nothing new in the
   * database. Names come as the phrase lists get theirs, and from the
   * leaderboard where that is not there.
   */
  weekEntries: async (userId: string, top = 25): Promise<BoardTop> => {
    const sb = supabaseBrowser();
    const since = londonWeekStart().toISOString();
    const tally = new Map<string, { count: number; last: string }>();
    for (let from = 0, n = 0; n < WEEK_PAGES; n++, from += WEEK_PAGE) {
      const { data, error } = await sb.from("phrase_submissions").select("user_id,created_at").gte("created_at", since).order("created_at", { ascending: true }).range(from, from + WEEK_PAGE - 1);
      if (error) throw new Error(friendly(error.message));
      for (const r of (data ?? []) as { user_id: string; created_at: string }[]) {
        const t = tally.get(r.user_id);
        tally.set(r.user_id, { count: (t?.count ?? 0) + 1, last: r.created_at });
      }
      if ((data ?? []).length < WEEK_PAGE) break;
    }
    const order = [...tally.entries()].sort((a, b) => b[1].count - a[1].count || a[1].last.localeCompare(b[1].last) || a[0].localeCompare(b[0]));
    const shown = order.slice(0, top);
    const names = await namesFor(shown.map(([id]) => id));
    const rows: BoardRow[] = shown.map(([id, t], i) => ({ user_id: id, display_name: names.get(id)?.display_name ?? "Member", avatar: names.get(id)?.avatar ?? null, count: t.count, rank: i + 1 }));
    const at = order.findIndex(([id]) => id === userId);
    return { rows, me: at < 0 ? null : { rank: at + 1, count: order[at][1].count } };
  },
  /**
   * Top this week's fourth board, the Leaderboard: the all-time top by Thanks
   * (lib/movies/points.ts), or by entries published where the database does
   * not count Thanks yet, and the caller's own count where they are past it.
   */
  leadersTop: async (userId: string, top = 25): Promise<BoardTop> => {
    const page = await rpc<Page<LeaderRow>>("leaderboard_top_page", { page_size: top, page_cursor: null });
    const thanks = (page.rows ?? []).some((r) => r.points !== undefined);
    const rows: BoardRow[] = (page.rows ?? []).map((r) => ({ user_id: r.user_id, display_name: r.display_name, avatar: r.avatar, count: r.points ?? r.submissions, rank: r.rank }));
    const mine = rows.find((r) => r.user_id === userId);
    if (mine) return { rows, thanks, me: { rank: mine.rank, count: mine.count } };
    const own = thanks ? await rpc<{ points: number }>("points_of").catch(() => null) : null;
    if (own) return { rows, thanks, me: own.points ? { rank: null, count: own.points } : null };
    const { count } = await supabaseBrowser().from("phrase_submissions").select("id", { count: "exact", head: true }).eq("user_id", userId);
    return { rows, thanks, me: count ? { rank: null, count } : null };
  },
  /** The phrases with the most reactions of any kind, most first. Counts only: no "mine" flags. */
  trending: (lim = 8) => rpc<TrendingRow[]>("trending_phrases", { lim }).then((r) => r ?? []),

  /**
   * Newest phrases whose text contains one of the terms (a topic, see
   * topics.ts). The cursor is the offset into the matches.
   */
  topic: (terms: string[], cursor: unknown = null, size = 40) => phraseQuery({ or: topicFilters(terms).join(",") }, cursor, size),

  /**
   * The Log's Out there (Conspiracy and the 🛸 reaction merged, 16 Dec): the
   * newest phrases whose text talks conspiracy (the terms, as topic) or that
   * members marked 🛸 Out there, one list, newest published first. The marked
   * ones are the latest OUT_THERE_MARKED to get a 🛸 (phrases_by_reaction_page
   * pages them); past that, older marked phrases show here only where their
   * words match too. The cursor is the offset into the merged list.
   */
  async outThere(terms: string[], cursor: unknown = null, size = 40): Promise<Page<PhraseRow>> {
    const marked = await rpc<Page<PhraseRow>>("phrases_by_reaction_page", { reaction_type: "ufo", order_mode: "recent", page_size: OUT_THERE_MARKED, page_cursor: null });
    const ids = (marked?.rows ?? []).map((r) => r.submission_id).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    return phraseQuery({ or: [...topicFilters(terms), ...(ids.length ? [`id.in.(${ids.join(",")})`] : [])].join(",") }, cursor, size);
  },

  /**
   * Phrases matching what a member typed: every word must be in the text
   * (case ignored), and a whole number is a value. "888" is every phrase
   * valued 888 in any cypher; "satan 666" is the phrases with satan in them
   * valued 666. Newest first; the cursor is the offset into the matches.
   */
  search(text: string, cursor: unknown = null, size = 40): Promise<Page<PhraseRow>> {
    const tokens = text.trim().split(/\s+/).filter(Boolean);
    const values = tokens.filter((t) => /^\d+$/.test(t)).map(Number);
    const words = tokens.filter((t) => !/^\d+$/.test(t));
    return phraseQuery({ values, ilike: words.map((w) => `%${likeSafe(w)}%`) }, cursor, size);
  },

  /** The phrase that is written just so (there is one at most, case ignored): "322" is that find, not everything worth 322. `cut`: only its beginning is known. */
  written: (phrase: string, cut = false, cursor: unknown = null, size = 40): Promise<Page<PhraseRow>> => phraseQuery({ ilike: [likeSafe(phrase) + (cut ? "%" : "")] }, cursor, size),

  /** Give or take back a reaction. Your own row only; the database enqueues the phrase for the database once enough members back it. */
  async react(submissionId: string, userId: string, reaction: Reaction, on: boolean) {
    const sb = supabaseBrowser();
    if (on) {
      const { error } = await sb.from("phrase_reactions").insert({ submission_id: submissionId, user_id: userId, reaction });
      if (error && error.code !== "23505") throw new Error(friendly(error.message));
    } else {
      const { error } = await sb.from("phrase_reactions").delete().eq("submission_id", submissionId).eq("user_id", userId).eq("reaction", reaction);
      if (error) throw new Error(friendly(error.message));
    }
  },

  /** Has anyone published this phrase already? Returns the owner's id when so. */
  async published(phrase: string): Promise<{ id: string; user_id: string } | null> {
    const needle = phrase.trim().replace(/[%_\\]/g, (c) => `\\${c}`);
    if (!needle) return null;
    const { data } = await supabaseBrowser().from("phrase_submissions").select("id,user_id").ilike("phrase", needle).limit(1);
    return (data?.[0] as { id: string; user_id: string } | undefined) ?? null;
  },

  /**
   * Publish a phrase in a cypher, tagged with any further ones. Resolves to
   * whether the tags were kept: a database without the tags column yet takes
   * the phrase and its first cypher alone.
   */
  async publish(userId: string, phrase: string, cipher: string | null, value: number | null, tags: CypherTagRow[] = []): Promise<boolean> {
    const sb = supabaseBrowser();
    const row = { user_id: userId, phrase: phrase.trim(), cipher, value };
    const extra = cleanTags(tags, cipher);
    let { error } = await sb.from("phrase_submissions").insert(extra.length ? { ...row, tags: extra } : row);
    let kept = true;
    if (error && extra.length && /\btags\b/.test(error.message) && /column|schema cache/i.test(error.message)) {
      kept = false;
      ({ error } = await sb.from("phrase_submissions").insert(row));
    }
    if (error) throw new Error(/duplicate/i.test(error.message) ? "Someone has already published that phrase." : friendly(error.message));
    return kept;
  },

  async withdraw(submissionId: string) {
    const { error } = await supabaseBrowser().from("phrase_submissions").delete().eq("id", submissionId);
    if (error) throw new Error(friendly(error.message));
  },
};

// ---- notifications --------------------------------------------------------

export const notifications = {
  phrase: {
    unread: () => rpc<number>("phrase_notif_unread_count"),
    list: (lim = 30) => rpc<PhraseNotification[]>("phrase_notifications_list", { lim }),
    markRead: (id: string) => rpc<void>("phrase_notif_mark_read", { target: id }),
    markAll: () => rpc<void>("phrase_notif_mark_all_read"),
  },
  forum: {
    unread: () => rpc<number>("forum_notif_unread_count"),
    list: (lim = 30) => rpc<ForumNotification[]>("forum_notifications_list", { lim }),
    markRead: (id: string) => rpc<boolean>("forum_notif_mark_read", { target: id }),
    markAll: () => rpc<boolean>("forum_notif_mark_all_read"),
  },
};

// ---- members and friends --------------------------------------------------

export const members = {
  search: (q: string, lim = 20) => rpc<MemberCard[]>("member_search", { q, lim }),
  profile: (id: string) => rpc<MemberProfile[]>("member_profile", { target: id }).then((r) => r?.[0] ?? null),
  /**
   * Everyone who was active in the last five minutes and shows it: friends
   * (friend_list) and public members (member_discover), both through the
   * database functions, which blank last_active_at for anyone whose
   * "show online" switch is off and leave out anyone who has blocked us.
   * member_cards itself is not readable from the browser, on purpose.
   */
  async online(limit = 40): Promise<{ id: string; display_name: string; username: string | null; avatar: string | null; last_active_at: string }[]> {
    const since = Date.now() - 5 * 60 * 1000;
    const [friendRows, publicRows] = await Promise.all([
      rpc<FriendRow[]>("friend_list", { sort: "online", lim: 50 }),
      rpc<(MemberCard & { score: number })[]>("member_discover", { kind: "active", lim: 50 }),
    ]);
    const seen = new Set<string>();
    const out: { id: string; display_name: string; username: string | null; avatar: string | null; last_active_at: string }[] = [];
    for (const m of [...(friendRows ?? []), ...(publicRows ?? [])]) {
      if (!m.last_active_at || seen.has(m.id) || Date.parse(m.last_active_at) < since) continue;
      seen.add(m.id);
      out.push({ id: m.id, display_name: m.display_name, username: m.username, avatar: m.avatar, last_active_at: m.last_active_at });
    }
    return out.sort((a, b) => Date.parse(b.last_active_at) - Date.parse(a.last_active_at)).slice(0, limit);
  },
  /**
   * Members you could add, from member_discover: "mutual" (friends of your
   * friends, most shared first), "similar" (publish in the cyphers you do),
   * "recent" (newly joined), "popular" (most phrases) or "active" (seen
   * lately). Anyone you are already connected to is left out by the database.
   */
  discover: (kind: "mutual" | "similar" | "recent" | "popular" | "active", lim = 12) =>
    rpc<(MemberCard & { score: number })[]>("member_discover", { kind, lim }).then((r) => r ?? []),
  touch: () => rpc<void>("touch_last_active"),
  block: (id: string) => rpc<void>("member_block", { target: id }),
  unblock: (id: string) => rpc<void>("member_unblock", { target: id }),
  blocked: () => rpc<{ id: string; display_name: string; avatar: string | null; since: string }[]>("member_blocked_list"),
  report: (target: string, reason: string, detail: string | null, opts: { message?: string | null; action?: string; forumTopic?: string | null; forumMessage?: string | null } = {}) =>
    rpc<void>("member_report", {
      target,
      reason,
      detail,
      message: opts.message ?? null,
      action: opts.action ?? "review",
      forum_topic: opts.forumTopic ?? null,
      forum_message: opts.forumMessage ?? null,
    }),
};

export const friends = {
  list: (sort: "recent" | "name" | "online" = "recent", lim = 200) => rpc<FriendRow[]>("friend_list", { sort, lim }),
  requests: (direction: "incoming" | "outgoing") => rpc<RequestRow[]>("friend_requests", { direction }),
  counts: () => rpc<FriendCounts[]>("friend_counts").then((r) => r?.[0] ?? { friends: 0, incoming: 0, outgoing: 0 }),
  request: (id: string) => rpc<string>("friend_request", { target: id }),
  respond: (id: string, accept: boolean) => rpc<string>("friend_respond", { target: id, accept }),
  cancel: (id: string) => rpc<string>("friend_cancel", { target: id }),
  remove: (id: string) => rpc<string>("friend_remove", { target: id }),
};

// ---- chat ------------------------------------------------------------------

export const chat = {
  threads: (archived = false) => rpc<ChatThread[]>("chat_threads", { include_archived: archived }).then((r) => r ?? []),
  /** Newest first from the database; returned oldest first for reading. */
  history: (id: string, lim = 100) => rpc<ChatMessage[]>("chat_history", { target: id, lim }).then((r) => (r ?? []).slice().reverse()),
  send: (id: string, body: string, replyTo: string | null = null) => rpc<{ id: string; created_at: string }[]>("chat_send", { target: id, body, reply_to: replyTo }),
  markRead: (id: string) => rpc<void>("chat_mark_read", { target: id }),
  unread: () => rpc<number>("chat_unread_total"),
  archive: (id: string, on = true) => rpc<void>("chat_archive", { target: id, on_off: on }),
  clear: (id: string) => rpc<void>("chat_clear", { target: id }),
  async remove(messageId: string, userId: string) {
    const { error } = await supabaseBrowser().from("messages").delete().eq("id", messageId).eq("sender_id", userId);
    if (error) throw new Error(friendly(error.message));
  },
  reactions: (ids: string[]) => (ids.length ? rpc<Parameters<typeof fold>[0]>("message_reaction_counts", { ids }).then(fold) : Promise.resolve({} as MessageReactions)),
  /** On private and group messages alike. */
  react: (messageId: string, userId: string, key: string, on: boolean) => reactTo("message_reactions", messageId, userId, key, on),
};

// ---- group chats (supabase/migrations/20261214010000_group_chats.sql) -----

export const groups = {
  /** Your groups; null when the database has no group chats yet (the migration not run), so the page leaves them out. */
  async list(archived = false): Promise<ChatGroup[] | null> {
    const { data, error } = await supabaseBrowser().rpc("chat_groups", { include_archived: archived });
    if (error) {
      if (/could not find the function|does not exist|PGRST202/i.test(`${error.code} ${error.message}`)) return null;
      throw new Error(friendly(error.message));
    }
    return (data ?? []) as ChatGroup[];
  },
  create: (title: string, memberIds: string[]) => rpc<string>("chat_group_create", { group_title: title, member_ids: memberIds }),
  rename: (id: string, title: string) => rpc<string>("chat_group_rename", { conv: id, group_title: title }),
  add: (id: string, memberId: string) => rpc<void>("chat_group_add", { conv: id, member_id: memberId }),
  leave: (id: string) => rpc<void>("chat_group_leave", { conv: id }),
  members: (id: string) => rpc<GroupMember[]>("chat_group_members", { conv: id }).then((r) => r ?? []),
  /** Newest first from the database; returned oldest first for reading. */
  history: (id: string, lim = 100) => rpc<GroupMessage[]>("chat_group_history", { conv: id, lim }).then((r) => (r ?? []).slice().reverse()),
  /**
   * A message the chat rules or the pace refuse comes back as a row with
   * `refused` set rather than as an error, so the database can keep its log
   * of refusals (an error would roll the log back); it is thrown here.
   */
  send: async (id: string, body: string, replyTo: string | null = null) => {
    const rows = await rpc<{ id: string | null; created_at: string | null; refused?: string | null }[]>("chat_group_send", { conv: id, msg_body: body, reply_id: replyTo });
    const refused = (rows ?? []).find((r) => r.refused)?.refused;
    if (refused) throw new Error(refused);
    return (rows ?? []) as { id: string; created_at: string }[];
  },
  markRead: (id: string) => rpc<void>("chat_group_mark_read", { conv: id }),
  archive: (id: string, on = true) => rpc<void>("chat_group_archive", { conv: id, on_off: on }),
};

// ---- forum -----------------------------------------------------------------

export const forum = {
  topics: (lim = 50) => rpc<ForumTopic[]>("forum_topics_list", { lim }).then((r) => r ?? []),
  messages: (topicId: string, lim = 200) => rpc<ForumMessage[]>("forum_messages_list", { topic_id: topicId, lim }).then((r) => r ?? []),
  createTopic: (title: string, description: string | null) => rpc<string>("forum_topic_create", { title, description }),
  post: (topicId: string, body: string, replyTo: string | null = null, mentions: string[] | null = null) =>
    rpc<{ id: string; created_at: string }[]>("forum_post", { topic_id: topicId, body, reply_to: replyTo, mentions }),
  remove: (messageId: string) => rpc<boolean>("forum_message_delete", { target: messageId }),
  stats: () => rpc<{ active_topics: number; replies_today: number }[]>("forum_activity_stats").then((r) => r?.[0] ?? { active_topics: 0, replies_today: 0 }),
  reactions: (ids: string[]) => (ids.length ? rpc<Parameters<typeof fold>[0]>("forum_message_reaction_counts", { ids }).then(fold) : Promise.resolve({} as MessageReactions)),
  react: (messageId: string, userId: string, key: string, on: boolean) => reactTo("forum_message_reactions", messageId, userId, key, on),
  /** Opening a topic marks it read up to now. */
  async markRead(topicId: string, userId: string) {
    await supabaseBrowser().from("forum_topic_reads").upsert({ user_id: userId, topic_id: topicId, last_read_at: new Date().toISOString() }, { onConflict: "user_id,topic_id" });
    await supabaseBrowser().from("forum_notifications").update({ read: true }).eq("recipient_id", userId).eq("topic_id", topicId).eq("read", false);
  },
  async follow(topicId: string, userId: string, on: boolean) {
    const { error } = await supabaseBrowser().from("forum_topic_reads").upsert({ user_id: userId, topic_id: topicId, following: on }, { onConflict: "user_id,topic_id" });
    if (error) throw new Error(friendly(error.message));
  },
  /** Members whose names can be @mentioned: the same search as the members page, public profiles only. */
  async mentionable(q: string): Promise<{ id: string; name: string }[]> {
    const term = q.trim();
    if (!term) return [];
    const rows = await rpc<MemberCard[]>("member_search", { q: term, lim: 8 });
    return (rows ?? []).map((m) => ({ id: m.id, name: m.display_name }));
  },
};

// ---- the member's own profile ---------------------------------------------

const PROFILE_COLUMNS = "id, username, avatar_url, discord_avatar, friend_policy, show_online, show_last_active, show_mutuals, show_friend_count, public_profile, roles, fav_ciphers, forum_notifications";

export const profile = {
  async load(userId: string): Promise<ProfileSettings | null> {
    const { data, error } = await supabaseBrowser().from("profiles").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle();
    if (error) throw new Error(friendly(error.message));
    return (data as ProfileSettings | null) ?? null;
  },
  async update(userId: string, fields: Partial<Omit<ProfileSettings, "id" | "discord_avatar">>) {
    const { error } = await supabaseBrowser().from("profiles").update(fields).eq("id", userId);
    if (error) throw new Error(friendly(error.message));
  },
  async roles(): Promise<RoleOption[]> {
    const { data } = await supabaseBrowser().from("profile_role_options").select("key, label, emoji, sort").order("sort");
    return (data ?? []) as RoleOption[];
  },
  /** Upload a picture under the member's own folder, point the profile at it, and drop the old ones. */
  async uploadAvatar(userId: string, file: Blob): Promise<string> {
    // checked, cleaned and moderated on the server before it is stored
    const { url, path } = await uploadPicture("avatar", file);
    await profile.update(userId, { avatar_url: url });
    void profile.tidyAvatars(userId, path);
    return url;
  },
  async removeAvatar(userId: string) {
    await profile.update(userId, { avatar_url: null });
    void profile.tidyAvatars(userId, null);
  },
  async tidyAvatars(userId: string, keep: string | null) {
    try {
      const sb = supabaseBrowser();
      const { data } = await sb.storage.from("avatars").list(userId, { limit: 100 });
      const doomed = ((data ?? []) as { name: string }[]).map((f) => `${userId}/${f.name}`).filter((path) => path !== keep);
      if (doomed.length) await sb.storage.from("avatars").remove(doomed);
    } catch {
      // housekeeping only
    }
  },
  deleteAccount: () => rpc<void>("delete_own_account"),
};

// ---- the saved history ----------------------------------------------------

export const savedHistory = {
  /**
   * Every row, in order: of two at the same place, the one put back there later comes first. The API hands out 1,000 at a
   * time. They are asked for by id, so that what is put in or taken out elsewhere between two answers moves none of the others.
   */
  async rows(): Promise<{ id: string; phrase: string; position: number }[]> {
    const rows: { id: string; phrase: string; position: number; created_at: string }[] = [];
    for (;;) {
      const ask = supabaseBrowser().from("history_entries").select("id, phrase, position, created_at", { count: "exact" });
      const { data, count, error } = await (rows.length > 0 ? ask.gt("id", rows[rows.length - 1].id) : ask).order("id", { ascending: true }).limit(1000);
      if (error) throw new Error(friendly(error.message));
      rows.push(...data);
      if (data.length === 0 || data.length >= (count ?? 0)) break;
    }
    return rows.sort((a, b) => a.position - b.position || Number(a.created_at < b.created_at) - Number(a.created_at > b.created_at) || (a.id < b.id ? -1 : 1));
  },
  /** Takes out these rows and touches no other, and says which of them were there. By id, so that no phrase stands in an address. */
  async remove(ids: string[]): Promise<string[]> {
    const gone: string[] = [];
    for (let i = 0; i < ids.length; i += 100) {
      const { data, error } = await supabaseBrowser().from("history_entries").delete().in("id", ids.slice(i, i + 100)).select("id");
      if (error) throw new Error(friendly(error.message));
      gone.push(...(data as { id: string }[]).map((r) => r.id));
    }
    return gone;
  },
  /** Puts phrases in at these places. One that is there already stays as it is. */
  async put(userId: string, rows: { phrase: string; position: number }[]) {
    const { error } = await supabaseBrowser()
      .from("history_entries")
      .upsert(rows.map(({ phrase, position }) => ({ user_id: userId, phrase, position })), { onConflict: "user_id,phrase", ignoreDuplicates: true });
    if (error) throw new Error(friendly(error.message));
  },
  async clear(userId: string) {
    const { error } = await supabaseBrowser().from("history_entries").delete().eq("user_id", userId);
    if (error) throw new Error(friendly(error.message));
  },
  async count(userId: string): Promise<number> {
    const { count } = await supabaseBrowser().from("history_entries").select("id", { count: "exact", head: true }).eq("user_id", userId);
    return count ?? 0;
  },
};
