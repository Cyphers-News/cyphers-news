import { supabaseBrowser } from "@/lib/supabase/client";
import type { CypherTagRow } from "./types";

/*
 * What a Sync post can carry besides its words and photo: a find from the
 * Log, a link or a video, one of them at most
 * (supabase/migrations/20261223210000_social_round.sql). The tables are
 * closed to the browser: sync_post() makes a post, sync_extras_of() says
 * what the posts on a page carry.
 */

/** A find somebody published in the Log, shared with everything it says there. */
export type FindCard = {
  id: string;
  phrase: string;
  cipher: string | null;
  value: number | null;
  tags: CypherTagRow[];
  created_at: string;
  /** Who found it: likes on the post reach them too. */
  user_id: string;
  name: string | null;
  avatar: string | null;
};
/** A phrase from the phrase database, which nobody's name is on. */
export type PhraseCard = { phrase: string; cipher: string | null; value: number | null };

/** A video or a post that can play in place, or another page of the same three sites (lib/links/known.ts). */
export type LinkKind = "youtube" | "tweet" | "instagram" | "page";
/** What the site's server read about an address (/api/sync/link). `ref` is all a player is ever built from. */
export type LinkCard = {
  url: string;
  kind: LinkKind;
  ref: string | null;
  site: string;
  title: string | null;
  words: string | null;
  author: string | null;
  handle: string | null;
  /** A copy of the page's picture, checked and kept in the avatars bucket. */
  picture: string | null;
};

/** A member's video. Everybody can play it once a moderator has said yes ("up"); until then only its author can. */
export type ClipCard = {
  id: string;
  path: string;
  type: string;
  state: "started" | "waiting" | "up" | "refused";
  seconds: number | null;
  width: number | null;
  height: number | null;
};

/** card is null when the find left the Log, or the video was taken away. */
export type Extra =
  | { kind: "find"; card: FindCard | null }
  | { kind: "phrase"; card: PhraseCard }
  | { kind: "link"; card: LinkCard }
  | { kind: "clip"; card: ClipCard | null };

/** What a new post carries: one of these, or nothing. */
export type NewExtra =
  | { find: string }
  | { card: PhraseCard }
  | { link: string }
  | { clip: string };

/** What the posts carry, by post id. Posts that carry nothing have no entry, and so do all of them when the database is older than this. */
export async function extrasOf(ids: string[]): Promise<Map<string, Extra>> {
  const out = new Map<string, Extra>();
  const ask = [...new Set(ids)].slice(0, 200);
  if (!ask.length) return out;
  let { data, error } = await supabaseBrowser().rpc("sync_extras_of", { ids: ask });
  // without its card a post can look empty, so a bad moment gets a second chance
  if (error && error.code !== "PGRST202") {
    await new Promise((r) => setTimeout(r, 600));
    ({ data, error } = await supabaseBrowser().rpc("sync_extras_of", { ids: ask }));
  }
  if (error) return out;
  for (const r of (data ?? []) as { post_id: string; kind: Extra["kind"]; card: unknown }[]) out.set(r.post_id, { kind: r.kind, card: r.card } as Extra);
  return out;
}

/** Where a link's picture is. */
export function linkPicture(card: Pick<LinkCard, "picture">): string | null {
  return card.picture ? supabaseBrowser().storage.from("avatars").getPublicUrl(card.picture).data.publicUrl : null;
}
