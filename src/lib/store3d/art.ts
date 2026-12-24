import { BOARD, SCREEN } from "./mesh.ts";
import type { Rect, SignSpec, Tone } from "./scene.ts";

/**
 * Everything in the shop that is drawn: the neon names, the big sign, the
 * wrapper round each case and the front of the television inside it. All of
 * it is drawn here, in the page, with the site's own fonts; only the film's
 * cover comes from outside.
 */

export type Fonts = { display: string; sans: string; mono: string };
export type Line = { title: string; when: string; message: string; quoted?: boolean };
/** What gets printed on a tape. */
export type Print = {
  id: string;
  title: string;
  year: number | null;
  director?: string | null;
  minutes?: number | null;
  blurb?: string | null;
  poster?: string | null;
  /** The title's value, on the spine and the foil sticker. */
  number: number;
  /** What is propaganda about it, in two words, on the band along its foot: its theme ("Cold War"). */
  shelf: string;
  lines: Line[];
  /** Who brought it in, on a sticker on the back. */
  by?: string | null;
  /** What the small print credits: the words and the cover both, the cover alone (we wrote the words), or the film chart. */
  credit: "wikipedia" | "stock" | "apple";
};

const LIME = "#a2ff57";
const INK = "#f1f6ee";
const TONES: Record<Tone, string> = { lime: "#8dff3a", red: "#ff2f4b", white: "#e6f6ff" };
/** The same colours as light, for the tubes and what they shine on. */
export const TONE: Record<Tone, [number, number, number]> = { lime: [0.27, 1, 0.06], red: [1, 0.05, 0.1], white: [0.8, 0.93, 1] };

type Ctx = CanvasRenderingContext2D;
export function canvas(w: number, h: number): { c: HTMLCanvasElement; x: Ctx } {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  return { c, x };
}
const spaced = (x: Ctx, em: string) => {
  // Safari learned this late; without it the letters just sit closer
  if ("letterSpacing" in x) (x as Ctx & { letterSpacing: string }).letterSpacing = em;
};
/** The biggest size, up to `max`, at which the text fits across. */
function fit(x: Ctx, text: string, family: string, max: number, across: number, weight = 400): number {
  x.font = `${weight} ${max}px ${family}`;
  const w = x.measureText(text).width;
  return w > across ? Math.floor((max * across) / w) : max;
}
/** Breaks text into lines that fit, at most `most` of them, the last ending in an ellipsis when there is more. */
export function wrap(x: Ctx, text: string, across: number, most: number): string[] {
  const out: string[] = [];
  let line = "";
  const words = text.split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (x.measureText(next).width <= across || !line) {
      line = next;
      continue;
    }
    out.push(line);
    line = words[i];
    if (out.length === most) {
      let last = out[most - 1];
      while (last && x.measureText(last + "…").width > across) last = last.replace(/\s*\S+$/, "");
      out[most - 1] = last + "…";
      return out;
    }
  }
  if (line) out.push(line);
  return out;
}
const rounded = (x: Ctx, a: number, b: number, w: number, h: number, r: number) => {
  x.beginPath();
  x.roundRect(a, b, w, h, r);
};

// ---- neon -----------------------------------------------------------------------

/** Light round lettering, reaching `far` past its edge: stroke over stroke, the widest first, each adding only what the light gains there. The canvas's own shadows are quicker to write, and Safari draws them so wide that a sign fills up. */
function glow(x: Ctx, text: string, cx: number, cy: number, far: number, colour: string, bright: number) {
  const steps = Math.min(16, Math.max(6, Math.round(far / 3)));
  const lit = (d: number) => bright * Math.exp(-3.2 * d * d) * (1 - d ** 6);
  x.strokeStyle = colour;
  let had = 0;
  for (let i = steps - 1; i >= 0; i--) {
    const now = lit((i + 0.5) / steps);
    x.globalAlpha = Math.max(0, (now - had) / (1 - had));
    x.lineWidth = (2 * far * (i + 0.5)) / steps;
    x.strokeText(text, cx, cy);
    had = now;
  }
  x.globalAlpha = 1;
}

/** Lettering bent out of glass tube: the glow round it, the colour, and the paler light inside. These letters have no small ones, so a decade's "s" is a smaller tube: as tall as the figures it looks like one more of them (19805). */
function tubes(x: Ctx, text: string, cx: number, cy: number, size: number, tone: Tone, family: string) {
  const colour = TONES[tone];
  x.lineJoin = "round";
  x.lineCap = "round";
  x.textAlign = "left";
  x.textBaseline = "alphabetic";
  const y = cy + size * 0.355;
  let wide = 0;
  const parts = (/\dS$/.test(text) ? [text.slice(0, -1), "S"] : [text]).map((t, i) => {
    const font = `400 ${i ? size * 0.68 : size}px ${family}`;
    x.font = font;
    const at = wide;
    wide += x.measureText(t).width;
    return { t, font, at };
  });
  // the light of all of it first, so that none falls over a letter
  const each = (draw: (t: string, left: number) => void) =>
    parts.forEach((p) => {
      x.font = p.font;
      draw(p.t, cx - wide / 2 + p.at);
    });
  each((t, left) => glow(x, t, left, y, size * 0.32, colour, 0.26));
  each((t, left) => glow(x, t, left, y, size * 0.09, colour, 0.5));
  each((t, left) => {
    x.fillStyle = tone === "lime" ? "#cdff9f" : tone === "red" ? "#ff8290" : "#ffffff";
    x.fillText(t, left, y);
    x.strokeStyle = colour;
    x.lineWidth = Math.max(1.5, size * 0.028);
    x.strokeText(t, left, y);
  });
  x.textAlign = "center";
}

/** Every arch's name on one picture, each filling a half round, with the words' own value under it the way an aisle has a number. */
export function namePicture(signs: SignSpec[], fonts: Fonts, value: (text: string) => number): { c: HTMLCanvasElement; uv: Map<string, Rect> } {
  const across = 3;
  const w = 680;
  const h = 340;
  const { c, x } = canvas(across * w, Math.ceil(signs.length / across) * h);
  const uv = new Map<string, Rect>();
  signs.forEach((s, i) => {
    const dx = (i % across) * w;
    const dy = Math.floor(i / across) * h;
    uv.set(s.id, { x: dx / c.width, y: dy / c.height, w: w / c.width, h: h / c.height });
    x.save();
    x.beginPath();
    x.rect(dx, dy, w, h);
    x.clip();
    spaced(x, "0.05em");
    const lines = s.lines.map((l) => l.toUpperCase());
    // as large as the half round lets them be: the higher the line, the less room it has
    const two = lines.length > 1;
    const room = (up: number) => 2 * Math.sqrt(Math.max(0, (h * 0.93) ** 2 - up * up));
    const size = Math.min(...lines.map((l, k) => fit(x, l, fonts.display, h * (two ? 0.37 : 0.46), room(h * (two ? (k ? 0.5 : 0.84) : 0.72)) * 0.92)));
    lines.forEach((l, k) => tubes(x, l, dx + w / 2, dy + h * (two ? (k ? 0.67 : 0.325) : 0.52), size, s.tone, fonts.display));
    spaced(x, "0.12em");
    x.font = `500 ${h * 0.1}px ${fonts.mono}`;
    x.fillStyle = TONES[s.tone];
    x.globalAlpha = 0.95;
    x.fillText(String(value(s.text)), dx + w / 2, dy + h * (two ? 0.945 : 0.86));
    x.restore();
  });
  return { c, uv };
}

/** The names on the edges of the shelves, all of them on one picture: small lit letters, each on a dark board as long as its words. `wide` is how many times as long as it is tall a board is. */
export function edgePicture(names: { key: string; text: string; tone: Tone }[], fonts: Fonts): { c: HTMLCanvasElement; at: Map<string, { uv: Rect; wide: number }> } {
  const across = 1024;
  const h = 72;
  const size = 66;
  const pen = (x: Ctx) => {
    spaced(x, "0.06em");
    x.font = `400 ${size}px ${fonts.display}`;
  };
  const rule = canvas(1, 1).x;
  pen(rule);
  // side by side, with a little room between, so that one does not show at the edge of the next from far away
  let left = 0;
  let top = 0;
  const boards = names.map(({ key, text, tone }) => {
    const words = text.toUpperCase();
    const w = Math.min(across, Math.ceil(rule.measureText(words).width + h * 0.62));
    if (left + w > across) {
      left = 0;
      top += h + 6;
    }
    const board = { key, words, tone, w, left, top };
    left += w + 6;
    return board;
  });
  const { c, x } = canvas(across, top + h);
  const at = new Map<string, { uv: Rect; wide: number }>();
  for (const b of boards) {
    at.set(b.key, { uv: { x: b.left / c.width, y: b.top / c.height, w: b.w / c.width, h: h / c.height }, wide: b.w / h });
    x.fillStyle = "#050a07";
    rounded(x, b.left + 1.5, b.top + 1.5, b.w - 3, h - 3, 13);
    x.fill();
    x.strokeStyle = TONES[b.tone];
    x.globalAlpha = 0.4;
    x.lineWidth = 2;
    x.stroke();
    x.globalAlpha = 1;
    pen(x);
    x.textAlign = "center";
    x.textBaseline = "alphabetic";
    x.lineJoin = "round";
    // the space after the last letter is not part of the word
    const cx = b.left + b.w / 2 + size * 0.03;
    const y = b.top + h / 2 + size * 0.35;
    glow(x, b.words, cx, y, 9, TONES[b.tone], 0.34);
    x.fillStyle = b.tone === "red" ? "#ffdde1" : "#ebffda";
    x.fillText(b.words, cx, y);
  }
  return { c, at };
}

/** The big sign in the sky: the site's own logo, and VIDEO in red tube beside it on black board, so both stand out from a bright cloud. */
export function neonPicture(logo: CanvasImageSource & { width: number; height: number }, fonts: Fonts): HTMLCanvasElement {
  const { c, x } = canvas(1400, 408);
  const h = 372;
  const w = (h * logo.width) / logo.height;
  x.drawImage(logo, 6, 18, w, h);
  vivid(x, 6, 18, Math.ceil(w), h);
  const text = "VIDEO";
  spaced(x, "0.07em");
  const size = 262;
  x.font = `400 ${size}px ${fonts.display}`;
  x.textAlign = "left";
  x.textBaseline = "alphabetic";
  const tx = w + 44;
  const ty = 290;
  x.lineJoin = "round";
  glow(x, text, tx, ty, 50, "#ff1f3b", 0.62);
  const line = (width: number, colour: string) => {
    x.lineWidth = width;
    x.strokeStyle = colour;
    x.strokeText(text, tx, ty);
  };
  line(34, "#0a0406");
  x.fillStyle = "#0a0406";
  x.fillText(text, tx, ty);
  glow(x, text, tx, ty, 17, "#ff2f49", 0.8);
  line(12, "#e8001f");
  line(9, "#ff1230");
  line(3, "#ff8f9c");
  return c;
}

/** The logo's green a little brighter and stronger, to hold its own against a sky. */
function vivid(x: Ctx, dx: number, dy: number, w: number, h: number) {
  const px = x.getImageData(dx, dy, w, h);
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const grey = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722;
    for (let k = i; k < i + 3; k++) d[k] = (grey + (d[k] - grey) * 1.35) * 1.12;
  }
  x.putImageData(px, dx, dy);
}

/** The characters the site rains on every page: half-width katakana and numerals, eight across. */
export function glyphPicture(): HTMLCanvasElement {
  const { c, x } = canvas(512, 512);
  const set = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789369777";
  x.fillStyle = "#000";
  x.fillRect(0, 0, 512, 512);
  x.fillStyle = "#fff";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.font = "700 52px Menlo, Consolas, 'Hiragino Sans', monospace";
  [...set].slice(0, 64).forEach((g, i) => {
    x.save();
    x.translate((i % 8) * 64 + 32, Math.floor(i / 8) * 64 + 33);
    x.scale(-1, 1);
    x.fillText(g, 0, 0);
    x.restore();
  });
  return c;
}

// ---- covers -------------------------------------------------------------------

type Img = CanvasImageSource & { width: number; height: number };
/** Draws a picture to fill a space, keeping its shape, a little more off the bottom than the top when it is too tall. */
function cover(x: Ctx, img: Img, dx: number, dy: number, dw: number, dh: number) {
  const s = Math.max(dw / img.width, dh / img.height);
  const w = dw / s;
  const h = dh / s;
  x.drawImage(img, (img.width - w) / 2, (img.height - h) * 0.4, w, h, dx, dy, dw, dh);
}

/** The strip along the foot of every cover: the shop's own mark. */
function band(x: Ctx, dx: number, dy: number, w: number, h: number, fonts: Fonts, right: string) {
  x.fillStyle = "#050806";
  x.fillRect(dx, dy, w, h);
  x.fillStyle = LIME;
  x.fillRect(dx, dy, w, Math.max(1, h * 0.045));
  const size = h * 0.62;
  spaced(x, "0.06em");
  x.textBaseline = "alphabetic";
  x.textAlign = "left";
  x.font = `400 ${size}px ${fonts.display}`;
  x.fillStyle = LIME;
  x.fillText("CYPHERS VIDEO", dx + w * 0.045, dy + h * 0.74);
  x.textAlign = "right";
  x.fillStyle = INK;
  const s = fit(x, right.toUpperCase(), fonts.display, size, w * 0.42);
  x.font = `400 ${s}px ${fonts.display}`;
  x.fillText(right.toUpperCase(), dx + w * 0.955, dy + h * 0.74);
}

/** The cover for a film whose picture has not arrived, or that has none: its name, large, and its number. */
function plainCover(x: Ctx, p: Print, dx: number, dy: number, w: number, h: number, fonts: Fonts) {
  const g = x.createLinearGradient(dx, dy, dx, dy + h);
  g.addColorStop(0, "#0d1a11");
  g.addColorStop(1, "#040705");
  x.fillStyle = g;
  x.fillRect(dx, dy, w, h);
  x.save();
  x.beginPath();
  x.rect(dx, dy, w, h);
  x.clip();
  // the number, huge and faint, behind the name
  spaced(x, "0em");
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  x.font = `400 ${h * 0.5}px ${fonts.display}`;
  x.fillStyle = "rgba(162,255,87,0.1)";
  x.fillText(String(p.number), dx + w / 2, dy + h * 0.94);
  spaced(x, "0.02em");
  let size = w * 0.24;
  let lines: string[] = [];
  for (; size > w * 0.09; size *= 0.92) {
    x.font = `400 ${size}px ${fonts.display}`;
    lines = wrap(x, p.title.toUpperCase(), w * 0.84, 6);
    if (lines.length * size * 0.94 < h * 0.52 && lines.every((l) => x.measureText(l).width <= w * 0.86) && !lines.some((l) => l.endsWith("…"))) break;
  }
  x.textAlign = "left";
  x.fillStyle = INK;
  lines.forEach((l, i) => x.fillText(l, dx + w * 0.08, dy + h * 0.13 + size * 0.7 + i * size * 0.94));
  x.fillStyle = LIME;
  x.fillRect(dx + w * 0.08, dy + h * 0.075, w * 0.16, Math.max(1, h * 0.006));
  if (p.year) {
    x.font = `500 ${w * 0.065}px ${fonts.mono}`;
    x.fillText(String(p.year), dx + w * 0.08, dy + h * 0.16 + size * 0.7 + lines.length * size * 0.94);
  }
  x.restore();
}

function front(x: Ctx, p: Print, img: Img | null, dx: number, dy: number, w: number, h: number, fonts: Fonts) {
  const b = Math.round(h * 0.077);
  if (img) cover(x, img, dx, dy, w, h - b);
  else plainCover(x, p, dx, dy, w, h - b, fonts);
  band(x, dx, dy + h - b, w, b, fonts, p.shelf);
}

function spine(x: Ctx, p: Print, img: Img | null, dx: number, dy: number, w: number, h: number, fonts: Fonts) {
  x.save();
  x.beginPath();
  x.rect(dx, dy, w, h);
  x.clip();
  x.fillStyle = "#070c08";
  x.fillRect(dx, dy, w, h);
  if (img) {
    // the cover's own left edge, stretched round the corner and turned down, as a printer would do it
    x.drawImage(img, 0, 0, Math.max(1, img.width * 0.05), img.height, dx, dy, w, h);
    x.fillStyle = "rgba(4,7,5,0.6)";
    x.fillRect(dx, dy, w, h);
  }
  const foot = Math.round(h * 0.077);
  x.fillStyle = "#050806";
  x.fillRect(dx, dy + h - foot, w, foot);
  x.fillStyle = LIME;
  x.fillRect(dx, dy + h - foot, w, Math.max(1, foot * 0.045));
  spaced(x, "0em");
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  const n = String(p.number);
  x.font = `500 ${fit(x, n, fonts.mono, w * 0.44, w * 0.86, 500)}px ${fonts.mono}`;
  x.fillText(n, dx + w / 2, dy + h - foot * 0.33);
  // the name, reading down
  x.translate(dx + w / 2, dy + h * 0.035);
  x.rotate(Math.PI / 2);
  spaced(x, "0.03em");
  const room = h * 0.84;
  const size = fit(x, p.title.toUpperCase(), fonts.display, w * 0.72, room);
  x.font = `400 ${size}px ${fonts.display}`;
  x.textAlign = "left";
  x.fillStyle = INK;
  x.shadowColor = "rgba(0,0,0,0.7)";
  x.shadowBlur = w * 0.08;
  x.fillText(p.title.toUpperCase(), 0, size * 0.355);
  x.restore();
}

/** The shape of a shelf cover: how much of its picture is the front. */
export const SPLIT = 0.24 / (0.24 + 0.06);
/** A tape as it stands on the shelf: its front, then its spine. */
export function shelfCover(x: Ctx, p: Print, img: Img | null, w: number, h: number, fonts: Fonts) {
  const f = Math.round(w * SPLIT);
  front(x, p, img, 0, 0, f, h, fonts);
  spine(x, p, img, f, 0, w - f, h, fonts);
}

/** A tape nobody has wrapped yet. */
export function blankCover(x: Ctx, w: number, h: number, fonts: Fonts, words: string) {
  const f = Math.round(w * SPLIT);
  const g = x.createLinearGradient(0, 0, f, h);
  g.addColorStop(0, "#111713");
  g.addColorStop(1, "#060907");
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.strokeStyle = "rgba(162,255,87,0.4)";
  x.lineWidth = Math.max(1, h * 0.004);
  x.setLineDash([h * 0.02, h * 0.014]);
  x.strokeRect(f * 0.09, h * 0.06, f * 0.82, h * 0.88);
  x.setLineDash([]);
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  spaced(x, "0.05em");
  x.fillStyle = "rgba(200,255,160,0.75)";
  const size = f * 0.17;
  x.font = `400 ${size}px ${fonts.display}`;
  words.split("\n").forEach((l, i, all) => x.fillText(l, f / 2, h * 0.5 + (i - (all.length - 1) / 2) * size * 1.04 + size * 0.35));
}

/** Bars from the name's own letters: each letter's place in the alphabet, wide or narrow. */
function bars(x: Ctx, text: string, dx: number, dy: number, w: number, h: number) {
  const bits: number[] = [1, 0, 1];
  for (const ch of text.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16)) {
    const n = /[a-z]/.test(ch) ? ch.charCodeAt(0) - 96 : Number(ch) + 27;
    for (let i = 4; i >= 0; i--) bits.push((n >> i) & 1, 0);
  }
  bits.push(1, 0, 1);
  const u = w / bits.length;
  x.fillStyle = "#e9f2e6";
  x.fillRect(dx - u * 4, dy - u * 3, w + u * 8, h + u * 6);
  x.fillStyle = "#060a07";
  bits.forEach((b, i) => b && x.fillRect(dx + i * u, dy, u * 1.35, h));
}

/** Where the foil number sits on the wrapper: across, down (0 to 1) and how big (of the height). */
export const FOIL = { x: (0.24 + 0.06 + 0.24 * 0.84) / 0.54, y: 0.846, r: 0.052 } as const;

/** The liveliest band of a cover, as wide as asked: where its rows differ most from plain dark or plain light. */
function still(x: Ctx, img: Img, dx: number, dy: number, dw: number, dh: number, u: number) {
  const N = 48;
  const { x: sx } = canvas(N, N);
  sx.drawImage(img, 0, 0, N, N);
  const px = sx.getImageData(0, 0, N, N).data;
  const life: number[] = [];
  for (let r = 0; r < N; r++) {
    let sum = 0;
    let sq = 0;
    let hue = 0;
    for (let i = r * N * 4; i < (r + 1) * N * 4; i += 4) {
      const l = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
      sum += l;
      sq += l * l;
      hue += Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]);
    }
    life.push(Math.sqrt(Math.max(0, sq / N - (sum / N) ** 2)) + (hue / N) * 0.35);
  }
  const share = Math.min(1, ((dh / dw) * img.width) / img.height);
  const rows = Math.max(1, Math.round(share * N));
  // the title is usually near the foot and is on the box already: start a little in favour of the top
  let best = 0;
  let top = -1;
  for (let r = 0; r + rows <= N; r++) {
    const v = life.slice(r, r + rows).reduce((a, b) => a + b, 0) * (1 - (0.35 * r) / N);
    if (v > top) {
      top = v;
      best = r;
    }
  }
  const sh = share * img.height;
  x.drawImage(img, 0, Math.min(img.height - sh, (best / N) * img.height), img.width, sh, dx, dy, dw, dh);
  x.strokeStyle = "rgba(233,241,228,0.55)";
  x.lineWidth = 2.5 * u;
  x.strokeRect(dx, dy, dw, dh);
}

/** The whole printed sheet: back, spine and front, side by side. */
export function wrapper(p: Print, img: Img | null, H: number, fonts: Fonts): HTMLCanvasElement {
  const W = Math.round((H * 0.54) / 0.39);
  const { c, x } = canvas(W, H);
  const bw = Math.round((H * 0.24) / 0.39);
  const sw = Math.round((H * 0.06) / 0.39);
  front(x, p, img, bw + sw, 0, W - bw - sw, H, fonts);
  spine(x, p, img, bw, 0, sw, H, fonts);

  // the foil number: black ink, which the shader keeps, on a disc it turns into foil
  const fx = FOIL.x * W;
  const fy = FOIL.y * H;
  const fr = FOIL.r * H;
  x.fillStyle = "#e8f5e4";
  x.beginPath();
  x.arc(fx, fy, fr, 0, 7);
  x.fill();
  x.strokeStyle = "#000";
  x.lineWidth = fr * 0.045;
  x.beginPath();
  x.arc(fx, fy, fr * 0.86, 0, 7);
  x.stroke();
  spaced(x, "0em");
  x.fillStyle = "#000";
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  const num = String(p.number);
  const ns = fit(x, num, fonts.display, fr * 1.02, fr * 1.4);
  x.font = `400 ${ns}px ${fonts.display}`;
  x.fillText(num, fx, fy + ns * 0.3);
  x.font = `600 ${fr * 0.19}px ${fonts.sans}`;
  spaced(x, "0.08em");
  x.fillText("ORDINAL", fx, fy + fr * 0.63);

  // ---- the back
  x.save();
  x.beginPath();
  x.rect(0, 0, bw, H);
  x.clip();
  x.fillStyle = "#060a07";
  x.fillRect(0, 0, bw, H);
  if (img) {
    // the cover again, far out of focus, as the ground
    const { c: small, x: sx } = canvas(24, 36);
    cover(sx, img, 0, 0, 24, 36);
    x.globalAlpha = 0.8;
    x.drawImage(small, -bw * 0.1, -H * 0.05, bw * 1.2, H * 1.1);
    x.globalAlpha = 1;
    // darkest where the words are, the film's own colours showing below them
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "rgba(5,8,6,0.8)");
    g.addColorStop(0.52, "rgba(5,8,6,0.76)");
    g.addColorStop(0.72, "rgba(5,8,6,0.4)");
    g.addColorStop(0.84, "rgba(5,8,6,0.78)");
    g.addColorStop(1, "rgba(5,8,6,0.9)");
    x.fillStyle = g;
    x.fillRect(0, 0, bw, H);
  }
  const m = bw * 0.085;
  const inner = bw - m * 2;
  const u = H / 1170;
  let y = m;
  x.textAlign = "left";
  spaced(x, "0.02em");
  const ts = Math.max(44 * u, fit(x, p.title.toUpperCase(), fonts.display, 92 * u, inner));
  x.font = `400 ${ts}px ${fonts.display}`;
  x.fillStyle = INK;
  for (const l of wrap(x, p.title.toUpperCase(), inner, 2)) {
    x.fillText(l, m, y + ts * 0.72);
    y += ts * 0.94;
  }
  y += 14 * u;
  x.font = `500 ${23 * u}px ${fonts.mono}`;
  x.fillStyle = LIME;
  x.fillText([p.year, p.minutes ? `${p.minutes} min` : null].filter(Boolean).join("  ·  "), m, y + 20 * u);
  y += 34 * u;
  if (p.director) {
    x.font = `600 ${23 * u}px ${fonts.sans}`;
    x.fillStyle = INK;
    spaced(x, "0em");
    for (const l of wrap(x, `Directed by ${p.director}`, inner, 2)) {
      x.fillText(l, m, y + 22 * u);
      y += 30 * u;
    }
  }
  y += 22 * u;
  if (p.blurb) {
    x.font = `500 ${25 * u}px ${fonts.sans}`;
    x.fillStyle = "#d7e3d3";
    spaced(x, "0em");
    for (const l of wrap(x, p.blurb, inner, 8)) {
      x.fillText(l, m, y + 24 * u);
      y += 35 * u;
    }
    y += 20 * u;
  }
  if (p.lines.length) {
    x.fillStyle = "rgba(162,255,87,0.35)";
    x.fillRect(m, y, inner, 2 * u);
    y += 20 * u;
    x.font = `400 ${38 * u}px ${fonts.display}`;
    x.fillStyle = LIME;
    spaced(x, "0.05em");
    x.fillText("ON THIS TAPE", m, y + 30 * u);
    y += 50 * u;
    for (const [i, l] of p.lines.slice(0, 5).entries()) {
      if (y > H - (p.by ? 340 : 250) * u) break;
      x.font = `500 ${21 * u}px ${fonts.mono}`;
      x.fillStyle = LIME;
      spaced(x, "0em");
      x.fillText(String(i + 1), m, y + 20 * u);
      x.font = `600 ${22 * u}px ${fonts.sans}`;
      x.fillStyle = INK;
      x.fillText(wrap(x, l.title, inner - 32 * u, 1)[0] ?? "", m + 32 * u, y + 20 * u);
      y += 33 * u;
    }
  }
  // a picture from the cover, in whatever room the words left above the barcode
  const foot = H - (p.by ? 292 + 28 : 190 + 34) * u;
  const tall = Math.min(foot - y - 16 * u, inner * 0.6);
  if (img && tall > 130 * u) still(x, img, m, foot - tall, inner, tall, u);
  if (p.by) {
    // a sticker, as on a rental: who brought it in
    const sy = H - 292 * u;
    x.fillStyle = "#e4ecdf";
    rounded(x, m, sy, inner, 62 * u, 7 * u);
    x.fill();
    x.fillStyle = "#1f5a17";
    x.font = `500 ${15 * u}px ${fonts.mono}`;
    spaced(x, "0.06em");
    x.fillText("ADDED BY", m + 14 * u, sy + 23 * u);
    x.fillStyle = "#071009";
    x.font = `600 ${25 * u}px ${fonts.sans}`;
    spaced(x, "0em");
    x.fillText(wrap(x, p.by, inner - 28 * u, 1)[0] ?? "", m + 14 * u, sy + 51 * u);
  }
  bars(x, p.title, m + 10 * u, H - 190 * u, inner * 0.52, 66 * u);
  x.fillStyle = "#9fb29a";
  spaced(x, "0em");
  x.font = `500 ${15.5 * u}px ${fonts.sans}`;
  const small = p.credit === "apple" ? "Cover: Apple's film chart, the studio's art." : `${p.credit === "wikipedia" ? "Text: Wikipedia, CC BY-SA 4.0. " : ""}Cover: the studio's art, by way of Wikipedia.`;
  wrap(x, `${small} Not for sale or hire.`, inner, 3).forEach((l, i) => x.fillText(l, m, H - 80 * u + i * 21 * u));
  x.textAlign = "right";
  x.font = `400 ${74 * u}px ${fonts.display}`;
  x.fillStyle = LIME;
  x.fillText(num, bw - m, H - 124 * u);
  x.restore();
  return c;
}

/**
 * The television inside the case while nothing plays: a dark metal front with
 * the shop's name over the picture, and in the picture the film's own cover,
 * far out of focus.
 */
export function boardFace(img: Img | null, H: number, fonts: Fonts): HTMLCanvasElement {
  const W = Math.round((H * BOARD.across) / BOARD.high);
  const { c, x } = canvas(W, H);
  const u = H / 900;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#39443d");
  g.addColorStop(0.09, "#222a25");
  g.addColorStop(0.84, "#181f1b");
  g.addColorStop(1, "#0d1210");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // brushed, along its length
  for (let y = 0; y < H; y += 3 * u) {
    x.fillStyle = `rgba(${y % (9 * u) < 3 * u ? "255,255,255" : "0,0,0"},0.035)`;
    x.fillRect(0, y, W, 1.4 * u);
  }
  const w = (W * SCREEN.w) / BOARD.across;
  const h = (H * SCREEN.h) / BOARD.high;
  const left = (W - w) / 2;
  const top = (H - h) / 2 - (H * SCREEN.up) / BOARD.high;
  // the edge the picture sits in: dark above, and catching the light below
  x.fillStyle = "#030504";
  rounded(x, left - 7 * u, top - 7 * u, w + 14 * u, h + 14 * u, 13 * u);
  x.fill();
  x.strokeStyle = "rgba(255,255,255,0.16)";
  x.lineWidth = 1.6 * u;
  x.stroke();
  x.save();
  x.beginPath();
  x.rect(left, top, w, h);
  x.clip();
  x.fillStyle = "#050a07";
  x.fillRect(left, top, w, h);
  if (img) {
    const { c: small, x: sx } = canvas(24, 14);
    cover(sx, img, 0, 0, 24, 14);
    x.globalAlpha = 0.62;
    x.drawImage(small, left - w * 0.06, top - h * 0.06, w * 1.12, h * 1.12);
    x.globalAlpha = 1;
  }
  x.restore();
  // whose set it is, with a line running out to either side
  const middle = (top - 7 * u) / 2;
  const size = 50 * u;
  spaced(x, "0.16em");
  x.font = `400 ${size}px ${fonts.display}`;
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  x.fillStyle = LIME;
  const name = "CYPHERS VIDEO";
  const wide = x.measureText(name).width;
  x.fillText(name, W / 2 + size * 0.08, middle + size * 0.36);
  x.fillStyle = "rgba(162,255,87,0.4)";
  const line = (W - wide) / 2 - left - 26 * u;
  for (const at of [left, W - left - line]) x.fillRect(at, middle - 1.2 * u, line, 2.4 * u);
  return c;
}
