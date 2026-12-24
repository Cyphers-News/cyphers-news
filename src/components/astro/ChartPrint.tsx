"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { ELEMENTS, MODALITIES, SIGNS, degreeInSign, signOf, type Aspect, type Chart, type Zodiac } from "@/lib/astro/chart";
import { BODY_GLYPH, BODY_LABEL } from "@/lib/astro/ephemeris";
import { ORD, readChart, readTransits } from "@/lib/astro/bestie";
import { findPatterns } from "@/lib/astro/patterns";
import { ChartWheel } from "./ChartWheel";
import { SquareChart, type SquareStyle } from "./SquareChart";
import { placementRows } from "./ChartTables";
import p from "./chart-print.module.css";

/*
 * The chart and the reading on paper. Each is a plain light page of its own,
 * kept under <body> beside the site and drawn only for the moment of
 * printing; globals.css (the rule the tarot reading prints by) hides
 * everything else on paper while <html> carries .printing-sheet. So the
 * printout is the wheel and the tables on white, never the site's chrome,
 * the rails that scroll sideways or the dark cards.
 */

export type Sheet = "chart" | "reading";

const GLYPH: Record<string, string> = Object.fromEntries(SIGNS.map((s) => [s.name, s.glyph]));
const NOTE = "Astrology is a tradition of interpretation, not a science. Read it like a friend’s take.";

/** The face names next/font gave the site, handed to the sheet (it sits outside the site wrapper that declares them). */
function fontNames(): CSSProperties {
  const css = getComputedStyle(document.querySelector(".site") ?? document.body);
  const out: Record<string, string> = {};
  for (const k of ["--font-bebas", "--font-montserrat", "--font-roboto-mono"]) {
    const v = css.getPropertyValue(k).trim();
    if (v) out[k] = v;
  }
  return out as CSSProperties;
}

/**
 * Prints one sheet: draws it (synchronously, so it is on the page before the
 * dialog opens), marks the page as printing a sheet, opens the print dialog,
 * and takes it all away again once the dialog closes.
 */
export function usePrintSheet() {
  const [sheet, setSheet] = useState<{ which: Sheet; fonts: CSSProperties } | null>(null);
  // leaving the page mid-print must not leave the rest of the site hidden from the next printout
  useEffect(() => () => document.documentElement.classList.remove("printing-sheet"), []);
  const print = (which: Sheet) => {
    const html = document.documentElement;
    flushSync(() => setSheet({ which, fonts: fontNames() }));
    html.classList.add("printing-sheet");
    const done = () => {
      html.classList.remove("printing-sheet");
      setSheet(null);
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    window.print();
  };
  return { sheet: sheet?.which ?? null, fonts: sheet?.fonts, print };
}

/** The page that goes on paper, under <body>; shown only while it is being printed. */
export function PrintSheet({ fonts, children }: { fonts?: CSSProperties; children: ReactNode }) {
  return createPortal(
    <div className="print-root" data-on="" aria-hidden="true">
      <div className={p.paper} style={fonts}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Whose chart, when and where: the top of either sheet. */
export type SheetHead = { kicker: string; title: string; sub: string };

function Head({ head, children }: { head: SheetHead; children?: ReactNode }) {
  return (
    <header>
      <p className={p.kicker}>Cyphers · {head.kicker}</p>
      <h1 className={p.title}>{head.title}</h1>
      <p className={p.sub}>{head.sub}</p>
      {children}
    </header>
  );
}

function Foot({ extra }: { extra?: string }) {
  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <p className={p.foot}>
      Printed from cyphers.news on {today}.{extra ? ` ${extra}` : ""} {NOTE}
    </p>
  );
}

/** Sun, Ascendant, Moon (the Vedic chart leads with the Lagna), each with its sign and degree. */
function bigThree(chart: Chart, zodiac: Zodiac) {
  const sun = chart.points.find((x) => x.body === "sun")!;
  const moon = chart.points.find((x) => x.body === "moon")!;
  const items: { label: string; sign: string; deg: string | null }[] = [
    { label: "Sun", sign: sun.sign.name, deg: degreeInSign(sun.longitude) },
    chart.moonRange && Math.floor(chart.moonRange[0] / 30) !== Math.floor(chart.moonRange[1] / 30)
      ? { label: "Moon", sign: `${signOf(chart.moonRange[0]).name} or ${signOf(chart.moonRange[1]).name}`, deg: null }
      : { label: "Moon", sign: moon.sign.name, deg: degreeInSign(moon.longitude) },
  ];
  if (chart.ascendant !== null) {
    const asc = { label: zodiac === "sidereal" ? "Lagna" : "Ascendant", sign: signOf(chart.ascendant).name, deg: degreeInSign(chart.ascendant) };
    if (zodiac === "sidereal") items.unshift(asc);
    else items.splice(1, 0, asc);
  }
  return items;
}

function AspectTable({ list, between }: { list: Aspect[]; between: boolean }) {
  return (
    <table className={p.table}>
      <thead>
        <tr>
          <th aria-hidden="true" />
          <th>{between ? "Today’s sky to your chart" : "Planets"}</th>
          <th>Orb</th>
        </tr>
      </thead>
      <tbody>
        {list.map((a) => (
          <tr key={`${a.a}${a.b}`}>
            <td className={p.glyph}>
              {BODY_GLYPH[a.a]} {a.type.glyph} {BODY_GLYPH[a.b]}
            </td>
            <td>
              {between ? "Today’s " : ""}
              {BODY_LABEL[a.a]} <span className={a.type.tone === "soft" ? p.soft : a.type.tone === "hard" ? p.hard : undefined}>{a.type.name.toLowerCase()}</span> {between ? "your " : ""}
              {BODY_LABEL[a.b]}
            </td>
            <td className={p.num}>{a.orb.toFixed(1)}°</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * The chart on paper: who and when, the big three, the drawing (the wheel or
 * the Vedic square, as on screen) in ink on white with a key under it, the
 * balance and any big patterns; then, on a page of their own, every
 * placement and every aspect.
 */
export function ChartPaper({
  head,
  chart,
  alt,
  sky,
  between,
  zodiac,
  shape,
}: {
  head: SheetHead;
  chart: Chart;
  alt: Chart | null;
  sky: Chart | null;
  between: Aspect[];
  zodiac: Zodiac;
  shape: "wheel" | SquareStyle;
}) {
  const transits = !!sky;
  const rows = placementRows(chart, alt);
  const aspects = transits ? between : chart.aspects;
  const patterns = transits ? [] : findPatterns(chart).slice(0, 6);
  const half = Math.ceil(aspects.length / 2);
  return (
    <>
      <Head head={head}>
        <p className={p.big}>
          {bigThree(chart, zodiac).map((t) => (
            <span key={t.label}>
              {t.label} in <b>{t.sign}</b>
              {t.deg && <span className={p.num}> {t.deg}</span>}
            </span>
          ))}
        </p>
      </Head>

      <div className={p.figure}>{shape === "wheel" ? <ChartWheel chart={chart} overlay={sky} alt={alt} size={2000} paper /> : <SquareChart chart={chart} style={shape} size={2000} paper />}</div>
      <p className={p.legend}>
        {shape === "wheel" ? (
          <>
            {transits ? (
              <>
                Outer ring: you at birth. <span className={p.sky}>Inner ring: the sky</span>.{" "}
              </>
            ) : alt ? (
              <>The inner ring is the sidereal zodiac. </>
            ) : null}
            {!transits && (
              <>
                <span className={p.soft}>Blue lines flow</span>, <span className={p.hard}>red lines rub</span>, grey lines fuse. R means retrograde.
              </>
            )}
          </>
        ) : shape === "north" ? (
          "North Indian square: the top diamond is the 1st house, the lagna. The number in each house is its sign (1 is Aries)."
        ) : (
          "South Indian square: the signs stay put, Pisces top left. The box with the slash is the lagna."
        )}
      </p>

      <section className={p.section}>
        <h2 className={p.h2}>Balance</h2>
        <p>
          {ELEMENTS.map((e) => `${e} ${chart.elements[e]}`).join(" · ")}. {MODALITIES.map((m) => `${m} ${chart.modalities[m]}`).join(" · ")}.
        </p>
      </section>

      {patterns.length > 0 && (
        <section className={p.section}>
          <h2 className={p.h2}>Big patterns</h2>
          <div className={p.cols}>
            {patterns.map((x) => (
              <div key={x.id} className={p.item}>
                <p className={p.itemTitle}>
                  {x.name}
                  {x.sign ? ` · ${x.sign}` : ""} <span className={p.glyph}>{x.bodies.map((b) => BODY_GLYPH[b]).join(" ")}</span>
                </p>
                <p className={p.meta}>{x.nick}</p>
                <p className={p.line}>{x.says}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className={`${p.section} ${p.newPage}`}>
        <h2 className={p.h2}>Placements</h2>
        <table className={p.table}>
          <thead>
            <tr>
              <th aria-hidden="true" />
              <th>Point</th>
              {alt ? (
                <>
                  <th>Tropical</th>
                  <th>Sidereal</th>
                </>
              ) : (
                <>
                  <th>Sign</th>
                  <th>Degree</th>
                </>
              )}
              <th>House</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td className={p.glyph}>{r.glyph.length > 1 ? <span className={p.small}>{r.glyph}</span> : r.glyph}</td>
                <td>
                  {r.name}
                  {r.retro && <span className={p.retro}>R</span>}
                </td>
                {r.alt ? (
                  <>
                    <td>
                      {GLYPH[r.sign]} {r.sign} <span className={p.num}>{r.deg}</span>
                    </td>
                    <td>
                      {GLYPH[r.alt.sign]} {r.alt.sign} <span className={p.num}>{r.alt.deg}</span>
                    </td>
                  </>
                ) : (
                  <>
                    <td>
                      {GLYPH[r.sign]} {r.sign}
                    </td>
                    <td className={p.num}>{r.deg}</td>
                  </>
                )}
                <td className={p.num}>{r.house ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={p.section}>
        <h2 className={p.h2}>
          {transits ? "Transit aspects" : "Aspects"} <span className={p.num}>{aspects.length}</span>
        </h2>
        {aspects.length === 0 ? (
          <p>{transits ? "Nothing within orb on this date." : "No aspects within orb."}</p>
        ) : aspects.length > 12 ? (
          <div className={p.split}>
            <AspectTable list={aspects.slice(0, half)} between={transits} />
            <AspectTable list={aspects.slice(half)} between={transits} />
          </div>
        ) : (
          <AspectTable list={aspects} between={transits} />
        )}
      </section>

      <Foot extra={`Positions from the astronomy-engine ephemeris${zodiac === "sidereal" || alt ? `; sidereal by the Lahiri ayanamsa, ${chart.ayanamsa.toFixed(2)}°` : ""}.`} />
    </>
  );
}

/**
 * The reading on paper: the whole-chart reading (or, for transits, the
 * sky's), every card of the rails laid out in two columns so nothing is
 * hidden off the side of the page.
 */
export function ReadingPaper({ head, chart, zodiac, name, hits }: { head: SheetHead; chart: Chart; zodiac: Zodiac; name: string; hits: Aspect[] | null }) {
  if (hits) {
    const r = readTransits(hits);
    return (
      <>
        <Head head={head} />
        <p className={p.tea}>{r.tea}</p>
        {r.lines.length > 0 && (
          <section className={p.section}>
            <h2 className={p.h2}>What the sky is doing</h2>
            <div className={p.cols}>
              {r.lines.map((l, i) => (
                <div key={i} className={p.item}>
                  <p className={p.itemTitle}>
                    {BODY_LABEL[l.aspect.a]} {l.aspect.type.name.toLowerCase()} your {BODY_LABEL[l.aspect.b]}
                  </p>
                  <p className={p.meta}>
                    <span className={p.num}>{l.aspect.orb.toFixed(1)}°</span> · lasts {l.lasts}
                  </p>
                  <p className={p.line}>{l.line}</p>
                  <p className={p.tip}>→ {l.tip}</p>
                </div>
              ))}
            </div>
          </section>
        )}
        <Foot />
      </>
    );
  }

  const r = readChart(chart, zodiac, name);
  const patterns = findPatterns(chart).slice(0, 6);
  return (
    <>
      <Head head={head} />
      <p className={p.tea}>{r.tea}</p>

      <section className={p.section}>
        <h2 className={p.h2}>The big three</h2>
        <div className={p.three}>
          {r.big.map((b) => (
            <div key={b.label}>
              <p className={p.meta}>{b.label}</p>
              <p className={p.threeSign}>{b.sign}</p>
              <p className={p.line}>{b.line}</p>
            </div>
          ))}
        </div>
      </section>

      {patterns.length > 0 && (
        <section className={p.section}>
          <h2 className={p.h2}>Big patterns</h2>
          <div className={p.cols}>
            {patterns.map((x) => (
              <div key={x.id} className={p.item}>
                <p className={p.itemTitle}>
                  {x.name}
                  {x.sign ? ` · ${x.sign}` : ""}
                </p>
                <p className={p.meta}>{x.nick}</p>
                <p className={p.line}>{x.says}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className={p.section}>
        <h2 className={p.h2}>Your planets</h2>
        <div className={p.cols}>
          {r.planets.map((x) => (
            <div key={x.body} className={p.item}>
              <p className={p.itemTitle}>
                <span className={p.glyph}>{BODY_GLYPH[x.body]}</span> {BODY_LABEL[x.body]} in {x.sign}
              </p>
              {(x.house || (x.retrograde && x.body !== "node")) && <p className={p.meta}>{[x.house ? `${ORD[x.house - 1]} house` : null, x.retrograde && x.body !== "node" ? "retrograde" : null].filter(Boolean).join(" · ")}</p>}
              <p className={p.line}>{x.line}</p>
              {x.house_line && <p className={p.line}>{x.house_line}</p>}
              {x.tip && <p className={p.tip}>→ {x.tip}</p>}
            </div>
          ))}
        </div>
      </section>

      {r.houses.length > 0 && (
        <section className={p.section}>
          <h2 className={p.h2}>Your houses</h2>
          <div className={p.cols}>
            {r.houses.map((h) => (
              <div key={h.n} className={p.item}>
                <p className={p.itemTitle}>
                  {ORD[h.n - 1]} house · {GLYPH[h.sign]} {h.sign}
                </p>
                {h.planets.length > 0 && <p className={p.meta}>{h.planets.map((b) => BODY_LABEL[b]).join(", ")}</p>}
                <p className={p.line}>{h.line}</p>
                {h.planets.length > 0 && <p className={p.tip}>→ {h.tip}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {r.pairs.length > 0 && (
        <section className={p.section}>
          <h2 className={p.h2}>Your tightest pairings</h2>
          <div className={p.cols}>
            {r.pairs.map((x) => (
              <div key={`${x.aspect.a}${x.aspect.b}`} className={p.item}>
                <p className={p.itemTitle}>
                  {BODY_LABEL[x.aspect.a]} {x.aspect.type.name.toLowerCase()} {BODY_LABEL[x.aspect.b]}
                </p>
                <p className={p.meta}>
                  <span className={p.num}>{x.aspect.orb.toFixed(1)}°</span> from exact
                </p>
                <p className={p.line}>{x.line}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      <Foot />
    </>
  );
}
