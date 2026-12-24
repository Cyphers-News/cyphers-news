import { supabaseBrowser } from "@/lib/supabase/client";
import { shrinkImage } from "@/lib/community/image";
import type { Dest } from "@/lib/share/cards";

/*
 * Photos in Lodges, group chats and private chats
 * (supabase/migrations/20261223210000_social_round.sql). The site's server
 * checks and cleans a photo (/api/upload/image, kind "chat") and keeps it in
 * a private bucket; chat_photo_send() sends it as an ordinary message with
 * the picture beside it. There is no public address: the browser asks for
 * links that work for an hour, and only somebody who can read the message
 * gets one.
 */
export const CHAT_PHOTOS = "chat-photos";
/** How long a link to a photo works. */
const LINK_SECONDS = 3600;

export type MessagePhoto = { path: string; width: number | null; height: number | null };

/** The words chat_photo_send() gives a photo that came without any: the calculator's own pages and the chat lists show them, a page that shows the picture leaves them out. */
const NO_WORDS = new Set(["Photo", "Another photo", "One more photo", "And another photo", "Yet another photo", "Photo again"].map((t) => `\u{1f4f7} ${t}`));
export const onlyPhoto = (body: string) => NO_WORDS.has(body.trim());

type Kept = { path: string; width?: number; height?: number };
/** Photos the server has kept that are not sent yet: when a message is refused, trying again does not upload its photo again. */
const kept = new WeakMap<File, Kept>();

async function keep(file: File): Promise<Kept> {
  const had = kept.get(file);
  if (had) return had;
  const { blob } = await shrinkImage(file, 1600).catch((e: unknown) => {
    throw e instanceof DOMException ? new Error("This photo could not be read. Choose another one.") : e;
  });
  const form = new FormData();
  form.set("kind", "chat");
  form.set("file", blob, "picture");
  let res: Response;
  try {
    res = await fetch("/api/upload/image", { method: "POST", body: form, credentials: "same-origin" });
  } catch {
    throw new Error("The photo could not be sent. Check your connection and try again.");
  }
  const up = (await res.json().catch(() => ({}))) as { path?: string; width?: number; height?: number; error?: string };
  if (!res.ok || !up.path) throw new Error(up.error || "The photo could not be sent. Try again in a moment.");
  const made = { path: up.path, width: up.width, height: up.height };
  kept.set(file, made);
  return made;
}

/** Send a photo, with words or without. Resolves to the new message's id; rejects with words fit to show. */
export async function sendChatPhoto(opts: { dest: Dest; target: string; file: File; words?: string; reply?: string | null; tagged?: string[] }): Promise<string> {
  const up = await keep(opts.file);
  const { data, error } = await supabaseBrowser().rpc("chat_photo_send", {
    dest: opts.dest,
    target: opts.target,
    photo: up.path,
    words: opts.words?.trim() || null,
    reply: opts.reply ?? null,
    tagged: opts.tagged?.length ? opts.tagged : null,
    wide: up.width ?? null,
    high: up.height ?? null,
  });
  if (error) {
    // too old, or sent already: the next try uploads it afresh
    if (/choose the photo again|sent already/i.test(error.message)) kept.delete(opts.file);
    if (/could not find the function|schema cache/i.test(error.message)) throw new Error("Photos in chats are not switched on yet.");
    if (/failed to fetch|load failed|networkerror/i.test(error.message)) throw new Error("The photo could not be sent. Check your connection and try again.");
    throw new Error(error.message);
  }
  const row = (data as { made_id: string | null; refused: string | null }[] | null)?.[0];
  if (row?.refused) throw new Error(row.refused);
  if (!row?.made_id) throw new Error("That did not send. Try again.");
  kept.delete(opts.file);
  return row.made_id;
}

/** The photos on a page of messages, by message id: null while the database is older than this. Rejects when it could not be asked, so the caller can ask again. */
export async function photosFor(where: "messages" | "lodge", ids: string[]): Promise<Record<string, MessagePhoto> | null> {
  const out: Record<string, MessagePhoto> = {};
  const col = where === "lodge" ? "forum_message_id" : "message_id";
  // the ids go in the address, which has a longest length: a hundred at a time (and an empty room still asks, to learn whether photos are there at all)
  const parts = Array.from({ length: Math.max(1, Math.ceil(ids.length / 100)) }, (_, i) => ids.slice(i * 100, i * 100 + 100));
  const answers = await Promise.all(parts.map((part) => supabaseBrowser().from("message_photos").select(`${col}, path, width, height`).in(col, part)));
  for (const { data, error } of answers) {
    if (error && /PGRST205|42P01|schema cache|does not exist/i.test(`${error.code} ${error.message}`)) return null;
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as unknown as (MessagePhoto & Record<string, unknown>)[]) {
      const id = r[col];
      if (typeof id === "string") out[id] = { path: r.path, width: r.width, height: r.height };
    }
  }
  return out;
}

const links = new Map<string, { url: string; until: number }>();
/** Links to photos, by path, asked for an hour at a time and again shortly before it runs out, or at once with `again` (a picture that did not load). A path nobody may see has none. */
export async function photoLinks(paths: string[], again = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (again) for (const p of paths) links.delete(p);
  const need = [...new Set(paths)].filter((p) => (links.get(p)?.until ?? 0) < now + 300_000);
  for (let i = 0; i < need.length; i += 100) {
    const { data } = await supabaseBrowser().storage.from(CHAT_PHOTOS).createSignedUrls(need.slice(i, i + 100), LINK_SECONDS);
    for (const r of data ?? []) if (r.path && r.signedUrl) links.set(r.path, { url: r.signedUrl, until: now + LINK_SECONDS * 1000 });
  }
  return Object.fromEntries(paths.flatMap((p) => (links.has(p) ? [[p, links.get(p)!.url]] : [])));
}
