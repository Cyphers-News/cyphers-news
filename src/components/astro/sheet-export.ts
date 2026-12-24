import { ELEMENTS, MODALITIES, SIGNS, degreeInSign, signOf, type Aspect, type Chart, type Zodiac } from "@/lib/astro/chart";
import { BODY_GLYPH, BODY_LABEL } from "@/lib/astro/ephemeris";
import { ORD, readChart, readTransits } from "@/lib/astro/bestie";
import { findPatterns } from "@/lib/astro/patterns";
import { placementRows } from "./ChartTables";
import { GROUND, INK, INK3, LIME, SYM, loadImage, pageFonts } from "./chart-export";

/*
 * The chart and the reading as pictures to keep, in place of printing them. Each is one tall page in
 * the site's own look: dark ground, the name in the display face, cards and
 * tables in soft outlines, laid out here on a canvas, so it looks the same
 * in every browser. Like the wheel's picture, no birth date, time or place
 * goes on it. The reading also comes as plain text, to paste anywhere.
 */

const W = 1200;
const PAD = 64;
const INNER = W - PAD * 2;
const GAP = 18;
const INK2 = "#c9d3cc";
const LINE = "rgba(255,255,255,0.12)";
const SOFT = "#7cc4ff";
const HARD = "#ff7a8a";
const NOTE = "Astrology is a tradition of interpretation, not a science. Read it like a friend’s take.";
const GLYPH: Record<string, string> = Object.fromEntries(SIGNS.map((s) => [s.name, s.glyph]));

export type Card = { title: string; meta?: string; lines: string[]; tip?: string };
type Cell = string | { text: string; colour: string };
export type Block =
  | { kind: "lead"; text: string }
  | { kind: "heading"; text: string; count?: number }
  | { kind: "text"; text: string }
  | { kind: "cards"; cols: 1 | 2 | 3; cards: Card[] }
  | { kind: "picture"; svg: string; size: number }
  | { kind: "table"; head: string[]; widths: number[]; right?: number[]; rows: Cell[][]; split?: boolean };
export type Page = { kicker: string; title: string; line: string; blocks: Block[] };

type Fonts = { display: string; sans: string; mono: string };

/** Lays a page out on `ctx`, top to bottom, and returns how tall it came out; with `dry` it only measures. */
function lay(ctx: CanvasRenderingContext2D, page: Page, f: Fonts, pics: Map<string, HTMLImageElement>, dryRun: boolean): number {
  let dry = dryRun;
  /** Runs a layout step without painting: a card's height, before it is drawn as tall as its row. */
  const measure = (fn: () => number) => {
    const was = dry;
    dry = true;
    try {
      return fn();
    } finally {
      dry = was;
    }
  };
  const sans = `${f.sans}, ${SYM}`;
  const mono = `${f.mono}, ${SYM}`;
  let y = PAD;

  const font = (size: number, family: string, weight = "") => {
    ctx.font = `${weight} ${size}px ${family}`.trim();
  };
  const wrap = (text: string, max: number) => {
    const out: string[] = [];
    for (const para of text.split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(next).width > max) {
          out.push(line);
          line = word;
        } else line = next;
      }
      out.push(line);
    }
    return out;
  };
  /** Wrapped text from (x, top); returns its height. */
  const text = (s: string, x: number, top: number, max: number, size: number, family: string, colour: string, weight = "", lh = 1.45) => {
    font(size, family, weight);
    const lines = wrap(s, max);
    if (!dry) {
      ctx.fillStyle = colour;
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      lines.forEach((l, i) => ctx.fillText(l, x, top + size + i * size * lh));
    }
    return Math.round(size + (lines.length - 1) * size * lh + size * 0.3);
  };
  const round = (x: number, top: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, top, w, h, r);
  };

  // the head: what it is, whose, and which zodiac
  y += text(page.kicker.toUpperCase(), PAD, y, INNER, 20, mono, LIME, "500");
  y += 10;
  if (!dry) {
    ctx.shadowColor = "rgba(162,255,87,0.35)";
    ctx.shadowBlur = 24;
  }
  y += text(page.title.toUpperCase(), PAD, y, INNER, 92, f.display, INK, "", 1);
  if (!dry) ctx.shadowBlur = 0;
  y += 6;
  if (page.line) y += text(page.line, PAD, y, INNER, 24, sans, INK3, "500");
  y += 22;
  if (!dry) {
    ctx.fillStyle = LINE;
    ctx.fillRect(PAD, y, INNER, 2);
  }
  y += 34;

  const card = (c: Card, x: number, top: number, w: number) => {
    const p = 24;
    let h = p;
    if (c.meta) h += text(c.meta.toUpperCase(), x + p, top + h, w - p * 2, 16, mono, LIME, "500") + 6;
    h += text(c.title, x + p, top + h, w - p * 2, 27, sans, INK, "600", 1.25) + 8;
    for (const l of c.lines) h += text(l, x + p, top + h, w - p * 2, 21, sans, INK2, "500") + 6;
    if (c.tip) h += text(`→ ${c.tip}`, x + p, top + h + 2, w - p * 2, 20, sans, LIME, "500") + 6;
    return h + p - 6;
  };

  for (const b of page.blocks) {
    if (b.kind === "lead") {
      y += text(b.text, PAD, y, INNER, 30, sans, INK, "500", 1.4) + 28;
    } else if (b.kind === "heading") {
      y += 14;
      y += text(b.text.toUpperCase() + (b.count !== undefined ? `  ${b.count}` : ""), PAD, y, INNER, 44, f.display, INK, "", 1) + 18;
    } else if (b.kind === "text") {
      y += text(b.text, PAD, y, INNER, 22, sans, INK2, "500") + 24;
    } else if (b.kind === "picture") {
      const img = pics.get(b.svg);
      if (!dry && img) {
        const glow = ctx.createRadialGradient(W / 2, y + b.size / 2, 0, W / 2, y + b.size / 2, b.size * 0.62);
        glow.addColorStop(0, "rgba(162,255,87,0.12)");
        glow.addColorStop(1, "rgba(162,255,87,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, y - 40, W, b.size + 80);
        ctx.drawImage(img, (W - b.size) / 2, y, b.size, b.size);
      }
      y += b.size + 30;
    } else if (b.kind === "cards") {
      const cw = (INNER - GAP * (b.cols - 1)) / b.cols;
      for (let i = 0; i < b.cards.length; i += b.cols) {
        const row = b.cards.slice(i, i + b.cols);
        // measure the row, then draw each card as tall as the tallest
        const rh = Math.max(...row.map((c) => measure(() => card(c, 0, 0, cw))));
        if (!dry) {
          row.forEach((c, j) => {
            const x = PAD + j * (cw + GAP);
            round(x, y, cw, rh, 18);
            ctx.fillStyle = "rgba(255,255,255,0.035)";
            ctx.fill();
            ctx.strokeStyle = "rgba(255,255,255,0.1)";
            ctx.lineWidth = 1.5;
            ctx.stroke();
            card(c, x, y, cw);
          });
        }
        y += rh + GAP;
      }
      y += 16;
    } else if (b.kind === "table") {
      const parts = b.split && b.rows.length > 12 ? [b.rows.slice(0, Math.ceil(b.rows.length / 2)), b.rows.slice(Math.ceil(b.rows.length / 2))] : [b.rows];
      const tw = (INNER - GAP * 2 * (parts.length - 1)) / parts.length;
      const rowH = 44;
      let tallest = 0;
      parts.forEach((rows, k) => {
        const x0 = PAD + k * (tw + GAP * 2);
        const total = b.widths.reduce((a, n) => a + n, 0);
        const xs: number[] = [];
        let acc = x0;
        for (const w of b.widths) {
          xs.push(acc);
          acc += (w / total) * tw;
        }
        const cellW = (i: number) => (b.widths[i] / total) * tw - 10;
        let ty = y;
        // the head row
        if (!dry) {
          font(15, mono, "500");
          ctx.fillStyle = INK3;
          b.head.forEach((h, i) => {
            const right = b.right?.includes(i);
            ctx.textAlign = right ? "right" : "left";
            ctx.fillText(h.toUpperCase(), right ? xs[i] + cellW(i) : xs[i], ty + 22);
          });
          ctx.fillStyle = LINE;
          ctx.fillRect(x0, ty + 34, tw, 1.5);
        }
        ty += 40;
        rows.forEach((r, n) => {
          if (!dry) {
            if (n % 2 === 0) {
              ctx.fillStyle = "rgba(255,255,255,0.025)";
              ctx.fillRect(x0, ty, tw, rowH);
            }
            r.forEach((cell, i) => {
              const s = typeof cell === "string" ? cell : cell.text;
              const right = b.right?.includes(i);
              font(21, i === b.head.length - 1 || right ? mono : sans, "500");
              ctx.fillStyle = typeof cell === "string" ? (i === 0 ? INK : INK2) : cell.colour;
              ctx.textAlign = right ? "right" : "left";
              let shown = s;
              while (shown.length > 1 && ctx.measureText(shown).width > cellW(i)) shown = shown.slice(0, -2) + "…";
              ctx.fillText(shown, right ? xs[i] + cellW(i) : xs[i], ty + 29);
            });
          }
          ty += rowH;
        });
        tallest = Math.max(tallest, ty - y);
      });
      if (!dry) ctx.textAlign = "left";
      y += tallest + 34;
    }
  }

  // the foot: where it came from, and what astrology is
  if (!dry) {
    ctx.fillStyle = LINE;
    ctx.fillRect(PAD, y, INNER, 2);
  }
  y += 26;
  if (!dry) {
    font(22, mono, "500");
    ctx.fillStyle = LIME;
    ctx.textAlign = "left";
    ctx.fillText("◆ cyphers.news", PAD, y + 22);
  }
  y += 40;
  y += text(NOTE, PAD, y, INNER, 18, sans, INK3, "500");
  return y + PAD;
}

/** The page as a PNG: measured once, then painted on a canvas exactly as tall. */
export async function pagePng(page: Page): Promise<Blob> {
  const f = pageFonts();
  await document.fonts.ready;
  await Promise.all([document.fonts.load(`92px ${f.display}`), document.fonts.load(`600 27px ${f.sans}`), document.fonts.load(`500 21px ${f.sans}`), document.fonts.load(`500 20px ${f.mono}`)]).catch(() => undefined);

  const pics = new Map<string, HTMLImageElement>();
  for (const b of page.blocks) {
    if (b.kind !== "picture") continue;
    const url = URL.createObjectURL(new Blob([b.svg], { type: "image/svg+xml" }));
    try {
      pics.set(b.svg, await loadImage(url));
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) throw new Error("This browser can't draw the picture.");
  const H = Math.ceil(lay(probe, page, f, pics, true));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw the picture.");
  ctx.fillStyle = GROUND;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.2, 0, 0, W * 0.2, 0, W);
  glow.addColorStop(0, "rgba(162,255,87,0.10)");
  glow.addColorStop(1, "rgba(162,255,87,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, Math.min(H, W));
  lay(ctx, page, f, pics, false);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The picture could not be made.");
  return blob;
}

/** The page as plain text, the same words in the same order, for pasting. */
export function pageText(page: Page): string {
  const out: string[] = [page.kicker.toUpperCase(), page.title, page.line, ""];
  for (const b of page.blocks) {
    if (b.kind === "lead" || b.kind === "text") out.push(b.text, "");
    else if (b.kind === "heading") out.push(`== ${b.text}${b.count !== undefined ? ` (${b.count})` : ""} ==`, "");
    else if (b.kind === "cards")
      for (const c of b.cards) {
        out.push(`${c.title}${c.meta ? ` (${c.meta})` : ""}`, ...c.lines);
        if (c.tip) out.push(`→ ${c.tip}`);
        out.push("");
      }
    else if (b.kind === "table") {
      for (const r of b.rows) out.push(r.map((c) => (typeof c === "string" ? c : c.text)).join("  "));
      out.push("");
    }
  }
  out.push("cyphers.news", NOTE, "");
  return out.join("\n");
}

// ------------------------------------------------------------ the two pages

/** Sun, Ascendant, Moon (the Vedic chart leads with the Lagna), each with its sign and degree. */
function bigThree(chart: Chart, zodiac: Zodiac): Card[] {
  const sun = chart.points.find((x) => x.body === "sun")!;
  const moon = chart.points.find((x) => x.body === "moon")!;
  const items: Card[] = [
    { meta: "Sun", title: `${GLYPH[sun.sign.name]} ${sun.sign.name} ${degreeInSign(sun.longitude)}`, lines: [] },
    chart.moonRange && Math.floor(chart.moonRange[0] / 30) !== Math.floor(chart.moonRange[1] / 30)
      ? { meta: "Moon", title: `${signOf(chart.moonRange[0]).name} or ${signOf(chart.moonRange[1]).name}`, lines: [] }
      : { meta: "Moon", title: `${GLYPH[moon.sign.name]} ${moon.sign.name} ${degreeInSign(moon.longitude)}`, lines: [] },
  ];
  if (chart.ascendant !== null) {
    const s = signOf(chart.ascendant).name;
    const asc = { meta: zodiac === "sidereal" ? "Lagna" : "Ascendant", title: `${GLYPH[s]} ${s} ${degreeInSign(chart.ascendant)}`, lines: [] };
    if (zodiac === "sidereal") items.unshift(asc);
    else items.splice(1, 0, asc);
  }
  return items;
}

const aspectRows = (list: Aspect[], between: boolean): Cell[][] =>
  list.map((a) => [
    { text: `${BODY_GLYPH[a.a]} ${a.type.glyph} ${BODY_GLYPH[a.b]}`, colour: a.type.tone === "soft" ? SOFT : a.type.tone === "hard" ? HARD : INK },
    `${between ? "Today’s " : ""}${BODY_LABEL[a.a]} ${a.type.name.toLowerCase()} ${between ? "your " : ""}${BODY_LABEL[a.b]}`,
    `${a.orb.toFixed(1)}°`,
  ]);

/**
 * The chart: the drawing as on screen, the big three, the balance, any big
 * patterns, every placement and every aspect.
 */
export function chartPage(o: { head: Omit<Page, "blocks">; svg: string; chart: Chart; alt: Chart | null; between: Aspect[] | null; zodiac: Zodiac; legend: string }): Page {
  const { chart, alt } = o;
  const transits = !!o.between;
  const aspects = o.between ?? chart.aspects;
  const patterns = transits ? [] : findPatterns(chart).slice(0, 6);
  const blocks: Block[] = [{ kind: "picture", svg: o.svg, size: 940 }];
  if (o.legend) blocks.push({ kind: "text", text: o.legend });
  blocks.push({ kind: "cards", cols: 3, cards: bigThree(chart, o.zodiac) });
  blocks.push({ kind: "heading", text: "Balance" }, { kind: "text", text: `${ELEMENTS.map((e) => `${e} ${chart.elements[e]}`).join(" · ")}.   ${MODALITIES.map((m) => `${m} ${chart.modalities[m]}`).join(" · ")}.` });
  if (patterns.length) blocks.push({ kind: "heading", text: "Big patterns" }, { kind: "cards", cols: 2, cards: patterns.map((x) => ({ title: `${x.name}${x.sign ? ` · ${x.sign}` : ""}`, meta: x.nick, lines: [x.says] })) });
  blocks.push({ kind: "heading", text: "Placements" });
  blocks.push({
    kind: "table",
    head: alt ? ["", "Point", "Tropical", "Sidereal", "House"] : ["", "Point", "Sign", "Degree", "House"],
    widths: alt ? [1, 3, 3.2, 3.2, 1.3] : [1, 3.6, 3.6, 2, 1.3],
    right: [4],
    rows: placementRows(chart, alt).map((r) => [
      r.glyph,
      `${r.name}${r.retro ? "  R" : ""}`,
      r.alt ? `${GLYPH[r.sign]} ${r.sign} ${r.deg}` : `${GLYPH[r.sign]} ${r.sign}`,
      r.alt ? `${GLYPH[r.alt.sign]} ${r.alt.sign} ${r.alt.deg}` : r.deg,
      r.house ? String(r.house) : "–",
    ]),
  });
  blocks.push({ kind: "heading", text: transits ? "Transit aspects" : "Aspects", count: aspects.length });
  if (aspects.length) blocks.push({ kind: "table", head: ["", transits ? "Today’s sky to your chart" : "Planets", "Orb"], widths: [2, 6, 1.4], right: [2], rows: aspectRows(aspects, transits), split: true });
  else blocks.push({ kind: "text", text: transits ? "Nothing within orb on this date." : "No aspects within orb." });
  return { ...o.head, blocks };
}

/** The reading: the whole-chart reading (or, for transits, the sky's), every card laid out flat. */
export function readingPage(o: { head: Omit<Page, "blocks">; chart: Chart; zodiac: Zodiac; name: string; hits: Aspect[] | null }): Page {
  if (o.hits) {
    const r = readTransits(o.hits);
    const blocks: Block[] = [{ kind: "lead", text: r.tea }];
    if (r.lines.length)
      blocks.push(
        { kind: "heading", text: "What the sky is doing" },
        { kind: "cards", cols: 2, cards: r.lines.map((l) => ({ title: `${BODY_LABEL[l.aspect.a]} ${l.aspect.type.name.toLowerCase()} your ${BODY_LABEL[l.aspect.b]}`, meta: `${l.aspect.orb.toFixed(1)}° · lasts ${l.lasts}`, lines: [l.line], tip: l.tip })) },
      );
    return { ...o.head, blocks };
  }
  const r = readChart(o.chart, o.zodiac, o.name);
  const patterns = findPatterns(o.chart).slice(0, 6);
  const blocks: Block[] = [{ kind: "lead", text: r.tea }, { kind: "heading", text: "The big three" }, { kind: "cards", cols: 3, cards: r.big.map((b) => ({ meta: b.label, title: b.sign, lines: [b.line] })) }];
  if (patterns.length) blocks.push({ kind: "heading", text: "Big patterns" }, { kind: "cards", cols: 2, cards: patterns.map((x) => ({ title: `${x.name}${x.sign ? ` · ${x.sign}` : ""}`, meta: x.nick, lines: [x.says] })) });
  blocks.push(
    { kind: "heading", text: "Your planets" },
    {
      kind: "cards",
      cols: 2,
      cards: r.planets.map((x) => ({
        title: `${BODY_GLYPH[x.body]} ${BODY_LABEL[x.body]} in ${x.sign}`,
        meta: [x.house ? `${ORD[x.house - 1]} house` : null, x.retrograde && x.body !== "node" ? "retrograde" : null].filter(Boolean).join(" · ") || undefined,
        lines: [x.line, x.house_line].filter((l): l is string => !!l),
        tip: x.tip ?? undefined,
      })),
    },
  );
  if (r.houses.length)
    blocks.push(
      { kind: "heading", text: "Your houses" },
      { kind: "cards", cols: 2, cards: r.houses.map((h) => ({ title: `${ORD[h.n - 1]} house · ${GLYPH[h.sign]} ${h.sign}`, meta: h.planets.length ? h.planets.map((b) => BODY_LABEL[b]).join(", ") : undefined, lines: [h.line], tip: h.planets.length ? h.tip : undefined })) },
    );
  if (r.pairs.length)
    blocks.push(
      { kind: "heading", text: "Your tightest pairings" },
      { kind: "cards", cols: 2, cards: r.pairs.map((x) => ({ title: `${BODY_LABEL[x.aspect.a]} ${x.aspect.type.name.toLowerCase()} ${BODY_LABEL[x.aspect.b]}`, meta: `${x.aspect.orb.toFixed(1)}° from exact`, lines: [x.line] })) },
    );
  return { ...o.head, blocks };
}
