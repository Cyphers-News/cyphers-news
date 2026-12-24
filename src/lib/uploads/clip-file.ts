/*
 * What a video file is, read from its own bytes. The browser uses this
 * before it sends a video (clips.ts), the server after the video arrived
 * (/api/upload/clip/done). Neither the name nor the type the browser gives a
 * file is trusted.
 *
 * No imports from the app, so the regression tests can load it directly
 * (`node --test tests/security/clips.test.ts`).
 */

export type ClipType = "video/mp4" | "video/quicktime" | "video/webm";

/** How much of the start of a file sniffClip() is given. */
export const HEAD_BYTES = 4096;

/** An MP4 or MOV names its kind in its first box. Films only: a photo (heic, avif) or a song (M4A) is built the same way. */
const FILM = new Set(["isom", "iso2", "iso3", "iso4", "iso5", "iso6", "iso7", "iso8", "iso9", "mp41", "mp42", "mp71", "avc1", "hvc1", "hev1", "M4V ", "M4VH", "M4VP", "MSNV", "XAVC", "f4v ", "dash", "cmfc", "cmf2", "3gp4", "3gp5", "3gp6", "3gp7", "3ge6", "3gg6", "3g2a", "3g2b", "3g2c", "mmp4"]);
const NOT_FILM = /^(M4A |M4B |M4P |F4A |F4B |hei[cxms]|hev[cxms]|mif[12]|msf1|avi[fs]|miaf|crx |jp2 |jxl )$/;

const word = (b: Uint8Array, at: number) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);

/** What the first bytes say the file is, or null: a web page, a picture, a song and an .mkv or .avi film all come back null. */
export function sniffClip(b: Uint8Array): ClipType | null {
  if (b.length < 16) return null;
  if (word(b, 4) === "ftyp") {
    const size = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(0);
    if (size < 16 || size % 4 || size > b.length) return null;
    const major = word(b, 8);
    if (major === "qt  ") return "video/quicktime";
    if (NOT_FILM.test(major)) return null;
    // some cameras put their own name first and the common ones behind it
    for (let at = 8; at < size; at += 4) if (at !== 12 && FILM.has(word(b, at))) return "video/mp4";
    return null;
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return docType(b) === "webm" ? "video/webm" : null;
  return null;
}

/** The kind a WebM or Matroska file gives in its header (an EBML header: elements of name, length, content). */
function docType(b: Uint8Array): string | null {
  // a number that says how long it is itself, in the zeros its first byte starts with
  const number = (at: number, keepMark: boolean): [value: number, next: number] | null => {
    const long = Math.clz32(b[at] ?? 0) - 23;
    if (long < 1 || long > 8 || at + long > b.length) return null;
    let v = keepMark ? b[at] : b[at] & (0xff >> long);
    for (let i = 1; i < long; i++) v = v * 256 + b[at + i];
    return [v, at + long];
  };
  const head = number(4, false);
  if (!head) return null;
  const end = Math.min(b.length, head[1] + head[0]);
  for (let at = head[1]; at < end; ) {
    const name = number(at, true);
    const size = name && number(name[1], false);
    if (!size || size[1] + size[0] > end) return null;
    if (name[0] === 0x4282) return String.fromCharCode(...b.subarray(size[1], size[1] + Math.min(size[0], 16))).replace(/\0+$/, "");
    at = size[1] + size[0];
  }
  return null;
}

/* ---------------------------------------------------- where it was filmed */

type Box = { type: string; at: number; size: number; head: number };
type Patch = { at: number; bytes: Uint8Array<ArrayBuffer> };

/*
 * What a film needs to play, and all that stays. Phones and cameras write the
 * place, the time, the owner's device and more into the others: udta, meta
 * and uuid, and dash cams into boxes only they know, or into spare room.
 */
const FILM_PARTS = new Set(["ftyp", "styp", "moov", "moof", "mdat", "sidx", "ssix", "mfra", "wide"]);
const TABLE_PARTS = new Set(["mvhd", "trak", "mvex", "iods"]);
const TRACK_PARTS = new Set(["tkhd", "edts", "tref", "tapt", "mdia"]);
const MEDIA_PARTS = new Set(["mdhd", "hdlr", "minf", "elng"]);
const MOST_BOXES = 20_000;
const MOST_MOOV = 32 * 1024 * 1024;
const MOST_SAMPLES = 200_000;

function boxAt(v: DataView, at: number, end: number, base = 0): Box | null {
  if (end - at < 8) return null;
  let size = v.getUint32(at - base);
  let head = 8;
  if (size === 1) {
    if (end - at < 16) return null;
    size = v.getUint32(at - base + 8) * 2 ** 32 + v.getUint32(at - base + 12);
    head = 16;
  } else if (size === 0) size = end - at; // to the end of the file
  if (size < head || at + size > end) return null;
  const type = String.fromCharCode(v.getUint8(at - base + 4), v.getUint8(at - base + 5), v.getUint8(at - base + 6), v.getUint8(at - base + 7));
  return { type, at, size, head };
}

/** The boxes inside a stretch of `v`, or null when they don't add up. */
function boxesIn(v: DataView, from: number, to: number): Box[] | null {
  const out: Box[] = [];
  // fewer than eight bytes left over hold no box: some cameras close a list with four zeros
  for (let at = from; to - at >= 8; ) {
    const b = boxAt(v, at, to);
    if (!b || out.length > MOST_BOXES) return null;
    out.push(b);
    at += b.size;
  }
  return out;
}

/**
 * The same MP4 or MOV without where and when it was filmed and on whose
 * device: every box a film can do without becomes an empty "free" one of the
 * same length, so every other byte stays where the film's own tables say it
 * is, and what is left behind the last box is cut off. An action camera or a
 * drone also keeps a track of its position beside the picture and the sound,
 * so tracks that are neither go too. Null when the file can't be read well
 * enough to promise that.
 */
export async function withoutPlace(file: Blob): Promise<Blob | null> {
  const patches: Patch[] = [];
  const data: Box[] = [];
  let moov: Box | null = null;
  let end = 0;
  for (let n = 0; end < file.size; n++) {
    if (n > MOST_BOXES) return null;
    const at = end;
    const start = await file.slice(at, at + 16).arrayBuffer();
    const b = boxAt(new DataView(start), at, file.size, at);
    if (!b) {
      // a film's own part that is cut short is a broken film; anything else is loose bytes at the end
      if (start.byteLength >= 8 && FILM_PARTS.has(word(new Uint8Array(start), 4))) return null;
      break;
    }
    end = at + b.size;
    if (b.type === "moov") {
      if (moov) return null;
      moov = b;
    } else if (b.type === "mdat") data.push(b);
    else if (!FILM_PARTS.has(b.type)) {
      const head = new Uint8Array(await file.slice(b.at, b.at + b.head).arrayBuffer());
      const empty = new Uint8Array(b.size);
      empty.set(head);
      empty.set(FREE, 4);
      patches.push({ at: b.at, bytes: empty });
    }
  }
  if (!moov || moov.size > MOST_MOOV) return null;

  const bytes = new Uint8Array(await file.slice(moov.at, moov.at + moov.size).arrayBuffer());
  const spare = cleanMoov(bytes, moov.head);
  if (!spare) return null;
  patches.push({ at: moov.at, bytes });
  // nothing but film data is ever blanked for a track that goes
  for (const [at, size] of spare) if (data.some((d) => at >= d.at + d.head && at + size <= d.at + d.size)) patches.push({ at, bytes: new Uint8Array(size) });

  patches.sort((a, b) => a.at - b.at);
  const parts: BlobPart[] = [];
  let done = 0;
  for (const p of patches) {
    const fresh = p.bytes.subarray(Math.max(0, done - p.at)); // two tracks may share a stretch
    if (!fresh.length) continue;
    const at = Math.max(done, p.at);
    if (at > done) parts.push(file.slice(done, at));
    parts.push(fresh);
    done = at + fresh.length;
  }
  if (done < end) parts.push(file.slice(done, end));
  const out = new Blob(parts, { type: file.type });
  return out.size === end ? out : null;
}

const FREE = [0x66, 0x72, 0x65, 0x65];

/** Empties the boxes about the film in its table of contents, in place. Answers the stretches of the file that belonged to tracks taken out, or null when it doesn't add up. */
function cleanMoov(bytes: Uint8Array, head: number): [at: number, size: number][] | null {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const inside = (b: Box) => boxesIn(v, b.at + b.head, b.at + b.size);
  const empty = (b: Box) => {
    bytes.set(FREE, b.at + 4);
    bytes.fill(0, b.at + b.head, b.at + b.size);
  };
  /** The two times (made, changed) that mvhd, tkhd and mdhd start with. */
  const untimed = (b: Box) => {
    const long = bytes[b.at + b.head] === 1 ? 16 : 8;
    if (b.size >= b.head + 4 + long) bytes.fill(0, b.at + b.head + 4, b.at + b.head + 4 + long);
  };

  const all = boxesIn(v, head, bytes.length);
  if (!all) return null;
  // a film in pieces (a screen or browser recording) keeps its tracks: the pieces name them
  const inPieces = all.some((b) => b.type === "mvex");
  const spare: [number, number][] = [];
  const empties: Box[] = [];
  const times: Box[] = [];
  let shown = 0;
  for (const b of all) {
    if (!TABLE_PARTS.has(b.type)) empties.push(b);
    else if (b.type === "mvhd") times.push(b);
    else if (b.type === "trak") {
      const parts = inside(b);
      const media = parts?.find((x) => x.type === "mdia");
      const about = media && inside(media);
      if (!parts || !about) return null;
      const handler = about.find((x) => x.type === "hdlr" && x.size >= x.head + 12);
      const what = handler ? word(bytes, handler.at + handler.head + 8) : "vide";
      if (what !== "vide" && what !== "soun" && !inPieces) {
        for (const x of samplesOf(v, about, inside)) spare.push(x);
        empties.push(b);
        continue;
      }
      if (what === "vide") shown++;
      for (const x of parts) if (!TRACK_PARTS.has(x.type)) empties.push(x);
      for (const x of about) if (!MEDIA_PARTS.has(x.type)) empties.push(x);
      for (const x of [...parts, ...about]) if (x.type === "tkhd" || x.type === "mdhd") times.push(x);
    }
  }
  if (!shown) return null;
  empties.forEach(empty);
  times.forEach(untimed);
  return spare;
}

/** Where in the file a track's own data is, from its tables: empty when they can't be read. */
function samplesOf(v: DataView, media: Box[], inside: (b: Box) => Box[] | null): [number, number][] {
  const minf = media.find((b) => b.type === "minf");
  const stbl = minf && inside(minf)?.find((b) => b.type === "stbl");
  const tables = (stbl && inside(stbl)) || [];
  const table = (type: string, headed: number) => {
    const b = tables.find((x) => x.type === type);
    return b && b.size >= b.head + headed ? { from: b.at + b.head, end: b.at + b.size } : null;
  };
  const sizes = table("stsz", 12);
  const runs = table("stsc", 8);
  const wide = table("co64", 8);
  const chunks = wide ?? table("stco", 8);
  if (!sizes || !runs || !chunks) return [];
  const each = v.getUint32(sizes.from + 4);
  const samples = v.getUint32(sizes.from + 8);
  const nRuns = v.getUint32(runs.from + 4);
  const nChunks = v.getUint32(chunks.from + 4);
  const step = wide ? 8 : 4;
  if (samples > MOST_SAMPLES || nChunks > MOST_SAMPLES || nRuns > nChunks) return [];
  if ((!each && sizes.from + 12 + samples * 4 > sizes.end) || runs.from + 8 + nRuns * 12 > runs.end || chunks.from + 8 + nChunks * step > chunks.end) return [];

  const out: [number, number][] = [];
  let sample = 0;
  for (let c = 0, r = 0; c < nChunks && sample < samples; c++) {
    while (r + 1 < nRuns && v.getUint32(runs.from + 8 + (r + 1) * 12) <= c + 1) r++;
    const inChunk = v.getUint32(runs.from + 8 + r * 12 + 4);
    let size = 0;
    for (let i = 0; i < inChunk && sample < samples; i++, sample++) size += each || v.getUint32(sizes.from + 12 + sample * 4);
    const p = chunks.from + 8 + c * step;
    const at = wide ? v.getUint32(p) * 2 ** 32 + v.getUint32(p + 4) : v.getUint32(p);
    if (size) out.push([at, size]);
  }
  return out;
}
