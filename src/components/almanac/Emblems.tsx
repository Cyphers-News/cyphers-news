import type { ReactNode } from "react";
import type { Mark } from "@/lib/almanac/societies";

/**
 * The society cards' marks, drawn here in the site's own line style, in
 * currentColor on a 64 grid: a horned head for the Beast, the Templars'
 * cross on a shield, the IHS sun of the Jesuits, the square and
 * compasses, the rose on the cross, the eye in the triangle for the
 * Illuminati, the eight-pointed cross of Malta, the skull and crossbones
 * over 322, a round table of chairs for Bilderberg's conference, the
 * unicursal hexagram of Thelema, a beam thrown into the sky for Project
 * Blue Beam, a seven-branched lamp for Hebrew gematria, and for the CCRU
 * the face of a lemur, made of two nines that mirror each other. Simple
 * drawings of the well-known symbols, not any group's artwork.
 */
export function Emblem({ mark, size = 56, className }: { mark: Mark; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {DRAW[mark]}
    </svg>
  );
}

const RAYS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2;
  const r0 = 21;
  const r1 = i % 2 ? 26 : 30;
  const p = (r: number) => `${(32 + Math.cos(a) * r).toFixed(1)} ${(32 + Math.sin(a) * r).toFixed(1)}`;
  return `M${p(r0)}L${p(r1)}`;
}).join("");

const at = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return [32 + Math.cos(a) * r, 32 + Math.sin(a) * r] as const;
};
const pt = ([x, y]: readonly [number, number]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** five petals between the rose's heart and its rim */
const PETALS = Array.from({ length: 5 }, (_, i) => {
  const a = -90 + i * 72;
  const [x0, y0] = [32 + Math.cos((a * Math.PI) / 180) * 4.5, 24 + Math.sin((a * Math.PI) / 180) * 4.5];
  const [x1, y1] = [32 + Math.cos(((a + 36) * Math.PI) / 180) * 9, 24 + Math.sin(((a + 36) * Math.PI) / 180) * 9];
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}Q${x1.toFixed(1)} ${y1.toFixed(1)} ${(32 + Math.cos(((a + 72) * Math.PI) / 180) * 4.5).toFixed(1)} ${(24 + Math.sin(((a + 72) * Math.PI) / 180) * 4.5).toFixed(1)}`;
}).join("");

/** Thelema's hexagram drawn in one line: top, lower right, upper left, bottom, upper right, lower left */
const UNICURSAL = `M${[-90, 30, 210, 90, -30, 150].map((d) => pt(at(d, 25))).join("L")}Z`;

/** the round table and its eight chairs */
const CHAIRS = Array.from({ length: 8 }, (_, i) => at(i * 45 + 22.5, 21));

/** the lamp's six arms, three each side of the stem, as half-circles, and its seven flames */
const ARMS = [6, 12, 18].map((w) => `M${32 - w} 22A${w} ${w} 0 0 0 ${32 + w} 22`).join("");
const FLAMES = [-18, -12, -6, 0, 6, 12, 18].map((dx) => {
  const x = 32 + dx;
  return `M${x} 11C${x + 2.4} 14 ${x + 2} 17 ${x} 17C${x - 2} 17 ${x - 2.4} 14 ${x} 11Z`;
}).join("");

const DRAW: Record<Mark, ReactNode> = {
  beast: (
    <>
      <path d="M29.8 26.7C28.7 23.6 28 17.2 27.6 15.3C26.2 9.2 22.6 4.9 18.3 3.6C13.9 2.3 7.9 4.1 5.2 9.7C3.7 12.8 3 16.4 3 20.4C5.8 18.6 6.6 14 9.7 10.5C11.6 8.8 15.6 7.6 18 10.9C20.3 13.9 20 19.9 20.1 22.2ZM34.2 26.7C35.3 23.6 36 17.2 36.4 15.3C37.8 9.2 41.4 4.9 45.7 3.6C50.1 2.3 56.1 4.1 58.8 9.7C60.3 12.8 61 16.4 61 20.4C58.2 18.6 57.4 14 54.3 10.5C52.4 8.8 48.4 7.6 46 10.9C43.7 13.9 44 19.9 43.9 22.2ZM20.4 26.4C15.8 24.6 9.6 25.8 4.4 30.2C9.4 31.2 15 35.2 21.1 33M43.6 26.4C48.2 24.6 54.4 25.8 59.6 30.2C54.6 31.2 49 35.2 42.9 33M20.4 26.4C20.2 31.4 22.8 36.4 24.9 41.8C26.2 45.2 26.1 46.4 26.9 48C27.9 49.8 30 50 32 50M43.6 26.4C43.8 31.4 41.2 36.4 39.1 41.8C37.8 45.2 37.9 46.4 37.1 48C36.1 49.8 34 50 32 50" />
      <path d="M27.5 17Q23.7 15.7 20.4 17.9M25.5 10.5Q21.8 10.2 19.6 13.1M21.1 5.3Q17.9 6.5 17.6 9.9M14.9 3.5Q13.1 5.9 14.8 8.5M36.5 17Q40.3 15.7 43.6 17.9M38.5 10.5Q42.2 10.2 44.4 13.1M42.9 5.3Q46.1 6.5 46.4 9.9M49.1 3.5Q50.9 5.9 49.2 8.5M29.2 34.6L29.9 41.8M28.9 44.6L30.5 45.9M34.8 34.6L34.1 41.8M35.1 44.6L33.5 45.9" strokeWidth={1.6} />
      <path d="M22.8 29.8L30 33.6V35H28.4C25.6 35.8 23.6 33.8 22.8 29.8ZM41.2 29.8L34 33.6V35H35.6C38.4 35.8 40.4 33.8 41.2 29.8ZM26.8 50.2C28.8 53.2 35.2 53.2 37.2 50.2C37.6 53.6 37 56.2 35.4 58.6L34.4 56.8C34.2 59 33.4 60.8 32 62.2C30.6 60.8 29.8 59 29.6 56.8L28.6 58.6C27 56.2 26.4 53.6 26.8 50.2Z" fill="currentColor" stroke="none" />
    </>
  ),
  templar: (
    <>
      <path d="M8 5H56V27C56 43.5 43 54 32 60C21 54 8 43.5 8 27Z" />
      <path d="M12.2 9.2H51.8V27C51.8 40.2 42.1 49.2 32 55.2C21.9 49.2 12.2 40.2 12.2 27Z" strokeWidth={1.2} />
      <path d="M29.4 26.4Q29 18 24.4 13.6Q32 10 39.6 13.6Q35 18 34.6 26.4Q43 26 47.4 21.4Q51 29 47.4 36.6Q43 32 34.6 31.6Q35 40 39.6 44.4Q32 48 24.4 44.4Q29 40 29.4 31.6Q21 32 16.6 36.6Q13 29 16.6 21.4Q21 26 29.4 26.4Z" fill="currentColor" stroke="none" />
    </>
  ),
  ihs: (
    <>
      <path d={RAYS} strokeWidth={1.6} />
      <circle cx={32} cy={32} r={17} />
      <path d="M32 18.5v6M29.4 21h5.2" strokeWidth={1.6} />
      <text x={32} y={38.5} textAnchor="middle" fontSize={12} fontWeight={700} fontFamily="Georgia, 'Times New Roman', serif" fill="currentColor" stroke="none" letterSpacing={0.6}>
        IHS
      </text>
    </>
  ),
  compasses: (
    <>
      <circle cx={32} cy={9} r={3} />
      <path d="M30.6 11.6L14 50M33.4 11.6L50 50" />
      <path d="M14 50l-2 4M50 50l2 4" strokeWidth={1.6} />
      <path d="M10 34l22 22 22-22" strokeWidth={2.6} />
      <text x={32} y={39} textAnchor="middle" fontSize={11} fontWeight={700} fontFamily="Georgia, 'Times New Roman', serif" fill="currentColor" stroke="none">
        G
      </text>
    </>
  ),
  rose: (
    <>
      <path d="M32 5v9M32 34v25M10 24h12M42 24h12" strokeWidth={2.6} />
      <path d="M28 59h8M10 20v8M54 20v8M28 5h8" strokeWidth={1.6} />
      <circle cx={32} cy={24} r={10} />
      <circle cx={32} cy={24} r={4.5} />
      <path d={PETALS} strokeWidth={1.4} />
    </>
  ),
  eye: (
    <>
      <path d="M32 7L57 52H7z" />
      <path d="M19 38q13-11 26 0q-13 11-26 0z" strokeWidth={1.8} />
      <circle cx={32} cy={38} r={3.6} fill="currentColor" stroke="none" />
      <path d="M32 21v4M24 25l2 3M40 25l-2 3" strokeWidth={1.4} />
      <path d="M12 58h40" strokeWidth={1.4} strokeDasharray="2 3" />
    </>
  ),
  maltese: (
    <>
      {[0, 90, 180, 270].map((r) => (
        <path key={r} d="M32 29L22 6l10 7 10-7z" transform={`rotate(${r} 32 32)`} />
      ))}
      <circle cx={32} cy={32} r={2.4} fill="currentColor" stroke="none" />
    </>
  ),
  table: (
    <>
      <circle cx={32} cy={32} r={12} />
      <circle cx={32} cy={32} r={5} strokeWidth={1.2} strokeDasharray="2 2.4" />
      {CHAIRS.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={3.6} strokeWidth={1.6} />
      ))}
    </>
  ),
  hexagram: (
    <>
      <path d={UNICURSAL} strokeWidth={2} />
      <circle cx={32} cy={32} r={3.2} strokeWidth={1.4} />
    </>
  ),
  skull: (
    <>
      <path d="M21 25a11 11 0 0 1 22 0v5l-3 3v5H24v-5l-3-3z" />
      <circle cx={27.5} cy={26} r={2.8} />
      <circle cx={36.5} cy={26} r={2.8} />
      <path d="M32 30l-1.6 3h3.2z" strokeWidth={1.4} />
      <path d="M28 38v-3M32 38v-3M36 38v-3" strokeWidth={1.4} />
      <path d="M14 40l36 10M50 40L14 50" strokeWidth={2.4} />
      <circle cx={12.5} cy={39.2} r={1.8} />
      <circle cx={51.5} cy={39.2} r={1.8} />
      <circle cx={12.5} cy={50.8} r={1.8} />
      <circle cx={51.5} cy={50.8} r={1.8} />
      <text x={32} y={62} textAnchor="middle" fontSize={9} fontWeight={700} fontFamily="var(--font-mono), monospace" fill="currentColor" stroke="none" letterSpacing={1}>
        322
      </text>
    </>
  ),
  beam: (
    <>
      <path d="M22 58h20M26 58l6-8 6 8" />
      <path d="M32 50L14 14M32 50L50 14" strokeWidth={1.6} />
      <path d="M26 38h12M23 31h18M20 24h24" strokeWidth={1} strokeDasharray="2 3" />
      <ellipse cx={32} cy={13} rx={18} ry={4} />
      <circle cx={32} cy={19} r={3.5} />
      <path d="M32 6V3M24 7l-2-2M40 7l2-2" strokeWidth={1.4} />
    </>
  ),
  menorah: (
    <>
      <path d={ARMS} />
      <path d="M32 22V50M24 54L32 50L40 54M22 54H42" />
      <path d={FLAMES} strokeWidth={1.4} />
    </>
  ),
  lemur: (
    <>
      <path d="M30.8 30c-.1-4-.5-8.1-2.7-11.4c-1.9-3-5-5-8.5-5.3c-3.6-.3-7.1 1.3-9.6 3.9c-2.7 2.7-4.2 6.3-4.5 10.1c-.3 3.5 .6 7 2.8 9.7c2.3 2.8 5.7 4.3 9.1 5.7c2.2 .9 4.5 1.8 6.1 3.5c1.3 1.4 2.1 3.1 2.3 5c.8-.5 1.6-.8 2.5-.8c.9 0 1.7 .1 2.5 .5v-20.9ZM33.2 30c.1-4 .5-8.1 2.7-11.4c1.9-3 5-5 8.5-5.3c3.6-.3 7.1 1.3 9.6 3.9c2.7 2.7 4.2 6.3 4.5 10.1c.3 3.5-.6 7-2.8 9.7c-2.3 2.8-5.7 4.3-9.1 5.7c-2.2 .9-4.5 1.8-6.1 3.5c-1.3 1.4-2.1 3.1-2.3 5c-.8-.5-1.6-.8-2.5-.8c-.9 0-1.7 .1-2.5 .5v-20.9ZM15.2 17.2c-3.5 1.3-5.7 4.5-6.5 8.1c-.7 3-.4 6.3 1.3 8.9c1.7 2.7 4.6 4.2 7.6 5.4c3.2 1.3 6.5 2.2 9.9 2.8c.4-2.2 .7-4.4 .7-6.6c.1-2.6-.2-5.1-.9-7.6c-.8-2.6-2.2-5-4.1-6.9c-2.2-2.2-5-3.6-8-4.1ZM48.8 17.2c3.5 1.3 5.7 4.5 6.5 8.1c.7 3 .4 6.3-1.3 8.9c-1.7 2.7-4.6 4.2-7.6 5.4c-3.2 1.3-6.5 2.2-9.9 2.8c-.4-2.2-.7-4.4-.7-6.6c-.1-2.6 .2-5.1 .9-7.6c.8-2.6 2.2-5 4.1-6.9c2.2-2.2 5-3.6 8-4.1ZM17.1 9.8c-1.4-1.6-3-3-4.9-4.1c-1.6-.9-3.5-1.6-5.3-1.1c-1.2 .4-2.1 1.2-2.7 2.3c-1 1.8-.8 4-.5 6c.3 2.4 .7 4.8 1.1 7.2c1.2-2.3 2.8-4.4 4.7-6.1c2.2-1.9 4.8-3.4 7.6-4.2ZM46.9 9.8c1.4-1.6 3-3 4.9-4.1c1.6-.9 3.5-1.6 5.3-1.1c1.2 .4 2.1 1.2 2.7 2.3c1 1.8 .8 4 .5 6c-.3 2.4-.7 4.8-1.1 7.2c-1.2-2.3-2.8-4.4-4.7-6.1c-2.2-1.9-4.8-3.4-7.6-4.2ZM32 53.2c-1-.5-2.1-.7-3.2-.6c-.9 .1-1.8 .5-2.6 1c.3 1.4 .9 2.8 1.8 4c1 1.4 2.4 2.4 4 3c1.6-.6 3-1.6 4-3c.9-1.2 1.5-2.6 1.8-4c-.8-.5-1.7-.9-2.6-1c-1.1-.1-2.2 .1-3.2 .6Z" fill="currentColor" fillRule="evenodd" stroke="none" />
      <circle cx={18.2} cy={29.2} r={6.5} strokeWidth={2.4} />
      <circle cx={18.2} cy={29.2} r={2.6} fill="currentColor" stroke="none" />
      <circle cx={45.8} cy={29.2} r={6.5} strokeWidth={2.4} />
      <circle cx={45.8} cy={29.2} r={2.6} fill="currentColor" stroke="none" />
    </>
  ),
};
