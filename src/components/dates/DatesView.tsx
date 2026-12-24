"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { dateNumbers as personalNumbers } from "@/lib/numerology/core";
import { datePhrases, dateSums, daysBetween, distances, localToday, longDate, offsetDate, parseIso, reduce, sameDay, shortDate, span, spanLines, toIso, universal, WEEKDAYS, type Ymd } from "@/lib/dates/numerology";
import { NOTABLE } from "@/lib/news/notable";
import { openInCalculator } from "@/lib/calculator";
import { shownLabel } from "@/lib/year/label";
import { useBirth } from "@/components/astro/birth-store";
import { PageHead, Skeleton } from "@/components/community/ui";
import { primaryBtn, secondaryBtn } from "@/components/form-styles";
import { DateCalc, DEFAULT_LABELS, lineKey, NO_OFFSET, type Edge, type Labels, type Offsets } from "./DateCalc";
import { DateHero } from "./DateHero";
import { DateExport } from "./DateExport";
import { kept, useKept } from "./kept-store";
import ds from "./dates.module.css";
import c from "@/components/community/chart.module.css";
import { ListSyncNote } from "@/components/ListSyncNote";
import { datesSync } from "@/lib/account-lists/lists";

/**
 * Dates (board 04): Today and Save as photo, GIF or video at the top, the
 * save card under them when it is open; the date calculator, laid out like
 * the calculator's own; then the date large on a solid panel with a day
 * back and on, Keep and Download beside it and the six sums under it as one
 * strip (lib/dates/numerology.ts); the dates you keep, right under Keep;
 * then the span and the notable distances from the date. On this day is off
 * the page; the save card still offers the day's free
 * pictures, asked for only while it is open.
 * The view mounts after hydration (useMounted), so today, the address and
 * the kept dates are read on the reader's own device, in their own time zone.
 */
export function DatesView() {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  if (!mounted) return <Skeleton rows={4} />;
  return <Dates />;
}

const TODAY_KEY = "d";
const TO_KEY = "to";

function fromAddress(key: string): Ymd | null {
  return parseIso(new URLSearchParams(window.location.search).get(key));
}

/** The address carries the date, and the second one when it is not today (the second date starts as today, as in the calculator). */
function writeAddress(a: Ymd, b: Ymd, today: Ymd) {
  const q = new URLSearchParams();
  q.set(TODAY_KEY, toIso(a));
  if (!sameDay(b, today)) q.set(TO_KEY, toIso(b));
  window.history.replaceState(window.history.state, "", `${window.location.pathname}?${q}`);
}

function Dates() {
  const today = useMemo(() => localToday(), []);
  const [a, setA] = useState<Ymd>(() => fromAddress(TODAY_KEY) ?? today);
  const [b, setB] = useState<Ymd>(() => fromAddress(TO_KEY) ?? today);
  const [edge, setEdge] = useState<Edge>(0);
  const [offsets, setOffsets] = useState<Offsets>(NO_OFFSET);
  const [back, setBack] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [labels, setLabels] = useState<Labels>(DEFAULT_LABELS);
  // result lines taken off the view, and lines lit, by their shape (as the calculator's right and left clicks)
  const [hidden, setHidden] = useState<string[]>([]);
  const [lit, setLit] = useState<string[]>([]);
  const birth = useBirth();
  const born = parseIso(birth.date);

  const toA = (d: Ymd) => {
    setA(d);
    writeAddress(d, b, today);
  };
  const toB = (d: Ymd) => {
    setB(d);
    setOffsets(NO_OFFSET);
    writeAddress(a, d, today);
  };
  const pickA = (iso: string) => {
    const d = parseIso(iso);
    if (d) toA(d);
  };
  const pickB = (iso: string) => {
    const d = parseIso(iso);
    if (d) toB(d);
  };
  // Add/subtract moves the second date from the first, as the calculator's does
  const offset = (o: Offsets) => {
    const d = offsetDate(a, o);
    setOffsets(o);
    setB(d);
    writeAddress(a, d, today);
  };
  const reset = () => {
    setA(today);
    setB(today);
    setEdge(0);
    setOffsets(NO_OFFSET);
    setLabels(DEFAULT_LABELS);
    setHidden([]);
    setLit([]);
    writeAddress(today, today, today);
  };
  const toggle = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
  // the save card (photo, GIF, video) opens under the page head, from its button there or the date's Download; opened, it comes into view
  const save = () => {
    const open = !exporting;
    setExporting(open);
    if (open) requestAnimationFrame(() => document.getElementById("date-export")?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };

  // the span the card prints: a lit line first, else the last one still showing, else none
  const cardSpan = useMemo(() => {
    if (sameDay(a, b)) return null;
    const shown = spanLines(a, b, edge).filter((l) => !hidden.includes(lineKey(l)));
    const pick = shown.find((l) => lit.includes(lineKey(l))) ?? shown[shown.length - 1];
    return pick ? pick.map(([n, u]) => `${n.toLocaleString("en-GB")} ${u}`).join(", ") : null;
  }, [a, b, edge, hidden, lit]);

  const uni = useMemo(() => universal(a), [a]);
  const phrases = useMemo(() => datePhrases(a), [a]);
  const whole = phrases.find((p) => p.key === "whole") ?? phrases[phrases.length - 1];
  const personal = born ? personalNumbers(toIso(born), new Date(a.y, a.m - 1, a.d)) : null;
  const sp = sameDay(a, b) ? null : span(a, b);

  return (
    <div className="flex flex-col gap-6 max-w-[960px]">
      <PageHead kicker="Decoder" title="Dates">
        <span className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => pickA(toIso(today))} disabled={sameDay(a, today)} className={secondaryBtn}>
            Today
          </button>
          <button type="button" onClick={save} aria-expanded={exporting} aria-controls="date-export" className={`${primaryBtn} gap-2`}>
            <span aria-hidden="true">⇩</span> {exporting ? "Close the download" : "Save as photo, GIF or video"}
          </button>
        </span>
      </PageHead>

      {/* the save card opens up here, under its button */}
      {exporting && <DateExport a={a} b={sameDay(a, b) ? null : b} edge={edge} labels={labels} span={cardSpan} />}

      {/* the date calculator first: two dates, the span between them */}
      <DateCalc
        a={a}
        b={b}
        edge={edge}
        offsets={offsets}
        onA={toA}
        onB={toB}
        onEdge={setEdge}
        onOffsets={offset}
        onReset={reset}
        labels={labels}
        onLabels={setLabels}
        hidden={hidden}
        lit={lit}
        onHide={(k) => setHidden((h) => (h.includes(k) ? h : [...h, k]))}
        onLight={(k) => setLit((l) => toggle(l, k))}
        onShowAll={() => setHidden([])}
      />

      <DateHero a={a} today={today} onPick={toA} exporting={exporting} onExport={save}>
        <p className={ds.heroFoot}>
          <span>
            Universal year <b>{uni.year}</b> · month <b>{uni.month}</b> · day <b>{uni.day}</b>
          </span>
          {personal && (
            <span title="From the birth date kept for your charts">
              Your personal year <b>{personal.personalYear}</b> · month <b>{personal.personalMonth}</b> · day <b>{personal.personalDay}</b>
            </span>
          )}
          <span>
            Decode it in words:{" "}
            <button type="button" onClick={() => openInCalculator(whole.text)} className={ds.wordsLink} title="Open these words in the calculator">
              &ldquo;{whole.text}&rdquo; in the calculator
            </button>
          </span>
        </p>
      </DateHero>

      {/* the kept dates, right under Keep: what you keep shows up at once, where you kept it */}
      <Kept a={a} today={today} onPick={pickA} />

      {/* the span */}
      {sp && (
        <section className="flex flex-col gap-3">
          <h3 className="eyebrow m-0 flex items-center gap-[0.7em]">
            <span aria-hidden="true" className="text-primary">
              ◆
            </span>
            {sp.days >= 0 ? "From" : "Back from"} {shortDate(a)} to {shortDate(b)}
          </h3>
          <div className="grid gap-2 grid-cols-2 desk:grid-cols-4">
            <Tile label="Days" n={Math.abs(sp.days)} note={`${sp.inclusive} with both ends in`} />
            <Tile label="Weeks" n={sp.weeks} note={sp.weekDays ? `and ${plural(sp.weekDays, "day")}` : "exactly"} />
            <Tile label="Months" n={sp.months} note={sp.monthDays ? `and ${plural(sp.monthDays, "day")}` : "to the day"} />
            <Tile label="Years" n={sp.years} note={`${sp.yearMonths} ${sp.yearMonths === 1 ? "month" : "months"}, ${plural(sp.yearDays, "day")}`} />
            <Tile label="Hours" n={sp.hours} />
            <Tile label="Minutes" n={sp.minutes} />
            <Tile label="Days, reduced" n={reduce(Math.abs(sp.days))} note={`from ${Math.abs(sp.days)}`} />
            <Tile label="Weekdays" n={0} text={`${WEEKDAYS[new Date(Date.UTC(a.y, a.m - 1, a.d)).getUTCDay()]} to ${WEEKDAYS[new Date(Date.UTC(b.y, b.m - 1, b.d)).getUTCDay()]}`} />
          </div>
        </section>
      )}

      {/* notable distances */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="eyebrow m-0 flex items-center gap-[0.7em]">
            <span aria-hidden="true" className="text-primary">
              ◆
            </span>
            Notable distances {back ? "before" : "after"} {shortDate(a)}
          </h3>
          <span className={c.tabs}>
            <button type="button" onClick={() => setBack(false)} aria-pressed={!back} className={`${c.tab} ${c.tabSm} ${!back ? c.tabOn : ""}`}>
              After
            </button>
            <button type="button" onClick={() => setBack(true)} aria-pressed={back} className={`${c.tab} ${c.tabSm} ${back ? c.tabOn : ""}`}>
              Before
            </button>
          </span>
        </div>
        <ul className="m-0 p-0 list-none grid gap-x-4 gap-y-1 grid-cols-1 min-[560px]:grid-cols-2 desk:grid-cols-3">
          {distances(a, NOTABLE.keys(), back).map(({ n, date }) => {
            const isB = !sameDay(a, b) && sameDay(date, b);
            const isToday = sameDay(date, today);
            return (
              <li key={n} className={`flex items-baseline gap-3 py-[0.35em] border-b border-line-soft text-small ${isB ? "text-primary" : "text-ink-2"}`}>
                <b className={`${c.mono} w-[3.2em] text-right font-medium ${isB ? "" : "text-ink-1"}`}>{n}</b>
                <button type="button" onClick={() => pickB(toIso(date))} className="bg-transparent border-0 p-0 text-left text-inherit cursor-pointer hover:text-primary" title="Make this the second date">
                  {WEEKDAYS[new Date(Date.UTC(date.y, date.m - 1, date.d)).getUTCDay()].slice(0, 3)} {shortDate(date)}
                </button>
                {isToday && <span className="chip-text text-primary">today</span>}
                <small className="ml-auto text-ink-4">{NOTABLE.get(n)}</small>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function Tile({ label, n, note, text }: { label: string; n: number; note?: string; text?: string }) {
  const hot = !text && NOTABLE.has(n);
  return (
    <div className={`surface-tile px-3 py-2.5 flex flex-col gap-1 ${hot ? "border-primary/60" : ""}`} title={hot ? `${n}: ${NOTABLE.get(n)}` : undefined}>
      <span className="microcap">{label}</span>
      {text ? <span className="text-small text-ink-1">{text}</span> : <b className={`num text-[1.6rem] leading-none font-medium ${hot ? "text-primary" : "text-ink-1"}`}>{n.toLocaleString("en-GB")}</b>}
      {note && <span className="text-tiny text-ink-4">{note}</span>}
    </div>
  );
}

/** The dates kept (in this browser, and in the account for a member), and the way to keep the one on the page. */
function Kept({ a, today, onPick }: { a: Ymd; today: Ymd; onPick: (iso: string) => void }) {
  const list = useKept();
  const sorted = useMemo(() => [...list].sort((x, y) => x.iso.localeCompare(y.iso)), [list]);

  return (
    <section className="surface-card p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="eyebrow m-0 flex items-center gap-[0.7em]">
          <span aria-hidden="true" className="text-primary">
            ◆
          </span>
          Kept dates
        </h3>
        <ListSyncNote sync={datesSync} thing="your kept dates" className="text-tiny text-ink-4" />
      </div>
      {sorted.length === 0 ? (
        <p className="m-0 text-small text-ink-3">Nothing kept yet. Keep the date above with Keep, and it lands here.</p>
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col">
          {sorted.map((k) => {
            const d = parseIso(k.iso);
            if (!d) return null;
            const n = daysBetween(today, d);
            const s = dateSums(d);
            return (
              <li key={k.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-2 border-b border-line-soft text-small ${sameDay(d, a) ? "text-primary" : "text-ink-2"}`}>
                <button type="button" onClick={() => onPick(k.iso)} className="bg-transparent border-0 p-0 text-left text-inherit cursor-pointer hover:text-primary font-semibold">
                  {shownLabel(k.label, k.iso) || longDate(d)}
                </button>
                <span className={`${c.mono} text-tiny text-ink-4`}>{longDate(d)}</span>
                <span className={`${c.mono} text-tiny text-ink-3`}>{n === 0 ? "today" : n > 0 ? `in ${plural(n, "day")}` : `${plural(-n, "day")} ago`}</span>
                <span className={`${c.mono} text-tiny text-ink-4`} title="Full date · reduced year · every digit · short year · short digits">
                  {s.slice(0, 5).map((x) => x.total).join(" · ")}
                </span>
                <button type="button" onClick={() => kept.remove(k.id)} className="ml-auto bg-transparent border-0 p-0 text-ink-4 hover:text-danger-text cursor-pointer text-tiny">
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="m-0 text-tiny text-ink-4">
        Birth details for your charts are kept separately, under <Link href="/astrology">Astrology</Link>.
      </p>
    </section>
  );
}
