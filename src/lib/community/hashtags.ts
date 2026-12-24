/*
 * Hashtags in Sync posts (shown plain, no value beside it). Nothing new is stored: a tag is a word in a post's own
 * text that starts with #, 2 to 30 letters, digits or _ with at least one
 * letter (so "#2" in "I came #2" is no tag), read when the post is shown. Only
 * those characters, so a tag can never carry a link. Tags compare in lower
 * case.
 */

/** A tag where a word may start: at the start, or after a space or opening punctuation. */
const TAG_RE = /(^|[\s([{"'“‘])#([A-Za-z0-9_]{2,30})(?![A-Za-z0-9_])/g;
const HAS_LETTER = /[A-Za-z]/;

/** A post's text as plain pieces and tags, in order, for drawing. */
export type Piece = string | { tag: string; raw: string };

export function piecesOf(text: string): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  for (const m of text.matchAll(TAG_RE)) {
    const raw = m[2];
    if (!HAS_LETTER.test(raw)) continue;
    const start = (m.index ?? 0) + m[1].length;
    if (start > at) out.push(text.slice(at, start));
    out.push({ tag: raw.toLowerCase(), raw });
    at = start + 1 + raw.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** The tags in a text, lower case, each once. */
export function tagsIn(text: string): string[] {
  return [...new Set(piecesOf(text).flatMap((p) => (typeof p === "string" ? [] : [p.tag])))];
}

/** A typed tag made safe and plain: "#Truth" or "truth" to "truth"; null when it is no tag. */
export function cleanTag(typed: string): string | null {
  const t = typed.trim().replace(/^#/, "").toLowerCase();
  return /^[a-z0-9_]{2,30}$/.test(t) && HAS_LETTER.test(t) ? t : null;
}

/** How many tags must be trending before the row shows, and how many people make a tag trend. */
export const TRENDING_MIN_TAGS = 3;
export const TRENDING_MIN_PEOPLE = 2;

/**
 * The tags trending in some recent posts: each counted by the different
 * people who used it (one person posting a tag fifty times counts once, so
 * nobody can push a tag in front of everyone alone), then by posts. Only
 * tags two or more people used; none at all until three such tags exist.
 */
export function trendingTags(rows: { user_id: string; body: string }[], max = 8): { tag: string; people: number; posts: number }[] {
  const by = new Map<string, { people: Set<string>; posts: number }>();
  for (const r of rows) {
    for (const tag of tagsIn(r.body)) {
      const t = by.get(tag) ?? { people: new Set<string>(), posts: 0 };
      t.people.add(r.user_id);
      t.posts += 1;
      by.set(tag, t);
    }
  }
  const list = [...by.entries()]
    .map(([tag, t]) => ({ tag, people: t.people.size, posts: t.posts }))
    .filter((t) => t.people >= TRENDING_MIN_PEOPLE)
    .sort((a, b) => b.people - a.people || b.posts - a.posts || a.tag.localeCompare(b.tag));
  return list.length >= TRENDING_MIN_TAGS ? list.slice(0, max) : [];
}
