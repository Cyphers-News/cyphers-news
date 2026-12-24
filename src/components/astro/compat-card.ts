import { GOLD, signColour } from "@/lib/astro/colours";
import type { CompatMode, Match } from "@/lib/astro/compat";
import { fileSlug } from "@/lib/export/files";

/*
 * The match as a picture to keep or post, drawn on a canvas in the browser:
 * one drawing makes the PNG, every frame of the GIF and the video. It is
 * built in three layers so a frame is cheap: a background (glows, stars and
 * a frame), the still words and the radar's grid, both drawn once, and the
 * moving part drawn each frame (hearts or sparkles drifting, the big glyph
 * beating, the score counting up and the radar growing out). Everything
 * that moves repeats exactly once a loop. The GIF has no count-up (reveal 0),
 * so it loops with no jump and its first frame, the one a still preview
 * shows, already has the real score; the video counts up once at the start.
 */

export type CardShape = "post" | "story";
export const CARD_SHAPES: Record<CardShape, { w: number; h: number; label: string }> = {
  post: { w: 1080, h: 1350, label: "Post 4:5" },
  story: { w: 1080, h: 1920, label: "Story 9:16" },
};

export type CardInput = { match: Match; names: { a: string; b: string }; zodiac: string };
/** Seconds: how long one loop of the drifting runs, and how long the score and radar take to arrive. */
export type Timing = { loop: number; reveal: number };
export const GIF_TIMING: Timing = { loop: 4, reveal: 0 };
export const VIDEO_TIMING: Timing = { loop: 6, reveal: 1.4 };
/** A moment after the reveal, with the drifting spread out: the still picture. */
export const settled = (t: Timing) => Math.max(t.reveal, t.loop * 0.42);

export type Painter = { width: number; height: number; paint: (ctx: CanvasRenderingContext2D, t: number, timing: Timing) => void };

type Ctx = CanvasRenderingContext2D;
type Fonts = { display: string; sans: string; mono: string };

const W = 1080;
const PAD = 80;
const LIME = "#a2ff57";
const PINK = "#ff8fc8";
const INK = "#f6ffee";
const INK2 = "#c9d4cc";
const INK3 = "#8a978f";
const TEXT = "︎"; // asks for the plain glyph, not the emoji picture

const LOOK: Record<CompatMode, { c: string; second: string; glyph: string; big: string; label: string; lit: string; unlit: string; colours: string[]; glyphs: string[] }> = {
  lovers: { c: "#ff8fc8", second: "#ff5a6e", glyph: "♡", big: `♥${TEXT}`, label: "Lovers", lit: `♥${TEXT}`, unlit: "♡", colours: ["#ff8fc8", "#ff6f8a", "#ffb3d9"], glyphs: [`♥${TEXT}`, "♡"] },
  friends: { c: "#3ae1da", second: "#a2ff57", glyph: "✦", big: "⚭", label: "Friends", lit: "✦", unlit: "✧", colours: ["#3ae1da", "#6dffb8", "#a2ff57"], glyphs: ["✦", "✧", "⋆"] },
};

type Layout = { kicker: number; names: number; namesSize: number; score: number; scoreSize: number; hearts: number; tier: number; tierSize: number; line: number; cy: number; R: number; lead?: number; four?: number; foot: number };
const LAYOUT: Record<CardShape, Layout> = {
  post: { kicker: 104, names: 205, namesSize: 92, score: 478, scoreSize: 280, hearts: 552, tier: 668, tierSize: 112, line: 722, cy: 1012, R: 150, foot: 1286 },
  story: { kicker: 196, names: 312, namesSize: 100, score: 626, scoreSize: 310, hearts: 708, tier: 836, tierSize: 124, line: 894, cy: 1222, R: 186, lead: 1522, four: 1568, foot: 1790 },
};

const SHORT_PAIRS: Record<CompatMode, string[]> = {
  lovers: ["Suns", "Moons", "Venus × Mars", "Mars × Venus"],
  friends: ["Suns", "Moons", "Mercuries", "Jupiters"],
};

/** A steady pseudo-random number in [0, 1) for item i, so every frame and every export agree. */
const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const frac = (x: number) => x - Math.floor(x);
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp(x), 3);

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** The site's fonts, as next/font named them on the page; symbols fall back to the system's symbol fonts. */
function fonts(): Fonts {
  const css = getComputedStyle(document.querySelector(".site") ?? document.body);
  const pick = (v: string, fallback: string) => css.getPropertyValue(v).trim() || fallback;
  const sym = `"Apple Symbols", "Segoe UI Symbol", "Noto Sans Symbols 2", "Noto Sans Symbols", sans-serif`;
  return { display: `${pick("--font-bebas", "Impact")}, ${sym}`, sans: `${pick("--font-montserrat", "Arial")}, ${sym}`, mono: `${pick("--font-roboto-mono", "Menlo")}, ${sym}` };
}

function spacing(ctx: Ctx, px: number) {
  const c = ctx as Ctx & { letterSpacing?: string };
  if ("letterSpacing" in c) c.letterSpacing = `${px}px`;
}

/** A glow of `blur` card pixels. Canvas shadows ignore the transform, so the blur is scaled by hand to match the drawing. */
function glow(ctx: Ctx, colour: string, blur: number) {
  ctx.shadowColor = colour;
  const m = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  ctx.shadowBlur = blur * (m ? Math.hypot(m.a, m.b) : 1);
}
function noGlow(ctx: Ctx) {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The lines of text that fit the width, at most `max` of them (the last one shortened with an ellipsis). */
function wrap(ctx: Ctx, text: string, width: number, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  let last = kept[max - 1];
  while (last.length > 1 && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1).trimEnd();
  kept[max - 1] = `${last}…`;
  return kept;
}

/** A point on the radar: spoke i of n, at radius r. */
function spoke(i: number, n: number, r: number, cy: number): [number, number] {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return [W / 2 + r * Math.cos(a), cy + r * Math.sin(a)];
}

/** One glowing glyph drawn once, then stamped at any size: much cheaper than a blurred glyph every frame. */
function sprite(glyph: string, colour: string, f: Fonts): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.font = `80px ${f.sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    glow(ctx, colour, 22);
    ctx.fillStyle = colour;
    ctx.fillText(glyph, 80, 84);
  }
  return c;
}

function layer(width: number, height: number, scale: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw the picture.");
  ctx.scale(scale, scale);
  return [c, ctx];
}

/** The file name: cyphers-match-ann-ben-friends-post.png */
export function cardFileName(input: CardInput, shape: CardShape, ext: string): string {
  return `cyphers-match-${fileSlug([input.names.a, input.names.b, input.match.mode, shape])}.${ext}`;
}

/** Builds the card's layers at `scale` (1 = 1080 wide) and returns what paints a frame. */
export async function makePainter(input: CardInput, shape: CardShape, scale: number): Promise<Painter> {
  const f = fonts();
  await document.fonts.ready;
  await Promise.all([document.fonts.load(`100px ${f.display}`), document.fonts.load(`500 30px ${f.sans}`), document.fonts.load(`28px ${f.mono}`)]).catch(() => undefined);

  const { match, names, zodiac } = input;
  const look = LOOK[match.mode];
  const top = match.tier.level === 4;
  const tint = top ? GOLD : look.c;
  const H = CARD_SHAPES[shape].h;
  const L = LAYOUT[shape];
  const width = Math.round(W * scale);
  const height = Math.round(H * scale);

  // ---- the background -------------------------------------------------------
  const [bg, b] = layer(width, height, scale);
  b.fillStyle = "#040605";
  b.fillRect(0, 0, W, H);
  const glowAt = (x: number, y: number, r: number, colour: string, a: number) => {
    const g = b.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(colour, a));
    g.addColorStop(1, rgba(colour, 0));
    b.fillStyle = g;
    b.fillRect(0, 0, W, H);
  };
  glowAt(W * 0.16, H * 0.08, W * 1.0, look.c, 0.22);
  glowAt(W * 0.94, H * 0.94, W * 0.85, look.second, 0.13);
  glowAt(W / 2, L.score - 130, 430, tint, 0.1);
  for (let i = 0; i < 170; i++) {
    b.fillStyle = rgba(i % 5 === 0 ? "#bfffd8" : "#ffffff", 0.1 + rnd(i, 14) * 0.38);
    b.beginPath();
    b.arc(rnd(i, 11) * W, rnd(i, 12) * H, 0.7 + rnd(i, 13) * 2, 0, Math.PI * 2);
    b.fill();
  }
  roundRect(b, 30, 30, W - 60, H - 60, 40);
  if (top) {
    glow(b, GOLD, 26);
    b.strokeStyle = rgba(GOLD, 0.62);
    b.lineWidth = 3;
  } else {
    b.strokeStyle = "rgba(255,255,255,0.09)";
    b.lineWidth = 2;
  }
  b.stroke();
  noGlow(b);

  // ---- the still words and the radar's grid ---------------------------------
  const [fg, g] = layer(width, height, scale);
  g.textBaseline = "alphabetic";

  g.font = `500 24px ${f.mono}`;
  spacing(g, 4);
  g.fillStyle = LIME;
  g.textAlign = "left";
  g.fillText("CYPHERS · COMPATIBILITY", PAD, L.kicker);
  g.fillStyle = look.c;
  g.textAlign = "right";
  g.fillText(`${look.glyph} ${look.label.toUpperCase()} · ${zodiac.toUpperCase()}`, W - PAD, L.kicker);
  spacing(g, 0);

  // the names, shrunk until they fit; long full names fall back to first names, then the longer one is shortened
  // whole characters (an emoji or accented letter is never split), and at most 64 of them, so fitting stays quick
  const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
  // an overlong cluster (a long joined-emoji chain) is split into its code points, so it can still be shortened
  const chars = (s: string): string[] => (seg ? Array.from(seg.segment(s), (x) => x.segment) : Array.from(s)).flatMap((g) => (g.length > 16 ? Array.from(g) : [g]));
  const tidy = (s: string) => s.replace(/[\s…\u200d\ufe0e\ufe0f]+$/u, "");
  const clip = (s: string) => {
    const c = chars(s);
    return c.length > 64 ? `${tidy(c.slice(0, 64).join(""))}…` : s;
  };
  let nameA = clip(names.a.toUpperCase());
  let nameB = clip(names.b.toUpperCase());
  let ns = L.namesSize;
  const room = W - PAD * 2;
  const gap = () => ns * 0.28;
  const measure = () => {
    g.font = `${ns}px ${f.display}`;
    return [g.measureText(nameA).width, g.measureText(look.glyph).width, g.measureText(nameB).width];
  };
  let [wa, wg, wb] = [0, 0, 0];
  const fit = () => {
    ns = L.namesSize;
    [wa, wg, wb] = measure();
    while (wa + wg + wb + gap() * 2 > room && ns > 40) {
      ns -= 4;
      [wa, wg, wb] = measure();
    }
    return wa + wg + wb + gap() * 2 <= room;
  };
  if (!fit()) {
    // first names: the longer name first, then both
    const firstWord = (s: string) => s.split(/\s+/).filter(Boolean)[0] ?? s;
    const [fullA, fullB] = [nameA, nameB];
    const tries: [string, string][] = wa >= wb ? [[firstWord(fullA), fullB], [fullA, firstWord(fullB)]] : [[fullA, firstWord(fullB)], [firstWord(fullA), fullB]];
    tries.push([firstWord(fullA), firstWord(fullB)]);
    let fitted = false;
    for (const [x, y] of tries) {
      if (x === nameA && y === nameB) continue;
      [nameA, nameB] = [x, y];
      if ((fitted = fit())) break;
    }
    if (!fitted) {
      // still too wide: keep the shorter name whole and shorten the longer one (both, if it comes to that)
      [nameA, nameB] = tries[0];
      fit();
      const cut = (s: string) => `${tidy(chars(s.replace(/…$/, "")).slice(0, -1).join(""))}…`;
      const long = (s: string) => chars(s).length > 2;
      while (wa + wg + wb + gap() * 2 > room && (long(nameA) || long(nameB))) {
        if ((wa >= wb || !long(nameB)) && long(nameA)) nameA = cut(nameA);
        else nameB = cut(nameB);
        [wa, wg, wb] = measure();
      }
    }
  }
  // the last resort for any input at all: shrink the type until the line fits
  if (wa + wg + wb + gap() * 2 > room) {
    ns = Math.max(8, Math.floor((ns * room) / (wa + wg + wb + gap() * 2)));
    [wa, wg, wb] = measure();
  }
  let nx = (W - (wa + wg + wb + gap() * 2)) / 2;
  g.textAlign = "left";
  for (const [text, colour, w] of [
    [nameA, LIME, wa],
    [look.glyph, look.c, wg],
    [nameB, PINK, wb],
  ] as [string, string, number][]) {
    glow(g, rgba(colour, 0.55), 18);
    g.fillStyle = colour;
    g.fillText(text, nx, L.names);
    nx += w + gap();
  }
  noGlow(g);

  // the score block: big glyph, the number (drawn each frame), /100
  const scoreFont = `${L.scoreSize}px ${f.display}`;
  const glyphSize = L.scoreSize * 0.62;
  g.font = scoreFont;
  const wd = g.measureText(String(match.overall)).width;
  g.font = `${glyphSize}px ${f.sans}`;
  const wgl = g.measureText(look.big).width;
  g.font = `${L.scoreSize * 0.22}px ${f.display}`;
  const ws = g.measureText("/100").width;
  const groupW = wgl + 36 + wd + 14 + ws;
  const gx = (W - groupW) / 2;
  const glyphX = gx + wgl / 2;
  const glyphY = L.score - L.scoreSize * 0.34;
  const digitsRight = gx + wgl + 36 + wd;
  g.fillStyle = INK3;
  g.fillText("/100", digitsRight + 14, L.score);

  // the tier: five hearts (or sparkles), its name, its line
  g.font = `46px ${f.sans}`;
  g.textAlign = "center";
  for (let i = 0; i < 5; i++) {
    const lit = i <= match.tier.level;
    if (lit) glow(g, tint, 14);
    g.fillStyle = lit ? tint : "rgba(255,255,255,0.18)";
    g.fillText(lit ? look.lit : look.unlit, W / 2 + (i - 2) * 64, L.hearts);
    noGlow(g);
  }
  g.font = `${L.tierSize}px ${f.display}`;
  spacing(g, 3);
  glow(g, rgba(tint, 0.6), 30);
  g.fillStyle = tint;
  g.fillText(match.tier.name.toUpperCase(), W / 2, L.tier);
  noGlow(g);
  spacing(g, 0);
  g.font = `500 31px ${f.sans}`;
  g.fillStyle = INK2;
  wrap(g, match.tier.line, W - PAD * 2 - 60, 2).forEach((l, k) => g.fillText(l, W / 2, L.line + k * 42));

  // the radar's grid, spokes and labels
  const n = match.axes.length;
  const ring = (fr: number) => {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const [x, y] = spoke(i, n, L.R * fr, L.cy);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
  };
  ring(1);
  g.fillStyle = "rgba(255,255,255,0.03)";
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.1)";
  g.lineWidth = 2;
  for (const fr of [0.25, 0.5, 0.75, 1]) {
    ring(fr);
    g.stroke();
  }
  match.axes.forEach((x, i) => {
    const [ex, ey] = spoke(i, n, L.R, L.cy);
    g.beginPath();
    g.moveTo(W / 2, L.cy);
    g.lineTo(ex, ey);
    g.strokeStyle = "rgba(255,255,255,0.1)";
    g.stroke();
    const [lx, ly] = spoke(i, n, L.R + 54, L.cy);
    g.textAlign = Math.abs(lx - W / 2) < 8 ? "center" : lx > W / 2 ? "left" : "right";
    g.font = `700 25px ${f.sans}`;
    spacing(g, 3);
    g.fillStyle = x.colour;
    g.fillText(x.label.toUpperCase(), lx, ly - 4);
    spacing(g, 0);
    g.font = `500 28px ${f.mono}`;
    g.fillStyle = INK;
    g.fillText(String(x.score), lx, ly + 28);
  });

  // the story's extra room: what it reads most like, and the big four
  if (L.lead !== undefined) {
    const lead = match.lead;
    g.font = `500 22px ${f.mono}`;
    spacing(g, 3);
    const pre = "READS MOST LIKE";
    const wPre = g.measureText(pre).width;
    spacing(g, 0);
    g.font = `700 26px ${f.sans}`;
    const chip = `${lead.label.toUpperCase()} ${lead.score}`;
    const wChip = g.measureText(chip).width + 44;
    const sx = (W - (wPre + 18 + wChip)) / 2;
    g.textAlign = "left";
    g.font = `500 22px ${f.mono}`;
    spacing(g, 3);
    g.fillStyle = INK3;
    g.fillText(pre, sx, L.lead);
    spacing(g, 0);
    roundRect(g, sx + wPre + 18, L.lead - 36, wChip, 50, 25);
    g.fillStyle = rgba(lead.colour, 0.12);
    g.fill();
    g.strokeStyle = rgba(lead.colour, 0.6);
    g.lineWidth = 2;
    g.stroke();
    g.font = `700 26px ${f.sans}`;
    g.fillStyle = lead.colour;
    g.fillText(chip, sx + wPre + 18 + 22, L.lead - 2);
  }
  if (L.four !== undefined) {
    const tileW = (W - PAD * 2 - 60) / 4;
    match.pairs.slice(0, 4).forEach((p, i) => {
      const x = PAD + i * (tileW + 20);
      const y = L.four!;
      roundRect(g, x, y, tileW, 152, 22);
      g.fillStyle = "rgba(255,255,255,0.035)";
      g.fill();
      g.strokeStyle = "rgba(255,255,255,0.1)";
      g.lineWidth = 2;
      g.stroke();
      const cx = x + tileW / 2;
      g.textAlign = "center";
      g.font = `500 19px ${f.mono}`;
      spacing(g, 2);
      g.fillStyle = INK3;
      g.fillText(SHORT_PAIRS[match.mode][i].toUpperCase(), cx, y + 38);
      spacing(g, 0);
      const ca = signColour(p.a.sign.name);
      const cb = signColour(p.b.sign.name);
      g.font = `46px ${f.sans}`;
      g.textAlign = "right";
      glow(g, ca, 10);
      g.fillStyle = ca;
      g.fillText(p.a.sign.glyph, cx - 22, y + 98);
      g.textAlign = "left";
      glow(g, cb, 10);
      g.fillStyle = cb;
      g.fillText(p.b.sign.glyph, cx + 22, y + 98);
      noGlow(g);
      g.textAlign = "center";
      g.font = `28px ${f.sans}`;
      g.fillStyle = INK3;
      g.fillText("×", cx, y + 92);
      g.font = `500 20px ${f.mono}`;
      g.fillStyle = INK2;
      g.fillText(`${p.a.sign.name.slice(0, 3).toUpperCase()} · ${p.b.sign.name.slice(0, 3).toUpperCase()}`, cx, y + 132);
    });
  }

  // the footer
  g.strokeStyle = "rgba(255,255,255,0.08)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(PAD, L.foot - 54);
  g.lineTo(W - PAD, L.foot - 54);
  g.stroke();
  g.textAlign = "left";
  g.font = `44px ${f.display}`;
  spacing(g, 2);
  g.fillStyle = LIME;
  g.fillText("CYPHERS.NEWS", PAD, L.foot);
  spacing(g, 0);
  g.textAlign = "right";
  g.font = `400 22px ${f.sans}`;
  g.fillStyle = INK3;
  g.fillText("A playful reading, not a prediction", W - PAD, L.foot - 6);

  // ---- the moving part ------------------------------------------------------
  const sprites = new Map<string, HTMLCanvasElement>();
  const stamp = (glyph: string, colour: string) => {
    const key = `${glyph}|${colour}`;
    let s = sprites.get(key);
    if (!s) {
      s = sprite(glyph, colour, f);
      sprites.set(key, s);
    }
    return s;
  };
  const lovers = match.mode === "lovers";
  const count = Math.round((lovers ? [4, 7, 10, 14, 18] : [6, 9, 13, 17, 22])[match.tier.level] * (shape === "story" ? 1.4 : 1));
  const drift = Array.from({ length: count }, (_, i) => {
    const colour = top && i % 4 === 0 ? GOLD : look.colours[i % look.colours.length];
    const rise = 380 + rnd(i, 8) * 260;
    return {
      sprite: stamp(look.glyphs[i % look.glyphs.length], colour),
      x: PAD - 20 + rnd(i, 1) * (W - PAD * 2 + 40),
      y: lovers ? rise + rnd(i, 6) * (H + 30 - rise) : PAD + rnd(i, 6) * (H - PAD * 2),
      size: lovers ? 26 + rnd(i, 2) * (18 + match.tier.level * 9) : 18 + rnd(i, 2) * (14 + match.tier.level * 7),
      speed: rnd(i, 3) < (lovers ? 0.3 : 0.4) ? 2 : 1,
      phase: rnd(i, 4),
      opacity: Math.min(0.55, 0.24 + match.tier.level * 0.07 + rnd(i, 5) * 0.1),
      rise,
    };
  });

  const paintDrift = (ctx: Ctx, t: number, loop: number) => {
    for (const d of drift) {
      const p = frac(d.phase + (d.speed * t) / loop);
      const s = Math.sin(Math.PI * p);
      let x = d.x;
      let y = d.y;
      let size = d.size;
      let a: number;
      let turn = 0;
      if (lovers) {
        y -= p * d.rise;
        x += Math.sin(p * Math.PI * 2 + d.phase * 6) * 24;
        a = d.opacity * Math.pow(s, 1.2);
        turn = (p - 0.5) * 0.2;
      } else {
        a = d.opacity * s * s;
        size *= 0.6 + 0.4 * s;
        y -= 12 * s;
      }
      if (a <= 0.003) continue;
      const k = size / 80;
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(x, y);
      if (turn) ctx.rotate(turn);
      ctx.drawImage(d.sprite, -80 * k, -80 * k, 160 * k, 160 * k);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };

  const beatScale = (t: number, loop: number) => {
    if (!lovers) return 1;
    const period = loop / Math.max(1, Math.round(loop / 1.6));
    const p = frac(t / period);
    if (p < 0.15) return 1 + 0.07 * (p / 0.15);
    if (p < 0.28) return 1.07 - 0.04 * ((p - 0.15) / 0.13);
    if (p < 0.4) return 1.03 - 0.03 * ((p - 0.28) / 0.12);
    return 1;
  };
  const bob = (t: number, loop: number) => {
    if (lovers) return 0;
    const period = loop / Math.max(1, Math.round(loop / 3));
    const s = Math.sin(Math.PI * frac(t / period));
    return -10 * s * s;
  };

  const paint = (ctx: Ctx, t: number, timing: Timing) => {
    const r = timing.reveal > 0 ? ease(t / timing.reveal) : 1;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    noGlow(ctx);
    ctx.drawImage(bg, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    paintDrift(ctx, t, timing.loop);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(fg, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // the big glyph
    ctx.save();
    ctx.translate(glyphX, glyphY + bob(t, timing.loop));
    const bs = beatScale(t, timing.loop);
    ctx.scale(bs, bs);
    ctx.font = `${glyphSize}px ${f.sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    glow(ctx, tint, 34);
    ctx.fillStyle = tint;
    ctx.fillText(look.big, 0, 0);
    ctx.restore();

    // the score, counting up
    ctx.font = scoreFont;
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    glow(ctx, rgba(tint, 0.45), 36);
    ctx.fillStyle = INK;
    ctx.fillText(String(Math.round(match.overall * r)), digitsRight, L.score);
    noGlow(ctx);

    // the radar, growing out from the middle
    ctx.beginPath();
    match.axes.forEach((x, i) => {
      const [px, py] = spoke(i, n, (L.R * Math.max(6, x.score) * r) / 100, L.cy);
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = rgba(look.c, 0.28);
    ctx.fill();
    glow(ctx, look.c, 16);
    ctx.strokeStyle = look.c;
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.stroke();
    match.axes.forEach((x, i) => {
      const [px, py] = spoke(i, n, (L.R * Math.max(6, x.score) * r) / 100, L.cy);
      glow(ctx, x.colour, 12);
      ctx.fillStyle = x.colour;
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fill();
    });
    noGlow(ctx);
    ctx.restore();
  };

  return { width, height, paint };
}

/** The still picture, full size, as a PNG. */
export async function cardPng(input: CardInput, shape: CardShape): Promise<Blob> {
  const painter = await makePainter(input, shape, 1);
  const canvas = document.createElement("canvas");
  canvas.width = painter.width;
  canvas.height = painter.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw the picture.");
  painter.paint(ctx, settled(VIDEO_TIMING), VIDEO_TIMING);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The picture could not be made.");
  return blob;
}
