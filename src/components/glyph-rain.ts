import type { Hsl } from "@/lib/colour";
import type { RainState, RainStyle } from "./rain-store";

/**
 * The glyph rain behind every page, in the three Cyphers styles:
 *
 *   decode  multi-script rain in the calculator's alphabets, drawn over the
 *           page background, subtle enough to type over.
 *   matrix  the film: white-headed green columns on black, the whole field
 *           mirrored so the katakana never quite read as katakana.
 *   ccru    a dense neon grid of digits and hex on a green wash, with static.
 *
 * Trails are state, not residue: each column remembers the glyphs it dropped
 * and repaints them at a computed alpha, so nothing bakes into the canvas.
 * Reduced motion gets one still frame; a hidden tab stops the loop.
 */
type Drop = { row: number; speed: number; trail: number; glyphs: string[] };
export type Live = { rain: RainState; colour: Hsl };
type Running = Exclude<RainStyle, "off" | "snow" | "space">;

const MIN_ALPHA = 0.004; // about 1/255: where a glyph stops registering

const TUNING: Record<Running, { cellW: number; cellH: number; fade: number; speedMin: number; speedVar: number; frameMs: number; stagger: number }> = {
  decode: { cellW: 15, cellH: 17, fade: 0.12, speedMin: 0.45, speedVar: 0.45, frameMs: 33, stagger: 0.45 },
  matrix: { cellW: 14, cellH: 16, fade: 0.055, speedMin: 0.4, speedVar: 0.85, frameMs: 33, stagger: 0.45 },
  ccru: { cellW: 12, cellH: 14, fade: 0.16, speedMin: 0.7, speedVar: 0.85, frameMs: 28, stagger: 0.3 },
};

function range(a: number, b: number): string[] {
  const out: string[] = [];
  for (let c = a; c <= b; c++) out.push(String.fromCodePoint(c));
  return out;
}

function repeat<T>(arr: T[], n: number): T[] {
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(...arr);
  return out;
}

/**
 * Whether the font can draw a character. A missing glyph renders as a tofu
 * box exactly as wide as a real one, so the only reliable test is to draw it
 * and compare the pixels with a known-missing character.
 */
function glyphTester(font: string): (ch: string) => boolean {
  const cvs = document.createElement("canvas");
  cvs.width = 22;
  cvs.height = 22;
  const p = cvs.getContext("2d", { willReadFrequently: true });
  if (!p) return () => true;
  p.font = `16px ${font}`;
  p.textBaseline = "top";
  p.fillStyle = "#fff";
  const sig = (ch: string | null) => {
    p.clearRect(0, 0, 22, 22);
    if (ch !== null) p.fillText(ch, 2, 2);
    const d = p.getImageData(0, 0, 22, 22).data;
    let s = "";
    for (let i = 3; i < d.length; i += 4) s += d[i] > 40 ? "1" : "0";
    return s;
  };
  const blank = sig(null);
  const tofu = sig("￿");
  return (ch) => {
    const s = sig(ch);
    return s !== blank && s !== tofu;
  };
}

/** Scripts the calculator has cyphers for. Latin dominates; the rest accent. */
function decodeGlyphs(ok: (ch: string) => boolean): string[] {
  const sets: [string[], string, number][] = [
    [range(0x61, 0x7a), "a", 14],
    [range(0x41, 0x5a), "A", 7],
    [range(0x30, 0x39), "0", 6],
    [range(0x30a1, 0x30fa), "ア", 1],
    [range(0x05d0, 0x05ea), "א", 1],
    [range(0x391, 0x3a9), "Σ", 1],
    [range(0x3b1, 0x3c9), "λ", 1],
    [range(0x410, 0x44f), "Ж", 1],
  ];
  const out: string[] = [];
  for (const [chars, sample, weight] of sets) if (ok(sample)) out.push(...repeat(chars, weight));
  return out.length ? out : [...range(0x30, 0x39), ...range(0x61, 0x7a)];
}

/** The title sequence: half-width katakana, digits, a few latin capitals and symbols. */
function filmGlyphs(ok: (ch: string) => boolean): string[] {
  const kata = ok("ｶ") ? range(0xff66, 0xff9d) : range(0x30a1, 0x30f6);
  return [...kata, ...range(0x30, 0x39), ..."ZTHEKMNPRSUVWXY:=*+-<>|_"];
}

/** Decimal first, cut with hex and block glyphs for a harder machine look. */
function ccruGlyphs(): string[] {
  return [
    ...repeat([..."0123456789"], 8),
    ...repeat([..."ABCDEF"], 2),
    ...repeat([..."▓▒░│┃╱╲╳"], 2),
    ..."⌁⌇⧉◤◥◣◢",
    ..."アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン",
  ];
}

export function runGlyphRain(canvas: HTMLCanvasElement, style: Running, density: number, live: () => Live, embedded = false): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => undefined;
  const font = getComputedStyle(embedded ? canvas : document.documentElement).getPropertyValue("--font-roboto-mono").trim() || "ui-monospace, monospace";
  const t = TUNING[style];
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ok = glyphTester(font);
  const glyphs = style === "decode" ? decodeGlyphs(ok) : style === "matrix" ? filmGlyphs(ok) : ccruGlyphs();
  const pick = () => glyphs[Math.floor(Math.random() * glyphs.length)];

  let w = 0;
  let h = 0;
  let dpr = 1;
  let cellW = t.cellW;
  let cols = 0;
  let drops: Drop[] = [];
  let frame = 0;
  let last = 0;

  const baseSpeed = () => t.speedMin + Math.random() * t.speedVar;
  // rows behind the head a glyph takes to dim below MIN_ALPHA, capped so a slow drop cannot drag a long tail
  const trailOf = (speed: number) => Math.max(4, Math.min(42, Math.round((Math.log(MIN_ALPHA) / Math.log(1 - t.fade)) * speed)));
  const wash = (alpha: number) => `hsla(${live().colour.h}, 55%, 7%, ${alpha})`;
  const recycle = (d: Drop, maxRow: number, gap: number) => {
    d.row = -Math.random() * maxRow * gap;
    d.speed = baseSpeed();
    d.trail = trailOf(d.speed);
    d.glyphs = [];
  };
  const advance = (d: Drop): [number, number] => {
    const prev = Math.floor(d.row);
    d.row += d.speed * live().rain.speed;
    return [prev, Math.floor(d.row)];
  };

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1,1.5);
    w = embedded ? canvas.clientWidth : window.innerWidth;
    h = embedded ? canvas.clientHeight : window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // density squeezes or widens the grid: more, narrower columns reads as heavier rain
    cellW = Math.max(6, Math.round(t.cellW / density));
    cols = Math.floor(w / cellW) + 1;
    const maxRow = h / t.cellH;
    const stagger = t.stagger / density;
    drops = Array.from({ length: cols }, () => {
      const sp = baseSpeed();
      // The small desktop preview opens mid-fall, including its reduced-motion still.
      if (embedded) {
        const row = Math.random() * (maxRow + 8);
        const trail = trailOf(sp);
        return { row, speed: sp, trail, glyphs: Array.from({ length: trail }, pick) };
      }
      return { row: -Math.random() * maxRow * stagger, speed: sp, trail: trailOf(sp), glyphs: [] };
    });
    if (style === "ccru") {
      ctx.fillStyle = wash(1);
      ctx.fillRect(0, 0, w, h);
    } else if (style === "matrix") {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }
  };

  const drawDecode = () => {
    const c = live().colour;
    const mul = live().rain.speed;
    const maxRow = h / t.cellH;
    const decay = 1 - t.fade;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    ctx.shadowBlur = 0;
    const trail = `hsl(${c.h}, ${c.s}%, ${c.l * 0.8}%)`;
    const head = `hsl(${c.h}, ${Math.min(c.s + 8, 100)}%, ${Math.min(c.l * 1.75, 52)}%)`;
    ctx.font = `500 15px ${font}`;
    ctx.textBaseline = "top";
    drops.forEach((d, i) => {
      const [prev, next] = advance(d);
      // a glyph is chosen once, when the head enters a cell, and kept: the trail fades, it does not shimmer
      for (let s = prev; s < next; s++) {
        d.glyphs.unshift(pick());
        if (d.glyphs.length > d.trail) d.glyphs.pop();
      }
      const x = i * cellW;
      const eff = d.speed * mul;
      for (let k = 0; k < d.glyphs.length; k++) {
        const row = next - k;
        if (row < 0) break;
        if (row > maxRow) continue;
        const a = Math.pow(decay, k / eff);
        if (a < MIN_ALPHA) break;
        ctx.globalAlpha = a;
        ctx.fillStyle = k === 0 ? head : trail;
        ctx.fillText(d.glyphs[k], x, row * t.cellH);
      }
      ctx.globalAlpha = 1;
      if (next - d.trail > maxRow) recycle(d, maxRow, 1.05);
    });
  };

  const drawMatrix = () => {
    const { rain: r, colour: cc } = live();
    const maxRow = h / t.cellH;
    const decay = 1 - t.fade;
    // the film's green unless a colour was picked or the rain follows the cypher
    const c = r.picked || r.follow ? { h: cc.h, s: Math.max(cc.s, 55), l: 50 } : { h: 135, s: 100, l: 50 };
    ctx.setTransform(-dpr, 0, 0, dpr, w * dpr, 0); // mirrored in one go
    ctx.globalCompositeOperation = "source-over";
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    const body = `hsl(${c.h}, ${c.s}%, ${c.l}%)`;
    const head = `hsl(${c.h}, 68%, 88%)`;
    const glow = `hsl(${c.h}, ${c.s}%, ${Math.min(c.l + 12, 62)}%)`;
    ctx.font = `500 15px ${font}`;
    ctx.textBaseline = "top";
    ctx.fillStyle = body;
    const heads: { g: string; x: number; y: number }[] = [];
    drops.forEach((d, i) => {
      const [prev, next] = advance(d);
      for (let s = prev; s < next; s++) {
        d.glyphs.unshift(pick());
        if (d.glyphs.length > d.trail) d.glyphs.pop();
      }
      // one glyph somewhere down the column swaps most frames: the shimmer
      if (d.glyphs.length > 2 && Math.random() < 0.5) d.glyphs[1 + Math.floor(Math.random() * (d.glyphs.length - 1))] = pick();
      const x = i * cellW;
      const eff = d.speed * r.speed;
      for (let k = 0; k < d.glyphs.length; k++) {
        const row = next - k;
        if (row < 0) break;
        if (row > maxRow) continue;
        const a = Math.pow(decay, k / eff);
        if (a < MIN_ALPHA) break;
        if (k === 0) {
          heads.push({ g: d.glyphs[0], x, y: row * t.cellH });
          continue;
        }
        ctx.globalAlpha = a;
        ctx.fillText(d.glyphs[k], x, row * t.cellH);
      }
      if (next - d.trail > maxRow) recycle(d, maxRow, 1.05);
    });
    // the white leads, last and lit
    ctx.globalAlpha = 1;
    ctx.fillStyle = head;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 8;
    for (const n of heads) ctx.fillText(n.g, n.x, n.y);
    ctx.shadowBlur = 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const drawCcru = () => {
    const H = live().colour.h;
    const maxRow = h / t.cellH;
    ctx.globalCompositeOperation = "source-over";
    ctx.shadowBlur = 0;
    ctx.fillStyle = wash(t.fade);
    ctx.fillRect(0, 0, w, h);
    const trail = `hsl(${H}, 90%, 34%)`;
    const head = `hsl(${H + 12}, 100%, 72%)`;
    const spark = `hsla(${H + 20}, 100%, 78%, 0.55)`;
    ctx.font = `600 12px ${font}`;
    ctx.textBaseline = "top";
    drops.forEach((d, i) => {
      const [prev, next] = advance(d);
      if (next === prev || next < 0) return;
      const x = i * cellW;
      if (prev >= 0) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = trail;
        ctx.fillText(pick(), x, prev * t.cellH);
      }
      ctx.shadowColor = `hsla(${H}, 100%, 55%, 0.9)`;
      ctx.shadowBlur = 8;
      ctx.fillStyle = head;
      ctx.fillText(pick(), x, next * t.cellH);
      ctx.shadowBlur = 0;
      if (next > maxRow) {
        d.row = -Math.random() * maxRow * 0.3;
        d.speed = baseSpeed();
      }
    });
    // static: scattered glyphs that flare and decay with the wash
    const n = Math.max(12, Math.floor(cols * 0.5));
    ctx.shadowColor = `hsla(${H}, 100%, 60%, 0.8)`;
    ctx.shadowBlur = 6;
    ctx.fillStyle = spark;
    for (let s = 0; s < n; s++) ctx.fillText(pick(), Math.floor(Math.random() * cols) * cellW, Math.floor(Math.random() * maxRow) * t.cellH);
    ctx.shadowBlur = 0;
  };

  const draw = style === "decode" ? drawDecode : style === "matrix" ? drawMatrix : drawCcru;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    if (now - last < t.frameMs) return;
    last = now;
    draw();
  };
  const start = () => {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    if (still) {
      for (let k = 0; k < (embedded ? 1 : 90); k++) draw();
      return;
    }
    frame = requestAnimationFrame(loop);
  };
  const onVisibility = () => (document.hidden ? cancelAnimationFrame(frame) : start());
  const onResize = () => {
    resize();
    if (still) start();
  };

  resize();
  start();
  const observer = embedded ? new ResizeObserver(() => {
    if (canvas.clientWidth !== w || canvas.clientHeight !== h) onResize();
  }) : null;
  if (observer) observer.observe(canvas);
  else window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    cancelAnimationFrame(frame);
    observer?.disconnect();
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
