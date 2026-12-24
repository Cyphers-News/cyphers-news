import { dateSums, dayOfYear, daysInYear, isoWeek, MONTHS, reduce, spanLines, toIso, universal, WEEKDAYS, weekday, type Ymd } from "@/lib/dates/numerology";
import type { Picture } from "@/lib/dates/on-this-day";

/**
 * The date card (board 04): a picture of the date to keep or post, drawn
 * straight onto a canvas (no page capture, so nothing on the page can leak
 * into it), in three shapes: Wide 1200 by 630 (link previews), Post 1080 by
 * 1350 and Story 1080 by 1920. One side is a picture: a free photo from the
 * day's history on Wikimedia Commons, three of them as a collage, or Cyphers
 * art drawn from the date's own numbers (the fallback whenever a photo will
 * not load). Its credit is always printed on it. The other side is the
 * date: the logo, the weekday, day of the year, days left and week, the date
 * large with the year in lime, the span to the second date when there is
 * one, the sums with their root, three moments from the day, and the page's
 * address. The site's three faces are read from the page (Bebas Neue,
 * Montserrat, Roboto Mono, through next/font), and its lime from
 * --cyphers-primary.
 */

export type Shape = "wide" | "post" | "story";
export const SHAPES: { key: Shape; label: string; w: number; h: number }[] = [
  { key: "wide", label: "Wide", w: 1200, h: 630 },
  { key: "post", label: "Post", w: 1080, h: 1350 },
  { key: "story", label: "Story", w: 1080, h: 1920 },
];

export type CardEvent = { year: number; text: string };
export type CardInput = {
  a: Ymd;
  /** The second date, when it differs from the first. */
  b: Ymd | null;
  edge: -1 | 0 | 1;
  shape: Shape;
  /** No photos: Cyphers art. One: that photo. Two or three: a collage. */
  photos: Picture[];
  events: CardEvent[];
  /** The names typed over the two dates; the starting From and to print as before. */
  labels?: [string, string];
  /** The span to print (the line lit on the page); null prints none, left out prints the days. */
  span?: string | null;
};
/** What went onto the card: how many photos, and whether it fell back to the art because a photo would not load. */
export type Drawn = { photos: number; fellBack: boolean };

type Rect = { x: number; y: number; w: number; h: number };
type Faces = { display: string; sans: string; mono: string; lime: string };

const GROUND = "#070906";
const PANEL = "#0a110b";
const INK1 = "#f1f4ec";
const INK2 = "#c3c9bb";
const INK3 = "#8d9586";
const INK4 = "#5f665a";

/** The families the page resolved for its display, body and number text, and its accent. */
function faces(): Faces {
  const probe = (cls: string) => {
    const el = document.createElement("span");
    el.className = cls;
    el.style.position = "absolute";
    el.style.visibility = "hidden";
    (document.querySelector(".site") ?? document.body).appendChild(el);
    const f = getComputedStyle(el).fontFamily;
    el.remove();
    return f;
  };
  const lime = getComputedStyle(document.documentElement).getPropertyValue("--cyphers-primary").trim() || "#a2ff57";
  return { display: probe("display"), sans: getComputedStyle(document.querySelector(".site") ?? document.body).fontFamily, mono: probe("num"), lime };
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Text sized down until it fits the width, from `size` px; the size it settled on. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, size: number, width: number, least = 12): number {
  let px = size;
  ctx.font = font(px);
  while (px > least && ctx.measureText(text).width > width) {
    px -= 2;
    ctx.font = font(px);
  }
  return px;
}

/** A line cut to the width, with an ellipsis where it was cut. */
function clip(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let t = text.replace(/…$/, "");
  while (t.length > 1 && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/** Text broken into lines of the width, at most `max` of them, the last ending in an ellipsis if there was more. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${w}` : w;
    if (!line || ctx.measureText(next).width <= width) {
      line = next;
      continue;
    }
    lines.push(line);
    line = w;
  }
  if (line) lines.push(line);
  if (lines.length <= max) return lines.map((l) => clip(ctx, l, width));
  const kept = lines.slice(0, max);
  kept[max - 1] = clip(ctx, `${kept[max - 1]}…`, width);
  return kept;
}

function spaced(ctx: CanvasRenderingContext2D, px: number) {
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${px}px`;
}

const images = new Map<string, Promise<HTMLImageElement | null>>();

/** A picture, asked for with CORS so the card can still be saved; null if it does not come within the time. */
function loadImage(src: string, ms = 9000): Promise<HTMLImageElement | null> {
  const known = images.get(src);
  if (known) return known;
  const job = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    const t = window.setTimeout(() => resolve(null), ms);
    img.onload = () => {
      window.clearTimeout(t);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(t);
      resolve(null);
    };
    img.src = src;
  }).then((img) => {
    if (!img) images.delete(src);
    return img;
  });
  images.set(src, job);
  return job;
}

/** The picture filling the box, cut to its shape around a point a little above the middle (faces sit high). */
function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, r: Rect, focusY = 0.38) {
  const scale = Math.max(r.w / img.naturalWidth, r.h / img.naturalHeight);
  const sw = r.w / scale;
  const sh = r.h / scale;
  const sx = (img.naturalWidth - sw) / 2;
  const sy = Math.min(Math.max(img.naturalHeight * focusY - sh / 2, 0), img.naturalHeight - sh);
  ctx.drawImage(img, sx, sy, sw, sh, r.x, r.y, r.w, r.h);
}

/** The code rain, faint, in the box. */
function rain(ctx: CanvasRenderingContext2D, r: Rect, seed: number, f: Faces, cell = 30) {
  const rand = rng(seed);
  const glyphs = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZｱｶｻﾀﾅﾊﾏﾔﾗﾜ";
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  ctx.font = `${Math.round(cell * 0.7)}px ${f.mono}`;
  ctx.textAlign = "center";
  for (let x = r.x + cell / 2; x < r.x + r.w; x += cell) {
    const top = r.y - Math.floor(rand() * 12) * cell;
    const gap = 1 + Math.floor(rand() * 3);
    for (let y = top; y < r.y + r.h; y += cell * gap) {
      ctx.fillStyle = `rgba(162, 255, 87, ${(0.03 + rand() * 0.07).toFixed(3)})`;
      ctx.fillText(glyphs.charAt(Math.floor(rand() * glyphs.length)), x, y);
    }
  }
  ctx.restore();
  ctx.textAlign = "left";
}

/** Cyphers art: the date's own numbers as a sigil over the rain, the root large at its heart. */
function art(ctx: CanvasRenderingContext2D, r: Rect, a: Ymd, f: Faces) {
  const seed = a.y * 10000 + a.m * 100 + a.d;
  ctx.fillStyle = GROUND;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h * 0.47;
  const R = Math.min(r.w, r.h) * 0.34;
  const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, R * 2.2);
  glow.addColorStop(0, "rgba(162, 255, 87, 0.16)");
  glow.addColorStop(1, "rgba(162, 255, 87, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  rain(ctx, r, seed, f, Math.max(24, Math.round(Math.min(r.w, r.h) / 22)));

  const sums = dateSums(a);
  const root = reduce(sums[0].total);
  ctx.save();
  ctx.strokeStyle = "rgba(162, 255, 87, 0.32)";
  ctx.lineWidth = 1.5;
  for (const k of [1, 0.66]) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  // the six totals round the ring, joined in a star
  const pts = sums.map((s, i) => {
    const t = -Math.PI / 2 + (i * Math.PI * 2) / sums.length;
    return { s, x: cx + Math.cos(t) * R, y: cy + Math.sin(t) * R };
  });
  ctx.strokeStyle = "rgba(162, 255, 87, 0.16)";
  ctx.beginPath();
  pts.forEach((p, i) => {
    const q = pts[(i + 2) % pts.length];
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
  });
  ctx.stroke();
  const small = Math.round(R * 0.15);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const p of pts) {
    ctx.fillStyle = PANEL;
    ctx.beginPath();
    ctx.arc(p.x, p.y, small * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(162, 255, 87, 0.45)";
    ctx.stroke();
    ctx.fillStyle = INK1;
    fit(ctx, String(p.s.total), (n) => `500 ${n}px ${f.mono}`, small, small * 1.9, 10);
    ctx.fillText(String(p.s.total), p.x, p.y + 1);
  }
  ctx.fillStyle = f.lime;
  ctx.shadowColor = "rgba(162, 255, 87, 0.7)";
  ctx.shadowBlur = R * 0.25;
  ctx.font = `${Math.round(R * 0.95)}px ${f.display}`;
  ctx.fillText(String(root), cx, cy + R * 0.06);
  ctx.shadowBlur = 0;
  ctx.fillStyle = INK3;
  spaced(ctx, 3);
  ctx.font = `500 ${Math.round(R * 0.075)}px ${f.mono}`;
  ctx.fillText("ROOT", cx, cy + R * 0.44);
  spaced(ctx, 0);
  ctx.restore();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

/** The photos in the box: one fills it; two split it; three are one large and two small. Numbered when there is more than one, for the credit. */
function photos(ctx: CanvasRenderingContext2D, r: Rect, imgs: HTMLImageElement[], f: Faces) {
  const gap = 4;
  const tall = r.h > r.w;
  let boxes: Rect[];
  if (imgs.length === 1) boxes = [r];
  else if (imgs.length === 2)
    boxes = tall
      ? [
          { x: r.x, y: r.y, w: r.w, h: (r.h - gap) / 2 },
          { x: r.x, y: r.y + (r.h + gap) / 2, w: r.w, h: (r.h - gap) / 2 },
        ]
      : [
          { x: r.x, y: r.y, w: (r.w - gap) / 2, h: r.h },
          { x: r.x + (r.w + gap) / 2, y: r.y, w: (r.w - gap) / 2, h: r.h },
        ];
  else if (tall) {
    const top = Math.round(r.h * 0.56);
    const half = (r.w - gap) / 2;
    boxes = [
      { x: r.x, y: r.y, w: r.w, h: top },
      { x: r.x, y: r.y + top + gap, w: half, h: r.h - top - gap },
      { x: r.x + half + gap, y: r.y + top + gap, w: half, h: r.h - top - gap },
    ];
  } else {
    const left = Math.round(r.w * 0.58);
    const half = (r.h - gap) / 2;
    boxes = [
      { x: r.x, y: r.y, w: left, h: r.h },
      { x: r.x + left + gap, y: r.y, w: r.w - left - gap, h: half },
      { x: r.x + left + gap, y: r.y + half + gap, w: r.w - left - gap, h: half },
    ];
  }
  ctx.fillStyle = GROUND;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  imgs.forEach((img, i) => {
    const b = boxes[i];
    cover(ctx, img, b);
    if (imgs.length > 1) {
      const d = Math.max(26, Math.round(Math.min(r.w, r.h) * 0.045));
      ctx.fillStyle = "rgba(7, 9, 6, 0.78)";
      ctx.beginPath();
      ctx.arc(b.x + d * 0.9, b.y + d * 0.9, d / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = f.lime;
      ctx.font = `600 ${Math.round(d * 0.55)}px ${f.mono}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), b.x + d * 0.9, b.y + d * 0.9 + 1);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }
  });
}

/** The credit, printed over the foot of the picture on a dark band: who made it, its licence, and where it lives. */
function credit(ctx: CanvasRenderingContext2D, r: Rect, pics: Picture[], f: Faces, s: number) {
  const text =
    pics.length === 0
      ? "Art: drawn by cyphers.news from the date's own numbers"
      : pics.length === 1
        ? `Photo: ${pics[0].author} · ${pics[0].licence} · Wikimedia Commons`
        : `Photos: ${pics.map((p, i) => `${i + 1} ${p.author} (${p.licence})`).join(" · ")} · Wikimedia Commons`;
  const px = Math.round(13 * s);
  ctx.font = `500 ${px}px ${f.sans}`;
  const pad = Math.round(16 * s);
  const lines = wrap(ctx, text, r.w - pad * 2, 3);
  const lh = Math.round(px * 1.35);
  const band = lines.length * lh + pad * 1.6;
  const g = ctx.createLinearGradient(0, r.y + r.h - band - 40 * s, 0, r.y + r.h);
  g.addColorStop(0, "rgba(7, 9, 6, 0)");
  g.addColorStop(0.45, "rgba(7, 9, 6, 0.72)");
  g.addColorStop(1, "rgba(7, 9, 6, 0.9)");
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y + r.h - band - 40 * s, r.w, band + 40 * s);
  ctx.fillStyle = "rgba(230, 236, 226, 0.88)";
  lines.forEach((l, i) => ctx.fillText(l, r.x + pad, r.y + r.h - pad * 0.8 - (lines.length - 1 - i) * lh));
}

function layout(shape: Shape, W: number, H: number): { pic: Rect; data: Rect; pad: number; s: number } {
  if (shape === "wide") return { pic: { x: 0, y: 0, w: 540, h: H }, data: { x: 540, y: 0, w: W - 540, h: H }, pad: 44, s: 1 };
  const ph = shape === "post" ? 560 : 820;
  return { pic: { x: 0, y: 0, w: W, h: ph }, data: { x: 0, y: ph, w: W, h: H - ph }, pad: shape === "post" ? 64 : 72, s: shape === "post" ? 1.3 : 1.5 };
}

/** The date's side: the logo, the date, the sums, the day's history, the address. */
function dateSide(ctx: CanvasRenderingContext2D, r: Rect, pad: number, s: number, input: CardInput, f: Faces, logo: HTMLImageElement | null) {
  const { a, b, edge, shape, events } = input;
  ctx.fillStyle = PANEL;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  const glow = ctx.createRadialGradient(r.x + r.w, r.y, 20, r.x + r.w, r.y, r.w);
  glow.addColorStop(0, "rgba(162, 255, 87, 0.09)");
  glow.addColorStop(1, "rgba(162, 255, 87, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(r.x, r.y, r.w, r.h);

  const x0 = r.x + pad;
  const inner = r.w - pad * 2;
  const bottom = r.y + r.h - pad;
  let y = r.y + pad;

  // the logo, and what the card is
  const logoH = Math.round(30 * s);
  if (logo) {
    ctx.drawImage(logo, x0, y, Math.round((logoH * logo.naturalWidth) / logo.naturalHeight), logoH);
  } else {
    ctx.fillStyle = f.lime;
    ctx.font = `${logoH}px ${f.display}`;
    ctx.fillText("CYPHERS", x0, y + logoH * 0.85);
  }
  ctx.fillStyle = f.lime;
  ctx.font = `600 ${Math.round(12 * s)}px ${f.mono}`;
  spaced(ctx, 2.5 * s);
  ctx.textAlign = "right";
  ctx.fillText("◆ DATE NUMEROLOGY", x0 + inner, y + logoH * 0.68);
  ctx.textAlign = "left";
  y += logoH + Math.round(30 * s);

  // the weekday, day of the year, days left and week
  const doy = dayOfYear(a);
  const left = daysInYear(a.y) - doy;
  const wk = isoWeek(a);
  ctx.fillStyle = INK3;
  const named = (i: 0 | 1) => {
    const v = input.labels?.[i]?.trim() ?? "";
    return v && v.toLowerCase() !== (i === 0 ? "from" : "to") ? v : null;
  };
  const kicker = `${named(0) ? `${named(0)} · ` : ""}${WEEKDAYS[weekday(a)]} · day ${doy} · ${left} left · week ${wk.week}${wk.year !== a.y ? ` of ${wk.year}` : ""}`.toUpperCase();
  fit(ctx, kicker, (n) => `500 ${n}px ${f.mono}`, Math.round(14 * s), inner, 9);
  ctx.fillText(kicker, x0, y);
  spaced(ctx, 0);

  // the date large, the year in lime
  const dayMonth = `${a.d} ${MONTHS[a.m - 1]}`.toUpperCase();
  const year = String(a.y);
  const big = fit(ctx, `${dayMonth} ${year}`, (n) => `${n}px ${f.display}`, Math.round((shape === "wide" ? 88 : 104) * s), inner, Math.round((shape === "wide" ? 64 : 76) * s));
  const oneLine = ctx.measureText(`${dayMonth} ${year}`).width <= inner;
  ctx.shadowColor = "rgba(162, 255, 87, 0.35)";
  ctx.shadowBlur = 24 * s;
  if (oneLine) {
    y += Math.round(big * 0.92);
    ctx.fillStyle = INK1;
    ctx.fillText(dayMonth, x0, y);
    ctx.fillStyle = f.lime;
    ctx.fillText(year, x0 + ctx.measureText(`${dayMonth} `).width, y);
  } else {
    const px = fit(ctx, dayMonth, (n) => `${n}px ${f.display}`, big, inner, 24);
    y += Math.round(px * 0.92);
    ctx.fillStyle = INK1;
    ctx.fillText(dayMonth, x0, y);
    y += Math.round(px * 0.9);
    ctx.fillStyle = f.lime;
    ctx.fillText(year, x0, y);
  }
  ctx.shadowBlur = 0;
  y += Math.round(12 * s);

  // the span to the second date
  if (b && input.span !== null) {
    const lines = spanLines(a, b, edge);
    const last = input.span ?? lines[lines.length - 1].map(([n, u]) => `${n.toLocaleString("en-GB")} ${u}`).join(", ");
    const to = `to ${named(1) ? `${named(1)}, ` : ""}${WEEKDAYS[weekday(b)].slice(0, 3)} ${b.d} ${MONTHS[b.m - 1]} ${b.y}${edge === 1 ? ", end date in" : edge === -1 ? ", start date out" : ""}: `;
    y += Math.round(26 * s);
    ctx.font = `500 ${Math.round(17 * s)}px ${f.sans}`;
    ctx.fillStyle = INK3;
    const toW = ctx.measureText(to).width;
    ctx.fillText(clip(ctx, to, inner), x0, y);
    ctx.fillStyle = f.lime;
    ctx.font = `600 ${Math.round(17 * s)}px ${f.sans}`;
    if (toW < inner * 0.7) ctx.fillText(clip(ctx, last, inner - toW), x0 + toW, y);
    else {
      y += Math.round(24 * s);
      ctx.fillText(clip(ctx, last, inner), x0, y);
    }
  }

  // the sums
  const sums = dateSums(a);
  const root = reduce(sums[0].total);
  y += Math.round(30 * s);
  if (shape !== "story") {
    const stats: [number, string, boolean][] = [
      [sums[0].total, "full", false],
      [sums[1].total, "reduced", false],
      [sums[2].total, "digits", false],
      [root, "root", true],
    ];
    const cw = inner / stats.length;
    stats.forEach(([n, label, lit], i) => {
      const cx = x0 + i * cw;
      ctx.font = `500 ${Math.round(40 * s)}px ${f.mono}`;
      ctx.fillStyle = lit ? f.lime : INK1;
      if (lit) {
        ctx.shadowColor = "rgba(162, 255, 87, 0.75)";
        ctx.shadowBlur = 18;
      }
      ctx.fillText(String(n), cx, y + Math.round(36 * s));
      ctx.shadowBlur = 0;
      ctx.fillStyle = INK4;
      ctx.font = `600 ${Math.round(11 * s)}px ${f.mono}`;
      spaced(ctx, 2);
      ctx.fillText(label.toUpperCase(), cx, y + Math.round(56 * s));
      spaced(ctx, 0);
    });
    y += Math.round(56 * s);
  } else {
    const cols = 3;
    const cw = inner / cols;
    const rowH = Math.round(82 * s);
    sums.forEach((x, i) => {
      const cx = x0 + (i % cols) * cw;
      const cy = y + Math.floor(i / cols) * rowH;
      ctx.fillStyle = INK4;
      ctx.font = `600 ${Math.round(10.5 * s)}px ${f.mono}`;
      spaced(ctx, 1.8);
      ctx.fillText(x.label.toUpperCase(), cx, cy);
      spaced(ctx, 0);
      ctx.fillStyle = INK1;
      ctx.font = `500 ${Math.round(34 * s)}px ${f.mono}`;
      ctx.fillText(String(x.total), cx, cy + Math.round(38 * s));
      const tw = ctx.measureText(String(x.total)).width;
      ctx.fillStyle = f.lime;
      ctx.shadowColor = "rgba(162, 255, 87, 0.75)";
      ctx.shadowBlur = 14;
      ctx.font = `600 ${Math.round(17 * s)}px ${f.mono}`;
      ctx.fillText(String(x.reduced), cx + tw + 10 * s, cy + Math.round(38 * s));
      ctx.shadowBlur = 0;
      ctx.fillStyle = INK4;
      ctx.font = `400 ${Math.round(10 * s)}px ${f.mono}`;
      ctx.fillText(clip(ctx, x.terms, cw - 12 * s), cx, cy + Math.round(56 * s));
    });
    y += rowH * Math.ceil(sums.length / cols) - Math.round(14 * s);
  }

  // the foot: the page's address, and the universal numbers on the tall shapes
  const iso = toIso(a);
  ctx.fillStyle = f.lime;
  ctx.font = `500 ${Math.round(13 * s)}px ${f.mono}`;
  spaced(ctx, 1.5);
  ctx.fillText(`CYPHERS.NEWS/DATES/${iso}`, x0, bottom);
  if (shape !== "wide") {
    const u = universal(a);
    ctx.fillStyle = INK3;
    ctx.textAlign = "right";
    ctx.fillText(`UNIVERSAL ${u.year} · ${u.month} · ${u.day}`, x0 + inner, bottom);
    ctx.textAlign = "left";
  }
  spaced(ctx, 0);

  // the day's history, in the room left between the sums and the foot
  if (events.length) {
    const top = y + Math.round(30 * s);
    const room = bottom - Math.round(30 * s) - top;
    const px = Math.round(15 * s);
    const lh = Math.round(px * 1.38);
    const headH = Math.round(24 * s);
    const gap = Math.round(10 * s);
    const cap = shape === "story" ? 4 : 3;
    const linesFor = (n: number) => Math.min(cap, Math.floor((Math.floor((room - headH) / n) - gap) / lh));
    // as many of the day's moments as get two lines each; failing that, as many as get one
    let n = events.length;
    while (n > 1 && linesFor(n) < 2) n--;
    if (linesFor(n) < 2) n = events.length;
    while (n > 0 && linesFor(n) < 1) n--;
    const maxLines = n ? linesFor(n) : 0;
    if (maxLines > 0) {
      let ey = top;
      ctx.fillStyle = INK4;
      ctx.font = `600 ${Math.round(11 * s)}px ${f.mono}`;
      spaced(ctx, 2.5);
      ctx.fillText("ON THIS DAY", x0, ey);
      spaced(ctx, 0);
      ey += headH;
      const yearW = Math.round(62 * s);
      for (const e of events.slice(0, n)) {
        ctx.font = `500 ${px}px ${f.sans}`;
        const lines = wrap(ctx, e.text.replace(/\s*\((?:[^)]*\s)?pictured\)/gi, ""), inner - yearW, maxLines);
        ctx.fillStyle = f.lime;
        ctx.font = `600 ${px}px ${f.mono}`;
        ctx.fillText(e.year < 1 ? `${1 - e.year} BC` : String(e.year), x0, ey + px);
        ctx.fillStyle = INK2;
        ctx.font = `500 ${px}px ${f.sans}`;
        lines.forEach((l, i) => ctx.fillText(l, x0 + yearW, ey + px + i * lh));
        ey += lines.length * lh + gap;
      }
    }
  }
}

function draw(ctx: CanvasRenderingContext2D, W: number, H: number, input: CardInput, f: Faces, imgs: HTMLImageElement[], logo: HTMLImageElement | null) {
  const { pic, data, pad, s } = layout(input.shape, W, H);
  ctx.fillStyle = GROUND;
  ctx.fillRect(0, 0, W, H);
  if (imgs.length) photos(ctx, pic, imgs, f);
  else art(ctx, pic, input.a, f);
  credit(ctx, pic, imgs.length ? input.photos.slice(0, imgs.length) : [], f, s);
  dateSide(ctx, data, pad, s, input, f, logo);
  // the seam between the picture and the date
  ctx.strokeStyle = "rgba(162, 255, 87, 0.4)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (input.shape === "wide") {
    ctx.moveTo(data.x, 0);
    ctx.lineTo(data.x, H);
  } else {
    ctx.moveTo(0, data.y);
    ctx.lineTo(W, data.y);
  }
  ctx.stroke();
}

/** The card drawn onto the canvas, once the page's faces and the photos are in. A photo that will not come, or would lock the canvas, gives way to the art. */
export async function drawDateCard(canvas: HTMLCanvasElement, input: CardInput): Promise<Drawn> {
  const size = SHAPES.find((x) => x.key === input.shape) ?? SHAPES[0];
  await document.fonts.ready;
  const f = faces();
  await Promise.allSettled([document.fonts.load(`88px ${f.display}`), document.fonts.load(`600 16px ${f.sans}`), document.fonts.load(`500 40px ${f.mono}`)]);
  const [logo, ...loaded] = await Promise.all([loadImage("/cyphers-logo.png"), ...input.photos.slice(0, 3).map((p) => loadImage(p.src))]);
  const imgs = loaded.filter((x): x is HTMLImageElement => !!x);
  // all the photos asked for, or none: a collage short of a picture would credit the wrong ones
  const usable = imgs.length === loaded.length ? imgs : [];
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the card.");
  draw(ctx, size.w, size.h, input, f, usable, logo);
  if (usable.length) {
    try {
      ctx.getImageData(0, 0, 1, 1);
    } catch {
      draw(ctx, size.w, size.h, input, f, [], logo);
      return { photos: 0, fellBack: true };
    }
  }
  return { photos: usable.length, fellBack: input.photos.length > 0 && usable.length === 0 };
}

/** A file name for the card: cyphers-date-2026-12-14-wide.png (or .gif, .mp4). */
export function cardName(a: Ymd, shape: Shape, ext = "png"): string {
  return `cyphers-date-${toIso(a)}-${shape}.${ext}`;
}

/** How long the moving card runs: the GIF loops every 3 seconds; the video runs 6, opening on a fade in. */
export const GIF_SECONDS = 3;
export const VIDEO_SECONDS = 6;
const INTRO = 1;

/**
 * The card that moves, for the GIF and the video: the card as drawn, with
 * the site's rain of numbers falling over the picture side and a light
 * passing over the whole card once a loop. Every column falls a whole number
 * of times a loop, so the last frame runs into the first. `base` is the still
 * card, for the picture.
 */
export type DatePainter = {
  width: number;
  height: number;
  drawn: Drawn;
  base: HTMLCanvasElement;
  /** Paints the card at `t` seconds; `intro` fades it in from black first (the video). */
  paint: (ctx: CanvasRenderingContext2D, t: number, loop: number, intro?: boolean) => void;
  /** The card standing still: the picture, and the preview with reduced motion. */
  still: (ctx: CanvasRenderingContext2D) => void;
};

const GLYPHS = "0123456789ΣΔΘΛΞΠΦΨΩ";

export async function makeDatePainter(input: CardInput, scale = 1): Promise<DatePainter> {
  const base = document.createElement("canvas");
  const drawn = await drawDateCard(base, input);
  const W = base.width;
  const H = base.height;
  const width = Math.max(2, Math.round(W * scale));
  const height = Math.max(2, Math.round(H * scale));
  const { pic, s } = layout(input.shape, W, H);
  const f = faces();
  const cell = Math.round(26 * s);
  const rows = Math.ceil(pic.h / cell);
  const trail = 9;
  const rand = rng(input.a.y * 10000 + input.a.m * 100 + input.a.d);
  // about one column in three rains, each at one to three falls a loop
  const cols: { x: number; at: number; falls: number; seed: number }[] = [];
  for (let x = pic.x + cell * 0.5; x < pic.x + pic.w; x += cell) {
    if (rand() < 0.36) cols.push({ x, at: rand(), falls: 1 + Math.floor(rand() * 3), seed: Math.floor(rand() * 9973) });
  }
  const glyph = (seed: number, row: number) => GLYPHS[(seed * 31 + row * 17 + ((seed ^ row) % 7)) % GLYPHS.length];

  const rain = (ctx: CanvasRenderingContext2D, p: number, alpha: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(pic.x, pic.y, pic.w, pic.h);
    ctx.clip();
    ctx.font = `500 ${Math.round(cell * 0.78)}px ${f.mono}`;
    ctx.textAlign = "center";
    for (const c of cols) {
      const span = rows + trail;
      const head = Math.floor((((c.at + p * c.falls) % 1) * span)) - trail;
      for (let k = 0; k < trail; k++) {
        const row = head - k;
        if (row < 0 || row >= rows) continue;
        const lead = k === 0;
        const gy = pic.y + row * cell + cell * 0.8;
        // gone before the photo's credit at the foot of the picture
        const foot = Math.max(0, Math.min(1, (pic.y + pic.h - gy - cell * 2.6) / (pic.h * 0.12)));
        if (foot <= 0) continue;
        ctx.globalAlpha = alpha * foot * (lead ? 0.9 : 0.55 * (1 - k / trail));
        ctx.fillStyle = lead ? "#eaffd8" : f.lime;
        ctx.shadowColor = "rgba(162, 255, 87, 0.8)";
        ctx.shadowBlur = lead ? 10 * s : 0;
        ctx.fillText(glyph(c.seed, row), c.x, gy);
      }
    }
    ctx.restore();
  };

  // a light that crosses the card in the middle of each loop, off the card at both ends
  const sheen = (ctx: CanvasRenderingContext2D, p: number) => {
    const q = (p - 0.25) / 0.5;
    if (q <= 0 || q >= 1) return;
    const band = W * 0.28;
    const x = -band + q * (W + band * 2);
    const g = ctx.createLinearGradient(x - band, 0, x + band, H * 0.35);
    g.addColorStop(0, "rgba(162, 255, 87, 0)");
    g.addColorStop(0.45, "rgba(162, 255, 87, 0.07)");
    g.addColorStop(0.5, "rgba(240, 255, 230, 0.13)");
    g.addColorStop(0.55, "rgba(162, 255, 87, 0.07)");
    g.addColorStop(1, "rgba(162, 255, 87, 0)");
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  };

  const still = (ctx: CanvasRenderingContext2D) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(base, 0, 0, width, height);
  };

  const paint = (ctx: CanvasRenderingContext2D, t: number, loop: number, intro = false) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, width, height);
    ctx.scale(scale, scale);
    const fade = intro ? Math.min(1, t / INTRO) : 1;
    if (fade < 1) {
      // in from black, settling from a touch larger
      const e = 1 - Math.pow(1 - fade, 3);
      const z = 1.04 - 0.04 * e;
      ctx.globalAlpha = e;
      ctx.drawImage(base, (W - W * z) / 2, (H - H * z) / 2, W * z, H * z);
    } else ctx.drawImage(base, 0, 0);
    ctx.globalAlpha = 1;
    const p = (t % loop) / loop;
    rain(ctx, p, fade);
    sheen(ctx, p);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  return { width, height, drawn, base, paint, still };
}
