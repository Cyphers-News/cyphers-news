import type { SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_BUCKET, REVIEW_BUCKET } from "@/lib/supabase/service";
import { isStoryPath } from "./story-path";

/*
 * Story photos on the server, with the service key only. A photo lives at
 * <member>/stories/<file>.webp in the public avatars bucket while its story
 * shows; while a moderator looks at it (held, or withdrawn by its author
 * with a report waiting) it is moved to the same path in the private
 * picture-review bucket, so its public link stops working.
 */

export { isStoryPath };

async function relocate(service: SupabaseClient, path: string, from: string, to: string): Promise<boolean> {
  const got = await service.storage.from(from).download(path);
  if (got.error || !got.data) return false; // nothing there: already moved, or never stored
  const put = await service.storage.from(to).upload(path, got.data, { contentType: "image/webp", upsert: true, cacheControl: "60" });
  if (put.error) {
    console.error("story-photos move:", put.error.message);
    return false;
  }
  const gone = await service.storage.from(from).remove([path]);
  if (gone.error) console.error("story-photos move cleanup:", gone.error.message);
  return true;
}

/** Take a story's photo off public view, keeping it privately for the moderator. */
export function hideStoryPhoto(service: SupabaseClient, path: string): Promise<boolean> {
  return relocate(service, path, PUBLIC_BUCKET, REVIEW_BUCKET);
}

/** Put a kept story's photo back on show. */
export function showStoryPhoto(service: SupabaseClient, path: string): Promise<boolean> {
  return relocate(service, path, REVIEW_BUCKET, PUBLIC_BUCKET);
}

/** Delete a story's photo wherever it is. Resolves to whether nothing went wrong. */
export async function dropStoryPhoto(service: SupabaseClient, path: string): Promise<boolean> {
  const [a, b] = await Promise.all([service.storage.from(PUBLIC_BUCKET).remove([path]), service.storage.from(REVIEW_BUCKET).remove([path])]);
  if (a.error) console.error("story-photos drop:", a.error.message);
  if (b.error) console.error("story-photos drop private:", b.error.message);
  return !a.error && !b.error;
}

/** After a report or a withdrawal: if the story should be private now, move its photo. */
export async function hideIfHeld(service: SupabaseClient, story: string): Promise<void> {
  const { data, error } = await service.rpc("story_photo_state", { story });
  if (error) {
    // before 20261217040000_stories_hardening.sql runs there is nothing to ask
    if (!/does not exist|schema cache/i.test(error.message)) console.error("story-photos state:", error.message);
    return;
  }
  const row = (Array.isArray(data) ? data[0] : data) as { photo_path: string | null; author_id: string; hide: boolean } | undefined;
  if (row?.hide && isStoryPath(row.photo_path, row.author_id)) await hideStoryPhoto(service, row.photo_path);
}
