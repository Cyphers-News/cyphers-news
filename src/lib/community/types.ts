/**
 * The shapes the community functions in the shared Supabase project return.
 * The platform reads and writes the same tables the original calculator's
 * members already use, so a member's phrases, friends, chats and forum posts
 * are the same on both sites.
 */

/**
 * The kinds of reaction a published phrase takes: the phrase_reactions_kind
 * check constraint, widened to these eight on 13 Dec 2026 by
 * supabase/migrations/20261213000000_more_reactions.sql. Adding one is that
 * migration's two constraints first, then an entry in REACTIONS. A message in
 * a chat or a lodge takes any emoji instead (MessageReaction).
 */
export type Reaction = "heart" | "like" | "laugh" | "ccru" | "mind" | "facts" | "ufo" | "oracle";

/** A reaction as shown: key in the database, the name members see, the glyph, the leaders board's title, and whether every table and feed knows it. */
export type ReactionMeta = { key: Reaction; label: string; glyph: string; leaders: string; core: boolean };

/**
 * The reactions, in the order the picker offers them. The four core kinds are
 * the ones the database's own feeds count (their rows carry heart_count …
 * ccru_mine) and the ones messages know by name; the rest are for phrases
 * only, counted through phrase_reaction_tally (see talliesFor).
 */
export const REACTIONS: ReactionMeta[] = [
  { key: "heart", label: "Loved", glyph: "❤️", leaders: "Loved", core: true },
  { key: "like", label: "Fire", glyph: "🔥", leaders: "Trending", core: true },
  { key: "laugh", label: "Funny", glyph: "😂", leaders: "Funny", core: true },
  { key: "ccru", label: "CCRU", glyph: "📖", leaders: "CCRU", core: true },
  { key: "mind", label: "Mind blown", glyph: "🤯", leaders: "Mind blown", core: false },
  { key: "facts", label: "Facts", glyph: "💯", leaders: "Facts", core: false },
  { key: "ufo", label: "Out there", glyph: "🛸", leaders: "Out there", core: false },
  { key: "oracle", label: "Prophetic", glyph: "🔮", leaders: "Prophetic", core: false },
];

/** The four kinds every table and feed knows by name, and the only ones a phrase row counts by name (heart_count … ccru_mine). The leaders feed (phrases_by_reaction_page) pages all eight since 20261217110000_reaction_feed_all_kinds.sql. */
export type CoreReaction = "heart" | "like" | "laugh" | "ccru";
export const CORE_REACTIONS = REACTIONS.filter((r): r is ReactionMeta & { key: CoreReaction } => r.core);

export const REACTION_BY_KEY = new Map(REACTIONS.map((r) => [r.key, r]));

/** One page of a keyset-paginated list: pass next_cursor back to get the page after. */
export type Page<T> = {
  rows: T[];
  total_count: number;
  has_more: boolean;
  next_cursor: unknown;
  snapshot_at: string;
};

/** A further cypher a member tagged a published phrase with, and what the phrase comes to in it. */
export type CypherTagRow = { cipher: string; value: number | null };

/** A published phrase with its reactions and whether the viewer gave each. */
export type PhraseRow = {
  submission_id: string;
  phrase: string;
  cipher: string | null;
  value: number | null;
  user_id: string;
  contributor_name?: string;
  contributor_avatar?: string | null;
  created_at?: string;
  published_at?: string;
  reaction_count?: number;
  last_reacted_at?: string;
  heart_count: number;
  like_count: number;
  laugh_count: number;
  ccru_count: number;
  heart_mine: boolean;
  like_mine: boolean;
  laugh_mine: boolean;
  ccru_mine: boolean;
  /** Every kind's count and which the viewer gave, when the row went through talliesFor; the four columns above otherwise. */
  tally?: ReactionTally;
  /** The further cyphers the member tagged it with, beyond cipher/value; read beside the feed by tagsFor. */
  tags?: CypherTagRow[];
  rank: number;
};

/** One of the phrases with the most reactions of any kind, from trending_phrases: no "mine" flags, so counts only. */
export type TrendingRow = {
  submission_id: string;
  phrase: string;
  cipher: string | null;
  value: number | null;
  user_id: string;
  contributor_name: string;
  contributor_avatar: string | null;
  heart_count: number;
  like_count: number;
  laugh_count: number;
  ccru_count: number;
  total_count: number;
};

export type LeaderRow = {
  user_id: string;
  display_name: string;
  avatar: string | null;
  /** Phrases they have published. */
  submissions: number;
  /** When they last added anything that counts. */
  last_submission: string;
  rank: number;
  /**
   * Their Thanks, the points they are ranked by, and the films and segments
   * in them (lib/movies/points.ts). Not there while the database still ranks
   * by phrases alone (20261223120000_movie_store.sql not run).
   */
  points?: number;
  tapes?: number;
  segments?: number;
  /** Sync posts and stories, and comments, that earned Thanks (20261223210000_social_round.sql). */
  posts?: number;
  comments?: number;
};

/** One member on Legion's Top this week: reactions from others on their phrases since Monday 00:00 UK time. */
export type WeekRow = {
  user_id: string;
  display_name: string;
  avatar: string | null;
  reactions: number;
  rank: number;
};

/** Top this week (top_this_week, 20261214080000_legion_top_this_week.sql): the top few, how many are on the board, and the caller's own place. */
export type WeekTop = {
  week_start: string;
  members: number;
  rows: WeekRow[];
  me: { rank: number; reactions: number } | null;
};

/** One member on one of Top this week's boards: who, how many (reactions or entries), and their place. */
export type BoardRow = {
  user_id: string;
  display_name: string;
  avatar: string | null;
  count: number;
  rank: number;
};

/** A Top this week board: the top few and the caller's own place (rank null where it is not known, past the top). */
export type BoardTop = {
  rows: BoardRow[];
  me: { rank: number | null; count: number } | null;
  /** The counts are Thanks (points), not entries: the Leaderboard, once the database counts them. */
  thanks?: boolean;
};

export type FriendState = "self" | "friends" | "blocked" | "sent" | "received" | "none" | string;

export type MemberCard = {
  id: string;
  display_name: string;
  username: string | null;
  avatar: string | null;
  joined_at: string;
  last_active_at: string | null;
  state: FriendState;
  mutuals: number;
};

export type MemberProfile = MemberCard & {
  submissions: number;
  rank: number | null;
  ciphers_used: number;
  roles: string[];
  fav_ciphers: string[];
  friends: number | null;
  is_admin: boolean;
  reactions_received: number;
  top_phrase_reactions: number;
};

export type FriendRow = {
  id: string;
  display_name: string;
  username: string | null;
  avatar: string | null;
  joined_at: string;
  last_active_at: string | null;
  since: string;
  mutuals: number;
};

export type RequestRow = {
  id: string;
  display_name: string;
  username: string | null;
  avatar: string | null;
  joined_at: string;
  asked_at: string;
  mutuals: number;
};

export type FriendCounts = { friends: number; incoming: number; outgoing: number };

export type ChatThread = {
  friend_id: string;
  display_name: string;
  avatar: string | null;
  last_body: string | null;
  last_at: string | null;
  unread: number;
  archived: boolean;
  last_active_at: string | null;
};

export type ChatMessage = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
  mine: boolean;
  reply_to: string | null;
  reply_sender_name: string | null;
  reply_body: string | null;
};

/** A group chat in your list (chat_groups, supabase/migrations/20261214010000_group_chats.sql). */
export type ChatGroup = {
  id: string;
  title: string;
  member_count: number;
  member_names: string | null;
  last_body: string | null;
  last_at: string | null;
  unread: number;
  archived: boolean;
};

/** A message in a group: a ChatMessage with who sent it. */
export type GroupMessage = ChatMessage & { sender_name: string | null; sender_avatar: string | null };

export type GroupMember = { id: string; display_name: string; avatar: string | null; last_active_at: string | null; is_friend: boolean };

export type ForumTopic = {
  id: string;
  title: string;
  description: string | null;
  created_by: string;
  creator_name: string;
  creator_avatar: string | null;
  created_at: string;
  last_message_at: string;
  message_count: number;
  unread_count: number;
  following: boolean;
};

export type ForumMessage = {
  id: string;
  user_id: string;
  sender_name: string;
  sender_avatar: string | null;
  body: string;
  created_at: string;
  mine: boolean;
  sender_online: boolean;
  reply_to: string | null;
  reply_sender_name: string | null;
  reply_body: string | null;
  mentions: { id: string; name: string }[];
};

export type PhraseNotification = {
  id: string;
  actor_id: string;
  actor_name: string;
  submission_id: string;
  phrase: string;
  cipher: string | null;
  value: number | null;
  reaction: Reaction | "approved";
  read: boolean;
  created_at: string;
};

export type ForumNotification = {
  id: string;
  actor_id: string;
  actor_name: string;
  topic_id: string;
  topic_title: string | null;
  message_id: string | null;
  kind: "new_topic" | "mention";
  read: boolean;
  created_at: string;
};

/** One item's reactions: a count per kind, and which the viewer gave. */
export type ReactionTally = Record<Reaction, number> & { mine: Partial<Record<Reaction, boolean>> };

/** Reaction counts for a set of phrases, by id. */
export type ReactionCounts = Record<string, ReactionTally>;

/** No reactions yet, with a zero for every kind in REACTIONS. */
export function emptyTally(): ReactionTally {
  const t = { mine: {} } as ReactionTally;
  for (const r of REACTIONS) t[r.key] = 0;
  return t;
}

/**
 * One reaction on a message in a chat or a lodge: how many gave it, and
 * whether the viewer did. `key` is one of the four core kinds or, since
 * supabase/migrations/20261223210000_social_round.sql, any one emoji. The
 * same member may give several, eight at most.
 */
export type MessageReaction = { key: string; count: number; mine: boolean };

/** The reactions on a page of messages, by message id, each message's in the order they are shown. */
export type MessageReactions = Record<string, MessageReaction[]>;

const CORE_KEY = new Map<string, CoreReaction>([...CORE_REACTIONS.map((r): [string, CoreReaction] => [r.glyph, r.key]), ["❤", "heart"]]);

/** What an emoji is kept as on a message: the core four by name, as the database's a_reaction_rules does, any other as itself. */
export const reactionKey = (emoji: string): string => CORE_KEY.get(emoji) ?? emoji;

/** The emoji a message's reaction is shown as. */
export const reactionGlyph = (key: string): string => REACTION_BY_KEY.get(key as Reaction)?.glyph ?? key;

export type RoleOption = { key: string; label: string; emoji: string; sort: number };

export type FriendPolicy = "everyone" | "members" | "friends_of_friends" | "nobody";

/** The member's own editable profile fields. */
export type ProfileSettings = {
  id: string;
  username: string | null;
  avatar_url: string | null;
  discord_avatar: string | null;
  friend_policy: FriendPolicy;
  show_online: boolean;
  show_last_active: boolean;
  show_mutuals: boolean;
  show_friend_count: boolean;
  public_profile: boolean;
  roles: string[];
  fav_ciphers: string[];
  forum_notifications: boolean;
};

export const REPORT_REASONS: [string, string][] = [
  ["spam", "Spam"],
  ["harassment", "Harassment"],
  ["hate", "Hate speech"],
  ["sexual", "Nudity or sexual"],
  ["minor", "Involves a minor"],
  ["inappropriate", "Inappropriate content"],
  ["scam", "Scam or phishing"],
  ["advertising", "Advertising"],
  ["other", "Something else"],
];

export const REPORT_ACTIONS: [string, string][] = [
  ["review", "Just review it"],
  ["warn", "Warn them"],
  ["investigate", "Look at the whole conversation"],
  ["other", "Something else (say below)"],
];
