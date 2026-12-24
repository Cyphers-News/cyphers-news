import type { BoardTop, LeaderRow } from "./types";

/** What a board ranks members by: their Thanks in all, or one kind of what they did. */
export type Standing = "thanks" | "posts" | "comments" | "entries";

const COUNT: Record<Standing, (r: LeaderRow) => number> = {
  thanks: (r) => r.points ?? r.submissions,
  posts: (r) => r.posts ?? 0,
  comments: (r) => r.comments ?? 0,
  entries: (r) => r.submissions,
};

/**
 * The Leaderboard's members in another order. The database keeps every kind
 * apart and says how many of each a member has, but ranks by Thanks in all:
 * given those rows in its order, this leaves out whoever has none of a kind
 * and puts the rest most first. A tie goes to whoever has more Thanks in all.
 */
export function standingsBy(rows: LeaderRow[], by: Standing): (LeaderRow & { count: number })[] {
  return rows
    .map((r) => ({ ...r, count: COUNT[by](r) }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count || a.rank - b.rank)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

/** The same as a small board: its first few, and the member's own place in the whole of it. */
export function boardBy(rows: LeaderRow[], by: Standing, userId: string, top: number): BoardTop {
  const all = standingsBy(rows, by);
  const mine = all.find((r) => r.user_id === userId);
  return {
    rows: all.slice(0, top).map(({ user_id, display_name, avatar, count, rank }) => ({ user_id, display_name, avatar, count, rank })),
    me: mine ? { rank: mine.rank, count: mine.count } : null,
    thanks: by === "thanks" && rows.some((r) => r.points !== undefined),
  };
}
