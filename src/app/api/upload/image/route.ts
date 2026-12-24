import {BodyTooLarge,readImageForm} from "@/lib/uploads/multipart";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { cleanImage, MAX_INPUT_BYTES, storagePath, UploadRejected, type UploadKind } from "@/lib/uploads/sanitize";
import { moderateImage } from "@/lib/uploads/moderate";
import { loadSharp } from "@/lib/uploads/sharp";
import { REVIEW_BUCKET, supabaseService } from "@/lib/supabase/service";
import { fromThisSite } from "@/lib/http/guard";

const BUCKET = "avatars";
/** Photos in Lodges, groups and private chats: a private bucket that only the server writes to. */
const CHAT_BUCKET = "chat-photos";
const KINDS: readonly UploadKind[] = ["avatar", "banner", "post", "cover", "story", "comment", "chat"];

/** A per-instance brake on top of the database's per-member file cap. Room for an evening of photos in a chat. */
const HOURLY = 60;
const recent = new Map<string, number[]>();
function allow(uid: string, now = Date.now()): boolean {
  const since = now - 3_600_000;
  const list = (recent.get(uid) ?? []).filter((t) => t > since);
  if (list.length >= HOURLY) {
    recent.set(uid, list);
    return false;
  }
  list.push(now);
  recent.set(uid, list);
  if (recent.size > 5000) for (const [k, v] of recent) if (!v.some((t) => t > since)) recent.delete(k);
  return true;
}

/**
 * Upload one picture for the signed-in member: an avatar, a profile header,
 * a post photo, a Discover project's cover, a story photo, a photo as a
 * comment on Sync or a photo in a chat. Multipart form with `kind` and
 * `file`. All but avatars and headers are checked like post photos
 * (borderline ones are refused, not held); an admin sees a cover again when
 * vetting the project.
 *
 * Order: sign-in, rate, size, sniff and decode (JPEG, PNG or WebP only, pixel
 * limits), rebuild as WebP without metadata, explicit-image check, then
 * store under a name the server picks, in the member's own folder (see
 * store(): by the server once the bucket is locked, else as the member,
 * with the per-member file cap either way). The
 * picture is only stored, and so only public, once it has passed every step.
 *
 * Answers { url, path } or { error } with a message fit to show. A photo for
 * a chat has no public address: { path, width, height } (keepForChat()).
 */
export async function POST(req: NextRequest) {
  if (!fromThisSite(req)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims.sub;
  if (!uid) return NextResponse.json({ error: "Log in to upload pictures." }, { status: 401 });

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_INPUT_BYTES + 64 * 1024) return NextResponse.json({ error: "That picture is too large. Try one under 8 MB." }, { status: 413 });
  if (!allow(uid)) return NextResponse.json({ error: "That is a lot of pictures for one hour. Try again later." }, { status: 429, headers: { "retry-after": "3600" } });

  // A banned or suspended member keeps a working session until it runs out:
  // refuse them here, before the checker runs, so the route cannot be used
  // as free picture hosting. account_active() answers about the caller only.
  // Fails closed: when the answer can't be had, nothing is stored.
  const standing = await supabase.rpc("account_active");
  if (standing.error) {
    console.error("upload/image standing:", standing.error.message);
    return NextResponse.json({ error: "Picture uploads are paused for a moment. Please try again later." }, { status: 503, headers: { "retry-after": "600" } });
  }
  if (standing.data !== true) return NextResponse.json({ error: "Your account can't upload pictures right now." }, { status: 403 });

  let form: FormData;
  try {
    form = await readImageForm(req,MAX_INPUT_BYTES + 64 * 1024);
  } catch (error) {
    if(error instanceof BodyTooLarge)return NextResponse.json({error:"That picture is too large. Try one under 8 MB."},{status:413});
    return NextResponse.json({ error: "Send the picture as a form upload." }, { status: 400 });
  }
  const kind = form.get("kind");
  const file = form.get("file");
  if (typeof kind !== "string" || !KINDS.includes(kind as UploadKind)) return NextResponse.json({ error: "Unknown upload." }, { status: 400 });
  if (!(file instanceof Blob)) return NextResponse.json({ error: "Choose a picture first." }, { status: 400 });
  if (file.size > MAX_INPUT_BYTES) return NextResponse.json({ error: "That picture is too large. Try one under 8 MB." }, { status: 413 });

  const sharp = loadSharp();
  let cleaned;
  try {
    cleaned = await cleanImage(sharp, new Uint8Array(await file.arrayBuffer()), kind as UploadKind);
  } catch (e) {
    if (e instanceof UploadRejected) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("upload/image clean:", (e as Error).message);
    return NextResponse.json({ error: "That picture could not be read." }, { status: 422 });
  }

  const preview = await sharp(cleaned.bytes, { failOn: "error" })
    .resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();
  const verdict = await moderateImage(preview);
  // the decision is logged; the picture is not kept anywhere
  console.info("upload/image moderation", JSON.stringify({ uid, kind, ...verdict }));
  if (verdict.decision === "unavailable") {
    return NextResponse.json({ error: "Picture uploads are paused for a moment. Please try again later." }, { status: 503, headers: { "retry-after": "600" } });
  }
  if (verdict.decision === "review" && (kind === "avatar" || kind === "banner")) {
    // borderline avatar or header: held privately for an admin, never public until approved
    const held = await hold(uid, kind as UploadKind, cleaned.bytes, verdict.scores);
    if (held) return NextResponse.json(held.body, { status: held.status, headers: { "cache-control": "no-store" } });
  }
  if (verdict.decision === "block" || verdict.decision === "review") {
    return NextResponse.json(
      { error: "This picture could not be approved. Choose another photo that follows the picture rules." },
      { status: 422 },
    );
  }

  if (kind === "chat") return keepForChat(uid, cleaned);

  const path = storagePath(uid, kind as UploadKind);
  const stored = await store(supabase, uid, path, cleaned.bytes, kind as UploadKind);
  if (stored !== "ok") {
    return NextResponse.json(
      {
        error:
          stored === "full"
            ? "You have reached the picture limit. Remove some old ones first."
            : stored === "locked"
              ? "Story photos are stored by the server, and this copy of the site has no storage key. Post words only for now."
              : "The picture could not be saved.",
      },
      { status: stored === "full" ? 409 : stored === "locked" ? 503 : 502 },
    );
  }
  const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  return NextResponse.json({ url, path }, { headers: { "cache-control": "no-store" } });
}

/**
 * Keep a photo for a chat, in the private bucket (20261223210000): only the
 * server can write there, and chat_photo_room() says whether this member has
 * room (60 a day, 400 kept). chat_photo_send() then puts it on a message;
 * one that never got a message goes in the nightly clean-up.
 */
async function keepForChat(uid: string, cleaned: { bytes: Buffer; width: number; height: number }) {
  const service = supabaseService();
  const off = () => NextResponse.json({ error: "Photos in chats are not switched on yet. Send words for now." }, { status: 503 });
  if (!service) return off();
  const room = await service.rpc("chat_photo_room", { member: uid });
  if (room.error) {
    console.error("upload/image chat room:", room.error.message);
    if (/does not exist|could not find the function|schema cache/i.test(room.error.message)) return off();
    return NextResponse.json({ error: "The photo could not be sent. Try again in a minute." }, { status: 502 });
  }
  if (room.data !== true) return NextResponse.json({ error: "That is all the chat photos you can send for now. Try again tomorrow." }, { status: 409 });
  const path = storagePath(uid, "chat");
  const { error } = await service.storage.from(CHAT_BUCKET).upload(path, cleaned.bytes, { cacheControl: "3600", upsert: false, contentType: "image/webp" });
  if (error) {
    console.error("upload/image chat store:", error.message);
    return NextResponse.json({ error: "The photo could not be sent. Try again in a minute." }, { status: 502 });
  }
  return NextResponse.json({ path, width: cleaned.width, height: cleaned.height }, { headers: { "cache-control": "no-store" } });
}

/**
 * Store a cleaned picture in the member's own folder. With the service key,
 * the server asks avatars_room_for_member for the member's file cap and then
 * stores the file itself: once 20261217040000 (story photos) and
 * 20261217090000 (everything else) run, members cannot write to the bucket
 * directly at all. Before 20261217040000 runs that function is not there,
 * and without the key there is no choice: the file is stored as the member,
 * under the storage policies and the same cap.
 */
async function store(
  supabase: Awaited<ReturnType<typeof supabaseServer>>,
  uid: string,
  path: string,
  bytes: Buffer,
  kind: UploadKind,
): Promise<"ok" | "full" | "locked" | "failed"> {
  // story photos change hands quickly (reports, 24 hours): keep caches short
  const options = { cacheControl: kind === "story" ? "60" : "3600", upsert: false, contentType: "image/webp" };
  const service = supabaseService();
  if (service) {
    const room = await service.rpc("avatars_room_for_member", { member: uid, path });
    if (!room.error) {
      if (room.data !== true) return "full";
      const { error } = await service.storage.from(BUCKET).upload(path, bytes, options);
      if (error) console.error("upload/image store (server):", error.message);
      return error ? "failed" : "ok";
    }
    if (!/does not exist|schema cache/i.test(room.error.message)) {
      console.error("upload/image room:", room.error.message);
      return "failed";
    }
  }
  const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, options);
  if (!error) return "ok";
  console.error("upload/image store:", error.message);
  if (!/room|policy|row-level/i.test(error.message)) return "failed";
  // Refused by the bucket's rules. Members may not write to stories/ at all
  // once 20261217040000 has run, so for a story that is the lock, not the cap;
  // for anything else it is the cap until 20261217090000 locks the rest.
  return kind === "story" ? "locked" : "full";
}

/** How many held pictures one member may have waiting at once. */
const MAX_HELD = 3;

/**
 * Put a borderline picture in the private review bucket and the queue, with
 * the server's service key. Null when there is no key (the caller refuses
 * the picture instead, as before the queue existed).
 */
async function hold(uid: string, kind: UploadKind, bytes: Buffer, scores: unknown): Promise<{ status: number; body: object } | null> {
  const service = supabaseService();
  if (!service) return null;
  const { count, error: countError } = await service
    .from("picture_reviews")
    .select("id", { count: "exact", head: true })
    .eq("user_id", uid)
    .eq("source", "held")
    .eq("status", "pending");
  if (countError) {
    console.error("upload/image hold count:", countError.message);
    return null;
  }
  if ((count ?? 0) >= MAX_HELD) {
    return { status: 429, body: { error: "You already have pictures waiting for a moderator. Please wait for those first." } };
  }
  const path = storagePath(uid, kind);
  const stored = await service.storage.from(REVIEW_BUCKET).upload(path, bytes, { contentType: "image/webp", upsert: false });
  if (stored.error) {
    console.error("upload/image hold store:", stored.error.message);
    return null;
  }
  const row = await service.from("picture_reviews").insert({ user_id: uid, kind, source: "held", review_path: path, scores });
  if (row.error) {
    console.error("upload/image hold row:", row.error.message);
    void service.storage.from(REVIEW_BUCKET).remove([path]);
    return null;
  }
  return {
    status: 202,
    body: { held: "Thanks! This picture needs a quick look from a moderator before it shows. It will appear once it is approved." },
  };
}
