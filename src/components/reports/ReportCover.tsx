"use client";

import { memo, useMemo, type CSSProperties, type ReactNode } from "react";
import fx from "@/components/astro/astro.module.css";
import { kindMeta, savedDay } from "@/lib/reports/library";
import { SKY_H, SKY_W, skyOf, skySeed } from "@/lib/reports/look";
import type { Saved } from "@/lib/reports/saved";

/**
 * A reading's own small sky, drawn in its colour: faint dust, a lit
 * constellation joined in a line and an orbit or two. The same reading
 * always gets the same sky (see skyOf), on its cover and on its picture.
 * A cover fills itself with it; a wide hero (`side`) keeps it its own size
 * at the right-hand end, where stretched to the width the stars would swell.
 */
export const SkyArt = memo(function SkyArt({ seed, c, side = false, className = "" }: { seed: string; c: string; side?: boolean; className?: string }) {
  const sky = useMemo(() => skyOf(seed), [seed]);
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${SKY_W} ${SKY_H}`} preserveAspectRatio={side ? "xMaxYMid meet" : "xMidYMid slice"} className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} style={{ zIndex: -1 }}>
      {sky.rings.map((r, i) => (
        <circle key={i} cx={r.x} cy={r.y} r={r.r} fill="none" stroke={c} strokeOpacity={r.dashed ? 0.16 : 0.22} strokeWidth={0.35} strokeDasharray={r.dashed ? "1 2.2" : undefined} />
      ))}
      {sky.dust.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#f6ffee" opacity={s.o} />
      ))}
      <polyline points={sky.lit.map((s) => `${s.x},${s.y}`).join(" ")} fill="none" stroke={c} strokeOpacity={0.5} strokeWidth={0.35} />
      {sky.lit.map((s, i) => (
        <g key={i}>
          <circle cx={s.x} cy={s.y} r={s.r * 3.2} fill={c} opacity={0.14} />
          <circle cx={s.x} cy={s.y} r={s.r} fill={c} opacity={s.o} />
        </g>
      ))}
    </svg>
  );
});

/**
 * One saved reading as a cover: its sky and big mark in its kind's colour,
 * the kind and the day it was kept, its title and a line of what it says.
 * `badge` goes above the title (a compatibility reading's two faces).
 * `picked`, when given, turns the cover into a tick box for a collection:
 * pressing it puts the reading in or takes it out instead of opening it.
 */
export function CoverCard({ s, i, excerpt, onPress, badge, picked }: { s: Saved; i: number; excerpt: string; onPress: () => void; badge?: ReactNode; picked?: boolean }) {
  const k = kindMeta(s.kind);
  const picking = picked !== undefined;
  return (
    <button
      type="button"
      data-glow
      data-saved={s.id}
      aria-pressed={picking ? picked : undefined}
      onClick={onPress}
      className={`${fx.card} ${fx.calm} ${fx.deal} w-full min-h-[148px] text-left cursor-pointer flex flex-col gap-2 p-4 pr-5`}
      style={{ "--a": k.c, "--b": k.c, "--i": i, ...(picking && picked ? { borderColor: k.c, boxShadow: `0 0 0 1px ${k.c}, 0 0 26px -10px ${k.c}` } : null) } as CSSProperties}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ zIndex: -1, background: `radial-gradient(90% 120% at 100% 0%, ${k.c}24, transparent 60%)` }} />
      <SkyArt seed={skySeed(s.kind, s.title)} c={k.c} />
      <span aria-hidden="true" className={fx.mark} style={{ fontSize: "6.5rem", textShadow: `0 0 30px ${k.c}` }}>
        {k.g}
      </span>
      <span className={`flex items-center gap-2 text-micro uppercase tracking-[0.18em] ${picking ? "pr-7" : ""}`} style={{ color: k.c }}>
        <span aria-hidden="true">{k.g}</span>
        <span className="truncate">{k.label}</span>
        <span className="ml-auto shrink-0 font-mono normal-case tracking-normal text-ink-4">{savedDay(s.savedAt)}</span>
      </span>
      {badge}
      <span className="font-display font-normal text-[25px] leading-[0.95] tracking-[0.02em] text-[#f6ffee] line-clamp-2 [overflow-wrap:anywhere]" style={{ textShadow: `0 0 24px ${k.c}59` }}>
        {s.title}
      </span>
      {excerpt && <span className="text-tiny leading-snug text-ink-3 line-clamp-2 [overflow-wrap:anywhere]">{excerpt}</span>}
      {picking && (
        <span
          aria-hidden="true"
          className="absolute right-3 top-3 grid place-items-center w-6 h-6 rounded-full border text-[13px] font-bold"
          style={picked ? { background: k.c, borderColor: k.c, color: "#06100a", boxShadow: `0 0 12px ${k.c}` } : { borderColor: `${k.c}88`, color: k.c, background: "rgba(5,8,7,0.7)" }}
        >
          {picked ? "✓" : "+"}
        </span>
      )}
    </button>
  );
}
