import type { NextRequest } from "next/server";
import { supabaseService } from "@/lib/supabase/service";
import { CLIP_BUCKET, CLIP_DOOR, CLIPS_OFF, kindOfStored, type ClipRow } from "@/lib/uploads/clip-server";
import { memberPost, notThere, refusal, say } from "@/lib/uploads/member-post";

const ISO = /^video\/(mp4|quicktime)$/;

/**
 * A member's video has arrived. JSON body: { id }, from /api/upload/clip.
 *
 * The file is found by the clip's own row (whose it is and where it is are
 * the database's word, never the request's). Its real size and its first
 * bytes are read, and only an MP4, a MOV or a WebM of the kind it was started
 * as is kept; anything else is deleted. clip_ready() then puts it in the
 * queue for a moderator ("waiting"), or up at once for an administrator.
 * Answers { state }; asking twice is harmless.
 */
export async function POST(req: NextRequest) {
  const asked = await memberPost(req, CLIP_DOOR);
  if (asked instanceof Response) return asked;
  const { uid, body } = asked;
  const id = typeof body.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  if (!id) return say({ error: "Choose the video again." }, 400);

  const service = supabaseService();
  if (!service) return say(CLIPS_OFF, 503);
  const found = await service.from("sync_clips").select("id, path, type, state").eq("id", id).eq("user_id", uid).maybeSingle();
  if (found.error) {
    console.error("upload/clip row:", found.error.code, found.error.message);
    return notThere(found.error) ? say(CLIPS_OFF, 503) : say({ error: "The video could not be checked. Try again in a minute." }, 502);
  }
  const clip = found.data as ClipRow | null;
  if (!clip || clip.state === "refused") return say({ error: "Choose the video again." }, 404);
  if (clip.state !== "started") return say({ state: clip.state });

  const files = service.storage.from(CLIP_BUCKET);
  const refuse = async (why: string) => {
    const gone = await files.remove([clip.path]);
    // the nightly clean-up finds it if this did not
    if (gone.error) console.error("upload/clip remove:", gone.error.message);
    return say({ error: why }, 422);
  };

  const info = await files.info(clip.path);
  if (info.error) {
    console.error("upload/clip info:", info.error.message);
    return say({ error: "The video did not arrive. Choose it again." }, 409);
  }
  const size = Number(info.data.size ?? 0);
  if (!Number.isSafeInteger(size) || size < 1) return refuse("That video is empty. Choose another one.");
  const read = await kindOfStored(service, clip.path);
  if ("error" in read) {
    console.error("upload/clip read:", read.error);
    return say({ error: "The video could not be checked. Try again in a minute." }, 502);
  }
  const as = info.data.contentType ?? "";
  // MP4 and MOV are one family, and some programs name one as the other
  const same = (a: string, b: string) => a === b || (ISO.test(a) && ISO.test(b));
  if (!read.kind || !same(read.kind, clip.type) || !same(as.split(";")[0].trim(), clip.type)) {
    console.info("upload/clip refused", JSON.stringify({ uid, id, type: clip.type, as, kind: read.kind, size }));
    return refuse("That file is not a video we can play. Use an MP4, MOV or WebM video.");
  }

  const ready = await service.rpc("clip_ready", { clip: id, member: uid, size });
  if (ready.error) {
    const why = refusal(ready.error);
    if (why) return refuse(why);
    console.error("upload/clip ready:", ready.error.code, ready.error.message);
    return say({ error: "The video could not be checked. Try again in a minute." }, 502);
  }
  return say({ state: ready.data });
}
