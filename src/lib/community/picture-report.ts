import { supabaseBrowser } from "@/lib/supabase/client";

export type PictureKind = "avatar" | "banner" | "post";

/** Why a picture is reported. The database checks the same list. */
export const PICTURE_REASONS: [string, string][] = [
  ["sexual", "Nudity or sexual"],
  ["minor", "Involves a minor"],
  ["graphic", "Graphic or violent"],
  ["hateful", "Hateful"],
  ["impersonation", "Pretending to be someone"],
  ["other", "Something else"],
];
export const REASON_LABEL: Record<string, string> = Object.fromEntries(PICTURE_REASONS);

/** Report another member's picture. Resolves to a message fit to show. */
export async function reportPicture(target: string, kind: PictureKind, url: string, reason: string, detail: string | null, post: string | null = null): Promise<string> {
  const { data, error } = await supabaseBrowser().rpc("picture_report", {
    target,
    picture_kind: kind,
    url,
    post,
    why: reason,
    more: detail,
  });
  if (error) throw new Error(/function .* does not exist|schema cache/i.test(error.message) ? "Picture reports are not switched on yet." : error.message);
  if (data === "duplicate") return "You have already reported this picture.";
  if (data === "limit") return "That is a lot of reports for one hour. Try again later.";
  return "Reported. A moderator will look at it.";
}
