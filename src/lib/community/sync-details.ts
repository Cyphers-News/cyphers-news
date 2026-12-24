import { supabaseBrowser } from "@/lib/supabase/client";
import { reactionGlyph } from "./types";

export type EmojiCount = { emoji: string; total: number; mine: boolean };
export type SyncDetails = { edited_at?: string | null; reactions?: EmojiCount[] };

export async function syncDetails(ids: string[], comments = false) {
  const { data, error } = await supabaseBrowser().rpc("sync_details", { ids, for_comments: comments });
  const map = new Map<string, SyncDetails>();
  if (!error) for (const { target_id, edited_at, reactions } of data ?? []) map.set(target_id, { edited_at, reactions });
  return map;
}

/**
 * Give a post or a comment an emoji, or take it back (public.sync_emoji; its
 * rules: supabase/migrations/20261224090000_sync_several_emoji.sql). The heart
 * on a post is its like (public.sync_likes): that one rings the author's bell
 * and reaches the find the post carries. Rejects with words fit to show.
 */
export async function saveReaction({ id, userId, comment, key, on }: { id: string; userId: string; comment: boolean; key: string; on: boolean }): Promise<void> {
  const sb = supabaseBrowser();
  const target = comment ? "comment_id" : "post_id";
  const emoji = reactionGlyph(key);
  const like = !comment && key === "heart";
  // always by name: from their own post a member may take everybody's away
  const mine = (table: "sync_emoji" | "sync_likes") => sb.from(table).delete().eq(target, id).eq("user_id", userId);
  const answers = on
    ? [await (like ? sb.from("sync_likes").insert({ post_id: id }) : sb.from("sync_emoji").insert({ [target]: id, emoji }))]
    : // on a post a heart may also stand there as an emoji, from before it was the like; and a pasted one can lack the mark that makes it red
      await Promise.all([...(like ? [mine("sync_likes")] : []), mine("sync_emoji").in("emoji", key === "heart" ? ["❤️", "❤"] : [emoji])]);
  // 23505: it is there already, given in another tab
  const error = answers.map((a) => a.error).find((e) => e && e.code !== "23505");
  if (!error) return;
  if (error.code === "P0001") throw new Error(error.message);
  throw new Error(/fetch|network|load failed/i.test(error.message) ? "That didn't reach Sync. Check your connection and try again." : "That didn't save. Reload the page and try again.");
}
