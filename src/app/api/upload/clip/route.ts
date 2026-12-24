import type { NextRequest } from "next/server";
import { supabaseService } from "@/lib/supabase/service";
import { CLIP_BUCKET, CLIP_DOOR, CLIPS_OFF, type ClipRow } from "@/lib/uploads/clip-server";
import { memberPost, notThere, refusal, say } from "@/lib/uploads/member-post";

/**
 * Before a member's video is sent. JSON body: { type, size, seconds, width,
 * height }, as the browser read them (lib/uploads/clips.ts).
 *
 * The database decides (clip_start, 20261223210000: the account, the size,
 * the length, six a day, a gigabyte each) and picks the file's name; its own
 * words are passed on when it refuses. Answers { id, path, url }: an address
 * at the storage that takes this one file, once, for two hours. What was
 * said about the file is not believed: /api/upload/clip/done reads the file.
 */
export async function POST(req: NextRequest) {
  const asked = await memberPost(req, CLIP_DOOR);
  if (asked instanceof Response) return asked;
  const { uid, body } = asked;
  const number = (v: unknown, most: number) => (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= most ? v : null);

  const service = supabaseService();
  if (!service) return say(CLIPS_OFF, 503);
  const { data, error } = await service.rpc("clip_start", {
    member: uid,
    kind: typeof body.type === "string" ? body.type.slice(0, 40) : "",
    size: Math.floor(number(body.size, 1e12) ?? 0),
    secs: number(body.seconds, 1e6),
    wide: Math.round(number(body.width, 1e5) ?? 0) || null,
    high: Math.round(number(body.height, 1e5) ?? 0) || null,
  });
  if (error) {
    const why = refusal(error);
    if (why) return say({ error: why }, 409);
    console.error("upload/clip start:", error.code, error.message);
    return notThere(error) ? say(CLIPS_OFF, 503) : say({ error: "The video could not be sent. Try again in a minute." }, 502);
  }
  const made = (Array.isArray(data) ? data[0] : data) as Pick<ClipRow, "id" | "path"> | null;
  if (!made) return say({ error: "The video could not be sent. Try again in a minute." }, 502);

  const door = await service.storage.from(CLIP_BUCKET).createSignedUploadUrl(made.path);
  if (door.error) {
    console.error("upload/clip address:", door.error.message);
    return say({ error: "The video could not be sent. Try again in a minute." }, 502);
  }
  return say({ id: made.id, path: made.path, url: door.data.signedUrl });
}
