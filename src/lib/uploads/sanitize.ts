/**
 * Server-side checks for a picture a member uploads (avatar, profile header,
 * post photo, project cover, story photo). Nothing the browser says about
 * the file is trusted: not its name, not its declared type, not its size.
 * The bytes are sniffed, decoded with hard pixel limits, and drawn again as
 * a fresh WebP, which leaves behind EXIF, GPS, ICC comments, XMP and
 * anything appended to the file. It is also made solid: see MATTE.
 *
 * No imports from the app, so the regression tests can load it directly
 * (`node tests/security/uploads.test.ts`). The image library is passed in.
 */

export type UploadKind = "avatar" | "banner" | "post" | "cover" | "story" | "comment" | "chat";

/** Longest edge kept for each kind, in pixels. "link" is a page's own picture on its card, which nobody uploads (src/lib/links/picture.ts). */
export const EDGE: Record<UploadKind | "link", number> = { avatar: 512, banner: 1600, post: 1600, cover: 1600, story: 1600, comment: 1600, chat: 1600, link: 1200 };

/** The most the server will read from a request. Browsers shrink first, so real uploads are far smaller. */
export const MAX_INPUT_BYTES = 8 * 1024 * 1024;
/** What may be stored: the bucket's own limit. */
export const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
/** Decompression-bomb guard: refuse anything that would decode to more than this many pixels. */
export const MAX_PIXELS = 40_000_000;
/** And refuse silly shapes (a 1 x 40,000,000 strip passes the pixel count). */
export const MAX_SIDE = 12_000;

/**
 * What a see-through picture is laid on, the colour of the page (--page-base),
 * before it is stored. The checker is sent a JPEG, which has no transparency,
 * so a picture drawn in the transparency alone (every pixel black, some of
 * them see-through) reached it as a black square and showed itself to anyone
 * who opened the file on a light page. A solid picture looks the same to the
 * checker, to a moderator and to everybody else.
 */
export const MATTE = { r: 6, g: 10, b: 7 };

export type Sniffed = "jpeg" | "png" | "webp";

/** What the first bytes say the file is, or null. SVG, HTML, GIF, PDF and executables all come back null. */
export function sniff(bytes: Uint8Array): Sniffed | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return "png";
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "webp";
  return null;
}

/** The parts of the image library this module uses (sharp's API). */
export interface SharpLike {
  (input: Uint8Array, options: Record<string, unknown>): SharpPipeline;
}
interface SharpPipeline {
  metadata(): Promise<{ format?: string; width?: number; height?: number; pages?: number; hasAlpha?: boolean }>;
  rotate(): SharpPipeline;
  resize(options: Record<string, unknown>): SharpPipeline;
  flatten(options: Record<string, unknown>): SharpPipeline;
  webp(options: Record<string, unknown>): SharpPipeline;
  jpeg(options: Record<string, unknown>): SharpPipeline;
  toBuffer(): Promise<Buffer>;
}

export class UploadRejected extends Error {
  readonly status: number;
  constructor(message: string, status = 415) {
    super(message);
    this.status = status;
  }
}

export interface Cleaned {
  bytes: Buffer;
  width: number;
  height: number;
  source: Sniffed;
}

/**
 * Check and rebuild one picture. Throws UploadRejected with a message fit to
 * show the member; anything else thrown is a server fault.
 */
export async function cleanImage(sharp: SharpLike, input: Uint8Array, kind: UploadKind | "link"): Promise<Cleaned> {
  if (input.length === 0) throw new UploadRejected("That file is empty.", 400);
  if (input.length > MAX_INPUT_BYTES) throw new UploadRejected("That picture is too large. Try one under 8 MB.", 413);
  const source = sniff(input);
  if (!source) throw new UploadRejected("Use a JPEG, PNG or WebP picture.");

  const options = { failOn: "error", limitInputPixels: MAX_PIXELS, animated: false, sequentialRead: true };
  let meta: Awaited<ReturnType<SharpPipeline["metadata"]>>;
  try {
    // the header only: no pixels are decoded here, so the size check below can
    // name the problem; the decode further down keeps the pixel limit
    meta = await sharp(input, { ...options, limitInputPixels: false }).metadata();
  } catch {
    throw new UploadRejected("That picture could not be read.", 422);
  }
  // the decoder must agree with the signature: a PNG header on a JPEG body is refused
  if (meta.format !== source) throw new UploadRejected("That picture could not be read.", 422);
  const { width = 0, height = 0 } = meta;
  if (!width || !height) throw new UploadRejected("That picture could not be read.", 422);
  if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) {
    throw new UploadRejected("That picture is too big. Try one under 12,000 pixels on each side.", 413);
  }

  let bytes: Buffer = Buffer.alloc(0);
  try {
    // Noise can still push a clean WebP over the storage limit.
    for (const [edge, quality] of [[EDGE[kind], 84], [Math.min(EDGE[kind], 1280), 76], [Math.min(EDGE[kind], 800), 72]]) {
      bytes = await sharp(input, options)
        .rotate()
        .resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true })
        .flatten({ background: MATTE })
        .webp({ quality, effort: 4 })
        .toBuffer();
      if (bytes.length <= MAX_OUTPUT_BYTES) break;
    }
  } catch {
    throw new UploadRejected("That picture could not be read.", 422);
  }
  if (bytes.length > MAX_OUTPUT_BYTES) throw new UploadRejected("That picture is still too large after resizing.", 413);
  const out = await sharp(bytes, { failOn: "error" }).metadata();
  if (out.hasAlpha) throw new Error("the rebuilt picture is not solid");
  return { bytes, width: out.width ?? 0, height: out.height ?? 0, source };
}

/** The stored name: chosen by the server, never by the member. */
export function storagePath(userId: string, kind: UploadKind, now = Date.now(), nonce = randomTag()): string {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error("bad user id");
  const name = `${kind}-${now}-${nonce}.webp`;
  if (kind === "post") return `${userId}/posts/${name}`;
  // a Discover project's cover: its own folder and its own cap (avatars_room_for)
  if (kind === "cover") return `${userId}/covers/${name}`;
  // a 24-hour story's photo: its own folder and cap too, cleared daily by /api/cron/stories
  if (kind === "story") return `${userId}/stories/${name}`;
  // a photo as a comment on Sync
  if (kind === "comment") return `${userId}/comments/${name}`;
  // a photo in a chat (kind "chat") goes in the private chat-photos bucket, at <member>/chat-….webp
  if (kind === "banner") return `${userId}/banner/${name}`;
  return `${userId}/${name}`;
}

function randomTag(): string {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}
