/*
 * The bell's line about Thanks earned, kind "points". The database keeps one
 * for each day in London (points_line() in
 * supabase/migrations/20261223210000_social_round.sql): its detail is
 * { got, for, today } as JSON, and whatever earns next writes it anew and
 * gives it the time of that moment. Read here for the Notifications page
 * (NotificationsPanel.tsx) and for the pop-up (./earned.ts).
 */

/** What the Thanks were for, by the table the database counted them from. */
const EARNED_BY = new Map([
  ["posts", "your post on Sync"],
  ["stories", "your story"],
  ["sync_comments", "your comment on Sync"],
  ["story_comments", "your comment on a story"],
  ["movie_comments", "your comment on a film"],
  ["headline_notes", "your note on News"],
]);

/** `what` is the table it was counted from. `by` says it in words, to read after "for"; empty when there are none for it here. */
export type Earned = { got: number; what: string; by: string; today: number };

/** A points line's detail, read with care: a line says something whatever the database put there. */
export function earned(detail: string | null): Earned {
  let d: Record<string, unknown> = {};
  try {
    const read: unknown = JSON.parse(detail ?? "");
    if (read && typeof read === "object") d = read as Record<string, unknown>;
  } catch {
    // not the shape this page knows: nothing counted
  }
  const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  const what = typeof d.for === "string" ? d.for : "";
  return { got: count(d.got), what, by: EARNED_BY.get(what) ?? "", today: count(d.today) };
}

/** A time from the database in millionths of a second. A Date keeps only thousandths, too coarse to say which of two came first. */
function micros(at: string): number {
  const part = /\.(\d+)/.exec(at)?.[1] ?? "";
  return Math.floor(Date.parse(at) / 1000) * 1e6 + Number(part.padEnd(6, "0").slice(0, 6));
}

/**
 * The line that says what something just put up has earned, or null when it
 * earned nothing. `at` is the created_at of the new post or comment. The
 * database pays for it in the same transaction and rings the line with that
 * very time, so a line from before it belongs to something else: this one
 * was over the day's limit, the same words again, under the member's own
 * post, or an emoji by itself.
 */
export function lineFor<T extends { kind: string; created_at: string }>(lines: T[], at: string): T | null {
  const newest = lines.filter((l) => l.kind === "points").sort((a, b) => micros(b.created_at) - micros(a.created_at))[0];
  return newest && micros(newest.created_at) >= micros(at) ? newest : null;
}
