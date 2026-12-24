/*
 * A bigger pointer, for anyone who loses the small one: Settings > Appearance
 * > Cursor size. The choice is kept in localStorage; the root layout marks
 * <html data-cursor> from it before the first paint (CURSOR_MARK, in every
 * frame, the calculator's page and its drop-down panels included) and
 * carries CURSOR_CSS, which swaps in these drawings while the mark is there.
 * With no mark, nothing here applies and the system pointer is untouched.
 *
 * Three drawings on a 32-unit grid, scaled to the size: the arrow, a hand
 * over things you can press, and a text bar over things you can type in.
 * White with a dark edge so they show on the dark site and the light
 * calculator alike.
 */

export const CURSOR_KEY = "cyphers:cursor";

export const CURSOR_SIZES = [
  { id: "normal", label: "Normal", px: 0 },
  { id: "large", label: "Large", px: 48 },
  { id: "xl", label: "Extra large", px: 64 },
] as const;

export type CursorSize = (typeof CURSOR_SIZES)[number]["id"];

export function isCursorSize(v: unknown): v is CursorSize {
  return CURSOR_SIZES.some((s) => s.id === v);
}

type Drawing = { path: string; hot: [number, number]; fill: string; edge: string };

export const ARROW: Drawing = {
  path: "M3 2.5 L3 25.5 L9 19.8 L13.2 29 L17.4 27.2 L13.3 18.3 L21.5 18.3 Z",
  hot: [3, 2.5],
  fill: "#ffffff",
  edge: "#0a1206",
};

export const HAND: Drawing = {
  path:
    "M11 4.2c0-1.4 1-2.5 2.3-2.5s2.3 1.1 2.3 2.5V12h.5c.2-1 1.1-1.8 2.2-1.8 1.2 0 2.2 1 2.2 2.2v.5c.4-.8 1.2-1.3 2.1-1.3 1.3 0 2.2 1 2.2 2.3v1c.4-.5 1-.8 1.7-.8 1.2 0 2.1 1 2.1 2.2v6c0 4.4-3.5 7.9-7.9 7.9h-3c-2.6 0-4.9-1.3-6.4-3.4l-5.3-7.4c-.7-1-.5-2.4.5-3.1.9-.6 2.1-.5 2.8.3L11 19.6V4.2z",
  hot: [13.3, 2],
  fill: "#ffffff",
  edge: "#0a1206",
};

export const BEAM: Drawing = {
  path:
    "M10 3h3.4c1 0 1.9.4 2.6 1 .7-.6 1.6-1 2.6-1H22v3h-3.4c-.9 0-1.6.7-1.6 1.6v6.9h2.6v3H17v6.9c0 .9.7 1.6 1.6 1.6H22v3h-3.4c-1 0-1.9-.4-2.6-1-.7.6-1.6 1-2.6 1H10v-3h3.4c.9 0 1.6-.7 1.6-1.6v-6.9h-2.6v-3H15V7.6C15 6.7 14.3 6 13.4 6H10z",
  hot: [16, 16],
  fill: "#0a1206",
  edge: "#ffffff",
};

/** The drawing as an SVG, `px` square. */
export function cursorSvg(d: Drawing, px: number): string {
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${px}' height='${px}' viewBox='0 0 32 32'><path d='${d.path}' fill='${d.fill}' stroke='${d.edge}' stroke-width='1.6' stroke-linejoin='round'/></svg>`;
}

function cursorUrl(d: Drawing, px: number, fallback: string): string {
  const k = px / 32;
  const [x, y] = d.hot.map((v) => Math.round(v * k));
  return `url("data:image/svg+xml,${encodeURIComponent(cursorSvg(d, px))}") ${x} ${y}, ${fallback}`;
}

const PRESSABLE =
  ':is(a[href],button:not(:disabled),[role="button"],[role="tab"],[role="link"],[role="menuitem"],[role="option"],[role="switch"],[role="checkbox"],[role="radio"],summary,label,select,' +
  'input:is([type="checkbox"],[type="radio"],[type="range"],[type="color"],[type="file"],[type="submit"],[type="button"],[type="reset"]))';
const TYPEABLE =
  ':is(input:not([type]),input:is([type="text"],[type="search"],[type="email"],[type="password"],[type="url"],[type="number"],[type="tel"]),textarea,[contenteditable=""],[contenteditable="true"])';

/** The rules for every size but Normal. !important, since a page's own pointer rules would otherwise win over the bigger one. */
export const CURSOR_CSS = CURSOR_SIZES.filter((s) => s.px > 0)
  .map(({ id, px }) => {
    const on = `html[data-cursor="${id}"]`;
    return (
      `${on},${on} *{cursor:${cursorUrl(ARROW, px, "auto")}!important}` +
      `${on} ${PRESSABLE},${on} ${PRESSABLE} *{cursor:${cursorUrl(HAND, px, "pointer")}!important}` +
      `${on}[data-cursor] ${TYPEABLE}{cursor:${cursorUrl(BEAM, px, "text")}!important}`
    );
  })
  .join("");

/** Before the first paint, in every frame: the size kept in this browser. */
export const CURSOR_MARK = `try{var c=localStorage.getItem('${CURSOR_KEY}');if(${CURSOR_SIZES.filter((s) => s.px > 0)
  .map((s) => `c==='${s.id}'`)
  .join("||")})document.documentElement.setAttribute('data-cursor',c)}catch(e){}`;
