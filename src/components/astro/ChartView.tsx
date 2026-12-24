"use client";

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { aspectsBetween, computeChart, degreeInSign, SIGNS, signOf, type Chart, type HouseSystem, type Zodiac } from "@/lib/astro/chart";
import { chartFor } from "@/lib/astro/from-birth";
import { ORD } from "@/lib/astro/bestie";
import { BODY_GLYPH, BODY_LABEL } from "@/lib/astro/ephemeris";
import { ANGLE_COLOUR, BODY_COLOUR, GOLD, TONE_COLOUR, signColour } from "@/lib/astro/colours";
import { findPatterns } from "@/lib/astro/patterns";
import { sameFocus, type Focus, type OnFocus } from "@/lib/astro/spotlight";
import { useBirthSync } from "@/lib/legacy/birth-sync";
import { SyncLine } from "@/components/legacy/ui";
import { Tabs } from "@/components/community/ui";
import { miniBtn, primaryBtn } from "@/components/form-styles";
import { AstroStrip } from "./AstroStrip";
import { BirthCard, birthLine } from "./BirthForm";
import { ChartWheel } from "./ChartWheel";
import { SquareChart, type SquareStyle } from "./SquareChart";
import { ChartReading, TransitReading } from "./BestieReading";
import { Aspects, Balance, Placements } from "./ChartTables";
import { PeoplePanel, PersonBadge } from "./PeoplePanel";
import { Spotlight, glowMove, pointer } from "./Spotlight";
import { SkyGuide } from "./SkyGuide";
import { useMyAvatar } from "./my-avatar";
import { TopicReadings } from "./TopicReadings";
import { chartFileName, figurePng, figureSvg } from "./chart-export";
import { chartPage, pagePng, pageText, readingPage } from "./sheet-export";
import { DownloadPreview, type Kind, type Made } from "@/components/export/DownloadPreview";
import { usePathname, useSearchParams } from "next/navigation";
import { birth, birthComplete, people, setZodiac, useHydrated, usePeople, useStoreBirth, useViewing, useZodiacView, type Birth, type ZodiacView } from "./birth-store";
import fx from "./astro.module.css";

/**
 * "chart" opens on the zodiac the member chose last; "tropical" and
 * "sidereal" (the old addresses) open on that zodiac and remember it;
 * "transits" lays today's sky over the chart in the chosen zodiac.
 */
type Mode = "chart" | "tropical" | "sidereal" | "transits";
/** Chart: everything on one stage. Wheel: the drawing on its own, giant, to click round. Reading: the words. */
type View = "chart" | "wheel" | "reading";
type Shape = "wheel" | SquareStyle;

const ZODIAC_NAME: Record<Zodiac, string> = { tropical: "Tropical", sidereal: "Sidereal" };
const SHAPE_NAME: Record<Shape, string> = { north: "North Indian", south: "South Indian", wheel: "Wheel" };
const SUN: Focus = { kind: "body", body: "sun" };

export function ChartView({ mode }: { mode: Mode }) {
  const chosen = useZodiacView();
  const transits = mode === "transits";
  // the old addresses name a zodiac: it shows at once, and is remembered as the choice
  const [forced, setForced] = useState<Zodiac | null>(mode === "tropical" || mode === "sidereal" ? mode : null);
  useEffect(() => {
    if (mode === "tropical" || mode === "sidereal") setZodiac(mode);
  }, [mode]);
  // both zodiacs at once is a chart-page view; transits read it as tropical
  const picked: ZodiacView = forced ?? (transits && chosen === "both" ? "tropical" : chosen);
  const both = picked === "both";
  const zodiac: Zodiac = picked === "sidereal" ? "sidereal" : "tropical";
  const pickZodiac = (z: ZodiacView) => {
    setForced(null);
    setZodiac(z);
  };

  // whose chart: the member's own, or a saved person's
  const viewing = useViewing();
  const saved = usePeople();
  const person = viewing ? (saved.find((p) => p.id === viewing) ?? null) : null;
  const store = person ? people.store(person.id) : birth;
  const b = useStoreBirth(store);
  // before the browser has read the saved details, show neither the chart nor an empty form
  const ready = useHydrated();
  const whoKey = person?.id ?? "self";
  const [houses, setHouses] = useState<HouseSystem>("whole");
  // ?view=reading (from Reports, or the old Love and Career addresses) opens on the Reading tab
  // Next keeps this page alive between visits, so a later link to ?view=reading must still move the tab
  const askedView = useSearchParams().get("view");
  const [view, setViewState] = useState<View>(askedView === "reading" ? "reading" : "chart");
  const [seenView, setSeenView] = useState(askedView);
  // only while this page is the one showing: a hidden kept-alive copy sees other pages' addresses too
  const path = usePathname();
  const [home] = useState(path);
  if (path === home && askedView !== seenView) {
    setSeenView(askedView);
    if (askedView === "reading") setViewState("reading");
  }
  const setView = (v: View) => {
    setViewState(v);
    if (v !== "reading" && typeof window !== "undefined" && window.location.search) {
      const url = new URL(window.location.href);
      url.searchParams.delete("view");
      url.searchParams.delete("topic");
      // null state: Next folds this into its router, so useSearchParams sees the change
      window.history.replaceState(null, "", url);
    }
  };
  // pointing previews; a click pins until another is picked or it is double-clicked
  const [pinned, setPinned] = useState<Focus | null>(null);
  const [hovered, setHovered] = useState<Focus | null>(null);
  const focus = pinned ?? hovered;
  const setFocus: OnFocus = (f, how = "pick") => {
    if (how === "drop") {
      setPinned(null);
      setHovered(null);
    } else if (how === "hover") setHovered(f);
    else setPinned(f);
  };
  const [shapePick, setShapePick] = useState<Shape | null>(null);
  // the birth form opens under the header for the person it was opened for
  const [editingFor, setEditingFor] = useState<string | null>(null);
  const editing = editingFor === whoKey;
  const [onDate, setOnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [onTime, setOnTime] = useState(() => new Date().toISOString().slice(11, 16));
  // Vedic (sidereal) charts are drawn as squares; the wheel is the Western way, and the only way to lay today's sky over a chart
  const shape: Shape = transits || zodiac === "tropical" ? "wheel" : (shapePick ?? "north");

  const natal = useMemo(() => (birthComplete(b) ? chartFor(b, zodiac, houses) : null), [b, zodiac, houses]);
  // the both-zodiacs view: the same moment in the sidereal zodiac, beside the tropical chart
  const alt = useMemo(() => (both && birthComplete(b) ? chartFor(b, "sidereal", houses) : null), [both, b, houses]);
  const now = useMemo(() => {
    if (mode !== "transits") return null;
    const when = new Date(`${onDate}T${onTime || "12:00"}:00Z`);
    if (Number.isNaN(when.getTime())) return null;
    return computeChart({ when, timeKnown: true, zodiac, houses });
  }, [mode, onDate, onTime, zodiac, houses]);
  const transitAspects = useMemo(() => (natal && now ? aspectsBetween(now.points, natal.points) : []), [natal, now]);

  const figureName = shape === "wheel" ? "The wheel" : "Rāśi chart";
  const figure = (c: Chart, size: number) =>
    shape === "wheel" ? <ChartWheel chart={c} overlay={transits ? now : null} alt={alt} size={size} focus={focus} onFocus={setFocus} /> : <SquareChart chart={c} style={shape} size={size} focus={focus} onFocus={setFocus} />;
  const spotlight = (c: Chart, f: Focus, compact = false, bare = false) => <Spotlight focus={f} chart={c} sky={now} between={transitAspects} alt={alt} onFocus={setFocus} pinned={sameFocus(pinned, f)} compact={compact} bare={bare} />;

  // download: the wheel (the drawing alone, PNG or SVG), the chart (the drawing, placements and aspects) or the reading, each shown first
  const zodiacWord = both ? "Tropical + Sidereal" : ZODIAC_NAME[zodiac];
  const shapeWord = shape === "wheel" ? null : `${SHAPE_NAME[shape]} square`;
  const skyWhen = transits ? `the sky on ${onDate} at ${onTime || "12:00"} UTC` : null;
  // the download pop-up: pick the wheel, the chart or the reading; it shows the file before it saves
  const [saving, setSaving] = useState(false);
  const whose = b.name.trim() || (person ? "Their chart" : "My chart");
  const kinds: Kind[] = [
    {
      id: "wheel",
      label: shape === "wheel" ? "Wheel" : "Rāśi",
      what: `The ${shape === "wheel" ? "wheel" : "Rāśi chart"} alone, as it is drawn on the page now, with the name and zodiac under it.`,
      formats: [
        { id: "png", label: "PNG", hint: "A picture with the name and the zodiac under it: right for posting and sharing." },
        { id: "svg", label: "SVG", hint: "A drawing that stays sharp at any size, for printing big or editing." },
      ],
    },
    { id: "chart", label: "Chart", what: `The whole chart on one page: the ${shape === "wheel" ? "wheel" : "Rāśi chart"}, the big three, the balance, every placement and every aspect.`, formats: [{ id: "png", label: "PNG" }] },
    {
      id: "reading",
      label: "Reading",
      what: transits ? "Today’s sky, read: every transit card laid out on one page." : "The whole reading on one page: the big three, your planets, houses and tightest pairings.",
      formats: [
        { id: "png", label: "PNG", hint: "One tall picture, every card laid out." },
        { id: "txt", label: "Text", hint: "The same words as plain text, to paste anywhere." },
      ],
    },
  ];
  const makeFile = async (format: string, kind: string): Promise<Made> => {
    if (!natal) throw new Error("Add your birth details first.");
    const words = [b.name.trim() || "chart", both ? "tropical sidereal" : zodiac, shape === "wheel" ? "" : shape, transits ? `transits ${onDate}` : "", kind === "wheel" ? "" : kind];
    const still = shape === "wheel" ? <ChartWheel chart={natal} overlay={transits ? now : null} alt={alt} size={600} /> : <SquareChart chart={natal} style={shape} size={600} />;
    const title = `${b.name.trim() || "Chart"} · ${zodiacWord}${shapeWord ? ` · ${shapeWord}` : ""}${transits ? ` · ${skyWhen}` : ""}`;
    const line = [`${zodiacWord} zodiac`, shapeWord, natal.cusps && shape === "wheel" ? (houses === "whole" ? "Whole-sign houses" : "Equal houses") : null, transits ? `Transits, ${onDate}` : null].filter(Boolean).join(" · ");
    if (kind === "wheel") {
      if (format === "svg") return { blob: new Blob([figureSvg(still, title)], { type: "image/svg+xml" }), name: chartFileName(words, "svg") };
      return { blob: await figurePng(figureSvg(still, title, 1300), { title: whose, line }), name: chartFileName(words, "png") };
    }
    if (kind === "chart") {
      const legend = transits ? "Outer ring: you at birth. Inner ring: the sky. Lines: what’s touching." : shape === "wheel" ? `${alt ? "The inner ring is the sidereal zodiac. " : ""}Blue lines flow, red lines rub, grey lines fuse. R means retrograde.` : shape === "north" ? "North Indian square: the top diamond is the 1st house, the lagna. The number in each house is its sign (1 is Aries)." : "South Indian square: the signs stay put, Pisces top left. The box with the slash is the lagna.";
      const page = chartPage({ head: { kicker: transits ? "Transits" : "Birth chart", title: whose, line }, svg: figureSvg(still, title, 1300), chart: natal, alt, between: transits ? transitAspects : null, zodiac, legend });
      return { blob: await pagePng(page), name: chartFileName(words, "png") };
    }
    const page = readingPage({ head: { kicker: transits ? "Today’s sky, read" : "The reading", title: whose, line }, chart: natal, zodiac, name: b.name, hits: transits ? transitAspects : null });
    if (format === "txt") return { blob: new Blob([pageText(page)], { type: "text/plain;charset=utf-8" }), name: chartFileName(words, "txt") };
    return { blob: await pagePng(page), name: chartFileName(words, "png") };
  };

  return (
    <div className="flex flex-col gap-4 max-w-[1320px]">
      <AstroStrip />
      <ChartHero
        b={b}
        own={!person}
        kicker={`${transits ? "Transits" : "Astrology"} · ${both ? "Tropical + Sidereal" : ZODIAC_NAME[zodiac]}${shape !== "wheel" ? " · Vedic" : ""}`}
        chart={natal}
        zodiac={picked}
        onZodiac={pickZodiac}
        canBoth={!transits}
        ready={ready}
        onEdit={() => setEditingFor(whoKey)}
      />
      {ready && (editing || !natal) && (
        <BirthCard
          key={whoKey}
          store={person ? store : undefined}
          title={person ? `${person.birth.name.trim() || "This person"}: birth details, kept in this browser only` : undefined}
          startOpen={editing}
          onOpenChange={(o) => setEditingFor(o ? whoKey : null)}
        />
      )}
      {!ready ? null : !natal ? (
        <p className="m-0 text-small text-ink-3">Enter a date of birth to draw the chart.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Tabs
              label="Chart views"
              value={view}
              onChange={setView}
              items={[
                { key: "chart", label: transits ? "Today" : "Chart" },
                { key: "wheel", label: shape === "wheel" ? "Wheel" : "Rāśi" },
                { key: "reading", label: "Reading" },
              ]}
            />
            {zodiac === "sidereal" && !transits && view !== "reading" && (
              <span role="group" aria-label="Chart shape" className="inline-flex items-center gap-1 text-tiny text-ink-3">
                {(["north", "south", "wheel"] as Shape[]).map((s) => (
                  <button key={s} type="button" onClick={() => setShapePick(s)} aria-pressed={shape === s} className={`${miniBtn} ${shape === s ? "bg-btn-active text-ink-1" : ""}`} title={s === "wheel" ? "The Western wheel" : `The ${SHAPE_NAME[s]} square, as Vedic astrologers draw it`}>
                    {SHAPE_NAME[s]}
                  </button>
                ))}
              </span>
            )}
            {natal.cusps && view !== "reading" && shape === "wheel" && (
              <span className="inline-flex items-center gap-1 text-tiny text-ink-3">
                Houses
                {(["whole", "equal"] as HouseSystem[]).map((h) => (
                  <button key={h} type="button" onClick={() => setHouses(h)} aria-pressed={houses === h} className={`${miniBtn} ${houses === h ? "bg-btn-active text-ink-1" : ""}`}>
                    {h === "whole" ? "Whole sign" : "Equal"}
                  </button>
                ))}
              </span>
            )}
            {transits && (
              <span className="inline-flex items-center gap-2 text-tiny text-ink-3 ml-auto">
                See the sky on
                <input type="date" value={onDate} onChange={(e) => setOnDate(e.target.value)} className="bg-well border border-line-ctrl text-ink-1 text-tiny px-[0.5em] py-[0.2em]" />
                <input type="time" value={onTime} onChange={(e) => setOnTime(e.target.value)} className="bg-well border border-line-ctrl text-ink-1 text-tiny px-[0.5em] py-[0.2em]" />
                <span>UTC</span>
                <button
                  type="button"
                  className={miniBtn}
                  onClick={() => {
                    const d = new Date();
                    setOnDate(d.toISOString().slice(0, 10));
                    setOnTime(d.toISOString().slice(11, 16));
                  }}
                >
                  Now
                </button>
              </span>
            )}
            {/* one bright Download for the wheel, the chart or the reading; no Print */}
            <button type="button" className={`${primaryBtn} !py-[0.5em] text-small ${transits ? "" : "ml-auto"}`} onClick={() => setSaving(true)} disabled={!natal} title="Pick the wheel, the chart or the reading, see it, then download it">
              <span aria-hidden="true">↓</span> Download
            </button>
          </div>

          {view === "reading" &&
            (transits ? (
              <TransitReading hits={transitAspects} />
            ) : (
              <TopicReadings b={b} sidereal={zodiac === "sidereal"} houses={houses} unnamed={person ? "Unnamed" : "you"}>
                {alt && <BothPanel chart={natal} alt={alt} onFocus={setFocus} />}
                <Patterns chart={natal} focus={focus} onFocus={setFocus} />
                <ChartReading chart={natal} zodiac={zodiac} name={b.name} />
              </TopicReadings>
            ))}

          {view === "chart" && (
            <>
              <BigThree chart={natal} alt={alt} zodiac={zodiac} focus={focus} onFocus={setFocus} />
              {alt && <BothPanel chart={natal} alt={alt} onFocus={setFocus} />}
              {transits ? now && <SkyGuide natal={natal} now={now} hits={transitAspects} focus={focus} onFocus={setFocus} /> : <Patterns chart={natal} focus={focus} onFocus={setFocus} />}
              {/* the whole chart on one stage: the drawing with its spotlight, the placements and balance beside, the aspects under */}
              <div className="grid gap-4 desk:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-start">
                <Panel
                  title={transits ? "Both skies, one wheel" : figureName}
                  aside={
                    <button type="button" onClick={() => setView("wheel")} className="rounded-full border border-[rgba(162,255,87,0.4)] bg-[rgba(162,255,87,0.08)] px-3.5 py-1 text-tiny font-medium text-primary cursor-pointer hover:bg-[rgba(162,255,87,0.18)]">
                      ⤢ Go big
                    </button>
                  }
                >
                  <div className="flex flex-col gap-4">
                    {figure(natal, 640)}
                    {transits && (
                      <p className="m-0 flex flex-wrap justify-center gap-x-4 gap-y-1 text-micro text-ink-3">
                        <span>
                          <span aria-hidden="true" className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle bg-primary shadow-[0_0_8px_#a2ff57]" />
                          Outer ring: you at birth
                        </span>
                        <span>
                          <span aria-hidden="true" className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle bg-[#3ae1da] shadow-[0_0_8px_#3ae1da]" />
                          Inner ring: the sky now
                        </span>
                        <span>Lines: what’s touching</span>
                      </p>
                    )}
                    <div className="hidden desk:block">{spotlight(natal, focus ?? SUN)}</div>
                    <p className="m-0 desk:hidden text-micro text-ink-4">Tap a planet, sign or row to see what it means; double-tap to let go.</p>
                  </div>
                </Panel>
                <div className="flex flex-col gap-4 min-w-0">
                  <Panel title="Placements" aside={<span className="hidden desk:inline text-micro text-ink-4">hover to peek · click to pin</span>}>
                    <Placements chart={natal} alt={alt} focus={focus} onFocus={setFocus} detail={(f) => spotlight(natal, f, true)} />
                  </Panel>
                  <Panel title="Balance">
                    <Balance chart={natal} />
                  </Panel>
                </div>
              </div>
              <Panel title={transits ? "Transit aspects" : "Aspects"} aside={<span className="font-mono text-small text-ink-3">{transits ? transitAspects.length : natal.aspects.length}</span>}>
                {transits ? (
                  <Aspects aspects={transitAspects} between empty="Nothing within orb today. Try another date." focus={focus} open={pinned} onFocus={setFocus} detail={(f) => spotlight(natal, f, true, true)} />
                ) : (
                  <Aspects aspects={natal.aspects} focus={focus} open={pinned} onFocus={setFocus} detail={(f) => spotlight(natal, f, true, true)} />
                )}
              </Panel>
            </>
          )}

          {view === "wheel" && (
            <div className="grid gap-4 desk:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] items-start">
              <section className="relative overflow-hidden rounded-[30px] border border-[rgba(162,255,87,0.18)] p-2 desk:p-6" style={{ background: "radial-gradient(70% 60% at 50% 45%, rgba(162,255,87,0.1), transparent 70%), linear-gradient(165deg, #0b130e, #020403)" }}>
                <div className="mx-auto" style={{ width: "min(100%, calc(100vh - 140px))" }}>
                  {figure(natal, 1100)}
                </div>
              </section>
              <aside className="flex flex-col gap-4 min-w-0 desk:sticky desk:top-4">
                {spotlight(natal, focus ?? SUN)}
                <Explore chart={natal} focus={focus} onFocus={setFocus} />
                <HowToRead shape={shape} transits={transits} both={!!alt} drift={natal.ayanamsa} />
              </aside>
            </div>
          )}

          <details className="text-micro text-ink-4">
            <summary className="cursor-pointer w-fit">How it’s worked out</summary>
            <p className="m-0 mt-1">
              astronomy-engine ephemeris (good to about an arcminute), mean node{zodiac === "sidereal" ? `, Lahiri ayanamsa ${natal.ayanamsa.toFixed(2)}°` : ""}. {shape === "wheel" ? "Whole-sign or equal houses." : "Whole-sign houses from the lagna, as the Vedic tradition counts them; Ketu is drawn opposite Rahu (the north node)."}
            </p>
          </details>
        </>
      )}
      {saving && natal && (
        <DownloadPreview
          title="Download"
          what=""
          kinds={kinds}
          initialKind={view}
          make={makeFile}
          version={[shape, zodiac, both, alt, transits, onDate, onTime, houses, b.name].join("|")}
          onClose={() => setSaving(false)}
        />
      )}
    </div>
  );
}

/**
 * The top of the chart: whose it is (their picture for "you"), when and where
 * they were born with an Edit pill, the zodiac switch, and everyone saved as
 * one sliding row. Lit behind in the Sun's and Moon's sign colours.
 */
function ChartHero({ b, own, kicker, chart, zodiac, onZodiac, canBoth, ready, onEdit }: { b: Birth; own: boolean; kicker: string; chart: Chart | null; zodiac: ZodiacView; onZodiac: (z: ZodiacView) => void; canBoth: boolean; ready: boolean; onEdit: () => void }) {
  const pic = useMyAvatar();
  const sync = useBirthSync(own);
  const complete = birthComplete(b);
  const name = b.name.trim() || (own ? "Your chart" : "Someone");
  const sun = chart?.points.find((p) => p.body === "sun")?.sign.name;
  const moon = chart?.points.find((p) => p.body === "moon")?.sign.name;
  const a = sun ? signColour(sun) : "#a2ff57";
  const c = moon ? signColour(moon) : "#3ae1da";
  return (
    <section
      className="relative overflow-hidden rounded-[30px] rounded-bl-[8px] border border-[rgba(255,255,255,0.1)] px-4 py-4 desk:px-6 desk:py-5 shadow-[0_30px_70px_-40px_rgba(0,0,0,0.95)]"
      style={{ background: `radial-gradient(60% 140% at 0% 0%, ${a}26, transparent 60%), radial-gradient(50% 140% at 100% 100%, ${c}22, transparent 60%), linear-gradient(165deg, #0c1410, #030504)` }}
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {ready ? <PersonBadge name={b.name.trim() || "You"} src={own ? pic : null} on size={64} /> : <span aria-hidden="true" className="block w-16 h-16 rounded-full bg-[rgba(255,255,255,0.06)] animate-pulse" />}
        <div className="min-w-0 flex-1">
          <p className="m-0 text-micro uppercase tracking-[0.2em] text-ink-3">
            <span aria-hidden="true" className="text-primary">
              ◆{" "}
            </span>
            {kicker}
          </p>
          {ready ? (
            <h1 className="display m-0 mt-1 text-[clamp(2rem,4.4vw,3.2rem)] leading-[0.95] tracking-[0.02em] truncate">{name}</h1>
          ) : (
            <span aria-hidden="true" className="block mt-2 h-[2.2rem] w-[min(16rem,70%)] rounded-[8px] bg-[rgba(255,255,255,0.06)] animate-pulse" />
          )}
          <p className="m-0 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-tiny text-ink-2">
            {!ready ? <span aria-hidden="true" className="inline-block h-3 w-48 rounded bg-[rgba(255,255,255,0.05)] animate-pulse" /> : complete ? <span>{birthLine(b)}</span> : <span className="text-ink-3">No birth details yet</span>}
            {complete && (
              <button type="button" onClick={onEdit} className="rounded-full border border-[rgba(255,255,255,0.16)] bg-[rgba(5,8,7,0.5)] px-3 py-[3px] text-micro text-ink-1 cursor-pointer hover:border-primary hover:text-primary">
                ✎ Edit
              </button>
            )}
            {own && ready && <SyncLine state={sync} offText="Kept in this browser. Log in and it’s saved to your profile." className="text-micro text-ink-4" />}
          </p>
        </div>
        {/* on phones the switch takes its own row, so the name and birth line keep the width */}
        <div className="w-full desk:w-auto">
          <ZodiacSwitch value={zodiac} onChange={onZodiac} onBoth={canBoth ? () => onZodiac("both") : undefined} />
        </div>
      </div>
      <div className="mt-4 pt-3 border-t border-[rgba(255,255,255,0.07)]">
        <PeoplePanel variant="rail" />
      </div>
    </section>
  );
}

/** Tropical or sidereal (or, on the chart page, both at once): one switch, remembered in this browser. */
export function ZodiacSwitch({ value, onChange, onBoth }: { value: ZodiacView; onChange: (z: Zodiac) => void; onBoth?: () => void }) {
  return (
    <span role="group" aria-label="Zodiac" className="inline-flex rounded-full border border-line-ctrl p-[3px] bg-well">
      {(["tropical", "sidereal"] as Zodiac[]).map((z) => (
        <button
          key={z}
          type="button"
          onClick={() => onChange(z)}
          aria-pressed={value === z}
          title={z === "tropical" ? "Signs from the spring equinox (Western)" : "Signs fixed to the stars, Lahiri (Vedic)"}
          className={`rounded-full border-0 px-3.5 py-[5px] text-small cursor-pointer ${value === z ? "bg-primary text-[#06100a] font-semibold" : "bg-transparent text-ink-2 hover:text-ink-1"}`}
        >
          {ZODIAC_NAME[z]}
        </button>
      ))}
      {onBoth && (
        <button
          type="button"
          onClick={onBoth}
          aria-pressed={value === "both"}
          title="Both zodiacs at once: the tropical signs round the rim, the sidereal ones inside"
          className={`rounded-full border-0 px-3.5 py-[5px] text-small cursor-pointer ${value === "both" ? "text-[#06100a] font-semibold" : "bg-transparent text-ink-2 hover:text-ink-1"}`}
          style={value === "both" ? { background: "linear-gradient(90deg, #a2ff57, #3ae1da)" } : undefined}
        >
          Both
        </button>
      )}
    </span>
  );
}

/** A glass panel on the chart stage, its title in the display face. */
function Panel({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section
      className="relative rounded-[26px] rounded-bl-[8px] border border-[rgba(162,255,87,0.16)] p-3 desk:p-5 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.9)] min-w-0"
      style={{ background: "radial-gradient(120% 90% at 0% 0%, rgba(162,255,87,0.07), transparent 55%), linear-gradient(165deg, rgba(16,28,20,0.86), rgba(4,7,5,0.92))" }}
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="m-0 font-display font-normal text-[clamp(1.4rem,2.4vw,1.9rem)] leading-none tracking-[0.04em] text-[#f3fbec]">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** The big three as fusion cards, each lit in its point's colour and its sign's: Sun, Ascendant, Moon (sidereal leads with the Ascendant, the lagna). */
function BigThree({ chart, alt, zodiac, focus, onFocus }: { chart: Chart; alt: Chart | null; zodiac: Zodiac; focus: Focus | null; onFocus: OnFocus }) {
  const sun = chart.points.find((p) => p.body === "sun")!;
  const moon = chart.points.find((p) => p.body === "moon")!;
  const rising = chart.ascendant !== null ? signOf(chart.ascendant) : null;
  const moonSplit = chart.moonRange && Math.floor(chart.moonRange[0] / 30) !== Math.floor(chart.moonRange[1] / 30);
  type Tile = { label: string; f: Focus; c: string; glyph: string; sign: string; element: string; deg: string | null; sid?: { name: string; glyph: string; deg: string } | null };
  // in the both-zodiacs view each tile is split: the tropical sign and the sidereal one
  const sidOf = (lon: number | null | undefined) => (lon === null || lon === undefined ? null : { name: signOf(lon).name, glyph: signOf(lon).glyph, deg: degreeInSign(lon) });
  const tiles: Tile[] = [
    { label: "Sun", f: { kind: "body", body: "sun" }, c: BODY_COLOUR.sun, glyph: sun.sign.glyph, sign: sun.sign.name, element: sun.sign.element, deg: degreeInSign(sun.longitude), sid: sidOf(alt?.points.find((p) => p.body === "sun")?.longitude) },
    moonSplit && chart.moonRange
      ? { label: "Moon", f: { kind: "body", body: "moon" }, c: BODY_COLOUR.moon, glyph: moon.sign.glyph, sign: `${signOf(chart.moonRange[0]).name} or ${signOf(chart.moonRange[1]).name}`, element: moon.sign.element, deg: null }
      : { label: "Moon", f: { kind: "body", body: "moon" }, c: BODY_COLOUR.moon, glyph: moon.sign.glyph, sign: moon.sign.name, element: moon.sign.element, deg: degreeInSign(moon.longitude), sid: sidOf(alt?.points.find((p) => p.body === "moon")?.longitude) },
  ];
  if (rising && chart.ascendant !== null) {
    const r: Tile = { label: zodiac === "sidereal" ? "Lagna" : "Ascendant", f: { kind: "angle", angle: "asc" }, c: ANGLE_COLOUR, glyph: rising.glyph, sign: rising.name, element: rising.element, deg: degreeInSign(chart.ascendant), sid: sidOf(alt?.ascendant) };
    // Vedic astrology reads the lagna first; the tropical read goes Sun, Ascendant, Moon
    if (zodiac === "sidereal") tiles.unshift(r);
    else tiles.splice(1, 0, r);
  }
  return (
    <div className="grid gap-2 desk:gap-3 grid-cols-3" data-in="" onPointerMove={glowMove}>
      {tiles.map((t, i) => {
        const sc = signColour(t.sign.split(" ")[0]);
        const hot = sameFocus(focus, t.f);
        if (t.sid) {
          const sid = t.sid;
          const xc = signColour(sid.name);
          const half = (kind: string, name: string, glyph: string, deg: string | null, c: string, second: boolean) => (
            <span
              className={`relative block min-w-0 overflow-hidden px-3 py-2.5 desk:px-4 desk:py-3 ${second ? "border-t desk:border-t-0 desk:border-l border-[rgba(255,255,255,0.1)]" : ""}`}
              style={{ background: `radial-gradient(120% 120% at ${second ? "100% 100%" : "0% 0%"}, ${c}24, transparent 65%)` }}
            >
              <span aria-hidden="true" className="absolute right-2 top-1/2 -translate-y-1/2 text-[24px] desk:text-[42px] leading-none" style={{ color: c, textShadow: `0 0 20px ${c}` }}>
                {glyph}
              </span>
              <span className="block text-[9px] desk:text-micro uppercase tracking-[0.18em] text-ink-4">{kind}</span>
              <span className="block mt-1 font-display text-[clamp(1rem,2.2vw,1.9rem)] leading-none truncate pr-7 desk:pr-12" style={{ color: c, textShadow: `0 0 18px ${c}66` }}>
                {name}
              </span>
              {deg && <span className="block mt-1 font-mono text-micro desk:text-tiny text-ink-3">{deg}</span>}
            </span>
          );
          return (
            <button
              key={t.label}
              type="button"
              data-glow
              data-hot={hot ? "" : undefined}
              {...pointer(onFocus, t.f)}
              title={`${t.label}: ${t.sign} (tropical), ${sid.name} (sidereal)`}
              className={`${fx.card} ${fx.deal} text-left cursor-pointer text-inherit p-0`}
              style={{ "--a": sc, "--b": xc, "--i": i } as CSSProperties}
            >
              <span className="block px-3 pt-2.5 desk:px-4 text-micro uppercase tracking-[0.18em]" style={{ color: t.c }}>
                {t.label}
              </span>
              <span className="grid grid-cols-1 desk:grid-cols-2">
                {half("Tropical", t.sign, t.glyph, t.deg, sc, false)}
                {half("Sidereal", sid.name, sid.glyph, sid.deg, xc, true)}
              </span>
            </button>
          );
        }
        return (
          <button
            key={t.label}
            type="button"
            data-glow
            data-hot={hot ? "" : undefined}
            {...pointer(onFocus, t.f)}
            title={`${t.sign}: ${t.element.toLowerCase()} sign`}
            className={`${fx.card} ${fx.deal} text-left cursor-pointer text-inherit px-3 py-3 desk:px-4 desk:py-3.5`}
            style={{ "--a": t.c, "--b": sc, "--i": i } as CSSProperties}
          >
            <span aria-hidden="true" className="absolute right-2 bottom-2 text-[26px] desk:bottom-auto desk:right-3 desk:top-1 desk:text-[50px] leading-none" style={{ color: sc, textShadow: `0 0 22px ${sc}` }}>
              {t.glyph}
            </span>
            <span className="block text-micro uppercase tracking-[0.18em]" style={{ color: t.c }}>
              {t.label}{" "}
              <span className="hidden desk:inline" style={{ color: sc }}>
                · {t.element}
              </span>
            </span>
            <span className={`block mt-1.5 font-display text-[clamp(1.05rem,2.6vw,2.2rem)] leading-none ${fx.grad}`}>{t.sign}</span>
            {t.deg && <span className="block mt-1.5 font-mono text-tiny text-ink-3">{t.deg}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Browse the chart by sign or by house, on the giant view: every sign and house as a chip that lights it. */
function Explore({ chart, focus, onFocus }: { chart: Chart; focus: Focus | null; onFocus: OnFocus }) {
  return (
    <section className="rounded-[22px] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-4 flex flex-col gap-3">
      <p className="m-0 microcap">Signs</p>
      <div className="flex flex-wrap gap-1.5">
        {SIGNS.map((s) => {
          const on = focus?.kind === "sign" && focus.sign === s.name;
          const n = chart.points.filter((p) => p.sign.name === s.name).length;
          return (
            <button key={s.name} type="button" onClick={() => onFocus({ kind: "sign", sign: s.name }, "pick")} onDoubleClick={() => onFocus(null, "drop")} aria-pressed={on} className={`${fx.chip} cursor-pointer ${on ? "brightness-150" : n ? "" : "opacity-60"}`} style={{ "--c": signColour(s.name) } as CSSProperties}>
              <span aria-hidden="true">{s.glyph}</span>
              {s.name}
              {n > 0 && <span className="font-mono opacity-80">{n}</span>}
            </button>
          );
        })}
      </div>
      {chart.cusps && (
        <>
          <p className="m-0 microcap">Houses</p>
          <div className="flex flex-wrap gap-1.5">
            {chart.cusps.map((cusp, i) => {
              const on = focus?.kind === "house" && focus.n === i + 1;
              const n = chart.points.filter((p) => p.house === i + 1).length;
              return (
                <button key={i} type="button" onClick={() => onFocus({ kind: "house", n: i + 1 }, "pick")} onDoubleClick={() => onFocus(null, "drop")} aria-pressed={on} title={`${ORD[i]} house, ${signOf(cusp).name}`} className={`${fx.chip} cursor-pointer ${on ? "brightness-150" : n ? "" : "opacity-60"}`} style={{ "--c": signColour(signOf(cusp).name) } as CSSProperties}>
                  {ORD[i]}
                  {n > 0 && <span className="font-mono opacity-80">{n}</span>}
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

/** What everything on the drawing means, in a few lines. */
function HowToRead({ shape, transits, both, drift }: { shape: Shape; transits: boolean; both: boolean; drift: number }) {
  const dot = (c: string) => <span aria-hidden="true" className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle" style={{ background: c, boxShadow: `0 0 8px ${c}` }} />;
  const lines: ReactNode[] =
    shape === "wheel"
      ? [
          <>The coloured outer ring is the twelve signs; each tick is one degree.</>,
          <>The glowing glyphs are your planets, each at its exact degree. R means retrograde.</>,
          <>The numbers inside are the houses, the areas of life, counted anticlockwise from the Ascendant (AC). MC, at the top, is the Midheaven.</>,
          ...(both ? [<>The teal inner ring is the sidereal (Vedic) zodiac, {drift.toFixed(1)}° behind the tropical rim: read each planet against both.</>] : []),
          ...(transits
            ? [<>The inner ring is today’s sky, laid over your chart.</>]
            : [
                <>
                  {dot(TONE_COLOUR.soft)}Blue lines flow (trines, sextiles), {dot(TONE_COLOUR.hard)}red lines rub (squares, oppositions), {dot(TONE_COLOUR.neutral)}white lines fuse (conjunctions).
                </>,
              ]),
        ]
      : shape === "north"
        ? [
            <>The North Indian square: the houses stay put and the signs move. The top diamond is always the 1st house, the lagna, and the houses run anticlockwise from it.</>,
            <>The number in each house is its sign: 1 is Aries, 2 Taurus, on to 12, Pisces.</>,
            <>The glyphs are your planets with their degree in the sign. ☊ is Rahu (the north node) and ☋ Ketu (the south node), always opposite.</>,
          ]
        : [
            <>The South Indian square: the signs stay put and the houses move. Pisces is in the top-left box and the signs run clockwise.</>,
            <>The box with the slash is the lagna (your Ascendant), your 1st house; H shows each box’s house.</>,
            <>The glyphs are your planets with their degree in the sign. ☊ is Rahu (the north node) and ☋ Ketu (the south node), always opposite.</>,
          ];
  return (
    <section className="rounded-[22px] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-4">
      <p className="m-0 microcap">How to read it</p>
      <ul className="m-0 mt-2 p-0 list-none flex flex-col gap-1.5">
        {lines.map((l, i) => (
          <li key={i} className="text-tiny leading-[1.55] text-ink-2">
            {l}
          </li>
        ))}
        <li className="text-tiny leading-[1.55] text-primary">Point at anything to peek; click to pin it, double-click to let go.</li>
      </ul>
    </section>
  );
}

/**
 * The two zodiacs side by side, kept short: how far apart they've drifted and
 * which placements keep their sign or slip one. (The big three are split at
 * the top.) Reading both together is a modern blend, and it says so.
 */
function BothPanel({ chart, alt, onFocus }: { chart: Chart; alt: Chart; onFocus: OnFocus }) {
  type Pair = { f: Focus; glyph: string; colour: string; name: string; trop: string; sid: string };
  const pairs: Pair[] = [];
  if (chart.ascendant !== null && alt.ascendant !== null) pairs.push({ f: { kind: "angle", angle: "asc" }, glyph: "AC", colour: ANGLE_COLOUR, name: "Ascendant", trop: signOf(chart.ascendant).name, sid: signOf(alt.ascendant).name });
  for (const p of chart.points) {
    const q = alt.points.find((x) => x.body === p.body);
    if (q) pairs.push({ f: { kind: "body", body: p.body }, glyph: BODY_GLYPH[p.body], colour: BODY_COLOUR[p.body], name: BODY_LABEL[p.body], trop: p.sign.name, sid: q.sign.name });
  }
  const same = pairs.filter((p) => p.trop === p.sid).length;
  const glyph = (n: string) => SIGNS.find((s) => s.name === n)?.glyph ?? "";
  return (
    <section className="flex flex-col gap-2.5 rounded-[22px] rounded-bl-[6px] border border-[rgba(58,225,218,0.25)] px-4 py-3" style={{ background: "linear-gradient(90deg, rgba(162,255,87,0.07), rgba(58,225,218,0.08))" }}>
      <p className="m-0 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-tiny text-ink-2">
        <span className="font-display text-[1.35rem] leading-none tracking-[0.04em] text-[#f6ffee]">Both zodiacs</span>
        <span>
          <span className="font-mono text-[#7ff0ea]">{chart.ayanamsa.toFixed(1)}°</span> apart · {same ? `${same} keep their sign` : "every placement slips a sign"}
        </span>
        <span className="text-ink-4">Tropical follows the seasons, sidereal the stars. Each tradition uses one; blending them is modern.</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {pairs.map((p) => (
          <button key={p.name} type="button" {...pointer(onFocus, p.f)} className={`${fx.chip} cursor-pointer hover:brightness-125`} style={{ "--c": p.colour } as CSSProperties}>
            <span aria-hidden="true">{p.glyph.length > 1 ? <span className="text-[9px] tracking-[0.06em]">{p.glyph}</span> : p.glyph}</span>
            {p.name}
            <span aria-hidden="true" style={{ color: signColour(p.trop) }}>
              {glyph(p.trop)}
            </span>
            {p.trop !== p.sid && (
              <>
                <span aria-hidden="true" className="text-ink-4">
                  →
                </span>
                <span aria-hidden="true" style={{ color: signColour(p.sid) }}>
                  {glyph(p.sid)}
                </span>
              </>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}

/**
 * The big shapes in the chart (a Yod, a Grand Trine, a T-Square, a stellium…),
 * pointed out in gold. Pointing at one draws it in gold on the wheel.
 */
function Patterns({ chart, focus, onFocus }: { chart: Chart; focus: Focus | null; onFocus: OnFocus }) {
  const found = useMemo(() => findPatterns(chart), [chart]);
  if (!found.length) return null;
  return (
    <section className="flex flex-col gap-2.5" data-in="" onPointerMove={glowMove}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="m-0 font-display font-normal text-[clamp(1.5rem,2.6vw,2.1rem)] leading-none tracking-[0.04em]" style={{ color: GOLD, textShadow: `0 0 24px ${GOLD}88` }}>
          ✦ Big patterns
        </h2>
        <p className="m-0 text-tiny text-ink-3">Point at one to see it drawn in gold on the wheel.</p>
      </div>
      <div className="grid gap-3 grid-cols-1 min-[560px]:grid-cols-2 desk:grid-cols-3">
        {found.slice(0, 6).map((p, i) => {
          const f: Focus = { kind: "pattern", id: p.id, bodies: p.bodies };
          const hot = sameFocus(focus, f);
          return (
            <button
              key={p.id}
              type="button"
              data-glow
              data-hot={hot ? "" : undefined}
              {...pointer(onFocus, f)}
              className={`${fx.card} ${fx.deal} text-left cursor-pointer text-inherit px-4 py-3`}
              style={{ "--a": GOLD, "--b": GOLD, "--i": i, borderColor: `${GOLD}66` } as CSSProperties}
            >
              <span aria-hidden="true" className={fx.mark}>
                ✦
              </span>
              <span className="flex items-center justify-between gap-2">
                <span className="font-display text-[1.6rem] leading-none tracking-[0.04em]" style={{ color: GOLD, textShadow: `0 0 18px ${GOLD}99` }}>
                  {p.name}
                  {p.sign ? <span className="text-[1.1rem]"> · {p.sign}</span> : null}
                </span>
                <span aria-hidden="true" className="flex gap-1 text-[18px] leading-none">
                  {p.bodies.map((b) => (
                    <span key={b} style={{ color: BODY_COLOUR[b], textShadow: `0 0 10px ${BODY_COLOUR[b]}` }} className={p.apex === b ? "underline decoration-2 underline-offset-4" : ""}>
                      {BODY_GLYPH[b]}
                    </span>
                  ))}
                </span>
              </span>
              <span className="block mt-1 text-micro uppercase tracking-[0.16em]" style={{ color: GOLD }}>
                {p.nick}
              </span>
              <span className="block mt-1.5 text-tiny leading-[1.5] text-ink-2">{p.says}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** The zodiac a list of transits is worked in, as a small badge. */
export function ZodiacBadge({ z }: { z: Zodiac }) {
  return <span className={`inline-block rounded-full px-2 py-[1px] text-micro tracking-[0.08em] border ${z === "sidereal" ? "border-[rgba(58,225,218,0.6)] text-[#7ff0ea]" : "border-[rgba(162,255,87,0.6)] text-primary"}`}>{ZODIAC_NAME[z].toUpperCase()}</span>;
}
