import { env } from "@/lib/env";

/** What a report about an update or a comment holds: the words, their pictures and videos (as paths in their buckets), and the post they are on. */
export type Told = { words: string; pictures: string[]; videos: string[]; post: string | null };

/** What the database writes between two versions of words that were changed after a report. */
export const ANOTHER_VERSION = "\n\n[another version]\n";
const PUBLIC = "/storage/v1/object/public/avatars/";
/** Where a picture in the public bucket is. Built from its path, never from an address in a member's words. */
export const pictureAt = (path: string) => env.supabaseUrl.replace(/\/+$/, "") + PUBLIC + path;

// the database writes these lines after the member's words (content_report): the picture, the video, then the post or story
const LINES = /^([\s\S]*?)(?:\n\[photo\] (\S+))?(?:\n\[video\] (\S+))?(?:\n\[(post|story)\] ([0-9a-f-]{36}))?$/;
const PICTURE = /^([0-9a-f-]{36})\/(?:posts|comments)\/[\w-]+\.(?:webp|jpe?g|png)$/;
const VIDEO = /^([0-9a-f-]{36})\/clip-[0-9a-f]{32}\.(?:mp4|webm|mov)$/;

/**
 * Read a reported update or comment as it was kept. The member wrote the
 * words, so a line in them can look like one of the database's own: only the
 * last lines count, and only a picture or a video in the author's own folder
 * is handed back (as its path in the bucket). Anything else stays words. An
 * account that is gone has no folder to compare with: its files are kept while
 * the report waits, and shown.
 */
export function readSnapshot(snapshot: string, author: string | null): Told {
  const words: string[] = [];
  const pictures = new Set<string>();
  const videos = new Set<string>();
  const own = (path: string, form: RegExp) => { const of = form.exec(path)?.[1]; return !!of && (!author || of === author); };
  let post: string | null = null;
  for (const version of snapshot.split(ANOTHER_VERSION)) {
    const [, said, photo, video, on, id] = LINES.exec(version) ?? [null, version];
    let left = said;
    const path = photo?.split(PUBLIC)[1] ?? "";
    if (own(path, PICTURE)) pictures.add(path);
    else if (photo) left += `\n[photo] ${photo}`;
    if (video && own(video, VIDEO)) videos.add(video);
    else if (video) left += `\n[video] ${video}`;
    left = left.trim();
    if (left) words.push(left);
    if (on === "post") post = id;
  }
  return { words: words.join(ANOTHER_VERSION), pictures: [...pictures], videos: [...videos], post };
}
