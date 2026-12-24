"use client";

import { useMemo, type CSSProperties } from "react";
import { BODY_GLYPH, BODY_LABEL, type Body } from "@/lib/astro/ephemeris";
import { aspectsBetween, computeChart, type Aspect, type Chart } from "@/lib/astro/chart";
import { readTransits, SIGN_VIBE } from "@/lib/astro/bestie";
import { BODY_COLOUR, GOLD, TONE_COLOUR, signColour } from "@/lib/astro/colours";
import { sameFocus, type Focus, type OnFocus } from "@/lib/astro/spotlight";
import { glowMove, pointer } from "./Spotlight";
import fx from "./astro.module.css";

/*
 * Transits, explained for someone who has never read a chart: what a transit
 * is in three steps, then what is touching you now sorted by how long it
 * lasts (a chapter, this week, today), each saying whether it's building or
 * fading, then today's sky planet by planet in plain words.
 */

const SLOW: Body[] = ["jupiter", "saturn", "uranus", "neptune", "pluto", "node"];
const FAST: Body[] = ["sun", "mercury", "venus", "mars"];

/** What each moving planet colours, in two or three words. */
const TOPIC: Partial<Record<Body, string>> = {
  sun: "The vibe",
  moon: "Moods",
  mercury: "Talk and plans",
  venus: "Love and money",
  mars: "Energy and drive",
  jupiter: "Luck and growth",
  saturn: "Work and limits",
  uranus: "Change",
  neptune: "Dreams",
  pluto: "Power",
  node: "Fate",
  chiron: "Old hurts",
};

const TONE_WORD = { soft: "Easy flow", hard: "Pushing you", neutral: "Head-on" } as const;

const STEPS = [
  { n: "1", glyph: "◎", tint: "#a2ff57", title: "Your chart", line: "The sky the moment you were born. It never changes. (The outer ring.)" },
  { n: "2", glyph: "↻", tint: "#3ae1da", title: "Today’s sky", line: "The planets kept moving. This is where they are now. (The inner ring.)" },
  { n: "3", glyph: "⚡︎", tint: GOLD, title: "Transits", line: "When a moving planet lines up with one of yours, that part of your life lights up." },
];

export function SkyGuide({ natal, now, hits, focus, onFocus }: { natal: Chart; now: Chart; hits: Aspect[]; focus: Focus | null; onFocus: OnFocus }) {
  // six hours on, to tell a transit that is building from one that is fading
  const later = useMemo(() => {
    const soon = computeChart({ ...now.input, when: new Date(now.input.when.getTime() + 6 * 3600000) });
    return aspectsBetween(soon.points, natal.points);
  }, [now, natal]);
  const read = useMemo(() => readTransits(hits), [hits]);
  const groups = [
    { key: "chapter", title: "This chapter", sub: "slow planets: months to years", list: read.lines.filter((l) => SLOW.includes(l.aspect.a)) },
    { key: "week", title: "This week", sub: "Sun, Mercury, Venus, Mars: days", list: read.lines.filter((l) => FAST.includes(l.aspect.a)) },
    { key: "today", title: "Today", sub: "the Moon: hours", list: read.lines.filter((l) => l.aspect.a === "moon") },
  ].filter((g) => g.list.length);
  const trend = (a: Aspect) => {
    const next = later.find((x) => x.a === a.a && x.b === a.b && x.type.name === a.type.name);
    if (!next) return "fading";
    return next.orb < a.orb ? "building" : "fading";
  };
  const sky = now.points.filter((p) => TOPIC[p.body]);

  return (
    <div className="flex flex-col gap-5" data-in="" onPointerMove={glowMove}>
      {/* what a transit is, in three steps */}
      <ol className="m-0 p-0 list-none grid gap-2 grid-cols-1 min-[700px]:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.n} data-glow className={`${fx.card} ${fx.deal} flex items-start gap-3 px-4 py-3`} style={{ "--a": s.tint, "--b": s.tint, "--i": i } as CSSProperties}>
            <span aria-hidden="true" className="grid place-items-center shrink-0 w-10 h-10 rounded-full border text-[18px]" style={{ color: s.tint, borderColor: `${s.tint}88`, background: `${s.tint}14`, textShadow: `0 0 12px ${s.tint}` }}>
              {s.glyph}
            </span>
            <span className="min-w-0">
              <span className="block text-small font-semibold" style={{ color: s.tint }}>
                <span className="font-mono text-ink-4 mr-1.5">{s.n}</span>
                {s.title}
              </span>
              <span className="block mt-0.5 text-tiny leading-[1.45] text-ink-2">{s.line}</span>
            </span>
          </li>
        ))}
      </ol>

      {/* what's touching you, by how long it lasts */}
      <section className="flex flex-col gap-3">
        <h2 className="m-0 font-display font-normal text-[clamp(1.5rem,2.6vw,2.1rem)] leading-none tracking-[0.04em] text-[#f6ffee]">
          What’s touching you {read.lines.length ? <span className="font-mono text-small text-primary">{read.lines.length}</span> : null}
        </h2>
        {!groups.length && <p className="m-0 text-small text-ink-2">Quiet sky: nothing is lined up with your chart closely right now. Good day to just live.</p>}
        {groups.map((g) => (
          <div key={g.key} className="flex flex-col gap-2">
            <p className="m-0 flex items-baseline gap-2">
              <span className="microcap text-ink-1">{g.title}</span>
              <span className="text-micro text-ink-4">{g.sub}</span>
            </p>
            <div className="grid gap-2.5 grid-cols-1 min-[700px]:grid-cols-2 desk:grid-cols-3">
              {g.list.map((l, i) => {
                const a = l.aspect;
                const f: Focus = { kind: "aspect", a: a.a, b: a.b, between: true };
                const tone = TONE_COLOUR[a.type.tone] ?? TONE_COLOUR.neutral;
                const t = trend(a);
                return (
                  <button
                    key={`${a.a}${a.b}${a.type.name}`}
                    type="button"
                    data-glow
                    data-hot={sameFocus(focus, f) ? "" : undefined}
                    {...pointer(onFocus, f)}
                    className={`${fx.card} ${fx.deal} text-left cursor-pointer text-inherit px-4 py-3 flex flex-col gap-1.5`}
                    style={{ "--a": BODY_COLOUR[a.a], "--b": BODY_COLOUR[a.b], "--i": i } as CSSProperties}
                  >
                    <span className="flex items-center gap-2 text-[20px] leading-none font-semibold">
                      <span style={{ color: BODY_COLOUR[a.a], textShadow: `0 0 12px ${BODY_COLOUR[a.a]}` }}>{BODY_GLYPH[a.a]}</span>
                      <span className="text-[16px]" style={{ color: tone }}>
                        {a.type.glyph}
                      </span>
                      <span style={{ color: BODY_COLOUR[a.b], textShadow: `0 0 12px ${BODY_COLOUR[a.b]}` }}>{BODY_GLYPH[a.b]}</span>
                      <span className="ml-auto flex gap-1.5">
                        <span className="rounded-full border px-2 py-[2px] text-[10px] font-semibold uppercase tracking-[0.1em]" style={{ color: tone, borderColor: `${tone}77` }}>
                          {TONE_WORD[l.tone]}
                        </span>
                        <span className="rounded-full border border-[rgba(255,255,255,0.14)] px-2 py-[2px] text-[10px] uppercase tracking-[0.1em] text-ink-3" title={t === "building" ? "Getting closer to exact" : "Moving apart"}>
                          {t === "building" ? "↗ building" : "↘ fading"}
                        </span>
                      </span>
                    </span>
                    <span className="text-small font-semibold text-ink-1">
                      {BODY_LABEL[a.a]} {a.type.name.toLowerCase()} your {BODY_LABEL[a.b]}
                    </span>
                    <span className="text-tiny leading-[1.5] text-ink-2">{l.line}</span>
                    <span className="text-tiny font-medium" style={{ color: BODY_COLOUR[a.a] }}>
                      → {l.tip} <span className="text-ink-4 font-normal">· lasts {l.lasts}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      {/* today's sky, planet by planet, in plain words */}
      <section className="flex flex-col gap-2.5">
        <h2 className="m-0 font-display font-normal text-[clamp(1.5rem,2.6vw,2.1rem)] leading-none tracking-[0.04em] text-[#f6ffee]">The sky right now</h2>
        <div className="grid gap-2 grid-cols-2 min-[700px]:grid-cols-3 desk:grid-cols-4">
          {sky.map((p, i) => {
            const f: Focus = { kind: "body", body: p.body, sky: true };
            const sc = signColour(p.sign.name);
            return (
              <button
                key={p.body}
                type="button"
                data-glow
                data-hot={sameFocus(focus, f) ? "" : undefined}
                {...pointer(onFocus, f)}
                className={`${fx.card} ${fx.deal} text-left cursor-pointer text-inherit px-3 py-2.5`}
                style={{ "--a": BODY_COLOUR[p.body], "--b": sc, "--i": i } as CSSProperties}
              >
                <span className="flex items-center gap-1.5 text-tiny font-semibold">
                  <span aria-hidden="true" className="text-[17px]" style={{ color: BODY_COLOUR[p.body], textShadow: `0 0 10px ${BODY_COLOUR[p.body]}` }}>
                    {BODY_GLYPH[p.body]}
                  </span>
                  <span className="text-ink-1">{BODY_LABEL[p.body]}</span>
                  <span style={{ color: sc }}>
                    {p.sign.glyph} {p.sign.name}
                  </span>
                  {p.retrograde && p.body !== "node" && (
                    <span className="ml-auto rounded-full border border-[rgba(255,143,160,0.5)] px-1.5 text-[9px] font-bold text-[#ff8fa0]" title="Retrograde: looks like it's moving backwards, a time to review">
                      R
                    </span>
                  )}
                </span>
                <span className="block mt-1 text-micro leading-[1.45] text-ink-3">
                  <span className="text-ink-2">{TOPIC[p.body]}:</span> {SIGN_VIBE[p.sign.name].split(",").slice(0, 2).join(",")}
                  {p.retrograde && p.body !== "node" ? ". Looking back, not forward." : "."}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
