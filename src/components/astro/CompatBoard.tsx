"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from "react";
import type { Chart } from "@/lib/astro/chart";
import { BODY_COLOUR, GOLD, TONE_COLOUR, signColour } from "@/lib/astro/colours";
import type { Axis, AxisKey, CompatMode, Contact, Match } from "@/lib/astro/compat";
import { AXIS_LOOK } from "@/lib/astro/compat";
import { BODY_GLYPH, BODY_LABEL, type Body } from "@/lib/astro/ephemeris";
import { SIGN_TEXT, lifePathPair } from "@/lib/astro/text";
import type { DateNumbers, NameNumbers } from "@/lib/numerology/core";
import type { Report } from "@/lib/reports/common";
import { reportText, saved } from "@/lib/reports/saved";
import { Confirm } from "@/components/community/ui";
import type { SavedActions } from "@/components/reports/ReportView";
import { videoType } from "@/lib/export/video";
import { CompatShare, type ShareFormat } from "./CompatShare";
import { glowMove } from "./Spotlight";
import fx from "./astro.module.css";
import c from "./compat.module.css";

/*
 * Compatibility, as a board instead of a wall of text: first how you're
 * reading it (as lovers or as friends), then the match card with its tier
 * (hearts for lovers, sparkles for friends, more of them the stronger the
 * match), the radar of five dials, and the reading in short segments.
 */

// ---- the reading mode, kept in this browser ---------------------------------

const MODE_KEY = "cyphers.compat.mode.v1";
const MODE_EVENT = "cyphers:compat-mode";
function readMode(): CompatMode | null {
  try {
    const v = window.localStorage.getItem(MODE_KEY);
    return v === "lovers" || v === "friends" ? v : null;
  } catch {
    return null;
  }
}
function subscribeMode(l: () => void) {
  const onStorage = (e: StorageEvent) => e.key === MODE_KEY && l();
  window.addEventListener(MODE_EVENT, l);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(MODE_EVENT, l);
    window.removeEventListener("storage", onStorage);
  };
}
/** The saved mode; null when none was picked yet; undefined until the browser has been read (server render, hydration). */
export function useCompatMode(): CompatMode | null | undefined {
  return useSyncExternalStore(subscribeMode, readMode, () => undefined);
}
export function setCompatMode(m: CompatMode) {
  try {
    window.localStorage.setItem(MODE_KEY, m);
  } catch {
    // this visit only
  }
  window.dispatchEvent(new Event(MODE_EVENT));
}

export const MODE_LOOK: Record<CompatMode, { c: string; glyph: string; big: string; label: string; line: string }> = {
  lovers: { c: "#ff8fc8", glyph: "♡", big: "♥", label: "Lovers", line: "Romance, chemistry and the long haul" },
  friends: { c: "#3ae1da", glyph: "✦", big: "⚭", label: "Friends", line: "Talk, fun and who has your back" },
};

/** The first question: how are you reading this pair? */
export function ModeChooser() {
  return (
    <section className="flex flex-col gap-3" aria-label="How are you reading this?">
      <p className="m-0 font-display text-[clamp(1.6rem,3vw,2.2rem)] leading-none tracking-[0.04em] text-[#f6ffee]">First: how are you reading this?</p>
      <div className="grid gap-3 grid-cols-1 min-[560px]:grid-cols-2">
        {(["lovers", "friends"] as CompatMode[]).map((m) => {
          const look = MODE_LOOK[m];
          return (
            <button key={m} type="button" onClick={() => setCompatMode(m)} className={`${c.choice} cursor-pointer text-left text-inherit px-5 py-4 flex items-center gap-4`} style={{ "--c": look.c } as CSSProperties}>
              <span aria-hidden="true" className="grid place-items-center shrink-0 w-14 h-14 rounded-full border text-[26px]" style={{ color: look.c, borderColor: `${look.c}88`, background: `${look.c}18`, textShadow: `0 0 14px ${look.c}` }}>
                {look.big}
              </span>
              <span className="min-w-0">
                <span className="block font-display text-[2rem] leading-none tracking-[0.04em]" style={{ color: look.c }}>
                  As {look.label.toLowerCase()}
                </span>
                <span className="block mt-1 text-small text-ink-2">{look.line}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** The big Lovers | Friends switch above the board: one tap flips the whole reading. */
function ModeSwitch({ mode }: { mode: CompatMode }) {
  return (
    <div role="group" aria-label="Read this pair as" className="flex w-full min-[720px]:w-auto rounded-full border border-[rgba(255,255,255,0.14)] p-1 bg-[rgba(5,8,7,0.7)]">
      {(["lovers", "friends"] as CompatMode[]).map((m) => {
        const look = MODE_LOOK[m];
        const on = m === mode;
        return (
          <button
            key={m}
            type="button"
            onClick={() => setCompatMode(m)}
            aria-pressed={on}
            className={`${c.switch} flex-1 min-[720px]:flex-none min-[720px]:min-w-[11.5rem] rounded-full border-0 px-5 py-2.5 cursor-pointer font-display text-[1.45rem] leading-none tracking-[0.05em] ${on ? "" : "bg-transparent text-ink-2"}`}
            style={{ "--c": look.c } as CSSProperties}
          >
            <span aria-hidden="true">{on ? look.big : look.glyph}</span> As {look.label.toLowerCase()}
          </button>
        );
      })}
    </div>
  );
}

/** A saved reading's mode, fixed: it was read this way, and flipping it here would change the live Compatibility page instead. */
function SavedMode({ mode, savedOn }: { mode: CompatMode; savedOn: string }) {
  const look = MODE_LOOK[mode];
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p
        className="m-0 inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-display text-[1.45rem] leading-none tracking-[0.05em] text-[#06100a]"
        style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${look.c} 42%, white), ${look.c})`, boxShadow: `0 0 22px -6px ${look.c}` }}
      >
        <span aria-hidden="true">{look.big}</span> Read as {look.label.toLowerCase()}
      </p>
      {savedOn && <span className="text-tiny text-ink-3">Saved {savedOn}</span>}
    </div>
  );
}

/** Save to my reports, the picture / GIF / video, copy the text (no Print). A kept reading downloads and removes instead of saving. */
function ShareBar({ mode, report, onShare, kept }: { mode: CompatMode; report: Report; onShare: (f: ShareFormat) => void; kept?: SavedActions }) {
  const look = MODE_LOOK[mode];
  // a note belongs to the reading it was about: flip to friends or pick someone else and it goes
  const [note, setNote] = useState<{ text: string; link?: boolean; about: Report } | null>(null);
  const shown = note && note.about === report ? note : null;
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // a new note replaces the last one; "Saved" and its link stay until the next press
  const flash = (text: string, link = false) => {
    window.clearTimeout(timer.current);
    setNote({ text, link, about: report });
    if (!link) timer.current = window.setTimeout(() => setNote(null), 2500);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="rounded-full border-0 px-4 py-[8px] text-tiny font-bold uppercase tracking-[0.1em] text-[#06100a] cursor-pointer hover:-translate-y-px transition-transform"
        style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${look.c} 45%, white), ${look.c})`, boxShadow: `0 0 16px -4px ${look.c}` }}
        onClick={() => {
          if (kept) return kept.onDownload();
          saved.add(report);
          flash("Saved ✓", true);
        }}
      >
        {kept ? "↓ Download .txt" : "◆ Save"}
      </button>
      <button type="button" className={PILL} onClick={() => onShare("png")}>
        <span aria-hidden="true">▣</span> PNG
      </button>
      <button type="button" className={PILL} onClick={() => onShare("gif")}>
        <span aria-hidden="true">✦</span> GIF
      </button>
      <button type="button" className={PILL} onClick={() => onShare(videoType() ? "video" : "gif")}>
        <span aria-hidden="true">▶</span> Video
      </button>
      <button type="button" className={PILL} onClick={() => navigator.clipboard?.writeText(kept ? kept.text : reportText(report)).then(() => flash("Copied ✓"), () => flash("Could not copy"))}>
        Copy text
      </button>
      {kept && <Confirm label="Remove" confirm="Remove this saved reading?" onConfirm={kept.onRemove} danger className={PILL} />}
      {shown && (
        <span className="text-tiny text-ok-text" role="status">
          {shown.text}
          {shown.link && (
            <>
              {" "}
              <Link href="/reports" className="text-ok-text underline underline-offset-4">
                Open saved reports →
              </Link>
            </>
          )}
        </span>
      )}
    </div>
  );
}

// ---- the effects -------------------------------------------------------------

/** A steady pseudo-random number in [0, 1) for particle i, so the page draws the same each time. */
const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Hearts drifting up (lovers) or sparkles twinkling (friends): more, bigger and brighter the higher the tier. */
function Particles({ mode, level }: { mode: CompatMode; level: number }) {
  const lovers = mode === "lovers";
  const n = (lovers ? [3, 5, 8, 11, 15] : [4, 7, 10, 14, 18])[level];
  const colours = lovers ? ["#ff8fc8", "#ff6f8a", "#ffb3d9"] : ["#3ae1da", "#6dffb8", "#a2ff57"];
  const glyphs = lovers ? ["♥", "♡"] : ["✦", "✧", "⋆"];
  return (
    <span aria-hidden="true" className={c.fx}>
      {Array.from({ length: n }, (_, i) => {
        const gold = level === 4 && i % 4 === 0;
        const style = {
          "--x": `${4 + rnd(i, 1) * 92}%`,
          "--y": `${6 + rnd(i, 6) * 82}%`,
          "--s": `${11 + rnd(i, 2) * (8 + level * 4)}px`,
          "--d": lovers ? `${10 + rnd(i, 3) * 7}s` : `${3.6 + rnd(i, 3) * 3}s`,
          "--delay": `${-rnd(i, 4) * 14}s`,
          "--o": `${Math.min(0.6, 0.22 + level * 0.08 + rnd(i, 5) * 0.12)}`,
          "--drift": `${(rnd(i, 7) - 0.5) * 70}px`,
          "--c": gold ? GOLD : colours[i % colours.length],
        } as CSSProperties;
        return (
          <span key={i} className={lovers ? c.float : c.twinkle} style={style}>
            {glyphs[i % glyphs.length]}
          </span>
        );
      })}
    </span>
  );
}

/** Counts up to the score once, unless the member prefers reduced motion. */
function useCountUp(target: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      raf = requestAnimationFrame(() => setN(target));
      return () => cancelAnimationFrame(raf);
    }
    const start = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / 1100);
      setN(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return n;
}

const PILL = "rounded-full border border-[rgba(255,255,255,0.16)] bg-[rgba(5,8,7,0.55)] px-4 py-[7px] text-tiny font-medium text-ink-1 cursor-pointer hover:-translate-y-px transition-transform";

// ---- the match card ----------------------------------------------------------

function MatchCard({ match, names, zodiac }: { match: Match; names: { a: string; b: string }; zodiac: string }) {
  const look = MODE_LOOK[match.mode];
  const top = match.tier.level === 4;
  const tint = top ? GOLD : look.c;
  const n = useCountUp(match.overall);
  return (
    <section data-glow className={`${fx.card} ${fx.calm} relative p-5 desk:p-6 flex flex-col min-h-[340px]`} style={{ "--a": look.c, "--b": tint } as CSSProperties}>
      <Particles key={`${match.mode}${match.tier.level}`} mode={match.mode} level={match.tier.level} />
      {top && <span aria-hidden="true" className={c.halo} />}
      <div className="relative z-[1] flex flex-col gap-3">
        <p className="m-0 microcap" style={{ color: look.c }}>
          {look.glyph} Reading as {look.label.toLowerCase()} · {zodiac}
        </p>
        <p className="m-0 font-display text-[clamp(1.4rem,2.6vw,1.9rem)] leading-none tracking-[0.04em] text-ink-1">
          <span className="text-primary">{names.a}</span> <span style={{ color: look.c }}>{look.glyph}</span> <span style={{ color: "#ff8fc8" }}>{names.b}</span>
        </p>
        <div className="flex items-end gap-4" role="img" aria-label={`Match ${match.overall} out of 100: ${match.tier.name}`}>
          <span aria-hidden="true" className={`${match.mode === "lovers" ? c.beat : c.bob} text-[60px] desk:text-[72px] leading-none`} style={{ color: tint, textShadow: `0 0 26px ${tint}` }}>
            {look.big}
          </span>
          <span aria-hidden="true" className="font-display text-[84px] desk:text-[104px] leading-[0.8] text-[#f6ffee]" style={{ textShadow: `0 0 30px ${tint}55` }}>
            {n}
            <span className="text-[26px] text-ink-3">/100</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span aria-hidden="true" className="text-[20px] tracking-[0.12em]">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} style={i <= match.tier.level ? { color: tint, textShadow: `0 0 10px ${tint}` } : { color: "rgba(255,255,255,0.16)" }}>
                {match.mode === "lovers" ? (i <= match.tier.level ? "♥" : "♡") : i <= match.tier.level ? "✦" : "✧"}
              </span>
            ))}
          </span>
          <span className="font-display text-[clamp(1.8rem,3vw,2.4rem)] leading-none tracking-[0.04em]" style={{ color: tint, textShadow: `0 0 22px ${tint}66` }}>
            {match.tier.name}
          </span>
        </div>
        <p className="m-0 text-small text-ink-1">{match.tier.line}</p>
        <p className="m-0 text-tiny text-ink-2">
          Reads most like{" "}
          <span className="rounded-full border px-2.5 py-[2px] font-semibold" style={{ color: match.lead.colour, borderColor: `${match.lead.colour}77`, background: `${match.lead.colour}14` }}>
            {match.lead.label} {match.lead.score}
          </span>
        </p>
      </div>
    </section>
  );
}

// ---- the radar ---------------------------------------------------------------

const CX = 210;
const CY = 150;
const RR = 98;
const at = (i: number, n: number, r: number): [number, number] => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return [Math.round((CX + r * Math.cos(a)) * 10) / 10, Math.round((CY + r * Math.sin(a)) * 10) / 10];
};

function Radar({ axes, colour, pick, onPick }: { axes: Axis[]; colour: string; pick: AxisKey; onPick: (k: AxisKey) => void }) {
  const n = axes.length;
  const ring = (f: number) => axes.map((_, i) => at(i, n, RR * f).join(",")).join(" ");
  const shape = axes.map((x, i) => at(i, n, (RR * Math.max(6, x.score)) / 100).join(",")).join(" ");
  const key = (k: AxisKey) => (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onPick(k);
    }
  };
  return (
    <svg viewBox="0 0 420 300" className="w-full max-w-[440px] h-auto mx-auto" role="group" aria-label="Match radar">
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <polygon key={f} points={ring(f)} fill={f === 1 ? "rgba(255,255,255,0.02)" : "none"} stroke="rgba(255,255,255,0.09)" strokeWidth={1} />
      ))}
      {axes.map((x, i) => {
        const [x2, y2] = at(i, n, RR);
        return <line key={x.key} x1={CX} y1={CY} x2={x2} y2={y2} stroke={x.key === pick ? x.colour : "rgba(255,255,255,0.1)"} strokeWidth={x.key === pick ? 1.4 : 1} />;
      })}
      <polygon points={shape} fill={`${colour}2e`} stroke={colour} strokeWidth={1.8} strokeLinejoin="round" className={c.grow} style={{ transformOrigin: `${CX}px ${CY}px` }} />
      {axes.map((x, i) => {
        const [px, py] = at(i, n, (RR * Math.max(6, x.score)) / 100);
        const [lx, ly] = at(i, n, RR + 26);
        const anchor = Math.abs(lx - CX) < 8 ? "middle" : lx > CX ? "start" : "end";
        const on = x.key === pick;
        return (
          <g key={x.key} role="button" tabIndex={0} aria-pressed={on} aria-label={`${x.label} ${x.score} out of 100`} onClick={() => onPick(x.key)} onKeyDown={key(x.key)} className="cursor-pointer outline-none">
            <circle cx={px} cy={py} r={on ? 5.5 : 4} fill={x.colour} style={{ filter: `drop-shadow(0 0 ${on ? 6 : 3}px ${x.colour})` }} />
            <text x={lx} y={ly - 5} textAnchor={anchor} fontSize={on ? 13.5 : 12.5} fontWeight={on ? 700 : 600} fill={x.colour} style={{ letterSpacing: "0.06em" }}>
              {x.label.toUpperCase()}
            </text>
            <text x={lx} y={ly + 11} textAnchor={anchor} fontSize={13} fill="#f6ffee" fontFamily="var(--font-mono), monospace">
              {x.score}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function RadarCard({ match }: { match: Match }) {
  const [pick, setPick] = useState<AxisKey>(match.lead.key);
  const chosen = match.axes.find((x) => x.key === pick) ?? match.lead;
  const look = MODE_LOOK[match.mode];
  const unsure = match.moonUnsure ? "No birth time for one of you, so that Moon could sit a few degrees off: Moon contacts count half." : null;
  return (
    <section data-glow className={`${fx.card} ${fx.calm} p-5 desk:p-6 flex flex-col gap-3`} style={{ "--a": look.c, "--b": chosen.colour } as CSSProperties}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 font-display font-normal text-[clamp(1.5rem,2.4vw,2rem)] leading-none tracking-[0.04em] text-[#f6ffee]">The match radar</h2>
        <span className="text-micro text-ink-4">Tap a dial to see why</span>
      </div>
      <div className="grid gap-4 items-center min-[700px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Radar axes={match.axes} colour={look.c} pick={pick} onPick={setPick} />
        <div className="flex flex-col gap-2">
          {match.axes.map((x) => {
            const on = x.key === pick;
            return (
              <button
                key={x.key}
                type="button"
                onClick={() => setPick(x.key)}
                aria-pressed={on}
                className="grid grid-cols-[5.5rem_minmax(0,1fr)_2rem] items-center gap-2 rounded-[10px] border px-2.5 py-1.5 text-left cursor-pointer bg-transparent text-inherit"
                style={{ borderColor: on ? `${x.colour}88` : "rgba(255,255,255,0.06)", background: on ? `${x.colour}12` : undefined }}
              >
                <span className="text-tiny font-semibold" style={{ color: x.colour }}>
                  {x.label}
                </span>
                <span className="h-1.5 rounded-full bg-[rgba(255,255,255,0.08)] overflow-hidden">
                  <span className="block h-full rounded-full" style={{ width: `${x.score}%`, background: x.colour, boxShadow: `0 0 8px ${x.colour}` }} />
                </span>
                <span className="font-mono text-tiny text-ink-1 text-right">{x.score}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="rounded-[14px] border px-3.5 py-2.5" style={{ borderColor: `${chosen.colour}44`, background: `linear-gradient(90deg, ${chosen.colour}12, transparent 70%)` }}>
        <p className="m-0 text-tiny font-semibold" style={{ color: chosen.colour }}>
          {chosen.label} {chosen.score}: {AXIS_SAYS[chosen.key]}
        </p>
        {chosen.why.length ? (
          <ul className="m-0 mt-1.5 p-0 list-none flex flex-col gap-1">
            {chosen.why.map((w) => (
              <li key={w} className="text-tiny text-ink-2 flex gap-2">
                <span aria-hidden="true" style={{ color: chosen.colour }}>
                  ◆
                </span>
                {w}
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 mt-1 text-tiny text-ink-3">No single contact drives this one: it comes from the elements and the numbers.</p>
        )}
      </div>
      {unsure && <p className="m-0 text-micro text-ink-3">{unsure}</p>}
      <p className="m-0 text-micro text-ink-4">The dials are Cyphers’ own formula built on the aspects between your charts: a playful, modern reading, not traditional astrology and not a prediction.</p>
    </section>
  );
}

const AXIS_SAYS: Record<AxisKey, string> = {
  friendship: "liking each other as people (Suns, Mercury, Jupiter)",
  romance: "tenderness and feeling at home together (Venus, Moon)",
  passion: "chemistry and heat (Mars, Venus, Pluto)",
  talk: "how easily you get each other (Mercury)",
  fun: "how much you light each other up (Jupiter, the Suns)",
  loyalty: "trust and staying power (the Moons, Saturn)",
  fated: "the meant-to-meet feeling (the North Node, Sun-Moon)",
  karmic: "old lessons and unfinished business (Saturn, the South Node)",
};

// ---- the reading, in segments ------------------------------------------------

function PairCards({ match }: { match: Match }) {
  return (
    <section className="flex flex-col gap-2.5" aria-label="The big four">
      <h2 className="m-0 font-display font-normal text-[clamp(1.4rem,2.2vw,1.8rem)] leading-none tracking-[0.04em] text-[#f6ffee]">The big four</h2>
      <div className="grid gap-3 grid-cols-1 min-[640px]:grid-cols-2 desk:grid-cols-4">
        {match.pairs.map((p, i) => {
          const ca = signColour(p.a.sign.name), cb = signColour(p.b.sign.name);
          return (
            <article key={p.label} data-glow className={`${fx.card} ${fx.calm} ${fx.deal} px-4 py-3.5 flex flex-col gap-2.5`} style={{ "--a": ca, "--b": cb, "--i": i } as CSSProperties}>
              <p className="m-0 microcap text-ink-3">{p.label}</p>
              <div className="flex items-center justify-between gap-2">
                <Side pt={p.a} colour={ca} />
                <span aria-hidden="true" className="text-ink-4 text-[13px]">
                  ×
                </span>
                <Side pt={p.b} colour={cb} right />
              </div>
              <p className="m-0 text-tiny leading-[1.5] text-ink-2">{p.text}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Side({ pt, colour, right = false }: { pt: { body: Body; sign: { name: string; glyph: string } }; colour: string; right?: boolean }) {
  return (
    <span className={`flex flex-col min-w-0 ${right ? "items-end text-right" : ""}`}>
      <span className="text-[22px] leading-none" style={{ color: colour, textShadow: `0 0 12px ${colour}` }}>
        <span style={{ color: BODY_COLOUR[pt.body] }}>{BODY_GLYPH[pt.body]}</span> {pt.sign.glyph}
      </span>
      <span className="mt-1 font-display text-[1.15rem] leading-none tracking-[0.04em] truncate" style={{ color: colour }}>
        {pt.sign.name}
      </span>
    </span>
  );
}

const GROUPS: { tone: "soft" | "hard" | "neutral"; title: string; sub: string }[] = [
  { tone: "soft", title: "Ease", sub: "trines and sextiles: what flows" },
  { tone: "hard", title: "Heat", sub: "squares and oppositions: friction and spark" },
  { tone: "neutral", title: "Fusion", sub: "conjunctions: where you blend" },
];
const PERSONAL: Body[] = ["sun", "moon", "mercury", "venus", "mars"];

function Contacts({ match }: { match: Match }) {
  const [all, setAll] = useState(false);
  const weight = (x: Contact) => (PERSONAL.includes(x.a) ? 1 : 0) + (PERSONAL.includes(x.b) ? 1 : 0);
  return (
    <section className="flex flex-col gap-2.5" aria-label="Where the charts touch">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 font-display font-normal text-[clamp(1.4rem,2.2vw,1.8rem)] leading-none tracking-[0.04em] text-[#f6ffee]">
          Where the charts touch <span className="font-mono text-small text-ink-3">{match.contacts.length}</span>
        </h2>
        {match.contacts.length > 18 && (
          <button type="button" onClick={() => setAll(!all)} className="rounded-full border border-[rgba(255,255,255,0.16)] bg-transparent px-3 py-1 text-tiny text-ink-2 hover:text-ink-1 cursor-pointer print:hidden">
            {all ? "Show the closest" : "Show all"}
          </button>
        )}
      </div>
      <div className="grid gap-3 grid-cols-1 desk:grid-cols-3 items-start">
        {GROUPS.map((g, gi) => {
          const tone = TONE_COLOUR[g.tone];
          const list = match.contacts.filter((x) => x.type.tone === g.tone).sort((p, q) => weight(q) - weight(p) || p.orb - q.orb);
          const shown = all ? list : list.slice(0, 6);
          return (
            <article key={g.tone} data-glow className={`${fx.card} ${fx.calm} ${fx.deal} px-4 py-3.5 flex flex-col gap-2`} style={{ "--a": tone, "--b": tone, "--i": gi } as CSSProperties}>
              <p className="m-0 flex items-baseline gap-2">
                <span className="font-display text-[1.5rem] leading-none tracking-[0.04em]" style={{ color: tone }}>
                  {g.title}
                </span>
                <span className="font-mono text-tiny text-ink-3">{list.length}</span>
              </p>
              <p className="m-0 text-micro text-ink-4">{g.sub}</p>
              {shown.length ? (
                <ul className="m-0 p-0 list-none flex flex-col gap-1">
                  {shown.map((x) => {
                    const feeds = x.feeds ? AXIS_LOOK[x.feeds] : null;
                    return (
                      <li key={`${x.a}${x.b}`} className="grid grid-cols-[3.4rem_minmax(0,1fr)_auto] items-center gap-2 rounded-[10px] px-2 py-1.5 hover:bg-[rgba(255,255,255,0.04)]">
                        <span aria-hidden="true" className="text-[15px] tracking-[0.06em] whitespace-nowrap">
                          <span style={{ color: BODY_COLOUR[x.a] }}>{BODY_GLYPH[x.a]}</span>
                          <span style={{ color: tone }}>{x.type.glyph}</span>
                          <span style={{ color: BODY_COLOUR[x.b] }}>{BODY_GLYPH[x.b]}</span>
                        </span>
                        <span className="text-tiny text-ink-2 leading-snug">{x.line}</span>
                        <span className="flex items-center gap-1.5 font-mono text-micro text-ink-4 whitespace-nowrap">
                          {feeds && <span aria-label={`feeds ${feeds.label}`} title={`Feeds ${feeds.label}`} className="w-2 h-2 rounded-full" style={{ background: feeds.colour, boxShadow: `0 0 6px ${feeds.colour}` }} />}
                          {x.orb.toFixed(1)}°
                        </span>
                      </li>
                    );
                  })}
                  {!all && list.length > shown.length && <li className="px-2 text-micro text-ink-4">+{list.length - shown.length} more</li>}
                </ul>
              ) : (
                <p className="m-0 text-tiny text-ink-3">None within orb.</p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function NumbersAndGifts({ match, a, b, da, db, ea, eb, exprNote, names }: { match: Match; a: Chart; b: Chart; da: DateNumbers; db: DateNumbers; ea: NameNumbers | null; eb: NameNumbers | null; exprNote: string; names: { a: string; b: string } }) {
  const lp = lifePathPair(da.lifePath, db.lifePath);
  const role = match.mode === "lovers" ? "venus" : "sun";
  const gift = (ch: Chart) => ch.points.find((p) => p.body === role)!;
  const rows = [
    { label: "Life paths", x: da.lifePath, y: db.lifePath, text: lp.text },
    ...(ea && eb ? [{ label: "Expression", x: ea.expression, y: eb.expression, text: lifePathPair(ea.expression, eb.expression).text }] : []),
    {
      label: "Personal years",
      x: da.personalYear,
      y: db.personalYear,
      text: da.personalYear === db.personalYear ? "The same year, the same weather: you are in step." : "Different years: one of you is starting something while the other is mid-cycle. Patience with the pace.",
    },
  ];
  return (
    <div className="grid gap-3 grid-cols-1 desk:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] items-stretch">
      <article data-glow className={`${fx.card} ${fx.calm} ${fx.deal} px-4 py-3.5 flex flex-col gap-2.5`} style={{ "--a": "#a2ff57", "--b": "#ffd447", "--i": 0 } as CSSProperties}>
        <h2 className="m-0 font-display font-normal text-[1.5rem] leading-none tracking-[0.04em] text-[#f6ffee]"># The numbers</h2>
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[4.6rem_minmax(0,1fr)] gap-3 items-start">
            <span className="flex flex-col">
              <span className="microcap text-ink-4">{r.label}</span>
              <span className="font-display text-[1.9rem] leading-none">
                <span className="text-primary">{r.x}</span>
                <span className="text-ink-4 text-[1.1rem]"> & </span>
                <span style={{ color: "#ff8fc8" }}>{r.y}</span>
              </span>
            </span>
            <span className="text-tiny leading-[1.5] text-ink-2">{r.text}</span>
          </div>
        ))}
        {!(ea && eb) && <p className="m-0 text-micro text-ink-4">{exprNote}</p>}
      </article>
      {[
        { who: names.a, ch: a, colour: "#a2ff57" },
        { who: names.b, ch: b, colour: "#ff8fc8" },
      ].map((s, i) => {
        const p = gift(s.ch);
        return (
          <article key={s.who + i} data-glow className={`${fx.card} ${fx.calm} ${fx.deal} px-4 py-3.5 flex flex-col gap-2`} style={{ "--a": s.colour, "--b": signColour(p.sign.name), "--i": i + 1 } as CSSProperties}>
            <p className="m-0 microcap" style={{ color: s.colour }}>
              What {s.who} brings
            </p>
            <p className="m-0 font-display text-[1.4rem] leading-none tracking-[0.04em]" style={{ color: signColour(p.sign.name) }}>
              {BODY_GLYPH[p.body]} {BODY_LABEL[p.body]} in {p.sign.name}
            </p>
            <p className="m-0 text-tiny leading-[1.5] text-ink-2">{SIGN_TEXT[p.sign.name]?.[role] ?? ""}</p>
          </article>
        );
      })}
    </div>
  );
}

/**
 * The whole board, once both people and the reading mode are set. `kept` is a
 * saved reading opened again from Reports: the same board deals in as when it
 * first dropped, with its mode fixed and Download and Remove in place of Save.
 */
export function CompatBoard({ match, a, b, da, db, ea, eb, exprNote = "Add both full names for the expression numbers.", names, zodiac, report, kept }: { match: Match; a: Chart; b: Chart; da: DateNumbers; db: DateNumbers; ea: NameNumbers | null; eb: NameNumbers | null; exprNote?: string; names: { a: string; b: string }; zodiac: string; report: Report; kept?: SavedActions }) {
  const [share, setShare] = useState<ShareFormat | null>(null);
  const card = useMemo(() => ({ match, names, zodiac }), [match, names, zodiac]);
  const tint = match.tier.level === 4 ? GOLD : MODE_LOOK[match.mode].c;
  return (
    <div className="flex flex-col gap-5" data-in="" onPointerMove={glowMove}>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        {kept ? <SavedMode mode={match.mode} savedOn={kept.savedOn} /> : <ModeSwitch mode={match.mode} />}
        <ShareBar mode={match.mode} report={report} onShare={setShare} kept={kept} />
      </div>
      {share && <CompatShare key={share} input={card} initial={share} tint={tint} onClose={() => setShare(null)} />}
      <div className="grid gap-4 grid-cols-1 desk:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] items-stretch">
        <MatchCard match={match} names={names} zodiac={zodiac} />
        <RadarCard key={match.mode} match={match} />
      </div>
      <PairCards match={match} />
      <Contacts match={match} />
      <NumbersAndGifts match={match} a={a} b={b} da={da} db={db} ea={ea} eb={eb} exprNote={exprNote} names={names} />
    </div>
  );
}
