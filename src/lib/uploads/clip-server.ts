import type { SupabaseClient } from "@supabase/supabase-js";
import { HEAD_BYTES, sniffClip } from "./clip-file";

/* What the two video routes share (/api/upload/clip and /api/upload/clip/done). Server only. */

export const CLIP_BUCKET = "clips";
export type ClipRow = { id: string; path: string; type: string; state: "started" | "waiting" | "up" | "refused" };

export const CLIPS_OFF = { error: "Videos are not switched on yet. Send a photo or words for now." };

/** The database allows six videos a day; this only stops somebody hammering one server. */
export const CLIP_DOOR = {
  what: "clip",
  most: 30,
  windowMs: 3_600_000,
  logIn: "Log in to share a video.",
  notNow: "Your account can't share videos right now.",
  tooMany: "That is a lot of videos for one hour. Try again later.",
};

/** What the first bytes of a stored video say it is. The bucket is private, so the server reads it through an address of its own that lasts a minute. */
export async function kindOfStored(service: SupabaseClient, path: string): Promise<{ kind: ReturnType<typeof sniffClip> } | { error: string }> {
  const link = await service.storage.from(CLIP_BUCKET).createSignedUrl(path, 60);
  if (link.error) return { error: link.error.message };
  try {
    const res = await fetch(link.data.signedUrl, { headers: { range: `bytes=0-${HEAD_BYTES - 1}` }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000) });
    if (!res.ok || !res.body) return { error: `HTTP ${res.status}` };
    // a storage that ignores the range sends all of it: take the start and hang up
    const head = new Uint8Array(HEAD_BYTES);
    let have = 0;
    const reader = res.body.getReader();
    while (have < HEAD_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      head.set(value.subarray(0, HEAD_BYTES - have), have);
      have += Math.min(value.length, HEAD_BYTES - have);
    }
    void reader.cancel().catch(() => {});
    return { kind: sniffClip(head.subarray(0, have)) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
