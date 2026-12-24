"use client";

import { useId, type KeyboardEvent } from "react";
import { BODY_GLYPH, BODY_LABEL, type Body } from "@/lib/astro/ephemeris";
import { SIGNS, type Aspect, type Chart } from "@/lib/astro/chart";
import { ANGLE_COLOUR, BODY_COLOUR, GOLD, TONE_COLOUR, alpha, signColour } from "@/lib/astro/colours";
import { findPatterns } from "@/lib/astro/patterns";
import type { Focus, OnFocus } from "@/lib/astro/spotlight";
import fx from "./astro.module.css";

/** Drawn on a fixed 600-unit square and scaled to fit, so the glyphs grow with the wheel. */
const S = 600;
const C = S / 2;

/**
 * The wheel's two looks. On screen it glows on a dark disc; on paper (the
 * printed chart) it is ink on white with no glow or animation, the signs
 * keeping their colours only as pale bands, because most of the site's
 * colours are too light to read as lines or glyphs on white.
 */
type Look = {
  sep: string;
  tickMajor: string;
  tickMinor: string;
  rimOuter: string;
  rimTicks: string;
  rimSigns: string;
  rimInner: string;
  overlayRing: string;
  cuspStrong: string;
  cuspWeak: string;
  houseNum: string;
  sidSep: string;
  sidOut: string;
  sidIn: string;
  retro: string;
  /** an aspect line's colour by tone, and how strongly it is drawn at rest */
  tone: Record<string, string>;
  lineOpacity: number;
};
const SCREEN: Look = {
  sep: "rgba(255,255,255,0.14)",
  tickMajor: "rgba(255,255,255,0.5)",
  tickMinor: "rgba(255,255,255,0.2)",
  rimOuter: "rgba(255,255,255,0.28)",
  rimTicks: "rgba(255,255,255,0.1)",
  rimSigns: "rgba(255,255,255,0.22)",
  rimInner: "rgba(255,255,255,0.16)",
  overlayRing: "rgba(162,255,87,0.22)",
  cuspStrong: "rgba(246,255,238,0.55)",
  cuspWeak: "rgba(255,255,255,0.12)",
  houseNum: "rgba(246,255,238,0.45)",
  sidSep: "rgba(255,255,255,0.22)",
  sidOut: "rgba(58,225,218,0.45)",
  sidIn: "rgba(58,225,218,0.3)",
  retro: "#ff8fa0",
  tone: TONE_COLOUR,
  lineOpacity: 0.72,
};
/** Ink on white. */
export const PAPER_INK = "#161a17";
const PAPER: Look = {
  sep: "rgba(0,0,0,0.28)",
  tickMajor: "rgba(0,0,0,0.65)",
  tickMinor: "rgba(0,0,0,0.3)",
  rimOuter: "rgba(0,0,0,0.75)",
  rimTicks: "rgba(0,0,0,0.25)",
  rimSigns: "rgba(0,0,0,0.55)",
  rimInner: "rgba(0,0,0,0.45)",
  overlayRing: "rgba(0,0,0,0.3)",
  cuspStrong: "rgba(0,0,0,0.8)",
  cuspWeak: "rgba(0,0,0,0.2)",
  houseNum: "#555",
  sidSep: "rgba(0,0,0,0.3)",
  sidOut: "#0e8f88",
  sidIn: "rgba(14,143,136,0.6)",
  retro: "#c8102e",
  tone: { soft: "#1f6fd1", hard: "#d11f3d", neutral: "#3a3a3a", minor: "#8a8a8a" },
  lineOpacity: 0.9,
};
/** Today's sky on the printed transit wheel: a deep teal, apart from the chart's own ink. */
const PAPER_SKY = "#0b6f7a";

/**
 * The chart as a wheel: twelve signs round the rim in their own colours over
 * a ring of degree ticks, the planets inside at their degrees in theirs, the
 * houses numbered, and the aspect lines across the middle drawing themselves
 * in. The Ascendant sits at the left when the time is known, as a chart is
 * usually drawn; otherwise 0° Aries is at the left.
 *
 * Pass `focus` and `onFocus` and it becomes interactive: pointing at a
 * planet, sign, house or line lights it (and what belongs to it) and dims
 * the rest. With an `overlay` (today's sky) the sky's planets sit on an inner
 * ring. With `alt` (the same chart in the sidereal zodiac) the sidereal signs
 * ring the inside, offset from the tropical rim by the ayanamsa, so one set of
 * planets reads against both zodiacs.
 *
 * `paper` draws it for printing: ink on white, nothing moving or glowing.
 */
export function ChartWheel({
  chart,
  overlay,
  alt = null,
  size = 360,
  focus = null,
  onFocus,
  lines = true,
  paper = false,
}: {
  chart: Chart;
  overlay?: Chart | null;
  alt?: Chart | null;
  size?: number;
  focus?: Focus | null;
  onFocus?: OnFocus;
  lines?: boolean;
  paper?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const L = paper ? PAPER : SCREEN;
  // on paper nothing animates in (a printout would catch it half drawn) and nothing glows
  const anim = (cls: string) => (paper ? undefined : cls);
  const glow = paper ? undefined : `url(#glow${uid})`;
  const rOuter = 280;
  const rTicks = 270;
  const rSigns = 226;
  const rPlanets = 196;
  const rOverlay = 156;
  const rInner = overlay || alt ? 128 : 164;
  // the sidereal ring, inside the planets, for the both-zodiacs view
  const rSidOut = 166;
  const rSidIn = 134;
  const rotate = chart.ascendant ?? 0;
  // ecliptic longitude → screen angle: Ascendant (or 0° Aries) on the left, signs running anticlockwise
  // down through the 1st house, so the Midheaven sits at the top (the old wheel had this mirrored)
  const ang = (lon: number) => ((180 + (lon - rotate)) * Math.PI) / 180;
  const pt = (lon: number, r: number) => [C + r * Math.cos(ang(lon)), C - r * Math.sin(ang(lon))] as const;
  const sector = (from: number, to: number, r1: number, r2: number) => {
    const [ax, ay] = pt(from, r2);
    const [bx, by] = pt(to, r2);
    const [cx, cy] = pt(to, r1);
    const [dx, dy] = pt(from, r1);
    const large = (((to - from) % 360) + 360) % 360 > 180 ? 1 : 0;
    // longitudes run anticlockwise on screen, which is SVG's sweep-flag 0
    return `M${ax} ${ay} A${r2} ${r2} 0 ${large} 0 ${bx} ${by} L${cx} ${cy} A${r1} ${r1} 0 ${large} 1 ${dx} ${dy}Z`;
  };

  const live = !!onFocus;
  // pointing previews, a click pins, a double-click (or Escape) lets go
  const act = (f: Focus) => ({
    onMouseEnter: () => onFocus?.(f, "hover"),
    onFocus: () => onFocus?.(f, "hover"),
    onClick: () => onFocus?.(f, "pick"),
    onDoubleClick: () => onFocus?.(f, "drop"),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onFocus?.(f, "pick");
      }
      if (e.key === "Escape") onFocus?.(f, "drop");
    },
    tabIndex: live ? 0 : -1,
    role: live ? "button" : undefined,
  });
  const hit = live ? fx.hit : "";

  // what the focus lights: planets (natal and sky), a sign, a house, an aspect pair
  const pointsIn = (f: Focus | null): { natal: Set<Body>; sky: Set<Body> } => {
    const natal = new Set<Body>();
    const sky = new Set<Body>();
    if (!f) return { natal, sky };
    if (f.kind === "body") (f.sky ? sky : natal).add(f.body);
    if (f.kind === "sign") chart.points.filter((p) => p.sign.name === f.sign).forEach((p) => natal.add(p.body));
    if (f.kind === "house") chart.points.filter((p) => p.house === f.n).forEach((p) => natal.add(p.body));
    if (f.kind === "aspect") {
      (f.between ? sky : natal).add(f.a);
      natal.add(f.b);
    }
    if (f.kind === "pattern") f.bodies.forEach((b) => natal.add(b));
    return { natal, sky };
  };
  const lit = pointsIn(focus);
  const any = !!focus;
  const litSign = focus?.kind === "sign" ? focus.sign : focus?.kind === "body" ? (focus.sky ? overlay : chart)?.points.find((p) => p.body === focus.body)?.sign.name : null;
  const litHouse = focus?.kind === "house" ? focus.n : null;
  const litSid = alt && focus?.kind === "body" && !focus.sky ? alt.points.find((p) => p.body === focus.body)?.sign.name : alt && focus?.kind === "angle" ? (() => {
        const l = focus.angle === "asc" ? alt.ascendant : alt.midheaven;
        return l === null ? null : SIGNS[Math.floor(l / 30)].name;
      })() : null;
  // a pattern in focus is drawn in gold over the wheel, every other line dimmed
  const pattern = focus?.kind === "pattern" ? findPatterns(chart).find((x) => x.id === focus.id) ?? null : null;
  const lineOn = (a: Aspect) => {
    if (!focus) return null;
    if (focus.kind === "aspect" && !focus.between) return focus.a === a.a && focus.b === a.b;
    if (focus.kind === "body" && !focus.sky) return a.a === focus.body || a.b === focus.body;
    return false;
  };

  const planets = spread(chart.points.map((p) => ({ key: p.body, lon: p.longitude, retro: p.retrograde })));
  const over = overlay ? spread(overlay.points.map((p) => ({ key: p.body, lon: p.longitude, retro: p.retrograde }))) : [];
  const drawn: Aspect[] = overlay || !lines ? [] : chart.aspects.filter((a) => a.type.name !== "Quincunx");

  return (
    <svg viewBox={`0 0 ${S} ${S}`} width="100%" style={{ maxWidth: size }} role="img" aria-label="Chart wheel" className={`block mx-auto font-mono select-none ${paper ? "" : fx.wheel}`}>
      <defs>
        <radialGradient id={`bg${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1b2a1d" />
          <stop offset="55%" stopColor="#0a110c" />
          <stop offset="100%" stopColor="#030504" />
        </radialGradient>
        <radialGradient id={`core${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(162,255,87,0.16)" />
          <stop offset="100%" stopColor="rgba(162,255,87,0)" />
        </radialGradient>
        <filter id={`glow${uid}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* the disc, a faint lime core, and a slow ring of dots turning behind everything */}
      <circle cx={C} cy={C} r={rOuter} fill={paper ? "#fff" : `url(#bg${uid})`} onDoubleClick={live ? () => onFocus?.(null, "drop") : undefined} />
      {!paper && (
        <>
          <circle cx={C} cy={C} r={rInner} fill={`url(#core${uid})`} pointerEvents="none" />
          <g className={fx.spin} pointerEvents="none">
            <circle cx={C} cy={C} r={rInner - 18} fill="none" stroke="rgba(162,255,87,0.18)" strokeWidth={1} strokeDasharray="1 9" />
          </g>
        </>
      )}

      {/* the signs: a coloured band, each segment its sign's colour */}
      {SIGNS.map((s, i) => {
        const start = i * 30;
        const c = signColour(s.name);
        const on = litSign === s.name;
        const [x1, y1] = pt(start, rSigns);
        const [x2, y2] = pt(start, rOuter);
        const [tx, ty] = pt(start + 15, (rSigns + rTicks) / 2);
        return (
          <g key={s.name} {...act({ kind: "sign", sign: s.name })} aria-label={live ? s.name : undefined} className={hit}>
            <path d={sector(start, start + 30, rSigns, rTicks)} fill={alpha(c, paper ? 0.26 : on ? 0.34 : 0.1)} className={anim(fx.fade)} />
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={L.sep} />
            <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" fontSize={26} fill={paper ? PAPER_INK : c} filter={on ? glow : undefined} opacity={any && !on ? 0.6 : 1} className={anim(fx.fade)}>
              {s.glyph}
            </text>
          </g>
        );
      })}

      {/* degree ticks round the rim: every degree, longer every five and ten */}
      <g pointerEvents="none">
        {Array.from({ length: 360 }, (_, d) => {
          const len = d % 10 === 0 ? 9 : d % 5 === 0 ? 6 : 3;
          const [x1, y1] = pt(d, rOuter);
          const [x2, y2] = pt(d, rOuter - len);
          return <line key={d} x1={x1} y1={y1} x2={x2} y2={y2} stroke={d % 30 === 0 ? L.tickMajor : L.tickMinor} strokeWidth={d % 10 === 0 ? 1 : 0.6} />;
        })}
      </g>
      <circle cx={C} cy={C} r={rOuter} fill="none" stroke={L.rimOuter} pointerEvents="none" />
      <circle cx={C} cy={C} r={rTicks} fill="none" stroke={L.rimTicks} pointerEvents="none" />
      <circle cx={C} cy={C} r={rSigns} fill="none" stroke={L.rimSigns} pointerEvents="none" />
      <circle cx={C} cy={C} r={rInner} fill="none" stroke={L.rimInner} pointerEvents="none" />
      {overlay && <circle cx={C} cy={C} r={(rOverlay + rPlanets) / 2 - 4} fill="none" stroke={L.overlayRing} strokeDasharray="3 5" pointerEvents="none" />}

      {/* the houses: a band you can point at, the cusps, the numbers */}
      {chart.cusps?.map((cusp, i) => {
        const next = chart.cusps![(i + 1) % 12];
        const on = litHouse === i + 1;
        const [x1, y1] = pt(cusp, rInner);
        const [x2, y2] = pt(cusp, rSigns);
        const [tx, ty] = pt(cusp + (((next - cusp + 360) % 360) || 30) / 2, rInner - 13);
        const strong = i === 0 || i === 3 || i === 6 || i === 9;
        return (
          <g key={i} {...act({ kind: "house", n: i + 1 })} aria-label={live ? `House ${i + 1}` : undefined} className={hit}>
            <path d={sector(cusp, cusp + ((((next - cusp) % 360) + 360) % 360 || 30), rInner, rSigns)} fill={on ? "rgba(246,255,238,0.09)" : "rgba(0,0,0,0)"} className={anim(fx.fade)} />
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={strong ? L.cuspStrong : L.cuspWeak} strokeWidth={strong ? 1.6 : 1} />
            <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" fontSize={12} fill={on ? "#f6ffee" : L.houseNum} fontWeight={on ? 700 : 400}>
              {i + 1}
            </text>
          </g>
        );
      })}

      {/* both zodiacs: the sidereal signs on an inner ring, each starting the ayanamsa later than its tropical twin */}
      {alt && (
        <g pointerEvents="none">
          {SIGNS.map((s, i) => {
            const start = i * 30 + chart.ayanamsa;
            const c = signColour(s.name);
            const on = litSid === s.name;
            const [x1, y1] = pt(start, rSidIn);
            const [x2, y2] = pt(start, rSidOut);
            const [tx, ty] = pt(start + 15, (rSidIn + rSidOut) / 2);
            return (
              <g key={s.name}>
                <path d={sector(start, start + 30, rSidIn, rSidOut)} fill={alpha(c, paper ? 0.22 : on ? 0.38 : 0.12)} className={anim(fx.fade)} />
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={L.sidSep} />
                <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" fontSize={16} fill={paper ? PAPER_INK : c} filter={on ? glow : undefined} opacity={any && !on ? 0.55 : 0.95} className={anim(fx.fade)}>
                  {s.glyph}
                </text>
              </g>
            );
          })}
          <circle cx={C} cy={C} r={rSidOut} fill="none" stroke={L.sidOut} />
          <circle cx={C} cy={C} r={rSidIn} fill="none" stroke={L.sidIn} />
        </g>
      )}

      {/* the aspect lines, drawing themselves in; each has a wide invisible twin to point at */}
      {drawn.map((a, i) => {
        const pa = chart.points.find((p) => p.body === a.a)!;
        const pb = chart.points.find((p) => p.body === a.b)!;
        const [x1, y1] = pt(pa.longitude, rInner);
        const [x2, y2] = pt(pb.longitude, rInner);
        const colour = L.tone[a.type.tone] ?? L.tone.neutral;
        const on = lineOn(a);
        const w = a.orb < 2 ? 1.8 : 1.1;
        return (
          <g key={`${a.a}${a.b}`} {...act({ kind: "aspect", a: a.a, b: a.b })} aria-label={live ? `${BODY_LABEL[a.a]} ${a.type.name} ${BODY_LABEL[a.b]}` : undefined} className={hit}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              pathLength={1}
              stroke={colour}
              strokeOpacity={on === null ? L.lineOpacity : on ? 1 : 0.08}
              strokeWidth={on ? w + 1.4 : w}
              filter={on ? glow : undefined}
              className={anim(`${fx.draw} ${fx.fade}`)}
              style={paper ? undefined : { animationDelay: `${300 + i * 45}ms` }}
            />
            {live && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(0,0,0,0)" strokeWidth={12} />}
          </g>
        );
      })}

      {pattern && (
        <g pointerEvents="none">
          {pattern.lines.map((l, i) => {
            const pa = chart.points.find((p) => p.body === l.a);
            const pb = chart.points.find((p) => p.body === l.b);
            if (!pa || !pb) return null;
            const [x1, y1] = pt(pa.longitude, rInner);
            const [x2, y2] = pt(pb.longitude, rInner);
            return (
              <line
                key={`${pattern.id}${i}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                pathLength={1}
                stroke={GOLD}
                strokeWidth={l.aspect === "Quincunx" || l.aspect === "Sextile" ? 2 : 2.8}
                strokeDasharray={l.aspect === "Quincunx" ? "0.03 0.02" : undefined}
                filter={`url(#glow${uid})`}
                className={l.aspect === "Quincunx" ? undefined : fx.draw}
                style={{ animationDelay: `${i * 90}ms` }}
              />
            );
          })}
          {pattern.apex &&
            (() => {
              const p = chart.points.find((x) => x.body === pattern.apex);
              if (!p) return null;
              const [x, y] = pt(p.longitude, rInner);
              return <circle cx={x} cy={y} r={9} fill="none" stroke={GOLD} strokeWidth={2} filter={`url(#glow${uid})`} />;
            })()}
        </g>
      )}

      {/* the planets: a tick at the exact degree, a dot where the lines meet, the glyph on its ring */}
      {planets.map((p, i) => {
        const body = p.key as Body;
        const c = paper ? PAPER_INK : BODY_COLOUR[body];
        const on = lit.natal.has(body);
        const [x, y] = pt(p.shown, rPlanets);
        const [mx, my] = pt(p.lon, rSigns);
        const [ix, iy] = pt(p.lon, rSigns - 11);
        const [dx, dy] = pt(p.lon, rInner);
        return (
          <g key={body} {...act({ kind: "body", body })} aria-label={live ? BODY_LABEL[body] : undefined} opacity={any && !on ? 0.42 : 1} className={paper ? undefined : `${fx.fade} ${hit}`}>
            <line x1={mx} y1={my} x2={ix} y2={iy} stroke={c} strokeWidth={2} />
            <circle cx={dx} cy={dy} r={on ? 4.5 : 3} fill={c} />
            {on && <circle cx={x} cy={y} r={19} fill={alpha(c, 0.18)} stroke={c} strokeWidth={1.2} filter={glow} />}
            <circle cx={x} cy={y} r={17} fill="rgba(0,0,0,0)" />
            <g className={anim(fx.pop)} style={paper ? undefined : { animationDelay: `${120 + i * 55}ms` }}>
              <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={23} fill={c} filter={glow} data-hot={on ? "" : undefined} className={anim(fx.glyph)}>
                {BODY_GLYPH[body]}
              </text>
            </g>
            {p.retro && body !== "node" && (
              <text x={x + 13} y={y - 11} fontSize={9} fill={L.retro} fontWeight={700}>
                R
              </text>
            )}
          </g>
        );
      })}

      {/* today's sky, on its own inner ring */}
      {over.map((p, i) => {
        const body = p.key as Body;
        const c = paper ? PAPER_SKY : BODY_COLOUR[body];
        const on = lit.sky.has(body);
        const [x, y] = pt(p.shown, rOverlay);
        return (
          <g key={body} {...act({ kind: "body", body, sky: true })} aria-label={live ? `Today’s ${BODY_LABEL[body]}` : undefined} opacity={any && !on ? 0.4 : paper ? 1 : 0.92} className={paper ? undefined : `${fx.fade} ${hit}`}>
            {on && <circle cx={x} cy={y} r={15} fill={alpha(c, 0.18)} stroke={c} strokeWidth={1} />}
            <circle cx={x} cy={y} r={14} fill="rgba(0,0,0,0)" />
            <g className={anim(fx.pop)} style={paper ? undefined : { animationDelay: `${500 + i * 45}ms` }}>
              <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={19} fill={c} data-hot={on ? "" : undefined} className={anim(fx.glyph)}>
                {BODY_GLYPH[body]}
              </text>
            </g>
          </g>
        );
      })}

      {/* the rising sign and the Midheaven: an arrowhead on the rim and a label */}
      {(
        [
          ["asc", chart.ascendant, "AC"],
          ["mc", chart.midheaven, "MC"],
        ] as const
      ).map(([key, lon, label]) => {
        if (lon === null) return null;
        const on = focus?.kind === "angle" && focus.angle === key;
        const [lx, ly] = pt(lon, rOuter + 11);
        const [a1x, a1y] = pt(lon - 2.2, rOuter + 1);
        const [a2x, a2y] = pt(lon + 2.2, rOuter + 1);
        const [tipx, tipy] = pt(lon, rTicks);
        return (
          <g key={key} {...act({ kind: "angle", angle: key })} aria-label={live ? (key === "asc" ? "Ascendant" : "Midheaven") : undefined} className={hit}>
            <path d={`M${a1x} ${a1y} L${tipx} ${tipy} L${a2x} ${a2y}Z`} fill={paper ? PAPER_INK : ANGLE_COLOUR} opacity={on || paper ? 1 : 0.8} filter={on ? glow : undefined} />
            <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={700} fill={paper ? PAPER_INK : ANGLE_COLOUR}>
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Nudge glyphs apart when bodies bunch up (a stellium), so every one can be
 * read: neighbours closer than `min` degrees push each other away until the
 * whole cluster has room, the tick at the true degree staying where it is.
 */
function spread<T extends { lon: number }>(items: T[], min = 10.5): (T & { shown: number })[] {
  const sorted = [...items].sort((a, b) => a.lon - b.lon).map((p) => ({ ...p, shown: p.lon }));
  for (let pass = 0; pass < 60; pass++) {
    let moved = false;
    for (let i = 1; i < sorted.length; i++) {
      const gap = sorted[i].shown - sorted[i - 1].shown;
      if (gap < min - 0.01) {
        const push = (min - gap) / 2;
        sorted[i - 1].shown -= push;
        sorted[i].shown += push;
        moved = true;
      }
    }
    // the last and the first are neighbours across 0° Aries too
    const n = sorted.length;
    if (n > 1) {
      const wrap = sorted[0].shown + 360 - sorted[n - 1].shown;
      if (wrap < min - 0.01) {
        const push = (min - wrap) / 2;
        sorted[n - 1].shown -= push;
        sorted[0].shown += push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return sorted;
}
