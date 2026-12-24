/**
 * Saving the poster: as an SVG file, or drawn into a PNG at a chosen scale.
 * The page's fonts come from next/font, which a file on its own cannot
 * reach, so the font faces the poster uses are fetched and written into the
 * file as data. If that fails the file still saves, in fallback fonts.
 */

function stripQuotes(s: string) {
  return s.trim().replace(/^["']|["']$/g, "");
}

/** The first family in a resolved font stack, e.g. "'Bebas Neue', Impact" gives Bebas Neue. */
function firstFamily(stack: string) {
  return stripQuotes(stack.split(",")[0] ?? "");
}

async function toDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  const blob = await res.blob();
  return await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** @font-face rules for the given families, their files inlined. */
async function fontFaces(families: string[]): Promise<string> {
  const want = new Set(families.filter(Boolean));
  const out: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const fam = stripQuotes(rule.style.getPropertyValue("font-family"));
      if (!want.has(fam)) continue;
      const range = rule.style.getPropertyValue("unicode-range");
      // the poster is Latin text and digits: skip faces for other scripts
      if (range && !/U\+0000|U\+0-|U\+00?20/i.test(range)) continue;
      const m = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.getPropertyValue("src"));
      if (!m) continue;
      try {
        const data = await toDataUrl(new URL(m[1], location.href).href);
        const weight = rule.style.getPropertyValue("font-weight") || "400";
        out.push(`@font-face{font-family:"${fam}";src:url(${data});font-weight:${weight};font-style:normal;}`);
      } catch {
        /* leave this face out */
      }
    }
  }
  return out.join("");
}

/** The poster as a standalone SVG document. */
export async function posterSvg(svg: SVGSVGElement): Promise<string> {
  const css = getComputedStyle(svg);
  const display = css.getPropertyValue("--font-display").trim() || "Impact, sans-serif";
  const mono = css.getPropertyValue("--font-mono").trim() || "monospace";
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.removeAttribute("class");
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  let markup = new XMLSerializer().serializeToString(clone);
  markup = markup.replaceAll("var(--font-display)", display.replaceAll('"', "'")).replaceAll("var(--font-mono)", mono.replaceAll('"', "'"));
  const faces = await fontFaces([firstFamily(display), firstFamily(mono)]);
  if (faces) markup = markup.replace(/<defs>/, `<defs><style>${faces}</style>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n${markup}`;
}

/** The poster as an SVG file. */
export async function svgBlob(svg: SVGSVGElement): Promise<Blob> {
  return new Blob([await posterSvg(svg)], { type: "image/svg+xml" });
}

/** The poster as a PNG, scale times its drawn size. */
export async function pngBlob(svg: SVGSVGElement, scale: number): Promise<Blob> {
  const text = await posterSvg(svg);
  const w = Number(svg.getAttribute("width")) || 800;
  const h = Number(svg.getAttribute("height")) || 1200;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  await img.decode();
  // fonts inside an SVG image can land a beat after it decodes
  await new Promise((r) => setTimeout(r, 120));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser couldn’t draw the picture.");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) throw new Error("This browser couldn’t make the picture. Try the SVG.");
  return blob;
}
