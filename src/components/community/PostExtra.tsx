"use client";

import type { Post } from "@/lib/community/posts";
import { ClipPlayer } from "./ClipPlayer";
import { FindCardView } from "./FindCardView";
import { LinkCardView } from "./LinkCardView";
import s from "./post-extra.module.css";

/** Whether a post carries a video: its photo is then the video's still, not a picture of its own. */
export const isClip = (post: Pick<Post, "extra">) => post.extra?.kind === "clip";

/**
 * What a post carries besides its words and photo, as its card: a find from
 * the Log, a phrase, a link or a member's video. Nothing when it carries
 * nothing. `compact`: the small one, in a quoted post.
 */
export function PostExtra({ post, userId, compact = false }: { post: Pick<Post, "extra" | "photo_url" | "user_id">; userId: string; compact?: boolean }) {
  const extra = post.extra;
  switch (extra?.kind) {
    case "find":
      return extra.card ? <FindCardView card={extra.card} compact={compact} /> : <p className={s.gone}>This find is no longer in the Log.</p>;
    case "phrase":
      return <FindCardView card={extra.card} compact={compact} />;
    case "link":
      return <LinkCardView card={extra.card} compact={compact} />;
    case "clip":
      return <ClipPlayer card={extra.card} still={post.photo_url} mine={post.user_id === userId} compact={compact} />;
    default:
      return null;
  }
}
