import { supabaseBrowser } from "@/lib/supabase/client";

/** What a member can report with content_report (20261217010000_content_reports.sql; the films, their segments and comments since 20261223120000_movie_store.sql; comments on Sync and under stories since 20261223210000_social_round.sql). */
export type ContentKind = "post" | "note" | "phrase" | "profile" | "movie_tape" | "movie_segment" | "movie_comment" | "comment" | "story_comment";

/** The reasons the database accepts, in the order the menu shows them. */
export const CONTENT_REASONS: [string, string][] = [
  ["spam", "Spam or scam"],
  ["harassment", "Harassment or bullying"],
  ["hateful", "Hateful"],
  ["sexual", "Nudity or sexual"],
  ["minor", "Involves a minor"],
  ["graphic", "Violent or graphic"],
  ["impersonation", "Pretending to be someone"],
  ["misinformation", "Presented as fact but false or harmful"],
  ["other", "Something else"],
];

export const CONTENT_LABEL: Record<ContentKind, string> = {
  post: "update",
  note: "note",
  phrase: "phrase",
  profile: "name or links",
  movie_tape: "film",
  movie_segment: "segment",
  movie_comment: "comment",
  comment: "comment",
  story_comment: "comment",
};

/** Send a report; resolves to the line to show the member. */
export async function reportContent(kind: ContentKind, target: string, reason: string, detail: string | null): Promise<string> {
  const { data, error } = await supabaseBrowser().rpc("content_report", {
    report_kind: kind,
    target,
    why: reason,
    more: detail,
  });
  if (error) throw new Error(/function .* does not exist|schema cache/i.test(error.message) ? "Reports for this are not switched on yet." : error.message);
  if (data === "duplicate") return `You have already reported this ${CONTENT_LABEL[kind]}.`;
  if (data === "limit") return "That is a lot of reports for one hour. Try again later.";
  return "Reported. A moderator will look at it.";
}
