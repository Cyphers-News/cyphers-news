import { env } from "@/lib/env";
import { supabaseBrowser } from "@/lib/supabase/client";
import { HEAD_BYTES, sniffClip, withoutPlace, type ClipType } from "./clip-file";

/*
 * A member's video for Sync, in the browser: read it, take its first good
 * picture, leave out where it was filmed (clip-file.ts), and send it. The
 * site's server hands out an address in the private bucket "clips" and looks
 * at the file once it is there (/api/upload/clip, /api/upload/clip/done);
 * the video itself goes straight to the storage, not through the site.
 */
/** The same limits the database checks (clip_start). */
export const CLIP_LIMITS = { bytes: 50 * 1024 * 1024, seconds: 180, types: ["video/mp4", "video/quicktime", "video/webm"] } as const;
export const CLIP_ACCEPT = "video/mp4,video/quicktime,video/webm";
/** The still's longest edge. */
const STILL = 1600;
/** How long a link to a video works. */
const LINK_SECONDS = 3600;

export type ReadyClip = {
  /** For sync_post(clip). */
  id: string;
  /** "waiting" for everybody but an administrator: a moderator looks before others can play it. */
  state: "waiting" | "up";
  /** A still from the video, sent as the post's photo and checked as every photo is. */
  poster: File;
  seconds: number;
  width: number;
  height: number;
};

const CANT_READ = "This browser can't play that video. Save it as an MP4 and try again.";

/** Check a chosen video and send it. `onPart` hears how much has gone, 0 to 1. Rejects with words fit to show (or an AbortError once `signal` says stop). */
export async function uploadClip(file: File, onPart?: (part: number) => void, signal?: AbortSignal): Promise<ReadyClip> {
  signal?.throwIfAborted();
  if (!file.size) throw new Error("That file is empty. Choose another video.");
  if (file.size > CLIP_LIMITS.bytes) throw new Error(`Keep the video under 50 MB. This one is ${Math.ceil(file.size / 1024 / 1024)} MB.`);
  let type: ClipType | null;
  let clean: Blob | null;
  try {
    type = sniffClip(new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer()));
    clean = type && type !== "video/webm" ? await withoutPlace(file) : file;
  } catch {
    throw new Error("That video could not be opened. Choose it again.");
  }
  if (!type) throw new Error("Use an MP4, MOV or WebM video.");
  // nothing goes up that might still say where it was filmed
  if (!clean) throw new Error("That video is saved in a way we can't read. Save it as an ordinary MP4 and try again.");
  // the cleaned file is the one that is played here, so what is sent has been seen to play
  const seen = await look(clean, signal);

  const start = await ask<{ id: string; url: string }>("/api/upload/clip", { type, size: clean.size, seconds: seen.seconds, width: seen.width, height: seen.height }, signal);
  onPart?.(0);
  await put(start.url, clean, type, onPart, signal);
  const { state } = await ask<{ state: ReadyClip["state"] }>("/api/upload/clip/done", { id: start.id }, signal);
  onPart?.(1);
  return { id: start.id, state, ...seen };
}

/** One question to the site's own server. */
async function ask<T>(address: string, body: object, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(address, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin", signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new Error("The video could not be sent. Check your connection and try again.");
  }
  const said = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok || said.error) throw new Error(said.error || "The video could not be sent. Try again.");
  return said;
}

/** The file itself, to the address the storage gave. XMLHttpRequest, because fetch cannot say how much has gone. */
function put(address: string, body: Blob, type: string, onPart?: (part: number) => void, signal?: AbortSignal): Promise<void> {
  return new Promise((done, fail) => {
    const x = new XMLHttpRequest();
    const lost = () => fail(new Error("The video could not be sent. Check your connection and try again."));
    // a connection that went quiet never says so
    let quiet = setTimeout(() => x.abort(), 90_000);
    const stop = () => x.abort();
    x.open("PUT", address);
    x.setRequestHeader("apikey", env.supabaseKey);
    x.upload.onprogress = (e) => {
      clearTimeout(quiet);
      quiet = setTimeout(() => x.abort(), 90_000);
      if (e.lengthComputable && e.total) onPart?.(Math.min(0.99, e.loaded / e.total));
    };
    x.onload = () => (x.status >= 200 && x.status < 300 ? done() : fail(new Error("The video could not be sent. Try again.")));
    x.onerror = lost;
    x.onabort = () => (signal?.aborted ? fail(signal.reason) : lost());
    x.onloadend = () => {
      clearTimeout(quiet);
      signal?.removeEventListener("abort", stop);
    };
    signal?.addEventListener("abort", stop, { once: true });
    // as the storage's own client sends a file (uploadToSignedUrl): what it calls itself is what the file said it is
    const form = new FormData();
    form.append("cacheControl", String(LINK_SECONDS));
    form.append("", body.slice(0, body.size, type));
    x.send(form);
  });
}

/* ------------------------------------------------ its length, shape and still */

async function look(clip: Blob, signal?: AbortSignal): Promise<{ seconds: number; width: number; height: number; poster: File }> {
  const v = document.createElement("video");
  const address = URL.createObjectURL(clip);
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  try {
    const ready = heard(v, "loadedmetadata", 20_000, signal);
    v.src = address;
    if (!(await ready)) throw new Error(CANT_READ);
    // a recording made in a browser says how long it is only once somebody has been to its end
    if (v.duration === Infinity) {
      v.currentTime = 1e7;
      for (let i = 0; i < 80 && v.duration === Infinity; i++) {
        await new Promise((done) => setTimeout(done, 100));
        signal?.throwIfAborted();
      }
    }
    const seconds = v.duration;
    if (!Number.isFinite(seconds) || seconds <= 0 || !v.videoWidth || !v.videoHeight) throw new Error(CANT_READ);
    // half a second's grace: a phone's three minutes are never exactly three
    if (seconds > CLIP_LIMITS.seconds + 0.5) throw new Error("Keep the video under 3 minutes.");
    const poster = await still(v, seconds, signal);
    return { seconds: Math.min(CLIP_LIMITS.seconds, Math.round(seconds * 10) / 10), width: v.videoWidth, height: v.videoHeight, poster };
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(address);
  }
}

/** Whether the video says `event` in time. False when it fails or stays silent; rejects when `signal` says stop. */
function heard(v: HTMLVideoElement, event: string, ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((done, fail) => {
    const off = new AbortController();
    const end = (yes: boolean) => {
      off.abort();
      clearTimeout(late);
      if (signal?.aborted) fail(signal.reason);
      else done(yes);
    };
    const late = setTimeout(() => end(false), ms);
    v.addEventListener(event, () => end(true), { signal: off.signal });
    v.addEventListener("error", () => end(false), { signal: off.signal });
    signal?.addEventListener("abort", () => end(false), { signal: off.signal });
  });
}

/** A picture from about a second in, or from later on when it is dark there: many videos start in the dark. */
async function still(v: HTMLVideoElement, seconds: number, signal?: AbortSignal): Promise<File> {
  // an iPhone draws nothing from a video that has never been asked to play
  if (v.readyState < 2) {
    const drawn = heard(v, "loadeddata", 4000, signal);
    void v.play().then(() => v.pause()).catch(() => {});
    await drawn;
  }
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(CANT_READ);
  const last = Math.max(0, seconds - 0.1);
  let best = -1;
  let bestAt = 0;
  for (const at of new Set([1, seconds / 4, seconds / 2, (seconds * 3) / 4, 0.1, 0].map((t) => Math.min(t, last)))) {
    signal?.throwIfAborted();
    if (!(await goTo(v, at, signal))) continue;
    const light = lightIn(v, canvas, ctx);
    if (light > best) [best, bestAt] = [light, at];
    if (light > 0.08) break;
  }
  if (best < 0 && v.readyState < 2) throw new Error(CANT_READ);
  if (best >= 0 && v.currentTime !== bestAt) await goTo(v, bestAt, signal);

  const scale = Math.min(1, STILL / Math.max(v.videoWidth, v.videoHeight));
  canvas.width = Math.max(1, Math.round(v.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(v.videoHeight * scale));
  ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
  const as = (type: string, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
  // Safari makes no WebP and hands back a PNG instead
  let blob = await as("image/webp", 0.86);
  if (blob?.type !== "image/webp") blob = await as("image/jpeg", 0.88);
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error(CANT_READ);
  return new File([blob], blob.type === "image/webp" ? "still.webp" : "still.jpg", { type: blob.type });
}

/** Go to a moment and wait for its picture. */
async function goTo(v: HTMLVideoElement, at: number, signal?: AbortSignal): Promise<boolean> {
  const there = heard(v, "seeked", 8000, signal);
  v.currentTime = at;
  if (!(await there)) return false;
  // "seeked" can come a moment before the picture does
  await new Promise<void>((done) => {
    const late = setTimeout(done, 250);
    v.requestVideoFrameCallback?.(() => {
      clearTimeout(late);
      done();
    });
  });
  return v.readyState >= 2;
}

/** How much of the picture is not dark, 0 to 1, from a small copy of it. */
function lightIn(v: HTMLVideoElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): number {
  canvas.width = canvas.height = 48;
  ctx.drawImage(v, 0, 0, 48, 48);
  const px = ctx.getImageData(0, 0, 48, 48).data;
  let lit = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11 > 40) lit++;
  return lit / (48 * 48);
}

/* ------------------------------------------------------------ watching one */

const links = new Map<string, { url: Promise<string | null>; until: number }>();

/** A link to a video, asked for an hour at a time, or null when it is not this member's to watch. Asked for again shortly before it runs out. */
export async function clipLink(path: string): Promise<string | null> {
  const now = Date.now();
  const kept = links.get(path);
  if (kept && kept.until > now) return kept.url;
  const url = supabaseBrowser()
    .storage.from("clips")
    .createSignedUrl(path, LINK_SECONDS)
    .then(({ data }: { data: { signedUrl: string } | null }) => data?.signedUrl ?? null, () => null);
  links.set(path, { url, until: now + (LINK_SECONDS - 300) * 1000 });
  // "not yours to watch" may change with a moderator's yes: ask again next time
  if (!(await url)) links.delete(path);
  return url;
}
