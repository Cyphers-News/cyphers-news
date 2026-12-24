import { fileSlug } from "@/lib/export/files";
import type { Report, Section } from "@/lib/reports/common";
import { kindMeta } from "@/lib/reports/library";
import { markOf, skyOf, skySeed, SKY_H, SKY_W, tintOf } from "@/lib/reports/look";

/*
 * A reading as a picture to keep or post, drawn on a canvas in the browser
 * (nothing is sent anywhere), in the same look as the reading on the page:
 * the near-black glass lit in the reading's colour, its own sky (the one on
 * its cover in the library), the title big in Bebas, the opening of the
 * reading and then as many of its other sections as fit, each with its
 * colour, its mark and its first line. A picture is a taste, not the whole
 * reading: the full text is what Copy, Print and Download are for.
 */

export type PictureShape = "post" | "story";
export const PICTURE_SHAPES: Record<PictureShape, { w: number; h: number; label: string }> = {
  post: { w: 1080, h: 1350, label: "Post 4:5" },
  story: { w: 1080, h: 1920, label: "Story 9:16" },
};

/** The reading and the day to print on it (the day it was saved, or today). */
export type PictureInput = { report: Report; day: string };

type Ctx = CanvasRenderingContext2D;
type Fonts = { display: string; sans: string; mono: string };

const W = 1080;
const PAD = 84;
const INK = "#f6ffee";
const INK2 = "#c9d4cc";
const INK3 = "#8a978f";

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

/** A glow of `blur` picture pixels. Canvas shadows ignore the transform, so the blur is scaled by hand to match the drawing. */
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

/** Lines the saved text carries for its own bookkeeping, not for reading. */
const BOOKKEEPING = /^(Format: \d+|Logged on cyphers\.news\.|Saved from cyphers\.news on .*)$/;

/** A paragraph as one run of words: its own line breaks become dots, bookkeeping lines go. */
const flat = (p: string) =>
  p
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !BOOKKEEPING.test(l))
    .join(" · ");

/** What a section says first: its opening paragraph, else its first point, else its table's first row. */
function firstWords(s: Section): string {
  const p = (s.paragraphs ?? []).map(flat).find(Boolean);
  if (p) return p;
  if (s.bullets?.length) return s.bullets[0];
  const row = s.table?.rows[0];
  return row ? row.filter(Boolean).join(" · ") : "";
}

/** The opening: the lead section's paragraphs, enough of them to fill its lines. */
function openingWords(s: Section): string {
  const ps = (s.paragraphs ?? []).map(flat).filter(Boolean);
  let out = "";
  for (const p of ps) {
    out = out ? `${out} ${p}` : p;
    if (out.length > 420) break;
  }
  return out || firstWords(s);
}

/**
 * A saved tarot reading comes back as one block of its log's text (the
 * spread, the cards line by line, the reading, the notes); for the picture
 * it is told as the page tells it: what the reading says first, then the
 * cards by position, then the member's notes. Null for anything else.
 */
function tarotSections(r: Report): Section[] | null {
  if (r.kind !== "tarot" || r.sections.length !== 1) return null;
  let summary = "";
  let notes = "";
  let inNotes = false;
  const cards: string[] = [];
  for (const p of r.sections[0].paragraphs ?? []) {
    const lines = p
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !BOOKKEEPING.test(l));
    if (!lines.length) continue;
    if (lines[0] === "The reading") {
      summary = lines.slice(1).join(" ");
      inNotes = false;
    } else if (lines[0] === "Notes") {
      notes = lines.slice(1).join(" ");
      inNotes = true;
    } else if (inNotes) notes = `${notes} ${lines.join(" ")}`.trim();
    else
      for (const l of lines) {
        const m = /^C?\d+\. (.+?) · (.+?) · (upright|reversed)$/.exec(l);
        if (m) cards.push(`${m[1]}: ${m[2]}${m[3] === "reversed" ? ", reversed" : ""}`);
      }
  }
  const out: Section[] = [];
  if (summary) out.push({ heading: "The reading", paragraphs: [summary] });
  if (cards.length) out.push({ heading: "The cards", paragraphs: [cards.join(" · ")] });
  if (notes) out.push({ heading: "Your notes", paragraphs: [notes] });
  return out.length ? out : null;
}

/** A round mark like the page's section marks: the glyph in a ring of its colour. */
function markAt(ctx: Ctx, f: Fonts, mark: string, colour: string, x: number, y: number, r: number) {
  ctx.fillStyle = rgba(colour, 0.12);
  ctx.strokeStyle = rgba(colour, 0.5);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = mark.length > 1 ? `600 ${Math.round(r * 0.62)}px ${f.sans}` : `${Math.round(r * 1.05)}px ${f.sans}`;
  glow(ctx, colour, 10);
  ctx.fillText(mark, x, y + 1);
  noGlow(ctx);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

/** The file name: cyphers-reading-love-for-ann-post.png */
export function pictureFileName(input: PictureInput, shape: PictureShape): string {
  return `cyphers-reading-${fileSlug([input.report.title, shape])}.png`;
}

/** Draws the picture at `scale` (1 = 1080 wide) and returns its canvas. */
export async function drawPicture(input: PictureInput, shape: PictureShape, scale: number): Promise<HTMLCanvasElement> {
  const f = fonts();
  await document.fonts.ready;
  await Promise.all([document.fonts.load(`100px ${f.display}`), document.fonts.load(`500 30px ${f.sans}`), document.fonts.load(`600 30px ${f.sans}`), document.fonts.load(`24px ${f.mono}`)]).catch(() => undefined);

  const { report, day } = input;
  const k = kindMeta(report.kind);
  const c = k.c;
  const H = PICTURE_SHAPES[shape].h;
  const story = shape === "story";
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw the picture.");
  ctx.scale(scale, scale);
  const [lead, ...rest] = tarotSections(report) ?? report.sections;

  // ---- the glass: near-black, lit in the reading's colour from the top left and its lead section's from the foot
  ctx.fillStyle = "#040605";
  ctx.fillRect(0, 0, W, H);
  const glowAt = (x: number, y: number, r: number, colour: string, a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(colour, a));
    g.addColorStop(1, rgba(colour, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  glowAt(W * 0.1, H * 0.04, W * 1.05, c, 0.26);
  glowAt(W * 0.96, H * 0.97, W * 0.9, lead ? tintOf(lead.heading, 0) : c, 0.12);
  glowAt(W * 0.86, H * 0.12, W * 0.45, c, 0.16);

  // ---- its sky across the top, as on its cover (the cover's box is 160 × 100; here it is the width wide)
  const sky = skyOf(skySeed(report.kind, report.title));
  const sx = W / SKY_W;
  const sy = (W * (SKY_H / SKY_W)) / SKY_H;
  ctx.lineWidth = 2;
  for (const r of sky.rings) {
    ctx.strokeStyle = rgba(c, r.dashed ? 0.14 : 0.2);
    ctx.setLineDash(r.dashed ? [6, 12] : []);
    ctx.beginPath();
    ctx.arc(r.x * sx, r.y * sy, r.r * sx, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const s of sky.dust) {
    ctx.fillStyle = `rgba(246,255,238,${s.o})`;
    ctx.beginPath();
    ctx.arc(s.x * sx, s.y * sy, s.r * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // a second, fainter scatter of dust down the rest of the picture, from the same seed
  const more = skyOf(`${skySeed(report.kind, report.title)}|below`);
  for (const s of [...more.dust, ...more.lit]) {
    ctx.fillStyle = `rgba(246,255,238,${s.o * 0.5})`;
    ctx.beginPath();
    ctx.arc(s.x * sx, H * 0.42 + (s.y / SKY_H) * H * 0.56, s.r * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = rgba(c, 0.5);
  ctx.lineWidth = 2;
  ctx.beginPath();
  sky.lit.forEach((s, i) => (i ? ctx.lineTo(s.x * sx, s.y * sy) : ctx.moveTo(s.x * sx, s.y * sy)));
  ctx.stroke();
  for (const s of sky.lit) {
    glow(ctx, c, 18);
    ctx.fillStyle = rgba(c, s.o);
    ctx.beginPath();
    ctx.arc(s.x * sx, s.y * sy, s.r * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  noGlow(ctx);

  // ---- the big mark in the corner, faint
  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = c;
  ctx.font = `${story ? 620 : 520}px ${f.sans}`;
  ctx.textAlign = "right";
  glow(ctx, c, 60);
  ctx.fillText(k.g, W - 20, H - 40);
  ctx.restore();
  noGlow(ctx);

  // ---- the frame
  ctx.strokeStyle = rgba(c, 0.38);
  ctx.lineWidth = 2;
  roundRect(ctx, 24, 24, W - 48, H - 48, 30);
  ctx.stroke();

  // ---- the kind and the day
  let y = story ? 190 : 128;
  ctx.font = `600 25px ${f.sans}`;
  spacing(ctx, 5);
  ctx.fillStyle = c;
  glow(ctx, c, 14);
  ctx.fillText(`${k.g}  ${k.label.toUpperCase()}`, PAD, y);
  noGlow(ctx);
  spacing(ctx, 0);
  ctx.font = `500 24px ${f.mono}`;
  ctx.fillStyle = INK3;
  ctx.textAlign = "right";
  if (day) ctx.fillText(day, W - PAD, y);
  ctx.textAlign = "left";

  // ---- the title: big, or smaller when it runs past two lines
  y += story ? 132 : 116;
  let size = story ? 120 : 108;
  ctx.font = `${size}px ${f.display}`;
  spacing(ctx, 2);
  let tl = wrap(ctx, report.title.toUpperCase(), W - PAD * 2, 3);
  if (tl.length > 2) {
    size = story ? 96 : 84;
    ctx.font = `${size}px ${f.display}`;
    tl = wrap(ctx, report.title.toUpperCase(), W - PAD * 2, 3);
  }
  ctx.fillStyle = INK;
  glow(ctx, rgba(c, 0.55), 30);
  for (const l of tl) {
    ctx.fillText(l, PAD, y);
    y += size * 0.94;
  }
  noGlow(ctx);
  spacing(ctx, 0);

  // ---- the subtitle
  if (report.subtitle) {
    y += 6;
    ctx.font = `500 28px ${f.sans}`;
    ctx.fillStyle = INK2;
    for (const l of wrap(ctx, report.subtitle, W - PAD * 2, 2)) {
      ctx.fillText(l, PAD, y);
      y += 38;
    }
  }

  // ---- a hairline in the reading's colour
  y += 22;
  const line = ctx.createLinearGradient(PAD, 0, W - PAD, 0);
  line.addColorStop(0, rgba(c, 0.75));
  line.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = line;
  ctx.fillRect(PAD, y, W - PAD * 2, 2);
  y += story ? 92 : 74;

  const footY = H - (story ? 110 : 84);
  // what is drawn above the foot stops short of it, leaving a line for "+ more sections"
  const room = (need: number) => y + need <= footY - (story ? 92 : 72);

  // ---- the opening: the lead section's heading with its mark, then its first words
  if (lead) {
    const tint = tintOf(lead.heading, 0);
    markAt(ctx, f, markOf(lead.heading), tint, PAD + 24, y - 16, 24);
    ctx.font = `${story ? 54 : 50}px ${f.display}`;
    spacing(ctx, 1.5);
    ctx.fillStyle = "#f3fbec";
    for (const l of wrap(ctx, lead.heading.toUpperCase(), W - PAD * 2 - 66, 1)) ctx.fillText(l, PAD + 66, y);
    spacing(ctx, 0);
    y += story ? 64 : 58;
    ctx.font = `400 ${story ? 33 : 31}px ${f.sans}`;
    ctx.fillStyle = INK;
    const step = story ? 50 : 46;
    // a reading of one section has the whole picture to fill; otherwise the opening leaves room for the rest
    const most = rest.length > 2 ? (story ? 9 : 6) : rest.length ? (story ? 12 : 8) : Math.max(3, Math.floor((footY - (story ? 92 : 72) - y) / step));
    for (const l of wrap(ctx, openingWords(lead), W - PAD * 2, most)) {
      ctx.fillText(l, PAD, y);
      y += step;
    }
    y += story ? 46 : 34;
  }

  // ---- then as many other sections as fit, each a heading in its colour and its first line or two
  const step = story ? 40 : 37;
  let shown = 0;
  for (let i = 0; i < rest.length; i++) {
    const s = rest[i];
    const words = firstWords(s);
    ctx.font = `400 ${story ? 28 : 26}px ${f.sans}`;
    // a reading of few sections lets each say a little more
    const body = words ? wrap(ctx, words, W - PAD * 2 - 66, rest.length > 2 ? (story ? 3 : 2) : 4) : [];
    const need = 46 + body.length * step;
    if (!room(need)) break;
    const tint = tintOf(s.heading, i + 1);
    markAt(ctx, f, markOf(s.heading), tint, PAD + 22, y - 13, 20);
    ctx.font = `${story ? 40 : 38}px ${f.display}`;
    spacing(ctx, 1.5);
    ctx.fillStyle = tint;
    for (const l of wrap(ctx, s.heading.toUpperCase(), W - PAD * 2 - 66, 1)) ctx.fillText(l, PAD + 66, y);
    spacing(ctx, 0);
    y += 46;
    ctx.font = `400 ${story ? 28 : 26}px ${f.sans}`;
    ctx.fillStyle = INK2;
    for (const l of body) {
      ctx.fillText(l, PAD + 66, y);
      y += step;
    }
    y += story ? 30 : 24;
    shown++;
  }
  const left = rest.length - shown;
  if (left > 0) {
    ctx.font = `500 24px ${f.sans}`;
    ctx.fillStyle = INK3;
    ctx.fillText(`+ ${left} more ${left === 1 ? "section" : "sections"} in the full reading`, PAD + 66, Math.min(y + 10, footY - 64));
  }

  // ---- the foot
  ctx.font = `44px ${f.display}`;
  spacing(ctx, 3);
  ctx.fillStyle = c;
  glow(ctx, c, 16);
  ctx.fillText("CYPHERS.NEWS", PAD, footY);
  noGlow(ctx);
  const mark = ctx.measureText("CYPHERS.NEWS").width;
  spacing(ctx, 0);
  ctx.font = `500 22px ${f.sans}`;
  ctx.fillStyle = INK3;
  ctx.fillText("A reading, not a prediction", PAD + mark + 22, footY - 4);

  return canvas;
}

/** The picture, full size, as a PNG. */
export async function picturePng(input: PictureInput, shape: PictureShape): Promise<Blob> {
  const canvas = await drawPicture(input, shape, 1);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The picture could not be made.");
  return blob;
}
