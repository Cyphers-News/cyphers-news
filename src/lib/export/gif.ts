/*
 * A small GIF encoder for pictures drawn on a canvas, ported from the
 * calculator's Print History GIF (public/calc/export-motion.js, which stays
 * as it is): one palette of up to 255 colours by median cut, and every frame
 * after the first carries only the pixels that changed (index 255 is
 * see-through, so the frame underneath shows). It runs in the browser and
 * nothing is sent anywhere.
 */

export type GifOptions = {
  width: number;
  height: number;
  frames: number;
  /** Hundredths of a second each frame stays up. */
  delay: number;
  /** Paints frame `i` (0 to frames - 1) onto the canvas. */
  draw: (ctx: CanvasRenderingContext2D, i: number) => void;
  /** Frames sampled for the palette; first, middle and last when left out. */
  paletteFrames?: number[];
  onProgress?: (done: number) => void;
  signal?: AbortSignal;
};

type Palette = { colors: Uint8Array; size: number; lut: Int16Array };

let lzwStamp: Int32Array | null = null;
let lzwCodes: Uint16Array | null = null;
let lzwGen = 0;

/**
 * GIF LZW, 8-bit minimum code size, codes growing to 12 bits, a clear code
 * when the table is full. Writes into `out` and returns the byte count.
 */
function lzw(idx: Uint8Array, out: Uint8Array): number {
  if (!lzwStamp || !lzwCodes) {
    lzwStamp = new Int32Array(4096 * 256);
    lzwCodes = new Uint16Array(4096 * 256);
  }
  const stamp = lzwStamp;
  const codes = lzwCodes;
  let gen = ++lzwGen;
  const n = idx.length;
  let codeSize = 9;
  let next = 258;
  let acc = 0;
  let nbits = 0;
  let o = 0;
  const put = (code: number) => {
    acc |= code << nbits;
    nbits += codeSize;
    while (nbits >= 8) {
      out[o++] = acc & 255;
      acc >>>= 8;
      nbits -= 8;
    }
  };

  put(256);
  let prefix = idx[0];
  for (let i = 1; i < n; i++) {
    const k = idx[i];
    const key = (prefix << 8) | k;
    if (stamp[key] === gen) {
      prefix = codes[key];
      continue;
    }
    put(prefix);
    if (next >= 1 << codeSize && codeSize < 12) codeSize++;
    if (next >= 4095) {
      put(256);
      codeSize = 9;
      next = 258;
      gen = ++lzwGen;
    } else {
      stamp[key] = gen;
      codes[key] = next++;
    }
    prefix = k;
  }
  put(prefix);
  if (next >= 1 << codeSize && codeSize < 12) codeSize++;
  put(257);
  if (nbits > 0) out[o++] = acc & 255;
  return o;
}

const channel = (key: number, c: number) => (c === 0 ? key >> 10 : c === 1 ? (key >> 5) & 31 : key & 31);
const key15 = (px: Uint8ClampedArray, i: number) => ((px[i] >> 3) << 10) | ((px[i + 1] >> 3) << 5) | (px[i + 2] >> 3);

/** Up to 255 colours by median cut over a 15-bit histogram; index 255 is kept for "unchanged since the last frame". */
function palette(hist: Uint32Array): Palette {
  const keys: number[] = [];
  for (let k = 0; k < 32768; k++) if (hist[k] > 0) keys.push(k);
  type Box = { keys: number[]; count: number; axis: number; range: number };
  const boxOf = (list: number[]): Box => {
    const lo = [31, 31, 31];
    const hi = [0, 0, 0];
    let count = 0;
    for (const key of list) {
      for (let c = 0; c < 3; c++) {
        const v = channel(key, c);
        if (v < lo[c]) lo[c] = v;
        if (v > hi[c]) hi[c] = v;
      }
      count += hist[key];
    }
    let axis = 0;
    let range = -1;
    for (let a = 0; a < 3; a++)
      if (hi[a] - lo[a] > range) {
        range = hi[a] - lo[a];
        axis = a;
      }
    return { keys: list, count, axis, range };
  };
  const boxes: Box[] = [boxOf(keys)];
  while (boxes.length < 255) {
    let best = -1;
    let score = 0;
    for (let b = 0; b < boxes.length; b++) {
      if (boxes[b].keys.length < 2 || boxes[b].range < 1) continue;
      const sc = Math.sqrt(boxes[b].count) * boxes[b].range;
      if (sc > score) {
        score = sc;
        best = b;
      }
    }
    if (best < 0) break;
    const box = boxes[best];
    const axis = box.axis;
    box.keys.sort((x, y) => channel(x, axis) - channel(y, axis));
    const half = box.count / 2;
    let run = 0;
    let cut = 1;
    for (let j = 0; j < box.keys.length - 1; j++) {
      run += hist[box.keys[j]];
      cut = j + 1;
      if (run >= half) break;
    }
    boxes.splice(best, 1, boxOf(box.keys.slice(0, cut)), boxOf(box.keys.slice(cut)));
  }
  const colors = new Uint8Array(256 * 3);
  boxes.forEach((box, p) => {
    let r = 0;
    let g = 0;
    let bl = 0;
    let n = 0;
    for (const key of box.keys) {
      const w = hist[key];
      r += ((key >> 10) * 8 + 4) * w;
      g += (((key >> 5) & 31) * 8 + 4) * w;
      bl += ((key & 31) * 8 + 4) * w;
      n += w;
    }
    if (n > 0) {
      colors[p * 3] = Math.round(r / n);
      colors[p * 3 + 1] = Math.round(g / n);
      colors[p * 3 + 2] = Math.round(bl / n);
    }
  });
  return { colors, size: Math.max(1, boxes.length), lut: new Int16Array(32768).fill(-1) };
}

function nearest(pal: Palette, key: number): number {
  const hit = pal.lut[key];
  if (hit >= 0) return hit;
  const r = (key >> 10) * 8 + 4;
  const g = ((key >> 5) & 31) * 8 + 4;
  const b = (key & 31) * 8 + 4;
  let best = 0;
  let dist = 1e9;
  for (let i = 0; i < pal.size; i++) {
    const dr = pal.colors[i * 3] - r;
    const dg = pal.colors[i * 3 + 1] - g;
    const db = pal.colors[i * 3 + 2] - b;
    const d = dr * dr * 3 + dg * dg * 4 + db * db * 2;
    if (d < dist) {
      dist = d;
      best = i;
    }
  }
  pal.lut[key] = best;
  return best;
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const put16 = (arr: Uint8Array, at: number, v: number) => {
  arr[at] = v & 255;
  arr[at + 1] = (v >> 8) & 255;
};

function aborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
}

/** Draws every frame and writes them as one looping GIF. */
export async function makeGif(o: GifOptions): Promise<Blob> {
  const W = Math.max(1, Math.round(o.width));
  const H = Math.max(1, Math.round(o.height));
  const frames = Math.max(1, Math.round(o.frames));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This browser can't draw the picture.");

  // the palette, from a few frames so colours that only show later still get a place
  const hist = new Uint32Array(32768);
  const samples = [...new Set((o.paletteFrames ?? [0, Math.floor(frames / 2), frames - 1]).filter((f) => f >= 0 && f < frames))];
  for (const f of samples) {
    aborted(o.signal);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    o.draw(ctx, f);
    const px = ctx.getImageData(0, 0, W, H).data;
    for (let p = 0; p < px.length; p += 4) hist[key15(px, p)]++;
    await pause();
  }
  const pal = palette(hist);

  const parts: BlobPart[] = [];
  const head = new Uint8Array(13 + 768 + 19);
  let h = 0;
  for (const ch of "GIF89a") head[h++] = ch.charCodeAt(0);
  put16(head, h, W);
  h += 2;
  put16(head, h, H);
  h += 2;
  head[h++] = 0xf7; // a 256-entry global colour table
  head[h++] = 0;
  head[h++] = 0;
  head.set(pal.colors, h);
  h += 768;
  head.set([0x21, 0xff, 0x0b], h); // loop forever
  h += 3;
  for (const ch of "NETSCAPE2.0") head[h++] = ch.charCodeAt(0);
  head.set([0x03, 0x01, 0x00, 0x00, 0x00], h);
  parts.push(head);

  let prev: Uint8Array | null = null;
  const idx = new Uint8Array(W * H);
  const packed = new Uint8Array(W * H * 2 + 1024);
  for (let f = 0; f < frames; f++) {
    aborted(o.signal);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    o.draw(ctx, f);
    const px = ctx.getImageData(0, 0, W, H).data;
    const cur = new Uint8Array(W * H);
    for (let i = 0, j = 0; j < cur.length; i += 4, j++) cur[j] = nearest(pal, key15(px, i));
    for (let j = 0; j < idx.length; j++) idx[j] = prev !== null && cur[j] === prev[j] ? 255 : cur[j];
    prev = cur;

    const len = lzw(idx, packed);
    const frame = new Uint8Array(8 + 10 + 1 + len + Math.ceil(len / 255) + 1);
    let at = 0;
    frame.set([0x21, 0xf9, 0x04, f > 0 ? 0x05 : 0x04], at); // keep the last frame under this one; index 255 is see-through
    at += 4;
    put16(frame, at, Math.max(2, Math.round(o.delay)));
    at += 2;
    frame[at++] = 255;
    frame[at++] = 0;
    frame[at++] = 0x2c;
    put16(frame, at, 0);
    at += 2;
    put16(frame, at, 0);
    at += 2;
    put16(frame, at, W);
    at += 2;
    put16(frame, at, H);
    at += 2;
    frame[at++] = 0;
    frame[at++] = 8;
    for (let s = 0; s < len; s += 255) {
      const size = Math.min(255, len - s);
      frame[at++] = size;
      frame.set(packed.subarray(s, s + size), at);
      at += size;
    }
    frame[at++] = 0;
    parts.push(frame.subarray(0, at));
    o.onProgress?.((f + 1) / frames);
    await pause();
  }
  parts.push(new Uint8Array([0x3b]));
  return new Blob(parts, { type: "image/gif" });
}
