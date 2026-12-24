"use client";

import { useId } from "react";
import { BODY_GLYPH, BODY_LABEL, type Body } from "@/lib/astro/ephemeris";
import { SIGNS, type Chart } from "@/lib/astro/chart";
import { ANGLE_COLOUR, BODY_COLOUR, alpha, signColour } from "@/lib/astro/colours";
import type { Focus, OnFocus } from "@/lib/astro/spotlight";
import fx from "./astro.module.css";

export type SquareStyle = "north" | "south";

const S = 600;
const KETU = "#d8f75e";
/** Ink on white, for the printed chart: the signs keep their colours only as pale fills. */
const INK = "#161a17";

type Pt = readonly [number, number];
type Item = { key: string; glyph: string; colour: string; deg: number; retro: boolean; focus: Focus };

/**
 * The Vedic way of drawing a chart (the rāśi or D1 chart): a square instead
 * of a wheel, whole-sign houses from the lagna (the rising sign).
 *
 * North Indian: a diamond in a square. The houses stay put, the 1st (the
 * lagna) always at the top centre, running anticlockwise; each house shows
 * its sign's number (1 = Aries … 12 = Pisces).
 *
 * South Indian: a ring of twelve boxes. The signs stay put, Pisces in the
 * top-left corner running clockwise; the lagna's box is marked with a slash.
 *
 * Ketu, the south node, is drawn opposite Rahu (the north node) as the
 * tradition does. Without a birth time there is no lagna, so only the South
 * Indian square can be drawn, without houses.
 *
 * `paper` draws it for printing: ink on white, nothing moving or glowing.
 */
export function SquareChart({ chart, style, size = 520, focus = null, onFocus, paper = false }: { chart: Chart; style: SquareStyle; size?: number; focus?: Focus | null; onFocus?: OnFocus; paper?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const glow = paper ? undefined : `url(#sq${uid})`;
  const ink = (c: string) => (paper ? INK : c);
  const bg = paper ? "#fff" : `url(#sqbg${uid})`;
  const soft = paper ? "#555" : "rgba(246,255,238,0.5)";
  const lagna = chart.ascendant !== null ? Math.floor((((chart.ascendant % 360) + 360) % 360) / 30) : null;
  const shape: SquareStyle = lagna === null ? "south" : style;
  const live = !!onFocus;

  // planets by sign index; the south node is Ketu, and Chiron and Lilith (modern Western points) are left out
  const bySign: Item[][] = Array.from({ length: 12 }, () => []);
  for (const p of chart.points) {
    if (p.body === "lilith" || p.body === "chiron") continue;
    const i = Math.floor((((p.longitude % 360) + 360) % 360) / 30);
    bySign[i].push({ key: p.body, glyph: BODY_GLYPH[p.body], colour: p.body === "snode" ? KETU : BODY_COLOUR[p.body], deg: Math.floor(p.longitude % 30), retro: p.retrograde && p.body !== "node", focus: { kind: "body", body: p.body } });
  }

  const litSign = focus?.kind === "sign" ? focus.sign : focus?.kind === "body" && !focus.sky ? chart.points.find((p) => p.body === focus.body)?.sign.name : focus?.kind === "angle" ? SIGNS[lagna ?? 0].name : null;
  const litBodies = new Set<string>();
  if (focus?.kind === "body" && !focus.sky) litBodies.add(focus.body);
  if (focus?.kind === "sign") chart.points.filter((p) => p.sign.name === focus.sign).forEach((p) => litBodies.add(p.body));
  if (focus?.kind === "aspect" && !focus.between) [focus.a, focus.b].forEach((b) => litBodies.add(b));
  if (focus?.kind === "house") chart.points.filter((p) => p.house === focus.n).forEach((p) => litBodies.add(p.body));
  if (focus?.kind === "pattern") focus.bodies.forEach((b) => litBodies.add(b));
  const any = !!focus;

  const act = (f: Focus) =>
    live
      ? {
          onMouseEnter: () => onFocus?.(f, "hover"),
          onClick: () => onFocus?.(f, "pick"),
          onDoubleClick: () => onFocus?.(f, "drop"),
          onFocus: () => onFocus?.(f, "hover"),
          tabIndex: 0,
          role: "button" as const,
          className: fx.hit,
        }
      : {};

  // planets laid out in rows round a centre, `per` to a row
  const planets = (items: Item[], [cx, cy]: Pt, per: number) => {
    const rows = Math.ceil(items.length / per);
    const gap = 46;
    const rowH = 40;
    return items.map((it, i) => {
      const r = Math.floor(i / per);
      const inRow = Math.min(per, items.length - r * per);
      const c = i % per;
      const x = cx + (c - (inRow - 1) / 2) * gap;
      const y = cy + (r - (rows - 1) / 2) * rowH;
      const on = litBodies.has(it.key);
      return (
        <g key={it.key} {...act(it.focus)} aria-label={live ? (it.key === "snode" ? "Ketu, the south node" : it.key === "node" ? "Rahu, the north node" : BODY_LABEL[it.key as Body]) : undefined} opacity={any && !on ? 0.4 : 1} className={paper ? undefined : `${fx.fade} ${live ? fx.hit : ""}`}>
          <circle cx={x} cy={y - 3} r={18} fill={on ? alpha(it.colour, 0.2) : "rgba(0,0,0,0)"} stroke={on ? it.colour : "none"} />
          {/* on paper nothing pops in: a printout would catch it half drawn */}
          <g className={paper ? undefined : fx.pop} style={paper ? undefined : { animationDelay: `${150 + i * 60}ms` }}>
            <text x={x} y={y - 6} textAnchor="middle" dominantBaseline="central" fontSize={24} fill={ink(it.colour)} filter={glow}>
              {it.glyph}
            </text>
          </g>
          <text x={x} y={y + 13} textAnchor="middle" dominantBaseline="central" fontSize={10} fill={paper ? "#444" : "rgba(246,255,238,0.6)"}>
            {it.deg}°{it.retro ? "R" : ""}
          </text>
        </g>
      );
    });
  };

  const defs = (
    <defs>
      <linearGradient id={`sqbg${uid}`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#132018" />
        <stop offset="100%" stopColor="#030504" />
      </linearGradient>
      <filter id={`sq${uid}`} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2.6" result="b" />
        <feMerge>
          <feMergeNode in="b" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
  );
  const frame = paper ? "rgba(0,0,0,0.7)" : "rgba(162,255,87,0.55)";

  if (shape === "north") {
    const L = lagna!;
    const T: Pt = [300, 0], TR: Pt = [600, 0], R: Pt = [600, 300], BR: Pt = [600, 600], B: Pt = [300, 600], BL: Pt = [0, 600], Lf: Pt = [0, 300], TL: Pt = [0, 0], O: Pt = [300, 300];
    const P1: Pt = [150, 150], P2: Pt = [450, 150], P3: Pt = [450, 450], P4: Pt = [150, 450];
    // house n (1–12): its outline, the corner its number sits by, where its planets go, how many to a row
    const HOUSES: { poly: Pt[]; inner: Pt; centre: Pt; per: number }[] = [
      { poly: [T, P2, O, P1], inner: O, centre: [300, 150], per: 4 },
      { poly: [TL, T, P1], inner: P1, centre: [150, 52], per: 3 },
      { poly: [TL, P1, Lf], inner: P1, centre: [55, 150], per: 2 },
      { poly: [Lf, P1, O, P4], inner: O, centre: [150, 300], per: 4 },
      { poly: [Lf, P4, BL], inner: P4, centre: [55, 450], per: 2 },
      { poly: [BL, P4, B], inner: P4, centre: [150, 552], per: 3 },
      { poly: [B, P4, O, P3], inner: O, centre: [300, 450], per: 4 },
      { poly: [B, P3, BR], inner: P3, centre: [450, 552], per: 3 },
      { poly: [BR, P3, R], inner: P3, centre: [545, 450], per: 2 },
      { poly: [R, P3, O, P2], inner: O, centre: [450, 300], per: 4 },
      { poly: [R, P2, TR], inner: P2, centre: [545, 150], per: 2 },
      { poly: [TR, P2, T], inner: P2, centre: [450, 52], per: 3 },
    ];
    return (
      <svg viewBox={`0 0 ${S} ${S}`} width="100%" style={{ maxWidth: size }} role="img" aria-label="North Indian chart" className={`block mx-auto font-mono select-none ${paper ? "" : fx.wheel}`}>
        {defs}
        <rect x={0} y={0} width={S} height={S} rx={18} fill={bg} onDoubleClick={live ? () => onFocus?.(null, "drop") : undefined} />
        {HOUSES.map((h, i) => {
          const signIdx = (L + i) % 12;
          const s = SIGNS[signIdx];
          const c = signColour(s.name);
          const on = litSign === s.name || (focus?.kind === "house" && focus.n === i + 1);
          const [ix, iy] = h.inner;
          const [cx, cy] = h.centre;
          const lx = ix + (cx - ix) * (h.per === 4 ? 0.2 : 0.3);
          const ly = iy + (cy - iy) * (h.per === 4 ? 0.2 : 0.3);
          return (
            <g key={i}>
              <polygon points={h.poly.map((p) => p.join(",")).join(" ")} fill={alpha(c, paper ? 0.2 : on ? 0.3 : 0.07)} {...act({ kind: "sign", sign: s.name })} aria-label={live ? `House ${i + 1}, ${s.name}` : undefined} className={paper ? undefined : `${fx.fade} ${live ? fx.hit : ""}`} />
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central" fontSize={15} fontWeight={700} fill={ink(c)} pointerEvents="none">
                {signIdx + 1}
                <tspan fontSize={13} dx={3}>
                  {s.glyph}
                </tspan>
              </text>
            </g>
          );
        })}
        <g fill="none" stroke={frame} strokeWidth={2} filter={glow} pointerEvents="none">
          <rect x={1} y={1} width={S - 2} height={S - 2} rx={18} />
          <line x1={0} y1={0} x2={S} y2={S} />
          <line x1={S} y1={0} x2={0} y2={S} />
          <polygon points={[T, R, B, Lf].map((p) => p.join(",")).join(" ")} />
        </g>
        <text x={300} y={34} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={700} letterSpacing={2} fill={ink(ANGLE_COLOUR)} {...act({ kind: "angle", angle: "asc" })}>
          LAGNA
        </text>
        {HOUSES.map((h, i) => (
          <g key={i}>{planets(bySign[(L + i) % 12], h.centre, h.per)}</g>
        ))}
      </svg>
    );
  }

  // South Indian: signs fixed, Pisces top-left, clockwise
  const BOX: [number, number][] = [
    [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0],
  ];
  const cell = S / 4;
  return (
    <svg viewBox={`0 0 ${S} ${S}`} width="100%" style={{ maxWidth: size }} role="img" aria-label="South Indian chart" className={`block mx-auto font-mono select-none ${paper ? "" : fx.wheel}`}>
      {defs}
      <rect x={0} y={0} width={S} height={S} rx={18} fill={bg} onDoubleClick={live ? () => onFocus?.(null, "drop") : undefined} />
      {SIGNS.map((s, i) => {
        const [col, row] = BOX[i];
        const x = col * cell;
        const y = row * cell;
        const c = signColour(s.name);
        const on = litSign === s.name;
        const house = lagna === null ? null : ((i - lagna + 12) % 12) + 1;
        return (
          <g key={s.name}>
            <rect x={x} y={y} width={cell} height={cell} fill={alpha(c, paper ? 0.2 : on ? 0.3 : 0.07)} {...act({ kind: "sign", sign: s.name })} aria-label={live ? s.name : undefined} className={paper ? undefined : `${fx.fade} ${live ? fx.hit : ""}`} />
            <text x={x + 10} y={y + 18} fontSize={13} fontWeight={700} fill={ink(c)} pointerEvents="none">
              {s.glyph} {s.name.slice(0, 3).toUpperCase()}
            </text>
            {house !== null && (
              <text x={x + cell - 10} y={y + 18} textAnchor="end" fontSize={11} fill={soft} pointerEvents="none">
                H{house}
              </text>
            )}
            {lagna === i && (
              <g pointerEvents="none">
                <line x1={x} y1={y + 34} x2={x + 34} y2={y} stroke={ink(ANGLE_COLOUR)} strokeWidth={2} />
                <text x={x + cell - 10} y={y + cell - 10} textAnchor="end" fontSize={10} fontWeight={700} letterSpacing={1.5} fill={ink(ANGLE_COLOUR)}>
                  LAGNA
                </text>
              </g>
            )}
            {planets(bySign[i], [x + cell / 2, y + cell / 2 + 10], 3)}
          </g>
        );
      })}
      <g fill="none" stroke={frame} strokeWidth={2} filter={glow} pointerEvents="none">
        <rect x={1} y={1} width={S - 2} height={S - 2} rx={18} />
        {/* the ring of twelve boxes round an empty centre */}
        <line x1={cell} y1={0} x2={cell} y2={S} />
        <line x1={3 * cell} y1={0} x2={3 * cell} y2={S} />
        <line x1={0} y1={cell} x2={S} y2={cell} />
        <line x1={0} y1={3 * cell} x2={S} y2={3 * cell} />
        <line x1={2 * cell} y1={0} x2={2 * cell} y2={cell} />
        <line x1={2 * cell} y1={3 * cell} x2={2 * cell} y2={S} />
        <line x1={0} y1={2 * cell} x2={cell} y2={2 * cell} />
        <line x1={3 * cell} y1={2 * cell} x2={S} y2={2 * cell} />
        <rect x={cell} y={cell} width={2 * cell} height={2 * cell} />
      </g>
      <text x={S / 2} y={S / 2 - 14} textAnchor="middle" dominantBaseline="central" fontSize={30} letterSpacing={3} fill={ink("#f6ffee")} className="font-display" pointerEvents="none">
        RĀŚI
      </text>
      <text x={S / 2} y={S / 2 + 20} textAnchor="middle" dominantBaseline="central" fontSize={12} letterSpacing={2} fill={paper ? "#555" : "rgba(246,255,238,0.55)"} pointerEvents="none">
        {lagna === null ? "NO BIRTH TIME · NO LAGNA" : "SIDEREAL · LAHIRI"}
      </text>
    </svg>
  );
}
