import { getImageProps } from "next/image";
import { SUIT_INFO, type Card } from "@/lib/tarot/deck";
import { TAROT_ART } from "@/lib/tarot/art";
import { answerBefore } from "@/lib/tarot/rating";
import { cardName, type DetailedReading, type Part, type ReadingCard } from "@/lib/tarot/reading";
import { washOf } from "@/lib/tarot/washes";
import { evenLines, evenWidth, linesOf } from "@/lib/tarot/wrap";
import { TAG_TINT, TONE_TINT } from "./suits";

/*
 * Tarot pictures to keep or post, drawn on a canvas in the browser from the
 * deck's own pictures (no new library, nothing sent anywhere), shown in the
 * download pop-up and saved from there as a PNG:
 *  - a reading: its title, what it is rated, the cards with their names and
 *    tags, the line through their weights and the whole down low (the picture
 *    grows taller rather than cut a word);
 *  - one card from the deck: the card, its name, what it means, upright and
 *    reversed.
 * 1080 wide; 1350 tall (a portrait post) unless the words need more.
 */

const W = 1080;
const MIN_H = 1350;
const PAD = 80;
const INK = "#e7ece6";
const DIM = "rgba(231,236,230,0.68)";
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

/** A card's picture at the size the site shows it: a tenth of the original's weight, and mostly in the browser already. The original stands in when that won't load. */
async function cardImage(card: Card): Promise<HTMLImageElement | null> {
  const src = TAROT_ART[card.id];
  if (!src) return null;
  const { props } = getImageProps({ src, alt: "", width: 192, height: 319 });
  return (await load(props.src)) ?? load(src);
}

/** The site's fonts, as next/font named them on the page (the canvas needs the real family names). */
function fonts(): Fonts {
  const css = getComputedStyle(document.querySelector(".site") ?? document.body);
  const pick = (v: string, fallback: string) => css.getPropertyValue(v).trim() || fallback;
  return { display: pick("--font-bebas", "Impact"), sans: pick("--font-montserrat", "Arial") };
}

/** The lines of text that fit the width, all of them, in the font set on the canvas. */
const wrap = (ctx: Ctx, text: string, width: number): string[] => linesOf(text, width, (piece) => ctx.measureText(piece).width);

/** The same, broken where they come out most alike ("Soft life, / full bloom"), instead of full ones and one word left over. */
const even = (ctx: Ctx, text: string, width: number): string[] => evenLines(text, width, (piece) => ctx.measureText(piece).width);

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The table: near-black, lit lime from the top and teal from the foot. */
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
}

/** A thin line round the whole picture. */
function frame(ctx: Ctx, h: number) {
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
async function render(draw: (ctx: Ctx, f: Fonts, paint: boolean) => number, ground: (ctx: Ctx, h: number) => void = table): Promise<HTMLCanvasElement | null> {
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
  ground(ctx, h);
  frame(ctx, h);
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

/* ---- a reading ---- */

/** The key card's own two colours behind the top of the picture, a light from each corner, as the hero on the page has them. */
function washedIn(card: Card) {
  const [one, two] = washOf(card.id);
  return (ctx: Ctx, h: number) => {
    ctx.fillStyle = "#050807";
    ctx.fillRect(0, 0, W, h);
    for (const [colour, x] of [
      [one, -40],
      [two, W + 40],
    ] as const) {
      const g = ctx.createRadialGradient(x, 40, 0, x, 40, 1180);
      g.addColorStop(0, `${colour}b8`);
      g.addColorStop(0.55, `${colour}3a`);
      g.addColorStop(1, `${colour}00`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, h);
    }
    const shade = ctx.createLinearGradient(0, 0, 0, 1150);
    shade.addColorStop(0, "rgba(4,7,6,0.34)");
    shade.addColorStop(1, "rgba(5,8,7,0.72)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, h);
  };
}

/** The biggest size a headline can have in one line or two, and its lines. */
function headline(ctx: Ctx, f: Fonts, text: string, width: number, most: number, least: number): { size: number; lines: string[] } {
  for (let size = most; ; size -= 4) {
    ctx.font = `${size}px ${f.display}`;
    const list = even(ctx, text, width);
    if (size <= least || (list.length <= 2 && list.every((l) => ctx.measureText(l).width <= width))) return { size, lines: list };
  }
}

/** Words that change colour as they go (the cards named in the down low), wrapped like any others; returns where the next line goes. */
function flow(ctx: Ctx, paint: boolean, parts: Part[], colourOf: (n: number) => string, x: number, y: number, width: number, step: number): number {
  const space = ctx.measureText(" ").width;
  let at = x;
  // a word keeps what touches it: "Wands" and the ":" after it are drawn apart but never parted
  let glued = true;
  for (const p of parts) {
    const text = typeof p === "string" ? p : p.name;
    if (/^\s/.test(text)) glued = false;
    text
      .split(/\s+/)
      .filter(Boolean)
      .forEach((word, k) => {
        const w = ctx.measureText(word).width;
        const tied = k === 0 && glued;
        const gap = at === x || tied ? 0 : space;
        if (at + gap + w > x + width && at > x && !tied) {
          at = x;
          y += step;
        } else at += gap;
        ctx.fillStyle = typeof p === "string" ? INK : colourOf(p.n);
        if (paint) ctx.fillText(word, at, y);
        at += w;
      });
    glued = !/\s$/.test(text);
  }
  return y + step;
}

/** The score as the hero has it: a small record, its rim lit as far as the score goes. */
function dial(ctx: Ctx, f: Fonts, score: number, colour: string, x: number, y: number, r: number) {
  const ring = (radius: number, width: number, style: string, from = 0, to = 1) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, Math.PI * (2 * from - 0.5), Math.PI * (2 * to - 0.5));
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  ctx.fillStyle = "#0a100d";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  for (let g = r * 0.62; g < r - 10; g += 4) ring(g, 1, "rgba(255,255,255,0.09)");
  ring(r - 4, 8, "rgba(255,255,255,0.16)");
  ring(r - 4, 8, colour, 0, score / 10);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 ${Math.round(r * 0.56)}px ${f.sans}`;
  ctx.fillText(String(score), x, y + r * 0.12);
  ctx.fillStyle = DIM;
  ctx.font = `500 ${Math.round(r * 0.25)}px ${f.sans}`;
  ctx.fillText("of 10", x, y + r * 0.44);
  ctx.textAlign = "left";
}

/** The reading's shape: a dot per card at the height of its weight, under the card where the cards are in one row, and a line through the spread's own, as in the player. */
function shape(ctx: Ctx, cards: ReadingCard[], xs: number[], y: number, h: number) {
  const at = cards.map((c, k) => ({ x: xs[k], y: y + h / 2 - (c.weight / 3) * (h / 2), c: TAG_TINT[c.tag.key], extra: c.extra }));
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 9]);
  ctx.beginPath();
  ctx.moveTo(PAD, y + h / 2);
  ctx.lineTo(W - PAD, y + h / 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "rgba(162,255,87,0.75)";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  at.forEach((d, k) => {
    if (d.extra) return;
    if (k === 0) return ctx.moveTo(d.x, d.y);
    const mid = (at[k - 1].x + d.x) / 2;
    ctx.bezierCurveTo(mid, at[k - 1].y, mid, d.y, d.x, d.y);
  });
  ctx.stroke();
  for (const d of at) {
    ctx.fillStyle = "#050807";
    ctx.beginPath();
    ctx.arc(d.x, d.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y, 11, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The button's little picture: how wide and high it is at most (.peek in reading.module.css). */
const PEEK = [72, 97] as const;

/**
 * The top of a picture as small as the button shows it, for this screen's
 * own dots. The browser shrank it sixteen times in one go, which left its
 * letters jagged: here every step only halves it.
 */
function shrunk(canvas: HTMLCanvasElement): string {
  const dots = Math.max(1, window.devicePixelRatio || 1);
  const [to, high] = PEEK.map((n) => Math.round(n * dots));
  let from = canvas;
  let w = canvas.width;
  let h = Math.min(canvas.height, (w * high) / to);
  while (w > to) {
    const step = document.createElement("canvas");
    step.width = Math.max(to, Math.ceil(w / 2));
    step.height = Math.round((h * step.width) / w);
    const ctx = step.getContext("2d");
    if (!ctx) return "";
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(from, 0, 0, w, h, 0, 0, step.width, step.height);
    [from, w, h] = [step, step.width, step.height];
  }
  return from.toDataURL();
}

/** A reading's picture: the file, its top in small for the button, and whether every card's art came through (a card whose picture won't load is a dark tile with its name). */
export type ReadingPicture = { blob: Blob; name: string; small: string; whole: boolean };

/** Draws the reading: its title and rating, every card named with its tag, its shape and the whole down low, as a PNG named after its cards (shown in the download pop-up before it saves). */
export async function makeShareCard(reading: DetailedReading, kicker: string): Promise<ReadingPicture> {
  const cards: ReadingCard[] = [...reading.cards, ...reading.clarifiers];
  const pics = await Promise.all(cards.map((c) => cardImage(c.drawn.card)));
  const colourOf = (n: number) => TAG_TINT[cards.find((c) => c.n === n)?.tag.key ?? "backs"];
  const tone = TONE_TINT[reading.rating.tone];
  const inner = W - PAD * 2;

  const canvas = await render(
    (ctx, f, paint) => {
      let y = 112;
      ctx.fillStyle = LIME;
      ctx.font = `600 26px ${f.sans}`;
      y = lines(ctx, paint, [`CYPHERS TAROT · ${kicker.toUpperCase()}`], PAD, y, 36);
      if (reading.question) {
        ctx.fillStyle = INK;
        ctx.font = `500 30px ${f.sans}`;
        y = lines(ctx, paint, even(ctx, `“${reading.question}”`, inner), PAD, y + 12, 40) - 4;
      }

      // the title, as big as it goes on two lines
      const title = headline(ctx, f, reading.title.toUpperCase(), inner, 196, 100);
      ctx.font = `${title.size}px ${f.display}`;
      ctx.fillStyle = "#ffffff";
      y = lines(ctx, paint, title.lines, PAD, y + title.size * 0.78, title.size * 0.9) - title.size * 0.9 + 44;

      // what it is rated: the score, the name of its shape (after the answer, for a yes-or-no question) and why
      const r = 66;
      const tx = PAD + r * 2 + 30;
      const tw = W - PAD - tx;
      const said = answerBefore(reading.answer, reading.rating);
      const word = said ? `${said}. ${reading.rating.name}` : reading.rating.name;
      const name = headline(ctx, f, word.toUpperCase(), tw, 68, 44);
      ctx.font = `500 28px ${f.sans}`;
      const why = even(ctx, reading.rating.line, tw);
      const tall = name.lines.length * name.size * 0.96 + 14 + why.length * 38;
      const row = Math.max(tall, r * 2);
      if (paint) dial(ctx, f, reading.rating.score, tone, PAD + r, y + row / 2, r);
      let ty = y + (row - tall) / 2;
      ctx.font = `${name.size}px ${f.display}`;
      ctx.fillStyle = tone;
      ty = lines(ctx, paint, name.lines, tx, ty + name.size * 0.76, name.size * 0.96) - name.size * 0.76 + 14;
      ctx.font = `500 28px ${f.sans}`;
      ctx.fillStyle = INK;
      lines(ctx, paint, why, tx, ty + 27, 38);
      y += row + 46;

      // the cards in rows (one big, up to five in a row, six as two rows of three, then rows of five), each with its name and its tag underneath
      const perRow = cards.length === 6 ? 3 : Math.min(cards.length, 5);
      const rows = Math.ceil(cards.length / perRow);
      const gap = 22;
      // cards drawn after the spread stand a little apart from it where they share its row
      const apart = rows === 1 && reading.clarifiers.length ? 40 : 0;
      const maxH = cards.length === 1 ? 600 : rows === 1 ? 400 : perRow === 3 ? 330 : 280;
      const cw = Math.min((inner - apart - gap * (perRow - 1)) / perRow, maxH / 1.66);
      const ch = cw * 1.66;
      // a short row spreads out over the width, so a name has room beside the next one's
      const across = perRow > 1 && perRow < 5 ? (inner - apart) / perRow : cw + gap;
      const nameSize = Math.round(Math.max(18, Math.min(27, cw / 8)));
      const nameStep = Math.round(nameSize * 1.22);
      const middles: number[] = [];
      for (let k0 = 0; k0 < rows; k0++) {
        const inRow = cards.slice(k0 * perRow, k0 * perRow + perRow);
        const x0 = W / 2 - (inRow.length * across + apart) / 2 + across / 2;
        const middleOf = (k: number) => x0 + k * across + (inRow[k].extra ? apart : 0);
        // and say what they are: under "Three cards" a fourth looked like a mistake
        const extra = inRow.findIndex((c) => c.extra);
        if (extra >= 0) {
          ctx.fillStyle = DIM;
          ctx.font = `600 20px ${f.sans}`;
          y = lines(ctx, paint, [extra < inRow.length - 1 ? "EXTRA CARDS" : "EXTRA CARD"], (middleOf(extra) + middleOf(inRow.length - 1)) / 2, y + 12, 18, "center");
        }
        let deepest = 0;
        inRow.forEach((c, k) => {
          const mid = middleOf(k);
          middles.push(mid);
          if (paint) cardAt(ctx, f, c.drawn.card, pics[k0 * perRow + k], c.drawn.reversed, mid - cw / 2, y, cw, ch);
          ctx.font = `600 ${nameSize}px ${f.sans}`;
          ctx.fillStyle = INK;
          let ny = lines(ctx, paint, wrap(ctx, c.drawn.card.name, across - 10), mid, y + ch + nameStep + 6, nameStep, "center");
          ctx.font = `500 ${Math.round(nameSize * 0.84)}px ${f.sans}`;
          if (c.drawn.reversed) {
            ctx.fillStyle = DIM;
            ny = lines(ctx, paint, ["reversed"], mid, ny, nameStep, "center");
          }
          ctx.font = `600 ${Math.round(nameSize * 0.84)}px ${f.sans}`;
          ctx.fillStyle = TAG_TINT[c.tag.key];
          ny = lines(ctx, paint, [c.tag.label], mid, ny, nameStep, "center");
          deepest = Math.max(deepest, ny - (y + ch));
        });
        y += ch + deepest + 8;
      }

      // its shape, from the first card to the last
      if (cards.length > 1) {
        const xs = rows === 1 ? middles : cards.map((_, k) => PAD + 16 + (k * (inner - 32)) / (cards.length - 1));
        if (paint) shape(ctx, cards, xs, y, 84);
        y += 84;
      }
      y += 40;

      // the down low, every word of it, on a lit panel of its own
      const ix = PAD + 34;
      const iw = inner - 68;
      const from = y;
      const low = (to: Ctx, on: boolean) => {
        let ly = from + 74;
        to.fillStyle = LIME;
        to.font = `54px ${f.display}`;
        ly = lines(to, on, ["THE DOWN LOW"], ix, ly, 58);
        reading.low.forEach((p, k) => {
          to.font = `${k === 0 ? 600 : 500} ${k === 0 ? 38 : 30}px ${f.sans}`;
          // the line it opens with, in lines of one length
          const wide = k === 0 ? evenWidth(iw, 0, (w) => flow(to, false, p, colourOf, ix, 0, w, 1)) : iw;
          ly = flow(to, on, p, colourOf, ix, ly, wide, k === 0 ? 48 : 44) + 10;
        });
        return ly - 14;
      };
      const end = low(ctx, false);
      if (paint) {
        roundRect(ctx, PAD, from, inner, end - from, 28);
        const lit = ctx.createLinearGradient(PAD, from, W - PAD, end);
        lit.addColorStop(0, "rgba(162,255,87,0.17)");
        lit.addColorStop(0.6, "rgba(162,255,87,0.04)");
        lit.addColorStop(1, "rgba(58,225,218,0.10)");
        ctx.fillStyle = lit;
        ctx.fill();
        ctx.strokeStyle = "rgba(162,255,87,0.42)";
        ctx.lineWidth = 2;
        ctx.stroke();
        low(ctx, true);
      }
      y = end + 58;

      // the foot
      ctx.fillStyle = DIM;
      ctx.font = `500 24px ${f.sans}`;
      return lines(ctx, paint, ["cyphers.news · for reflection, not prediction"], W / 2, y, 24, "center") + 44;
    },
    washedIn(reading.key.card.drawn.card),
  );

  const file = await toFile(canvas, `${slug(["tarot", ...cards.map((c) => cardName(c.drawn))])}.png`);
  return { ...file, small: canvas ? shrunk(canvas) : "", whole: cards.every((c, k) => pics[k] || !TAROT_ART[c.drawn.card.id]) };
}

/** Draws one card from the deck with its name and meanings, as a PNG named after the card (shown in the download pop-up before it saves). */
export async function makeCardPicture(card: Card): Promise<{ blob: Blob; name: string }> {
  // drawn large here, so the original picture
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
    y = lines(ctx, paint, even(ctx, card.text, W - PAD * 2), W / 2, y, 42, "center") + 24;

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
