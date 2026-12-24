"use client";

import { useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { dayOfYear, daysBetween, daysInYear, MONTHS, nth, sameDay, spanLines, WEEKDAYS, weekday, type Ymd } from "@/lib/dates/numerology";
import { miniBtn } from "@/components/form-styles";

export type Edge = -1 | 0 | 1;
export type Offsets = { y: number; m: number; w: number; d: number };
export const NO_OFFSET: Offsets = { y: 0, m: 0, w: 0, d: 0 };
/** Names given to the two dates (a birthday, a trip), typed beside From and To and printed on the card; empty until typed. */
export type Labels = [string, string];
export const DEFAULT_LABELS: Labels = ["", ""];

/** A result line's shape ("months+days"), so one hidden or lit stays so while the dates change. */
export const lineKey = (line: [number, string][]) => line.map(([, u]) => u.replace(/s$/, "")).join("+");

/**
 * The date calculator, laid out the way the calculator's own Date Calculator
 * is: the two dates as Month, Day and Year boxes on the left with Include End
 * Date, Exclude Start Date and Add/Subtract under them, and on the right the
 * result in big type: from the earlier date to the later, each with its day
 * of the year and days remaining, then the span every way it can be said.
 * The arrow keys, and the ‹ and › joined to each box, step it down or up; a
 * number past its end rolls over (the 32nd of December is the 1st of
 * January), as the original's boxes do. From and To over the result stay
 * put, each with an empty box beside it for a name (the name stays with its
 * date when the later one is put first); a click on a result line
 * lights it, and a right click (ctrl click on a Mac) takes it off the view,
 * until Show them again or Reset all dates.
 */
export function DateCalc({
  a,
  b,
  edge,
  offsets,
  onA,
  onB,
  onEdge,
  onOffsets,
  onReset,
  labels,
  onLabels,
  hidden,
  lit,
  onHide,
  onLight,
  onShowAll,
}: {
  a: Ymd;
  b: Ymd;
  edge: Edge;
  offsets: Offsets;
  onA: (d: Ymd) => void;
  onB: (d: Ymd) => void;
  onEdge: (e: Edge) => void;
  onOffsets: (o: Offsets) => void;
  onReset: () => void;
  labels: Labels;
  onLabels: (l: Labels) => void;
  /** Result lines taken off the view, and lines lit, by their lineKey. */
  hidden: string[];
  lit: string[];
  onHide: (key: string) => void;
  onLight: (key: string) => void;
  onShowAll: () => void;
}) {
  // the earlier date goes first; each keeps its own name
  const flipped = daysBetween(a, b) < 0;
  const [lo, hi] = flipped ? [b, a] : [a, b];
  const [loAt, hiAt] = flipped ? [1, 0] : [0, 1];
  const name = (i: number, v: string) => onLabels(i === 0 ? [v, labels[1]] : [labels[0], v]);
  const lines = spanLines(a, b, edge);
  const shown = lines.filter((l) => !hidden.includes(lineKey(l)));
  const gone = lines.length - shown.length;
  const same = sameDay(a, b);

  return (
    <section aria-label="Date calculator" className="datePanel surface-card overflow-hidden grid desk:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
      <div className="p-5 desk:p-6 flex flex-col gap-5 border-b desk:border-b-0 desk:border-r border-line">
        <DateBoxes label="The date" value={a} onChange={onA} />
        <DateBoxes label="To" value={b} onChange={onB} />

        <div className="flex flex-col gap-2">
          <Check label="Include End Date" checked={edge === 1} onChange={(on) => onEdge(on ? 1 : 0)} />
          <Check label="Exclude Start Date" checked={edge === -1} onChange={(on) => onEdge(on ? -1 : 0)} />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <span className="microcap">Add / subtract</span>
            <button type="button" onClick={onReset} className={miniBtn}>
              Reset all dates
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                ["y", "Year"],
                ["m", "Month"],
                ["w", "Week"],
                ["d", "Day"],
              ] as const
            ).map(([k, name]) => (
              <Box key={k} label={name} name={`${name}s to add or subtract`} value={offsets[k]} signed onCommit={(n) => onOffsets({ ...offsets, [k]: n })} small />
            ))}
          </div>
          <p className="m-0 text-tiny text-ink-4">Moves the second date from the first. Below zero goes back.</p>
        </div>
      </div>

      <div className="p-6 desk:p-8 flex flex-col items-center justify-center gap-5 text-center bg-[color-mix(in_oklab,var(--cyphers-primary)_3%,transparent)]">
        {same ? (
          <BigDate d={lo} kicker={<span className="microcap">The date</span>} />
        ) : (
          <>
            <BigDate d={lo} kicker={<Label word="From" value={labels[loAt]} onChange={(v) => name(loAt, v)} />} />
            <BigDate end d={hi} kicker={<Label word="To" value={labels[hiAt]} onChange={(v) => name(hiAt, v)} />} />
          </>
        )}
        <div className="durationResult w-full max-w-[34em] rounded-tile bg-raised/70 border border-line px-3 py-3 flex flex-col gap-1">
          <ul aria-label="The span, every way it can be said" className="m-0 p-0 list-none flex flex-col gap-0.5">
            {shown.map((l) => {
              const key = lineKey(l);
              const last = l === lines[lines.length - 1];
              const on = lit.includes(key);
              const hide = (e: MouseEvent) => {
                e.preventDefault();
                onHide(key);
              };
              return (
                <li key={key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={(e) => (e.ctrlKey ? onHide(key) : onLight(key))}
                    onContextMenu={hide}
                    onKeyDown={(e) => {
                      if (e.key === "Delete" || e.key === "Backspace") {
                        e.preventDefault();
                        onHide(key);
                      }
                    }}
                    title="Click to light it · right click or ctrl click to hide it"
                    className={`w-full border-0 rounded-ctrl px-2 py-1 cursor-pointer text-center transition-colors ${last ? "text-title" : "text-small text-ink-2"} ${on ? "bg-[color-mix(in_oklab,var(--cyphers-primary)_16%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--cyphers-primary)_45%,transparent)]" : "bg-transparent hover:bg-[rgba(255,255,255,0.04)]"}`}
                  >
                    {l.map(([n, u], j) => (
                      <span key={j}>
                        {j > 0 && ", "}
                        <b className={`num font-medium ${last || on ? "text-primary" : "text-ink-1"}`}>{n.toLocaleString("en-GB")}</b> {u}
                      </span>
                    ))}
                  </button>
                </li>
              );
            })}
          </ul>
          {shown.length === 0 && <p className="m-0 text-small text-ink-3">Every line is hidden.</p>}
          {edge !== 0 && <p className="m-0 text-tiny text-ink-4">({edge === 1 ? "including end date" : "excluding start date"})</p>}
          {gone > 0 && (
            <button type="button" onClick={onShowAll} className={`${miniBtn} self-center mt-1`}>
              Show {gone === 1 ? "the hidden line" : `the ${gone} hidden lines`}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/** One date in big type: the weekday, the date, its day of the year and days remaining. */
function BigDate({ kicker, d,end }: {end?:boolean; kicker: ReactNode; d: Ymd }) {
  const doy = dayOfYear(d);
  const left = daysInYear(d.y) - doy;
  return (
    <div className="w-full flex flex-col items-center gap-1">
      {kicker}
      <p className="m-0 text-[clamp(1.05rem,2vw,1.4rem)] text-ink-3 leading-tight">{WEEKDAYS[weekday(d)]},</p>
      <p className="m-0 display text-[clamp(2.2rem,5vw,3.8rem)] leading-none text-ink-1 [text-shadow:var(--glow-text)] [text-wrap:balance]">
        {MONTHS[d.m - 1]} {d.d}, {d.y}
      </p>
      <span className="yearTrack" data-end={end} aria-hidden="true" style={{"--elapsed":100*doy/(doy+left)+"%"} as React.CSSProperties}/>
      <p className="m-0 text-small text-ink-2">
        <b className="num font-medium text-ink-1">{nth(doy)}</b> day of the year / <b className="num font-medium text-ink-1">{left}</b> {left === 1 ? "day" : "days"} remaining
      </p>
    </div>
  );
}

/**
 * Over a date in the result: From or To, and beside it an empty box to type
 * a name into. No words inside the box: the box itself says
 * "type here"; its name for screen readers is in aria-label.
 */
function Label({ word, value, onChange }: { word: "From" | "To"; value: string; onChange: (v: string) => void }) {
  return (
    <label className="inline-flex max-w-full items-center gap-2.5 cursor-text">
      <span className="microcap text-ink-2">{word}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, 40))}
        maxLength={40}
        spellCheck={false}
        aria-label={`A name for the ${word === "From" ? "earlier" : "later"} date, printed on the card`}
        className="w-[11rem] max-w-[55vw] rounded-ctrl bg-well border border-line-ctrl px-3 py-1 text-small text-center text-ink-1 outline-none transition-colors hover:border-line-ctrl-strong focus:border-primary focus:shadow-focus"
      />
    </label>
  );
}

/** Month, Day and Year boxes under the date written out, as the original lays them. */
function DateBoxes({ label, value, onChange }: { label: string; value: Ymd; onChange: (d: Ymd) => void }) {
  // a number past its end rolls over, the way the original's boxes do
  const roll = (y: number, m: number, d: number) => {
    const t = new Date(Date.UTC(2000, 0, 1));
    t.setUTCFullYear(y, m - 1, d);
    const next = { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
    if (next.y >= 1 && next.y <= 9999) onChange(next);
  };
  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-baseline justify-between gap-3">
        <span className="microcap">{label}</span>
        <span className="text-small font-semibold text-ink-1">
          {MONTHS[value.m - 1]} {value.d}, {value.y}
        </span>
      </span>
      <div className="grid grid-cols-[1fr_1fr_1.6fr] gap-2">
        <Box label="Month" name={`${label}: month`} value={value.m} onCommit={(n) => roll(value.y, n, value.d)} arrows />
        <Box label="Day" name={`${label}: day`} value={value.d} onCommit={(n) => roll(value.y, value.m, n)} arrows />
        <Box label="Year" name={`${label}: year`} value={value.y} min={1000} onCommit={(n) => roll(n, value.m, value.d)} arrows />
      </div>
    </div>
  );
}

/**
 * One number box: what you type is kept as typed while you are in it, and
 * committed whenever it reads as a number (a year only from four digits, so
 * typing 2026 does not pass through the year 2); leaving it shows the value
 * the date settled on. Up and down step it by one; with `arrows`, so do the
 * ‹ and › joined to its sides, down and up (a date box steps past its end
 * and rolls over: down from the 1st is the last day of the month before).
 */
function Box({ label, name, value, onCommit, min, signed = false, small = false, arrows = false }: { label: string; name: string; value: number; onCommit: (n: number) => void; min?: number; signed?: boolean; small?: boolean; arrows?: boolean }) {
  // typed text while the box has focus; the settled value otherwise (another box rolled it over, Reset, Today)
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);

  const take = (raw: string) => {
    const clean = signed ? raw.replace(/[^\d-]/g, "").replace(/(?!^)-/g, "") : raw.replace(/\D/g, "");
    setText(clean);
    if (clean === "" || clean === "-") {
      if (signed) onCommit(0);
      return;
    }
    const n = Number(clean);
    if (!Number.isFinite(n) || (min !== undefined && n < min)) return;
    onCommit(n);
  };
  const bump = (by: 1 | -1) => {
    const n = value + by;
    // a date box may go to 0 and roll back a month or a year; anything else stops at 1, the year at its least
    if (!signed && n < (arrows ? 0 : 1)) return;
    if (min !== undefined && n < min) return;
    setText(String(n));
    onCommit(n);
  };
  const step = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    bump(e.key === "ArrowUp" ? 1 : -1);
  };
  // the arrows are part of the box, one either side of the number: ‹ counts down, › counts up
  const arrow = (by: 1 | -1) => (
    <button type="button" tabIndex={-1} onClick={() => bump(by)} aria-label={`${by === 1 ? "Up" : "Down"} one: ${name}`} title={by === 1 ? "Up one" : "Down one"} className={`shrink-0 grid place-items-center w-7 border-0 ${by === 1 ? "border-l" : "border-r"} border-solid border-line-ctrl bg-transparent text-[1.15rem] leading-none text-ink-3 cursor-pointer hover:bg-raised hover:text-primary active:bg-[color-mix(in_oklab,var(--cyphers-primary)_18%,transparent)] transition-colors`}>
      <span aria-hidden="true">{by === 1 ? "›" : "‹"}</span>
    </button>
  );
  const size = small ? "text-[1.05rem] py-1.5" : arrows ? "text-[clamp(1.25rem,2.4vw,1.7rem)] py-1" : "text-[clamp(1.5rem,3vw,2rem)] py-1";

  return (
    <label className="flex flex-col items-center gap-1 min-w-0 w-full">
      <span className={arrows ? "flex w-full min-w-0 items-stretch overflow-hidden rounded-ctrl bg-well border-2 border-line-ctrl transition-colors hover:border-line-ctrl-strong focus-within:border-primary focus-within:shadow-focus" : "contents"}>
      {arrows && arrow(-1)}
      <input
        value={focused ? text : String(value)}
        onChange={(e) => take(e.target.value)}
        onKeyDown={step}
        onFocus={(e) => {
          setText(String(value));
          setFocused(true);
          e.currentTarget.select();
        }}
        onBlur={() => setFocused(false)}
        inputMode="numeric"
        aria-label={name}
        className={`w-full min-w-0 text-center num font-medium text-ink-1 outline-none ${arrows ? "bg-transparent border-0" : "rounded-ctrl bg-well border-2 border-line-ctrl hover:border-line-ctrl-strong focus:border-primary focus:shadow-focus"} ${size}`}
      />
      {arrows && arrow(1)}
      </span>
      <span className="text-tiny text-ink-3">{label}</span>
    </label>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="inline-flex items-center gap-[0.7em] text-small text-ink-2 cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="w-[1.25em] h-[1.25em] accent-primary" />
      {label}
    </label>
  );
}
