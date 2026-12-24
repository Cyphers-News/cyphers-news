import type { ReactElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { fileSlug } from "@/lib/export/files";

/*
 * The chart drawing as a file to keep: the SVG itself (the wheel and the
 * Vedic squares are already vector drawings, so this is cheap) or a PNG
 * painted from it on a canvas, with the name and the zodiac underneath.
 * Everything is made in the browser; nothing is uploaded. The drawing is
 * rendered afresh at rest (nothing pointed at, nothing mid-animation)
 * rather than copied from the screen, where a pinned planet dims the rest.
 */

export const SYM = `"Apple Symbols", "Segoe UI Symbol", "Noto Sans Symbols 2", "Noto Sans Symbols", sans-serif`;
/** Outside the browser page there are no web fonts: a mono stack that every system has something of, and the symbol fonts for the glyphs. */
const FILE_MONO = `"Roboto Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace, ${SYM}`;
const FILE_DISPLAY = `"Bebas Neue", Impact, "Arial Narrow", sans-serif`;
export const GROUND = "#030504";
export const LIME = "#a2ff57";
export const INK = "#f6ffee";
export const INK3 = "#8a978f";

/**
 * Draws `figure` off the page and returns it as a standalone SVG file's text:
 * a dark ground behind it (the AC and MC labels sit outside the disc and are
 * near-white), sized `px` square, with the site's classes, handlers and
 * animation delays taken out, since a file has no stylesheet to give them
 * meaning.
 */
export function figureSvg(figure: ReactElement, title: string, px = 1200): string {
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    flushSync(() => root.render(figure));
    const drawn = host.querySelector("svg");
    if (!drawn) throw new Error("The chart could not be drawn.");
    const svg = drawn.cloneNode(true) as SVGSVGElement;
    svg.removeAttribute("class");
    svg.removeAttribute("style");
    svg.setAttribute("width", String(px));
    svg.setAttribute("height", String(px));
    svg.setAttribute("font-family", FILE_MONO);
    for (const el of Array.from(svg.querySelectorAll("*"))) {
      // the one display-face label (the South Indian square's RĀŚI) keeps its face
      if (el.getAttribute("class")?.includes("font-display")) el.setAttribute("font-family", FILE_DISPLAY);
      for (const a of ["class", "style", "tabindex", "role", "data-hot", "aria-label"]) el.removeAttribute(a);
    }
    const ns = "http://www.w3.org/2000/svg";
    const name = document.createElementNS(ns, "title");
    name.textContent = title;
    const ground = document.createElementNS(ns, "rect");
    const [, , w, h] = (svg.getAttribute("viewBox") ?? "0 0 600 600").split(/\s+/);
    ground.setAttribute("width", w);
    ground.setAttribute("height", h);
    ground.setAttribute("fill", GROUND);
    // the title first, then the ground under everything that is drawn (after the defs, which draw nothing)
    const defs = svg.querySelector(":scope > defs");
    svg.insertBefore(name, svg.firstChild);
    svg.insertBefore(ground, defs ? defs.nextSibling : name.nextSibling);
    return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(svg)}\n`;
  } finally {
    root.unmount();
  }
}

/** The site's fonts, as next/font named them on the page, for the words painted under the PNG. */
export function pageFonts() {
  const css = getComputedStyle(document.querySelector(".site") ?? document.body);
  const pick = (v: string, fallback: string) => css.getPropertyValue(v).trim() || fallback;
  return { display: `${pick("--font-bebas", "Impact")}, Impact, sans-serif`, sans: `${pick("--font-montserrat", "Arial")}, Arial, sans-serif`, mono: `${pick("--font-roboto-mono", "Menlo")}, Menlo, monospace` };
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The drawing could not be turned into a picture."));
    img.src = url;
  });
}

/** One line, shrunk until it fits `max` pixels. */
function fitText(ctx: CanvasRenderingContext2D, text: string, size: number, family: string, max: number, weight = "") {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`.trim();
  while (s > 14 && ctx.measureText(text).width > max) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`.trim();
  }
}

/**
 * The chart as a PNG: the drawing on the site's dark ground with a soft lime
 * light behind it, the name in the display face underneath and a short line
 * saying which zodiac it is. No birth date, time or place goes on it, so it
 * can be posted without giving those away.
 */
export async function figurePng(svgText: string, caption: { title: string; line: string }): Promise<Blob> {
  const W = 1400;
  const H = 1580;
  const PAD = 70;
  const fig = W - PAD * 2 + 20;
  const f = pageFonts();
  await document.fonts.ready;
  await Promise.all([document.fonts.load(`80px ${f.display}`), document.fonts.load(`500 28px ${f.sans}`), document.fonts.load(`500 26px ${f.mono}`)]).catch(() => undefined);

  const url = URL.createObjectURL(new Blob([svgText], { type: "image/svg+xml" }));
  try {
    const img = await loadImage(url);
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser can't draw the picture.");

    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, PAD + fig / 2, 0, W / 2, PAD + fig / 2, fig * 0.62);
    glow.addColorStop(0, "rgba(162,255,87,0.12)");
    glow.addColorStop(1, "rgba(162,255,87,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, (W - fig) / 2, PAD - 20, fig, fig);

    const base = PAD + fig + 10;
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PAD, base);
    ctx.lineTo(W - PAD, base);
    ctx.stroke();

    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.shadowColor = "rgba(162,255,87,0.35)";
    ctx.shadowBlur = 24;
    fitText(ctx, caption.title.toUpperCase(), 84, f.display, W - PAD * 2 - 300);
    ctx.fillText(caption.title.toUpperCase(), PAD, base + 96);
    ctx.shadowBlur = 0;
    ctx.fillStyle = INK3;
    fitText(ctx, caption.line, 28, f.sans, W - PAD * 2 - 300, "500");
    ctx.fillText(caption.line, PAD, base + 142);

    ctx.textAlign = "right";
    ctx.fillStyle = LIME;
    ctx.font = `500 26px ${f.mono}`;
    ctx.fillText("cyphers.news", W - PAD, base + 142);
    ctx.font = `30px ${f.sans}, ${SYM}`;
    ctx.fillText("◆", W - PAD, base + 92);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The picture could not be made.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The file name: cyphers-chart-ann-tropical.png */
export function chartFileName(words: string[], ext: "png" | "svg" | "txt"): string {
  return `cyphers-chart-${fileSlug(words)}.${ext}`;
}
