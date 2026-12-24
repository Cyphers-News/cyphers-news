import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_BUCKET } from "@/lib/supabase/service";
import { moderateImage } from "@/lib/uploads/moderate";
import { cleanImage } from "@/lib/uploads/sanitize";
import { loadSharp } from "@/lib/uploads/sharp";
import { safeFetch } from "./safe-fetch";

/*
 * The picture on a link's card: the site's own copy of it, so that nobody who
 * reads Sync is seen by the page. It is fetched, drawn again and checked like
 * a photo a member sends, and only a clear yes from the checker keeps it. A
 * card without a picture is fine, so nothing here is ever an error.
 *
 * Server only. The nightly clean-up deletes the pictures no card uses.
 */

const MOST = 5 * 1024 * 1024;
/** Smaller than this is a badge or a counting dot, not a picture of anything. */
const LEAST = 48;

/** Keep the first of `from` that can be used, for the card of `url`. Resolves to its path in the avatars bucket. */
export async function keepPicture(service: SupabaseClient, url: string, from: string[]): Promise<string | null> {
  for (const address of from.slice(0, 2)) {
    try {
      const got = await safeFetch(address, { accept: "image/webp,image/jpeg,image/png;q=0.9", max: MOST, over: "refuse", ms: 7000, want: (t) => t === "" || /^image\/|octet-stream$/.test(t) });
      if (got.status !== 200 || !got.body.length) continue;
      const sharp = loadSharp();
      const { bytes, width, height } = await cleanImage(sharp, got.body, "link");
      if (Math.min(width, height) < LEAST) continue;
      const small = await sharp(bytes, { failOn: "error" }).resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
      const verdict = await moderateImage(small);
      if (verdict.decision !== "allow") {
        console.info("link picture left out:", new URL(url).hostname, JSON.stringify(verdict));
        return null;
      }
      const path = `links/${createHash("sha256").update(url).digest("hex")}.webp`;
      const { error } = await service.storage.from(PUBLIC_BUCKET).upload(path, bytes, { contentType: "image/webp", cacheControl: "3600", upsert: true });
      if (!error) return path;
      console.error("link picture store:", error.message);
      return null;
    } catch {} // not there, not a picture, too big: the next one, or none
  }
  return null;
}
