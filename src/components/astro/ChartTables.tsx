"use client";

import type { CSSProperties, ReactNode } from "react";
import { BODY_GLYPH, BODY_LABEL, type Body } from "@/lib/astro/ephemeris";
import { ELEMENTS, ELEMENT_COLOUR, MODALITIES, SIGNS, degreeInSign, signOf, type Aspect, type Chart } from "@/lib/astro/chart";
import { ANGLE_COLOUR, BODY_COLOUR, TONE_COLOUR, signColour } from "@/lib/astro/colours";
import { sameFocus, type Focus, type OnFocus } from "@/lib/astro/spotlight";
import { pointer } from "./Spotlight";
import fx from "./astro.module.css";

type Pointing = { focus?: Focus | null; onFocus?: OnFocus; detail?: (f: Focus) => ReactNode };

const vars = (a: string, b: string) => ({ "--a": a, "--b": b }) as CSSProperties;

/** The order the placements read in: the Sun, then the Ascendant and Moon, the planets, the nodes, the Midheaven, Chiron, Lilith. */
const ORDER = ["sun", "asc", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "node", "snode", "mc", "chiron", "lilith"] as const;

export type PlacementRow = { key: string; f: Focus; glyph: string; name: string; colour: string; sign: string; deg: string; house: number | null; retro: boolean; alt: { sign: string; deg: string } | null };

/**
 * The placements in reading order (ORDER), each with its sign, degree and
 * house, and with `alt` (the chart in the sidereal zodiac) the sidereal sign
 * too. `sky` reads them as today's planets: no angles, no houses. Shared by
 * the list on screen and the printed chart, so the two always agree.
 */
export function placementRows(chart: Chart, alt: Chart | null = null, sky = false): PlacementRow[] {
  const byKey = new Map<string, PlacementRow>();
  const altOf = (lon: number | null | undefined) => (alt && lon !== null && lon !== undefined ? { sign: signOf(lon).name, deg: degreeInSign(lon) } : null);
  if (!sky && chart.ascendant !== null)
    byKey.set("asc", { key: "asc", f: { kind: "angle", angle: "asc" }, glyph: "AC", name: "Ascendant", colour: ANGLE_COLOUR, sign: signOf(chart.ascendant).name, deg: degreeInSign(chart.ascendant), house: chart.cusps ? 1 : null, retro: false, alt: altOf(alt?.ascendant) });
  if (!sky && chart.midheaven !== null)
    byKey.set("mc", { key: "mc", f: { kind: "angle", angle: "mc" }, glyph: "MC", name: "Midheaven", colour: ANGLE_COLOUR, sign: signOf(chart.midheaven).name, deg: degreeInSign(chart.midheaven), house: chart.cusps ? 10 : null, retro: false, alt: altOf(alt?.midheaven) });
  for (const p of chart.points) {
    byKey.set(p.body, {
      key: p.body,
      f: { kind: "body", body: p.body, sky: sky || undefined },
      glyph: BODY_GLYPH[p.body],
      name: BODY_LABEL[p.body],
      colour: BODY_COLOUR[p.body],
      sign: p.sign.name,
      deg: p.body === "moon" && chart.moonRange ? `${degreeInSign(chart.moonRange[0])}–${degreeInSign(chart.moonRange[1])}` : degreeInSign(p.longitude),
      house: sky ? null : p.house,
      retro: p.retrograde && p.body !== "node",
      alt: altOf(alt?.points.find((q) => q.body === p.body)?.longitude),
    });
  }
  return ORDER.map((k) => byKey.get(k)).filter((r): r is PlacementRow => !!r);
}

/**
 * Every body with its sign, degree and house, each row lit as a fusion of the
 * planet's colour and the sign's. Pointing at a row lights it on the wheel; a
 * click pins it there until another is picked or it is double-clicked.
 * `detail` draws what it means under the picked row (used on phones, where
 * there is no room beside the wheel). `sky` marks today's planets (transits).
 * With `alt` (the chart in the sidereal zodiac) each row shows both signs.
 */
export function Placements({ chart, alt = null, focus = null, onFocus, detail, sky = false }: Pointing & { chart: Chart; alt?: Chart | null; sky?: boolean }) {
  const rows = placementRows(chart, alt, sky);
  const chip = (sign: string, small = false) => (
    <span className={`${fx.chip} ${small ? "opacity-90" : ""}`} style={{ "--c": signColour(sign) } as CSSProperties}>
      <span aria-hidden="true">{GLYPH[sign]}</span>
      {sign}
    </span>
  );
  return (
    <>
      {alt && (
        <p className="m-0 mb-2 flex justify-end gap-3 text-micro uppercase tracking-[0.14em] text-ink-4">
          <span>Top: tropical</span>
          <span className="text-[#7ff0ea]">Under: sidereal</span>
        </p>
      )}
      <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
        {rows.map((r) => {
          const hot = sameFocus(focus, r.f) || (focus?.kind === "pattern" && focus.bodies.includes(r.key as Body));
          const sc = signColour(r.sign);
          return (
            <li key={r.key}>
              <button
                type="button"
                {...pointer(onFocus, r.f)}
                aria-pressed={hot}
                data-hot={hot ? "" : undefined}
                className={`${fx.row} w-full grid grid-cols-[2.1rem_minmax(0,1fr)_auto_3.9rem_1.7rem] items-center gap-2 px-2.5 py-[7px] text-left cursor-pointer text-inherit`}
                style={vars(r.colour, sc)}
              >
                <span aria-hidden="true" className="text-center text-[19px] leading-none font-semibold" style={{ color: r.colour, textShadow: `0 0 14px ${r.colour}` }}>
                  {r.glyph.length > 1 ? <span className="text-[11px] tracking-[0.06em]">{r.glyph}</span> : r.glyph}
                </span>
                <span className="min-w-0 truncate text-small text-ink-1">
                  {r.name}
                  {r.retro && <span className="ml-1 text-micro font-bold text-[#ff8fa0]">R</span>}
                </span>
                {r.alt ? (
                  <span className="flex flex-col items-end gap-1">
                    {chip(r.sign)}
                    {chip(r.alt.sign, true)}
                  </span>
                ) : (
                  chip(r.sign)
                )}
                <span className="font-mono text-tiny text-ink-2 text-right leading-tight">
                  {r.deg}
                  {r.alt && <span className="block mt-1 text-micro text-[#7ff0ea]">{r.alt.deg}</span>}
                </span>
                <span className="grid place-items-center w-6 h-6 rounded-full border border-[rgba(255,255,255,0.14)] font-mono text-micro text-ink-2">{r.house ?? "·"}</span>
              </button>
              {hot && detail && <div className="desk:hidden mt-1.5">{detail(r.f)}</div>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

const GLYPH: Record<string, string> = Object.fromEntries(SIGNS.map((s) => [s.name, s.glyph]));

/**
 * The aspects as fusion chips, tightest first: the two planets' colours either
 * side, the aspect's glyph in its tone between. `between` reads the first body
 * as today's sky (transits).
 */
/**
 * The aspect list. Hovering a row lights it on the wheel; clicking (or
 * tapping) opens its plain-words explainer right under it, and clicking again
 * closes it. `open` is the clicked (pinned) one.
 */
export function Aspects({ aspects, between = false, empty = "No aspects within orb.", focus = null, open = null, onFocus, detail }: Pointing & { aspects: Aspect[]; between?: boolean; empty?: string; open?: Focus | null }) {
  if (aspects.length === 0) return <p className="m-0 text-small text-ink-3">{empty}</p>;
  return (
    <ul className="m-0 p-0 list-none grid gap-2 items-start min-[560px]:grid-cols-2 min-[1100px]:grid-cols-3">
      {aspects.map((a) => {
        const f: Focus = { kind: "aspect", a: a.a, b: a.b, between: between || undefined };
        const hot = sameFocus(focus, f);
        const isOpen = sameFocus(open, f) && !!detail;
        const tone = TONE_COLOUR[a.type.tone] ?? TONE_COLOUR.neutral;
        const id = `aspect-${between ? "sky-" : ""}${a.a}-${a.b}`;
        return (
          <li key={`${a.a}${a.b}`} className="flex flex-col">
            <button
              type="button"
              {...pointer(onFocus, f)}
              onClick={() => onFocus?.(f, isOpen ? "drop" : "pick")}
              aria-expanded={isOpen}
              aria-controls={isOpen ? id : undefined}
              data-hot={hot ? "" : undefined}
              className={`${fx.row} w-full flex items-center gap-2.5 px-3 py-2 text-left cursor-pointer text-inherit ${a.type.tone === "minor" ? "opacity-70" : ""}`}
              style={vars(BODY_COLOUR[a.a], BODY_COLOUR[a.b])}
            >
              <span aria-hidden="true" className="shrink-0 flex items-center gap-1 text-[18px] leading-none">
                <span style={{ color: BODY_COLOUR[a.a] }}>{BODY_GLYPH[a.a]}</span>
                <span className="text-[14px]" style={{ color: tone, textShadow: `0 0 10px ${tone}` }}>
                  {a.type.glyph}
                </span>
                <span style={{ color: BODY_COLOUR[a.b] }}>{BODY_GLYPH[a.b]}</span>
              </span>
              <span className="min-w-0 flex-1 text-tiny leading-snug text-ink-1">
                {between ? "Today’s " : ""}
                {BODY_LABEL[a.a]} <span style={{ color: tone }}>{a.type.name.toLowerCase()}</span> {between ? "your " : ""}
                {BODY_LABEL[a.b]}
              </span>
              <span className="shrink-0 font-mono text-micro text-ink-3">{a.orb.toFixed(1)}°</span>
              <span aria-hidden="true" className={`shrink-0 text-micro text-ink-4 transition-transform duration-200 motion-reduce:transition-none ${isOpen ? "rotate-90" : ""}`}>
                ›
              </span>
            </button>
            {isOpen && (
              <div id={id} className="mt-1.5">
                {detail(f)}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Elements (in their colours) and modalities as glowing bars. */
export function Balance({ chart }: { chart: Chart }) {
  const eMax = Math.max(1, ...ELEMENTS.map((e) => chart.elements[e]));
  const mMax = Math.max(1, ...MODALITIES.map((m) => chart.modalities[m]));
  const bar = (v: number, max: number, c: string) => ({ width: `${Math.max(4, (100 * v) / max)}%`, background: `linear-gradient(90deg, ${c}55, ${c})`, boxShadow: `0 0 12px ${c}88` });
  const MODE_COLOUR: Record<string, string> = { Cardinal: "#f6ffee", Fixed: "#9cc8ff", Mutable: "#5cf2a0" };
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-small">
      {[
        { list: ELEMENTS, get: (k: string) => chart.elements[k as (typeof ELEMENTS)[number]], max: eMax, colour: (k: string) => ELEMENT_COLOUR[k] },
        { list: MODALITIES, get: (k: string) => chart.modalities[k as (typeof MODALITIES)[number]], max: mMax, colour: (k: string) => MODE_COLOUR[k] },
      ].map((g, gi) => (
        <dl key={gi} className="m-0 flex flex-col gap-2">
          {g.list.map((k) => (
            <div key={k}>
              <dt className="flex justify-between text-tiny">
                <span style={{ color: g.colour(k) }}>{k}</span>
                <span className="font-mono text-ink-2">{g.get(k)}</span>
              </dt>
              <dd className="m-0 mt-1 h-[6px] rounded-full bg-[rgba(255,255,255,0.06)] overflow-hidden">
                <div className="h-full rounded-full" style={bar(g.get(k), g.max, g.colour(k))} />
              </dd>
            </div>
          ))}
        </dl>
      ))}
    </div>
  );
}
