import { SUIT_INFO, type Card, type Drawn } from "@/lib/tarot/deck";
import { TAROT_ART } from "@/lib/tarot/art";
import type { DetailedReading } from "@/lib/tarot/reading";

/*
 * Tarot pictures to keep or post, drawn on a canvas in the browser from the
 * deck's own pictures (no new library, nothing sent anywhere), shown in the
 * download pop-up and saved from there as a PNG:
 *  - a reading: the cards with their names, the bottom line and the whole
 *    tea (the picture grows taller rather than cut a word);
 *  - one card from the deck: the card, its name, what it means, upright and
 *    reversed.
 * 1080 wide; 1350 tall (a portrait post) unless the words need more.
 */

const W = 1080;
const MIN_H = 1350;
const PAD = 80;
const MOOD_COLOUR = { good: "#a2ff57", mixed: "#bfe6ff", hard: "#ff5a6e" } as const;
const INK = "#e7ece6";
const LIME = "#a2ff57";

type Fonts = { display: string; sans: string };
type Ctx = CanvasRenderingContext2D;

function load(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** The site's fonts, as next/font named them on the page (the canvas needs the real family names). */
function fonts(): Fonts {
  const css = getComputedStyle(document.querySelector(".site") ?? document.body);
  const pick = (v: string, fallback: string) => css.getPropertyValue(v).trim() || fallback;
  return { display: pick("--font-bebas", "Impact"), sans: pick("--font-montserrat", "Arial") };
}

/** The lines of text that fit the width, all of them. */
function wrap(ctx: Ctx, text: string, width: number): string[] {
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
  return lines;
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

/** The table: near-black, lit lime from the top and teal from the foot, with a thin frame. */
function table(ctx: Ctx, h: number) {
  ctx.fillStyle = "#050807";
  ctx.fillRect(0, 0, W, h);
  const top = ctx.createRadialGradient(W / 2, -100, 40, W / 2, -100, 900);
  top.addColorStop(0, "rgba(162,255,87,0.22)");
  top.addColorStop(1, "rgba(162,255,87,0)");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, h);
  const foot = ctx.createRadialGradient(W / 2, h + 120, 40, W / 2, h + 120, 800);
  foot.addColorStop(0, "rgba(58,225,218,0.16)");
  foot.addColorStop(1, "rgba(58,225,218,0)");
  ctx.fillStyle = foot;
  ctx.fillRect(0, 0, W, h);
  ctx.strokeStyle = "rgba(162,255,87,0.35)";
  ctx.lineWidth = 2;
  roundRect(ctx, 24, 24, W - 48, h - 48, 28);
  ctx.stroke();
}

/** A card picture (turned for a reversed card), or its name on a dark tile when the picture won't load. */
function cardAt(ctx: Ctx, f: Fonts, card: Card, img: HTMLImageElement | null, reversed: boolean, x: number, y: number, w: number, h: number) {
  const r = Math.max(8, w / 14);
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  if (img) {
    if (reversed) {
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(Math.PI);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else ctx.drawImage(img, x, y, w, h);
  } else {
    ctx.fillStyle = "#101a14";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#cfe8d4";
    ctx.font = `600 ${Math.max(14, w / 9)}px ${f.sans}`;
    ctx.textAlign = "center";
    wrap(ctx, card.name, w - 16).forEach((l, k) => ctx.fillText(l, x + w / 2, y + h / 2 + (k * w) / 7));
    ctx.textAlign = "left";
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, r);
  ctx.stroke();
}

/**
 * Draws in two passes: the first only measures (on a scratch canvas), so the
 * picture can be made as tall as its words need; the second paints.
 */
async function render(draw: (ctx: Ctx, f: Fonts, paint: boolean) => number): Promise<HTMLCanvasElement | null> {
  await document.fonts.ready;
  const f = fonts();
  const scratch = document.createElement("canvas").getContext("2d");
  if (!scratch) return null;
  const h = Math.max(MIN_H, Math.ceil(draw(scratch, f, false)));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  table(ctx, h);
  draw(ctx, f, true);
  return canvas;
}

/** The drawn canvas as a PNG file, ready for the download pop-up to show and save. */
async function toFile(canvas: HTMLCanvasElement | null, name: string): Promise<{ blob: Blob; name: string }> {
  if (!canvas) throw new Error("This browser couldn’t draw the picture.");
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("This browser couldn’t make the picture.");
  return { blob, name };
}

/** A file name from words: lower case, hyphens, nothing a file system minds. */
function slug(words: string[], max = 90): string {
  const s = words
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return s.length > max ? s.slice(0, max).replace(/-[^-]*$/, "") : s;
}

/** Text lines, painted only on the second pass; returns where the next line goes. */
function lines(ctx: Ctx, paint: boolean, list: readonly string[], x: number, y: number, step: number, align: CanvasTextAlign = "left"): number {
  ctx.textAlign = align;
  for (const l of list) {
    if (paint) ctx.fillText(l, x, y);
    y += step;
  }
  ctx.textAlign = "left";
  return y;
}

/** Draws the reading, with every card named and the whole tea, as a PNG named after its cards (shown in the download pop-up before it saves). */
export async function makeShareCard(reading: DetailedReading, kicker: string): Promise<{ blob: Blob; name: string }> {
  const drawn: Drawn[] = [...reading.cards.map((c) => c.drawn), ...reading.clarifiers.map((c) => c.drawn)];
  const pics = await Promise.all(drawn.map((d) => (TAROT_ART[d.card.id] ? load(TAROT_ART[d.card.id]) : Promise.resolve(null))));

  const canvas = await render((ctx, f, paint) => {
    let y = 120;
    ctx.fillStyle = LIME;
    ctx.font = `600 26px ${f.sans}`;
    y = lines(ctx, paint, [`CYPHERS TAROT · ${kicker.toUpperCase()}`], PAD, y, 78);

    // the title: big, or smaller when it runs past two lines
    const title = (reading.question ? `“${reading.question}”` : reading.title).toUpperCase();
    ctx.font = `76px ${f.display}`;
    let tl = wrap(ctx, title, W - PAD * 2);
    let step = 74;
    if (tl.length > 2) {
      ctx.font = `54px ${f.display}`;
      tl = wrap(ctx, title, W - PAD * 2);
      step = 54;
    }
    ctx.fillStyle = "#f2f5f0";
    y = lines(ctx, paint, tl, PAD, y, step) + 14;

    // the cards in rows (one big, up to four in a row, then rows of five), each named underneath
    const perRow = drawn.length <= 4 ? drawn.length : 5;
    const rows = Math.ceil(drawn.length / perRow);
    const gap = 18;
    const maxH = rows === 1 ? 470 : rows === 2 ? 300 : 260;
    const cw = Math.min((W - PAD * 2 - gap * (perRow - 1)) / perRow, maxH / 1.66);
    const ch = cw * 1.66;
    const nameSize = Math.round(Math.max(15, Math.min(26, cw / 6.5)));
    const nameStep = Math.round(nameSize * 1.2);
    for (let row = 0; row < rows; row++) {
      const inRow = drawn.slice(row * perRow, row * perRow + perRow);
      const x0 = (W - (inRow.length * cw + (inRow.length - 1) * gap)) / 2;
      let tallest = 0;
      inRow.forEach((d, k) => {
        const x = x0 + k * (cw + gap);
        if (paint) cardAt(ctx, f, d.card, pics[row * perRow + k], d.reversed, x, y, cw, ch);
        ctx.font = `600 ${nameSize}px ${f.sans}`;
        ctx.fillStyle = INK;
        let ny = lines(ctx, paint, wrap(ctx, d.card.name, cw + gap - 4), x + cw / 2, y + ch + nameStep + 2, nameStep, "center");
        if (d.reversed) {
          ctx.font = `500 ${Math.round(nameSize * 0.8)}px ${f.sans}`;
          ctx.fillStyle = "rgba(231,236,230,0.6)";
          ny = lines(ctx, paint, ["reversed"], x + cw / 2, ny, nameStep, "center");
        }
        tallest = Math.max(tallest, ny - (y + ch));
      });
      y += ch + tallest + gap;
    }
    y += 52;

    // the bottom line: the answer or the lean, with its line beside it, in full
    const colour = MOOD_COLOUR[reading.lean.mood];
    const word = (reading.answer ? reading.answer.word : reading.lean.label).toUpperCase();
    ctx.font = `64px ${f.display}`;
    const ww = ctx.measureText(word).width + 36;
    if (paint) {
      ctx.fillStyle = `${colour}22`;
      roundRect(ctx, PAD, y - 54, ww, 70, 14);
      ctx.fill();
      ctx.fillStyle = colour;
      ctx.fillText(word, PAD + 18, y);
    }
    ctx.font = `500 28px ${f.sans}`;
    ctx.fillStyle = INK;
    const side = wrap(ctx, reading.answer ? reading.answer.line : reading.lean.line, W - PAD * 2 - ww - 24);
    const sideEnd = lines(ctx, paint, side, PAD + ww + 24, y - 24, 34);
    y = Math.max(y + 70, sideEnd + 30);

    // the tea, every word of it
    ctx.fillStyle = LIME;
    ctx.font = `600 22px ${f.sans}`;
    y = lines(ctx, paint, ["THE TEA"], PAD, y, 44);
    ctx.fillStyle = INK;
    ctx.font = `400 30px ${f.sans}`;
    y = lines(ctx, paint, wrap(ctx, reading.tea, W - PAD * 2), PAD, y, 42);

    // the foot
    y += 40;
    ctx.fillStyle = "rgba(231,236,230,0.55)";
    ctx.font = `500 22px ${f.sans}`;
    return lines(ctx, paint, ["cyphers.news · for reflection, not prediction"], PAD, y, 22) + 60;
  });

  const names = drawn.map((d) => `${d.card.name}${d.reversed ? " reversed" : ""}`);
  return toFile(canvas, `${slug(["tarot", ...names])}.png`);
}

/** Draws one card from the deck with its name and meanings, as a PNG named after the card (shown in the download pop-up before it saves). */
export async function makeCardPicture(card: Card): Promise<{ blob: Blob; name: string }> {
  const img = TAROT_ART[card.id] ? await load(TAROT_ART[card.id]) : null;
  const suit = card.suit ? SUIT_INFO[card.suit] : null;

  const canvas = await render((ctx, f, paint) => {
    let y = 110;
    ctx.fillStyle = LIME;
    ctx.font = `600 24px ${f.sans}`;
    const kick = card.arcana === "major" ? `CYPHERS TAROT · MAJOR ARCANA · ${card.glyph}` : `CYPHERS TAROT · ${card.suit?.toUpperCase()} · ${suit?.element.toUpperCase()}`;
    y = lines(ctx, paint, [kick], W / 2, y, 40, "center");

    const cw = 440;
    const ch = cw * 1.66;
    if (paint) cardAt(ctx, f, card, img, false, (W - cw) / 2, y, cw, ch);
    y += ch + 96;

    ctx.fillStyle = "#f2f5f0";
    ctx.font = `92px ${f.display}`;
    y = lines(ctx, paint, wrap(ctx, card.name.toUpperCase(), W - PAD * 2), W / 2, y, 88, "center") + 6;

    ctx.fillStyle = INK;
    ctx.font = `400 30px ${f.sans}`;
    y = lines(ctx, paint, wrap(ctx, card.text, W - PAD * 2), W / 2, y, 42, "center") + 24;

    // upright and reversed, side by side
    const bw = (W - PAD * 2 - 24) / 2;
    ctx.font = `500 26px ${f.sans}`;
    const up = wrap(ctx, card.upright.join(", "), bw - 48);
    const down = wrap(ctx, card.reversed.join(", "), bw - 48);
    const bh = 80 + Math.max(up.length, down.length) * 36;
    const boxes: [string, string[], number, string][] = [
      ["UPRIGHT", up, PAD, LIME],
      ["REVERSED", down, PAD + bw + 24, "rgba(231,236,230,0.6)"],
    ];
    for (const [label, words, x, colour] of boxes) {
      if (paint) {
        ctx.strokeStyle = "rgba(255,255,255,0.16)";
        ctx.lineWidth = 2;
        roundRect(ctx, x, y, bw, bh, 18);
        ctx.stroke();
      }
      ctx.fillStyle = colour;
      ctx.font = `600 20px ${f.sans}`;
      lines(ctx, paint, [label], x + 24, y + 42, 30);
      ctx.fillStyle = INK;
      ctx.font = `500 26px ${f.sans}`;
      lines(ctx, paint, words, x + 24, y + 82, 36);
    }
    y += bh + 40;

    if (suit) {
      ctx.fillStyle = "rgba(231,236,230,0.6)";
      ctx.font = `400 24px ${f.sans}`;
      y = lines(ctx, paint, wrap(ctx, `${card.suit} are ${suit.element.toLowerCase()}: ${suit.domain}.`, W - PAD * 2), W / 2, y, 34, "center") + 10;
    }

    y += 30;
    ctx.fillStyle = "rgba(231,236,230,0.55)";
    ctx.font = `500 22px ${f.sans}`;
    return lines(ctx, paint, ["cyphers.news"], W / 2, y, 22, "center") + 60;
  });

  return toFile(canvas, `${slug(["tarot", card.name])}.png`);
}
