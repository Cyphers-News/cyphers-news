"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { artOf, bandsOf, daysFrom, FILL_WORD, isSpan, spanWords, squarePaint } from "@/lib/year/items";
import { goneOf, litOf } from "@/lib/year/look";
import { isMaster, NUMBER_COLOUR, numbersOn } from "@/lib/year/numbers";
import { addDays, addMonths, daysInMonth, longDay, monthKey, sameDayIn, WEEKDAYS, type CalItem } from "@/lib/year/types";
import { BarFx, DayFx } from "./DayFx";
import { inkKind, paintVars } from "./paint";
import type { Carry } from "./useDragMove";
import styles from "./year.module.css";

/** A movable item as the drag and the keyboard carry it. */
export function carryOf(i: CalItem): Carry | null {
  if (!i.movable || !i.source) return null;
  return { key: i.key, title: i.title, colour: i.colour, source: i.source, day: i.day };
}

/** A click from a mouse or a trackpad, where a note box can take the typing at once (a finger would pop the keyboard up). */
function finePointer(e: MouseEvent): boolean {
  const t = "pointerType" in e ? (e as unknown as { pointerType: string }).pointerType : "";
  if (t) return t === "mouse";
  return typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

/** A note over several days as it crosses one week: from column c0 for n columns, in a lane under the dates. */
type Seg = { item: CalItem & { end: string }; c0: number; n: number; lane: number; head: boolean; tail: boolean };
/** The most bars a week stacks (more are still on their days, in the panel). */
const MAX_LANES = 3;

/** The bars a week draws, each in the first lane free from its first column, longest first. */
function segmentsOf(week: string[], byDay: Map<string, CalItem[]>): Seg[] {
  const spans = new Map<string, CalItem & { end: string }>();
  for (const d of week) for (const i of byDay.get(d) ?? []) if (isSpan(i)) spans.set(i.key, i);
  const segs = [...spans.values()].map((item) => {
    const c0 = item.day < week[0] ? 0 : week.indexOf(item.day);
    const c1 = item.end > week[6] ? 6 : week.indexOf(item.end);
    return { item, c0, n: c1 - c0 + 1, lane: 0, head: item.day >= week[0], tail: item.end <= week[6] };
  });
  segs.sort((a, b) => a.c0 - b.c0 || b.n - a.n || a.item.key.localeCompare(b.item.key));
  const lastCol: number[] = [];
  for (const s of segs) {
    let lane = lastCol.findIndex((c) => c < s.c0);
    if (lane < 0) lane = lastCol.push(-1) - 1;
    lastCol[lane] = s.c0 + s.n - 1;
    s.lane = lane;
  }
  return segs.filter((s) => s.lane < MAX_LANES);
}

/** The day under a point, if it is a day of the grid. */
function dayAt(x: number, y: number): string | null {
  const el = document.elementFromPoint(x, y);
  const cell = el instanceof HTMLElement ? el.closest<HTMLElement>('[role="gridcell"][data-day]') : null;
  return cell?.dataset.day ?? null;
}

/** The days the grid shows: Monday on or before the 1st to Sunday on or after the last. */
function weeksOf(month: string): string[][] {
  const first = `${month}-01`;
  const lead = (new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1, 12).getDay() + 6) % 7;
  const last = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  const weeks: string[][] = [];
  let d = addDays(first, -lead);
  while (d <= last || weeks[weeks.length - 1]?.length !== 7) {
    if (!weeks.length || weeks[weeks.length - 1].length === 7) weeks.push([]);
    weeks[weeks.length - 1].push(d);
    d = addDays(d, 1);
  }
  return weeks;
}

type Props = {
  month: string;
  today: string;
  selected: string | null;
  focusDay: string;
  byDay: Map<string, CalItem[]>;
  birthIso: string | null;
  lifePath: number | null;
  showNumbers: boolean;
  /** The animations stand still: switched off in Colours, or a device that asks for less motion. */
  still: boolean;
  /** The phone's day sheet lies over the month: its animations wait. */
  covered: boolean;
  dir: number;
  pulse: number;
  dropDay: string | null;
  carriedKey: string | null;
  holding: string | null;
  /** A drag is under way: a finger lifting at its end is not a swipe to the next month. */
  dragging: boolean;
  onNav: (day: string) => void;
  /** Open a day; `type` when the member can type straight away (a mouse click, Enter or N on a computer). */
  onEnter: (day: string, el: HTMLElement, type: boolean) => void;
  onEscape: () => void;
  onPickUp: (day: string) => void;
  onSwipe: (dir: 1 | -1) => void;
  onPointerDown: (e: PointerEvent<HTMLElement>, c: Carry) => void;
  /** The days picked for a note over several days, first to last, shown lit. */
  range: [string, string] | null;
  /** Days picked by dragging across them with a mouse, or Shift+click from the open day. */
  onRange: (a: string, b: string) => void;
  /** Picking a note's days with two clicks: the first day once it is clicked (the grid lights the days to the one under the pointer). */
  pickFrom: string | null;
};

/** From this many days with an animation on, a month plays fewer pieces on each: a stream every weekday should be as light as a birthday or two. */
const CROWD = 10;

export function MonthGrid(p: Props) {
  const weeks = weeksOf(p.month);
  // a birthday, a date, a stream… plays its little animation (this month's days only; one over several days plays along its bar)
  const playing = new Map(weeks.flat().filter((d) => monthKey(d) === p.month).map((d) => [d, artOf((p.byDay.get(d) ?? []).filter((i) => !isSpan(i)))]));
  const crowd = [...playing.values()].filter((art) => art.length > 0).length >= CROWD;
  const wantFocus = useRef(false);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const { focusDay, dragging } = p;
  // a mouse drag across empty days picks them for one note (lit as it goes)
  const [pick, setPick] = useState<[string, string] | null>(null);
  const [picking, setPicking] = useState(false);
  // with the first of two days clicked, the days up to the one under the pointer light up
  const [hoverDay, setHoverDay] = useState<string | null>(null);
  const from = p.pickFrom;
  // a new pick starts from where the pointer is next, not from the last pick's day
  const [hoverFor, setHoverFor] = useState(from);
  if (from !== hoverFor) {
    setHoverFor(from);
    setHoverDay(null);
  }
  const preview: [string, string] | null = from && hoverDay ? (hoverDay < from ? [hoverDay, from] : [from, hoverDay]) : null;
  const lit = pick ?? preview ?? p.range ?? (from ? [from, from] : null);
  const startPick = (e: PointerEvent<HTMLElement>, day: string) => {
    const id = e.pointerId;
    let last = day;
    setPicking(true);
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== id) return;
      const d = dayAt(ev.clientX, ev.clientY);
      if (!d || d === last) return;
      last = d;
      setPick(d === day ? null : d < day ? [d, day] : [day, d]);
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", stop);
      setPick(null);
      setPicking(false);
    };
    const up = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== id) return;
      stop();
      if (last === day) return; // a plain click: the day opens as before
      // the click that ends the drag is not a click on the day under it
      const swallow = (c: Event) => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
      p.onRange(day, last);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
  };

  // a long press that becomes a drag is not the start of a swipe
  useEffect(() => {
    if (dragging) swipe.current = null;
  }, [dragging]);

  // after a keyboard move, focus follows to the new day (also across a month change)
  useEffect(() => {
    if (!wantFocus.current) return;
    wantFocus.current = false;
    root.current?.querySelector<HTMLElement>(`[role="gridcell"][data-day="${focusDay}"]`)?.focus();
  }, [focusDay, p.month]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('[role="gridcell"]');
    if (!cell?.dataset.day) return;
    const day = cell.dataset.day;
    const wd = (new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), 12).getDay() + 6) % 7;
    const go = (to: string) => {
      e.preventDefault();
      // focus follows only when the day changes: a key that stays put (Home on a Monday) must not leave a request behind to steal focus later
      if (to !== focusDay) wantFocus.current = true;
      else root.current?.querySelector<HTMLElement>(`[role="gridcell"][data-day="${to}"]`)?.focus();
      p.onNav(to);
    };
    switch (e.key) {
      case "ArrowLeft":
        return go(addDays(day, -1));
      case "ArrowRight":
        return go(addDays(day, 1));
      case "ArrowUp":
        return go(addDays(day, -7));
      case "ArrowDown":
        return go(addDays(day, 7));
      case "PageUp":
        return go(sameDayIn(day, addMonths(monthKey(day), -1)));
      case "PageDown":
        return go(sameDayIn(day, addMonths(monthKey(day), 1)));
      case "Home":
        return go(addDays(day, -wd));
      case "End":
        return go(addDays(day, 6 - wd));
      case "t":
      case "T":
        return go(p.today);
      case "Enter":
      case " ":
        e.preventDefault();
        return p.onEnter(day, cell, true);
      case "n":
      case "N":
        // N: a note on this day, typed straight away
        e.preventDefault();
        return p.onEnter(day, cell, true);
      case "m":
      case "M":
        e.preventDefault();
        return p.onPickUp(day);
      case "Escape":
        return p.onEscape();
    }
  };

  return (
    <div
      ref={root}
      className={styles.gridWrap}
      data-picking={from ? "" : undefined}
      onPointerLeave={() => setHoverDay(null)}
      onPointerDownCapture={(e) => {
        if (e.pointerType !== "mouse") swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }}
      onPointerCancel={() => {
        swipe.current = null;
      }}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s || s.id !== e.pointerId || p.holding || p.dragging) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) p.onSwipe(dx < 0 ? 1 : -1);
      }}
    >
      <div role="grid" aria-labelledby="year-month-title" aria-readonly="true" onKeyDown={onKeyDown}>
        <div role="row" className={styles.weekdays}>
          {WEEKDAYS.map((w) => (
            <span key={w} role="columnheader" aria-label={w}>
              {w.slice(0, 3)}
            </span>
          ))}
        </div>
        <div key={p.month} className={`${styles.weeks} ${styles.slide}`} data-dir={p.dir || undefined} data-busy={picking || p.dragging || undefined} data-crowd={crowd || undefined} data-covered={p.covered || undefined}>
          {weeks.map((week) => {
            const segs = segmentsOf(week, p.byDay);
            const lanes = segs.reduce((m, s) => Math.max(m, s.lane + 1), 0);
            // two days picked for a note: a line runs from the first to the last inside the tops of the squares, above the date numbers
            const line = lit && lit[0] !== lit[1] && lit[0] <= week[6] && lit[1] >= week[0] ? { c0: lit[0] < week[0] ? 0 : week.indexOf(lit[0]), c1: lit[1] > week[6] ? 6 : week.indexOf(lit[1]), head: lit[0] >= week[0], tail: lit[1] <= week[6] } : null;
            return (
            <div key={week[0]} role="row" className={styles.week} style={{ "--lanes": lanes } as CSSProperties}>
              {week.map((day) => {
                const all = p.byDay.get(day) ?? [];
                // a note over several days is drawn once, as a bar across them; the square lists the rest
                const items = all.filter((i) => !isSpan(i));
                const spans = all.filter(isSpan);
                const out = monthKey(day) !== p.month;
                const n = p.showNumbers && p.birthIso ? numbersOn(p.birthIso, day) : null;
                const ring = n && (isMaster(n.day) || n.day === p.lifePath);
                const isToday = day === p.today;
                // a day already gone is dimmed, so today and what's ahead stand out
                const past = day < p.today;
                // a key day fills its whole square: gold for a birthday, your own colours for yours (each brand its own), ice blue for the sky
                const bands = bandsOf(items);
                const kinds = [...new Set(bands.map((b) => b.kind))];
                // on a day of the month before or after the colour is only a strip: as it reads on the dark, or a black brand would have none
                const paint = squarePaint(out ? bands.map((b) => ({ ...b, colour: litOf(b.colour) })) : bands, past);
                const art = playing.get(day) ?? [];
                const notes = items.filter((i) => i.kind === "note" || i.kind === "yearly").length;
                const plans = items.filter((i) => i.kind === "goal").length;
                const said = items.filter((i) => i.kind !== "note" && i.kind !== "yearly" && i.kind !== "goal").map((i) => i.title);
                const ringWhy = ring && n ? (isMaster(n.day) ? ", a master number" : ", the same as your life path") : "";
                const across = spans.map((i) => `${i.title}, ${spanWords(i.day, i.end)}`);
                // the colours say whose a day is: so do the words
                const brands = [...new Set(items.flatMap((i) => i.brand ?? []))];
                const inLit = !!lit && day >= lit[0] && day <= lit[1];
                const label = [isToday ? `Today, ${longDay(day)}` : longDay(day), past ? "gone" : null, inLit ? "picked" : null, kinds.length ? `key day: ${kinds.map((f) => FILL_WORD[f].day).join(" and ")}` : null, n ? `personal day ${n.day}${ringWhy}` : null, ...said, notes ? `${notes} note${notes === 1 ? "" : "s"}` : null, plans ? `${plans} plan${plans === 1 ? "" : "s"}` : null, brands.length ? `for ${brands.join(" and ")}` : null, ...across].filter(Boolean).join(", ");
                // a long press on a phone picks up the day's first note (one over several days only from its first day)
                const firstMovable = [...items, ...spans.filter((i) => i.day === day)].map(carryOf).find(Boolean) ?? null;
                return (
                  <div
                    key={isToday ? `${day}:${p.pulse}` : day}
                    role="gridcell"
                    tabIndex={day === p.focusDay ? 0 : -1}
                    aria-selected={day === p.selected}
                    aria-current={isToday ? "date" : undefined}
                    aria-label={label}
                    data-day={day}
                    data-out={out || undefined}
                    data-today={isToday || undefined}
                    data-past={past || undefined}
                    data-fill={paint ? kinds.join(" ") : undefined}
                    data-many={paint?.many || undefined}
                    data-ink={paint ? inkKind(paint.ink) : undefined}
                    data-fx={art.length || undefined}
                    data-drop={p.dropDay === day || undefined}
                    data-lit={inLit || undefined}
                    className={`${styles.cell} ${isToday ? styles.breathe : ""} ${firstMovable && p.holding === firstMovable.key ? styles.holding : ""}`}
                    style={{ ...(paint && { "--fill": paint.image, "--sq": paint.colour, "--sq-ink": paint.ink }), ...(art.length > 0 && { "--glow": litOf(art[0].colour) }) } as CSSProperties}
                    onClick={(e) => {
                      // Shift+click from the open day picks the days between for one note
                      if (e.shiftKey && p.selected && p.selected !== day) return p.onRange(p.selected, day);
                      p.onEnter(day, e.currentTarget, finePointer(e.nativeEvent));
                    }}
                    onPointerEnter={from ? () => setHoverDay(day) : undefined}
                    onContextMenu={(e) => {
                      // a long press that is picking up a note must not open the phone's menu
                      if (p.holding || p.dragging) e.preventDefault();
                    }}
                    onPointerDown={(e) => {
                      // on a phone the notes are dots: a long press on the day picks up its first note
                      if (e.pointerType !== "mouse" && firstMovable) p.onPointerDown(e, firstMovable);
                      // with a mouse, a press that drags across other days picks them (a press on a note drags the note instead)
                      else if (e.pointerType === "mouse" && e.button === 0 && !e.shiftKey && !p.holding && !p.dragging) startPick(e, day);
                    }}
                  >
                    <DayFx art={art} still={p.still} glass={paint?.many} numbered={n !== null} />
                    <span className={styles.cellTop} aria-hidden="true">
                      <span className={styles.date}>{Number(day.slice(8, 10))}</span>
                      {isToday && <span className={styles.todayTag}>Today</span>}
                    </span>
                    <span className={styles.items} aria-hidden="true">
                      {items.slice(0, 3).map((i) => {
                        const c = carryOf(i);
                        return (
                          <span
                            key={i.key}
                            className={styles.mini}
                            style={paintVars(i.colour)}
                            data-faint={i.faint || undefined}
                            data-movable={c ? "" : undefined}
                            data-carried={p.carriedKey === i.key || undefined}
                            onPointerDown={c ? (e) => p.onPointerDown(e, c) : undefined}
                          >
                            <span className={styles.miniGlyph}>{i.glyph}</span>
                            <span className={styles.miniText}>{i.short}</span>
                          </span>
                        );
                      })}
                      {items.length > 3 && <span className={styles.more}>+{items.length - 3}</span>}
                    </span>
                    <span className={styles.dots} aria-hidden="true">
                      {items.slice(0, 3).map((i) => (
                        <span key={i.key} className={styles.dot} data-faint={i.faint || undefined} style={paintVars(i.colour)} />
                      ))}
                      {items.length > 3 && <span className={styles.more}>+</span>}
                    </span>
                    {/* the personal day number sits in the bottom corner; the key under the grid says what it is */}
                    {n && (
                      <span className={styles.pday} aria-hidden="true" data-ring={ring || undefined} style={{ "--n": NUMBER_COLOUR[n.day] } as CSSProperties} title={`Personal day ${n.day}`}>
                        {n.day}
                      </span>
                    )}
                  </div>
                );
              })}
              {segs.map((s) => {
                const c = carryOf(s.item);
                // how much of the whole note this week's piece is, so what runs along it goes from one week on into the next
                const days = daysFrom(s.item.day, s.item.end) + 1;
                const from = daysFrom(s.item.day, week[s.c0]) / days;
                return (
                  <span
                    key={s.item.key}
                    aria-hidden="true"
                    className={styles.span}
                    data-head={s.head || undefined}
                    data-tail={s.tail || undefined}
                    data-faint={s.item.faint || undefined}
                    data-movable={c ? "" : undefined}
                    data-carried={p.carriedKey === s.item.key || undefined}
                    title={`${s.item.title} · ${spanWords(s.item.day, s.item.end)}`}
                    style={{ "--c0": s.c0, "--n": s.n, "--lane": s.lane, ...paintVars(s.item.end < p.today ? goneOf(s.item.colour) : s.item.colour) } as CSSProperties}
                    onPointerDown={c ? (e) => p.onPointerDown(e, c) : undefined}
                    onClick={(e) => {
                      // the bar opens the day it was clicked on
                      const row = e.currentTarget.parentElement;
                      if (!row) return;
                      const r = row.getBoundingClientRect();
                      const col = Math.min(6, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * 7)));
                      const cell = row.querySelector<HTMLElement>(`[role="gridcell"][data-day="${week[col]}"]`);
                      if (cell) p.onEnter(week[col], cell, finePointer(e.nativeEvent));
                    }}
                  >
                    {s.item.fx && !s.item.faint && !s.item.done && <BarFx kind={s.item.fx} still={p.still} days={days} from={from} to={from + s.n / days} />}
                    <span className={styles.spanLabel}>
                      <span className={styles.spanGlyph}>{s.item.glyph}</span>
                      <span className={styles.spanText}>{s.item.short}</span>
                    </span>
                  </span>
                );
              })}
              {line && lit && (
                <span
                  aria-hidden="true"
                  className={styles.pickLine}
                  data-head={line.head || undefined}
                  data-tail={line.tail || undefined}
                  style={{ "--c0": line.c0, "--n": line.c1 - line.c0 + 1 } as CSSProperties}
                >
                  {line.head && <span className={styles.pickLen}>{daysFrom(lit[0], lit[1]) + 1} days</span>}
                </span>
              )}
            </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
