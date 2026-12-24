"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { BODY_GLYPH, BODY_LABEL, type Body } from "@/lib/astro/ephemeris";
import { SIGNS, type Aspect, type Chart, type Zodiac } from "@/lib/astro/chart";
import { ORD, readChart, readTransits } from "@/lib/astro/bestie";
import { ANGLE_COLOUR, BODY_COLOUR, TONE_COLOUR, signColour } from "@/lib/astro/colours";
import { Rail, glowMove } from "./Spotlight";
import fx from "./astro.module.css";

const GLYPH: Record<string, string> = Object.fromEntries(SIGNS.map((s) => [s.name, s.glyph]));
const vars = (a: string, b: string) => ({ "--a": a, "--b": b }) as CSSProperties;
const NOTE = "Astrology is a tradition of interpretation, not a science. Read it like a friend’s take.";

/** The whole story in a few lines: small, lit down one edge in the chart's two main colours, folded to three lines until opened. */
function Synopsis({ text, from, to }: { text: string; from: string; to: string }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="relative overflow-hidden rounded-[16px] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] py-3 pl-5 pr-4">
      <span aria-hidden="true" className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: `linear-gradient(180deg, ${from}, ${to})`, boxShadow: `0 0 14px ${from}` }} />
      <div className="flex items-baseline justify-between gap-3">
        <p className="m-0 text-micro uppercase tracking-[0.2em]" style={{ color: from }}>
          ✦ Synopsis
        </p>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="bg-transparent border-0 p-0 text-micro text-ink-3 hover:text-ink-1 cursor-pointer">
          {open ? "Less" : "Read all"}
        </button>
      </div>
      <p className={`m-0 mt-1 text-tiny leading-[1.6] text-ink-2 ${open ? "" : "line-clamp-3"}`}>{text}</p>
    </section>
  );
}

/** The birth chart, read by a friend: the synopsis, the big three, then rails of planets, houses and pairings. */
export function ChartReading({ chart, zodiac, name }: { chart: Chart; zodiac: Zodiac; name: string }) {
  const r = useMemo(() => readChart(chart, zodiac, name), [chart, zodiac, name]);
  const sun = chart.points.find((p) => p.body === "sun")!;
  const moon = chart.points.find((p) => p.body === "moon")!;
  const BIG: Record<string, string> = { Sun: BODY_COLOUR.sun, Moon: BODY_COLOUR.moon, Ascendant: ANGLE_COLOUR };
  return (
    <div className="flex flex-col gap-6" onPointerMove={glowMove}>
      <Synopsis text={r.tea} from={signColour(sun.sign.name)} to={signColour(moon.sign.name)} />

      <div className="grid gap-3 min-[700px]:grid-cols-3" data-in="">
        {r.big.map((b, i) => {
          const who = b.label.split(" · ")[0];
          const sc = signColour(b.sign);
          return (
            <article key={b.label} data-glow className={`${fx.card} ${fx.deal} p-4 desk:p-5 min-h-[11rem] flex flex-col`} style={{ ...vars(BIG[who] ?? sc, sc), "--i": i } as CSSProperties}>
              <span aria-hidden="true" className={fx.mark}>
                {GLYPH[b.sign] ?? "✦"}
              </span>
              <p className="m-0 text-micro uppercase tracking-[0.18em]" style={{ color: BIG[who] ?? sc }}>
                {b.label}
              </p>
              <p className={`m-0 mt-2 font-display text-[clamp(1.9rem,3vw,2.6rem)] leading-none ${fx.grad}`}>{b.sign}</p>
              <p className="m-0 mt-3 text-tiny leading-[1.6] text-ink-1 max-w-[30ch]">{b.line}</p>
            </article>
          );
        })}
      </div>

      <Rail title="Your planets" count={r.planets.length}>
        {r.planets.map((p) => {
          const c = BODY_COLOUR[p.body];
          const sc = signColour(p.sign);
          return (
            <article key={p.body} data-glow className={`${fx.card} w-[17.5rem] p-4 flex flex-col`} style={vars(c, sc)}>
              <span aria-hidden="true" className={fx.mark}>
                {GLYPH[p.sign]}
              </span>
              <div className="flex items-center gap-2.5">
                <span aria-hidden="true" className="grid place-items-center w-11 h-11 rounded-full text-[24px] leading-none" style={{ color: c, background: `${c}1f`, boxShadow: `0 0 22px -4px ${c}, inset 0 0 0 1px ${c}55` }}>
                  {BODY_GLYPH[p.body]}
                </span>
                <div className="min-w-0">
                  <p className={`m-0 font-display text-[1.6rem] leading-none ${fx.grad}`}>
                    {BODY_LABEL[p.body]} in {p.sign}
                  </p>
                  <p className="m-0 mt-1 flex flex-wrap gap-1">
                    {p.house && (
                      <span className={fx.chip} style={{ "--c": sc } as CSSProperties}>
                        {ORD[p.house - 1]} house
                      </span>
                    )}
                    {p.retrograde && p.body !== "node" && (
                      <span className={fx.chip} style={{ "--c": "#ff8fa0" } as CSSProperties}>
                        ℞ retrograde
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <p className="m-0 mt-3 text-tiny leading-[1.6] text-ink-1">{p.line}</p>
              {p.house_line && <p className="m-0 mt-1.5 text-tiny leading-[1.55] text-ink-2">{p.house_line}</p>}
              {p.tip && (
                <p className="m-0 mt-auto pt-3 text-tiny font-medium" style={{ color: sc }}>
                  → {p.tip}
                </p>
              )}
            </article>
          );
        })}
      </Rail>

      {r.houses.length > 0 && (
        <Rail title="Your houses" count={12}>
          {r.houses.map((h) => {
            const sc = signColour(h.sign);
            const busy = h.planets.length > 0;
            const first = (h.planets[0] as Body | undefined) ?? null;
            return (
              <article key={h.n} data-glow className={`${fx.card} w-[14.5rem] p-4 flex flex-col ${busy ? "" : "opacity-75"}`} style={vars(first ? BODY_COLOUR[first] : "#f6ffee", sc)}>
                <span aria-hidden="true" className={fx.mark}>
                  {GLYPH[h.sign]}
                </span>
                <p className="m-0 flex items-baseline gap-2">
                  <span className={`font-display text-[2.6rem] leading-none ${fx.grad}`}>{ORD[h.n - 1]}</span>
                  <span className="text-micro uppercase tracking-[0.14em]" style={{ color: sc }}>
                    {GLYPH[h.sign]} {h.sign}
                  </span>
                </p>
                {busy && (
                  <p aria-label={h.planets.map((b) => BODY_LABEL[b]).join(", ")} className="m-0 mt-2 flex gap-1.5 text-[20px] leading-none">
                    {h.planets.map((b) => (
                      <span key={b} style={{ color: BODY_COLOUR[b], textShadow: `0 0 12px ${BODY_COLOUR[b]}` }}>
                        {BODY_GLYPH[b]}
                      </span>
                    ))}
                  </p>
                )}
                <p className="m-0 mt-2.5 text-tiny leading-[1.55] text-ink-1">{h.line}</p>
                {busy && (
                  <p className="m-0 mt-auto pt-3 text-tiny font-medium" style={{ color: sc }}>
                    → {h.tip}
                  </p>
                )}
              </article>
            );
          })}
        </Rail>
      )}

      {r.pairs.length > 0 && (
        <Rail title="Your tightest pairings" count={r.pairs.length}>
          {r.pairs.map((p) => (
            <PairCard key={`${p.aspect.a}${p.aspect.b}`} aspect={p.aspect} line={p.line} />
          ))}
        </Rail>
      )}
      <p className="m-0 text-micro text-ink-4">{NOTE}</p>
    </div>
  );
}

/** Two planets and the aspect between them: their colours either side, the aspect's glyph lit in its tone. */
function PairCard({ aspect: a, line, title, foot }: { aspect: Aspect; line: string; title?: string; foot?: string }) {
  const tone = TONE_COLOUR[a.type.tone] ?? TONE_COLOUR.neutral;
  return (
    <article data-glow className={`${fx.card} w-[18rem] p-4 flex flex-col`} style={vars(BODY_COLOUR[a.a], BODY_COLOUR[a.b])}>
      <p aria-hidden="true" className="m-0 flex items-center gap-3 text-[34px] leading-none">
        <span style={{ color: BODY_COLOUR[a.a], textShadow: `0 0 18px ${BODY_COLOUR[a.a]}` }}>{BODY_GLYPH[a.a]}</span>
        <span className="text-[22px]" style={{ color: tone, textShadow: `0 0 14px ${tone}` }}>
          {a.type.glyph}
        </span>
        <span style={{ color: BODY_COLOUR[a.b], textShadow: `0 0 18px ${BODY_COLOUR[a.b]}` }}>{BODY_GLYPH[a.b]}</span>
        <span className="ml-auto font-mono text-micro text-ink-3">{a.orb.toFixed(1)}°</span>
      </p>
      <p className={`m-0 mt-3 font-display text-[1.5rem] leading-none ${fx.grad}`}>{title ?? `${BODY_LABEL[a.a]} ${a.type.name.toLowerCase()} ${BODY_LABEL[a.b]}`}</p>
      <p className="m-0 mt-2.5 text-tiny leading-[1.6] text-ink-1">{line}</p>
      {foot && (
        <p className="m-0 mt-auto pt-3 text-tiny font-medium" style={{ color: tone }}>
          {foot}
        </p>
      )}
    </article>
  );
}

/** Today's sky over the chart, read by a friend: the synopsis, then a rail of what's touching what. */
export function TransitReading({ hits }: { hits: Aspect[] }) {
  const r = useMemo(() => readTransits(hits), [hits]);
  const first = r.lines[0]?.aspect;
  return (
    <div className="flex flex-col gap-6" onPointerMove={glowMove}>
      <Synopsis text={r.tea} from={first ? BODY_COLOUR[first.a] : "#a2ff57"} to={first ? BODY_COLOUR[first.b] : "#3ae1da"} />
      {r.lines.length > 0 && (
        <Rail title="What the sky is doing" count={r.lines.length}>
          {r.lines.map((l, i) => (
            <PairCard key={i} aspect={l.aspect} line={l.line} title={`${BODY_LABEL[l.aspect.a]} ${l.aspect.type.name.toLowerCase()} your ${BODY_LABEL[l.aspect.b]}`} foot={`→ ${l.tip} · lasts ${l.lasts}`} />
          ))}
        </Rail>
      )}
      <p className="m-0 text-micro text-ink-4">{NOTE}</p>
    </div>
  );
}
