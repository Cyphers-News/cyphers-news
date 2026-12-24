"use client";

import Link from "next/link";
import { useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import fx from "@/components/astro/astro.module.css";
import type { Aspect, Chart, Zodiac } from "@/lib/astro/chart";
import { BODY_GLYPH, BODY_LABEL, type Placement } from "@/lib/astro/ephemeris";
import type { Cypher } from "@/lib/cyphers/engine";
import { MEANING } from "@/lib/numerology/core";
import { dueLine, type Due } from "@/lib/planner/nudges";

/*
 * The three tiles under Legacy's banner, in the banner's look: dark glass
 * with a glow in the tile's own colour, big figures, few words.
 */

const TONE: Record<string, string> = { soft: "#3ae1da", hard: "#ff6b7a", neutral: "#e8f5d8" };

export function GlowCard({ tint, kicker, title, href, cta, className = "", children }: { tint: string; kicker: string; title: string; href?: string; cta?: string; className?: string; children: ReactNode }) {
  return (
    <section
      data-glow
      className={`${fx.card} relative overflow-hidden p-5 flex flex-col gap-4 min-w-0 ${className}`}
      style={{ "--a": tint, "--b": tint, background: `radial-gradient(120% 90% at 100% 0%, ${tint}26, transparent 60%), linear-gradient(165deg, #0c1510, #050807)` } as CSSProperties}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[rgba(255,255,255,0.06)] to-transparent" />
      <header className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="microcap m-0" style={{ color: tint }}>
            {kicker}
          </p>
          <h2 className="m-0 mt-1 font-display text-[28px] leading-none tracking-[0.02em] text-ink-1">{title}</h2>
        </div>
        {href && cta && (
          <Link href={href as never} className="shrink-0 no-underline rounded-full border border-[rgba(255,255,255,0.16)] px-3 py-1 text-tiny text-ink-2 hover:text-[#06100a] transition-colors hover:bg-[var(--t)]" style={{ borderColor: `${tint}66`, "--t": tint } as CSSProperties}>
            {cta} ›
          </Link>
        )}
      </header>
      <div className="relative flex flex-col gap-3 min-w-0">{children}</div>
    </section>
  );
}

const noop = () => () => {};
/** True once the page is running in the browser (the server draws the frame without the planets). */
function useMounted(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

/** Today's planets round a ring, with the member's Sun marked, as a small picture. */
function Orbit({ sky, natal }: { sky: Placement[]; natal: Chart | null }) {
  // the sky moves between the server's render and the browser's, so the planets are drawn in the browser only
  const mounted = useMounted();
  const R = 54;
  const at = (lon: number, r: number) => {
    // 0° Aries on the left, the zodiac running anticlockwise, as charts draw it; rounded so server and browser agree
    const a = Math.PI - (lon * Math.PI) / 180;
    return { x: Math.round((70 + r * Math.cos(a)) * 100) / 100, y: Math.round((70 - r * Math.sin(a)) * 100) / 100 };
  };
  const sun = natal?.points.find((p) => p.body === "sun");
  return (
    <svg viewBox="0 0 140 140" className="w-[96px] h-[96px] shrink-0" aria-hidden="true">
      <defs>
        <radialGradient id="orbit-core">
          <stop offset="0%" stopColor="rgba(162,255,87,0.35)" />
          <stop offset="100%" stopColor="rgba(162,255,87,0)" />
        </radialGradient>
      </defs>
      <circle cx="70" cy="70" r="30" fill="url(#orbit-core)" />
      <circle cx="70" cy="70" r={R} fill="none" stroke="rgba(255,255,255,0.14)" />
      <circle cx="70" cy="70" r={R - 18} fill="none" stroke="rgba(255,255,255,0.07)" strokeDasharray="2 4" />
      {Array.from({ length: 12 }, (_, i) => {
        const o = at(i * 30, R + 4);
        const n = at(i * 30, R - 4);
        return <line key={i} x1={o.x} y1={o.y} x2={n.x} y2={n.y} stroke="rgba(255,255,255,0.18)" />;
      })}
      {mounted && sun && (() => {
        const p = at(sun.longitude, R - 18);
        return <circle cx={p.x} cy={p.y} r="4" fill="#a2ff57" style={{ filter: "drop-shadow(0 0 4px #a2ff57)" }} />;
      })()}
      {mounted &&
        sky
        .filter((p) => p.body !== "node")
        .map((p) => {
          const q = at(p.longitude, R);
          return (
            <text key={p.body} x={q.x} y={q.y} textAnchor="middle" dominantBaseline="central" fontSize="16" fill={p.retrograde ? "#ff9aa5" : "#e8f5d8"} style={{ paintOrder: "stroke", stroke: "#050807", strokeWidth: 3 }}>
              {BODY_GLYPH[p.body]}
            </text>
          );
        })}
    </svg>
  );
}

export function SkyTile({ dateWords, zodiac, natal, sky, hits, retro }: { dateWords: string; zodiac: Zodiac; natal: Chart | null; sky: Placement[]; hits: Aspect[]; retro: Placement[] }) {
  const [top, ...rest] = hits;
  return (
    <GlowCard tint="#3ae1da" kicker={`${dateWords} · ${zodiac}`} title="Today's sky" href="/transits" cta="Transits">
      <div className="flex items-center gap-3">
        <Orbit sky={sky} natal={natal} />
        <div className="min-w-0">
          <p className="m-0 font-display text-[40px] leading-none text-ink-1">{natal ? hits.length : "–"}</p>
          <p className="m-0 text-tiny text-ink-3">{!natal ? "Add your birth details for your aspects." : hits.length === 1 ? "aspect to your chart" : hits.length ? "aspects to your chart" : "a quiet sky"}</p>
          {retro.length > 0 && <p className="m-0 mt-1 text-micro text-[#ff9aa5]">℞ {retro.map((p) => BODY_LABEL[p.body]).join(", ")}</p>}
        </div>
      </div>
      {top && (
        <p className="m-0 text-tiny text-ink-2 leading-snug">
          <span className="microcap text-ink-4">Closest </span>
          {BODY_LABEL[top.a]} <span style={{ color: TONE[top.type.tone] ?? TONE.neutral }}>{top.type.name.toLowerCase()}</span> your {BODY_LABEL[top.b]}
        </p>
      )}
      {rest.length > 0 && (
        // the rest as glyph chips (today's planet, the aspect, your planet); the full sentence is in the tooltip
        <ul className="m-0 p-0 list-none flex flex-wrap gap-1.5">
          {rest.map((a, i) => (
            <li key={i} title={`${BODY_LABEL[a.a]} ${a.type.name.toLowerCase()} your ${BODY_LABEL[a.b]}, ${a.orb.toFixed(1)}° from exact`} className="rounded-full border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.03)] px-2.5 py-1 text-[13px] tracking-[0.1em] text-ink-1">
              {BODY_GLYPH[a.a]}
              <span style={{ color: TONE[a.type.tone] ?? TONE.neutral }}>{a.type.glyph}</span>
              {BODY_GLYPH[a.b]}
            </li>
          ))}
        </ul>
      )}
    </GlowCard>
  );
}

/** A ring that fills with the goals reached. */
function Ring({ done, total }: { done: number; total: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const part = total ? done / total : 0;
  return (
    <svg viewBox="0 0 76 76" className="w-[76px] h-[76px] shrink-0" role="img" aria-label={`${done} of ${total} goals reached`}>
      <circle cx="38" cy="38" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="7" />
      <circle cx="38" cy="38" r={r} fill="none" stroke="#ffd36b" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${c * part} ${c}`} transform="rotate(-90 38 38)" style={{ filter: "drop-shadow(0 0 5px rgba(255,211,107,0.6))" }} />
      <text x="38" y="38" textAnchor="middle" dominantBaseline="central" fontSize="17" fill="#e8f5d8" fontFamily="var(--font-bebas), sans-serif">
        {done}/{total}
      </text>
    </svg>
  );
}

export function PlannerTile({ now, aim, due, nudges, open, reached, foot }: { now: string; aim: string; due: Due[]; nudges: { line: string; goal?: { title: string } | null }[]; open: number; reached: number; foot: ReactNode }) {
  const empty = !now && !aim && open + reached === 0;
  return (
    <GlowCard tint="#ffd36b" kicker="Where you are, where you're going" title="Planner" href="/planner" cta={empty ? "Start" : "Open"}>
      {empty ? (
        <p className="m-0 text-small text-ink-2">Write where you are now and where you want to get, add goals with dates, and check in. The day&apos;s transits nudge you along.</p>
      ) : (
        <>
          <div className="flex items-center gap-4">
            <Ring done={reached} total={open + reached} />
            {/* the journey: now on the left, the aim on the right, joined by a glowing line */}
            <div className="min-w-0 flex-1 grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-1 items-center text-tiny">
              <span className="w-2.5 h-2.5 rounded-full border-2 border-[#ffd36b]" aria-hidden="true" />
              <span className="text-ink-2 line-clamp-2">
                <span className="microcap text-ink-4">Now </span>
                {now || "–"}
              </span>
              <span className="w-px h-3 mx-auto bg-gradient-to-b from-[#ffd36b] to-[#a2ff57]" aria-hidden="true" />
              <span />
              <span className="w-2.5 h-2.5 rounded-full bg-[#a2ff57] shadow-[0_0_8px_#a2ff57]" aria-hidden="true" />
              <span className="text-ink-1 line-clamp-2">
                <span className="microcap text-ink-4">Aim </span>
                {aim || "–"}
              </span>
            </div>
          </div>
          {due.length > 0 ? (
            <ul className="m-0 p-0 list-none flex flex-wrap gap-1.5">
              {due.slice(0, 4).map((d) => (
                <li key={d.goal.id} className="rounded-full border px-3 py-1 text-tiny" style={{ borderColor: d.kind === "overdue" ? "#ff6b7a88" : "#ffd36b66" }}>
                  <span className="text-ink-1">{d.goal.title}</span> <span className={d.kind === "overdue" ? "text-danger-text" : "text-ink-3"}>· {dueLine(d)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-tiny text-ink-3">{open ? "Nothing due this week. Good." : "No open goals."}</p>
          )}
          {nudges.length > 0 && <p className="m-0 text-tiny text-ink-2 border-t border-[rgba(255,255,255,0.08)] pt-2">✦ {nudges[0].line}</p>}
        </>
      )}
      <p className="m-0 text-micro text-ink-4">{foot}</p>
    </GlowCard>
  );
}

export function NameTile({ name, cyphers, expression, favourite }: { name: string; cyphers: Cypher[]; expression: number | null; favourite: boolean }) {
  return (
    <GlowCard tint="#a2ff57" kicker={favourite ? "Your favourite cyphers" : "The base cyphers"} title="Your name" href="/personal-gematria" cta="Decode">
      {!name ? (
        <p className="m-0 text-small text-ink-3">Add your name to the birth details and its values show here.</p>
      ) : (
        <>
          <p className="m-0 text-[15px] text-ink-1 font-semibold truncate">{name}</p>
          {/* the values as a row of tiles that slides sideways when there are more than fit */}
          <div className="flex gap-2 overflow-x-auto snap-x pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {expression !== null && (
              <div className="snap-start shrink-0 rounded-2xl border border-[rgba(162,255,87,0.35)] bg-[rgba(162,255,87,0.08)] px-3.5 py-2.5 min-w-[84px]">
                <p className="m-0 num text-[30px] leading-none text-primary" style={{ textShadow: "0 0 18px rgba(162,255,87,0.45)" }}>
                  {expression}
                </p>
                <p className="m-0 mt-1 microcap text-ink-3">Expression</p>
              </div>
            )}
            {cyphers.map((c) => (
              <div key={c.name} className="snap-start shrink-0 rounded-2xl border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.03)] px-3.5 py-2.5 min-w-[84px]">
                <p className="m-0 num text-[30px] leading-none" style={{ color: c.colour, textShadow: `0 0 18px ${c.colour}66` }}>
                  {c.value(name)}
                </p>
                <p className="m-0 mt-1 microcap text-ink-3 whitespace-nowrap">{c.name}</p>
              </div>
            ))}
          </div>
          {expression !== null && MEANING[expression] && <p className="m-0 text-tiny text-ink-3">Expression {expression}: {MEANING[expression].title.toLowerCase()}.</p>}
        </>
      )}
    </GlowCard>
  );
}
