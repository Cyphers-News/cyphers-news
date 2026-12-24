"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type Ref, type RefObject } from "react";
import { glowMove } from "@/components/astro/Spotlight";
import fx from "@/components/astro/astro.module.css";
import { miniBtn } from "@/components/form-styles";
import type { KeptDate } from "@/components/dates/kept-store";
import type { Goal } from "@/lib/planner/store";
import { daysFrom, fxOf, isNote, isSpan, isYearly, MAX_SPAN_DAYS, readLabel, readQuick, spanWords, textRoom, zoneName } from "@/lib/year/items";
import { addDays, dateOf, isPlainDay, longDay, type CalItem, type Lane } from "@/lib/year/types";
import { DayFx } from "./DayFx";
import { carryOf } from "./MonthGrid";
import { NoteEditor, type Draft } from "./NoteEditor";
import type { Carry } from "./useDragMove";
import styles from "./year.module.css";

const SKY_KINDS = new Set(["moon", "eclipse", "station", "season", "transit", "return", "solar-return"]);

/** A transit's name without the count of its passes ("Saturn conjunct your Moon", not ", passes 2–3 of 3"): the count is in its tooltip. */
const plain = (title: string) => title.replace(/,\s*pass(es)? \d.*$/, "");

/** Which label a fact wears: the sky's dates are computed, the numbers are counted, your own things need none. */
function factLabel(i: CalItem): string | null {
  if (SKY_KINDS.has(i.kind)) return "Sky";
  if (i.kind === "birthday") return i.fact?.includes("Sun") ? "Sky" : "Numbers";
  if (i.kind === "year-turn") return "Numbers";
  return null;
}

type Props = {
  day: string;
  items: CalItem[];
  lanes: Lane[];
  birthIso: string | null;
  kept: KeptDate[];
  headingId: string;
  headingRef?: Ref<HTMLHeadingElement>;
  /** The quick note box, so the calendar can put the typing there when a day is opened. */
  quickRef?: RefObject<HTMLInputElement | null>;
  /** Escape in an empty note box: back to the day in the grid (on a computer). */
  onBack?: () => void;
  carriedKey: string | null;
  holding: string | null;
  onMove: (c: Carry, day: string) => void;
  onPickUp: (c: Carry) => void;
  onRemove: (id: string) => void;
  onDone: (goalId: string, on: boolean) => void;
  onSave: (day: string, d: Draft) => string | null;
  /** The last day of the note being written, when it covers several days (picked by dragging across the days, or here). */
  until: string | null;
  onUntil: (day: string | null) => void;
  /** Several days ticked or unticked: ticked, the next day clicked on the calendar is the last one. */
  onSeveral?: (on: boolean) => void;
  onPointerDown: (e: PointerEvent<HTMLElement>, c: Carry) => void;
  onClose?: () => void;
};

/**
 * One day in full: its numbers, everything on it with what it is and how
 * it is read, the transits in orb, and a place to add a note or a plan.
 * Your own notes and plans can be moved from here without dragging.
 */
/**
 * A date to move something to. A date box sends a half-typed year (0002)
 * on every key, so nothing moves until Enter or the button.
 */
function DateField({ id, label, initial, action, onPick }: { id: string; label: string; initial: string; action: string; onPick: (day: string) => void }) {
  const [v, setV] = useState(initial);
  const ok = isPlainDay(v) && v !== initial;
  const go = () => ok && onPick(v);
  return (
    <span className="inline-flex items-center gap-2">
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="date"
        min="1900-01-01"
        max="2199-12-31"
        className={`rounded-ctrl bg-well border border-line-ctrl text-ink-1 px-2 py-1 ${styles.field} w-[10em]`}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            go();
          }
        }}
      />
      <button type="button" className={miniBtn} disabled={!ok} onClick={go}>
        {action}
      </button>
    </span>
  );
}

/**
 * A note in one line: type, Enter, done. A time at the start ("9:30 dentist",
 * "2pm call") is the note's time; "Every year" makes it come back each year.
 * More… opens the full editor, for a plan or to change the details.
 */
/**
 * The last day of a note over several days. A date box sends half-typed
 * years on every key, so only a real day after the first reaches the
 * calendar; one picked by dragging across the days shows here too.
 */
function UntilField({ id, day, until, onUntil }: { id: string; day: string; until: string | null; onUntil: (day: string | null) => void }) {
  const [v, setV] = useState(until ?? "");
  // a range picked on the grid replaces what is in the box
  const [was, setWas] = useState(until);
  if (until !== was) {
    setWas(until);
    setV(until ?? "");
  }
  return (
    <span className={styles.until}>
      <label htmlFor={id}>Until</label>
      <input
        id={id}
        type="date"
        min={addDays(day, 1)}
        max={addDays(day, MAX_SPAN_DAYS)}
        className={`rounded-ctrl bg-well border border-line-ctrl text-ink-1 px-2 py-1 ${styles.field} w-[10em]`}
        value={v}
        onChange={(e) => {
          const next = e.target.value;
          setV(next);
          if (isPlainDay(next) && next > day && daysFrom(day, next) <= MAX_SPAN_DAYS) onUntil(next);
        }}
      />
      {until && <span className="text-micro text-ink-3">{spanWords(day, until)}</span>}
    </span>
  );
}

function QuickNote({ day, until, onUntil, onSeveral, inputRef, onSave, onMore, onBack }: { day: string; until: string | null; onUntil: (day: string | null) => void; onSeveral?: (on: boolean) => void; inputRef?: RefObject<HTMLInputElement | null>; onSave: (d: Draft) => string | null; onMore: (d: Draft) => void; onBack?: () => void }) {
  const id = useId();
  const [text, setText] = useState("");
  const [yearly, setYearly] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // empty since it opened or since a save (not cleared by hand): there Ctrl/Cmd+Z undoes the calendar's last change, not the typing
  const [fresh, setFresh] = useState(true);
  const q = readQuick(text);
  const end = until ?? undefined;
  const left = textRoom(q.time, end) - q.text.length;
  const draft = (): Draft => ({ text: q.text, time: q.time ?? "", kind: yearly ? "yearly" : "note", detail: "", end: end ?? "" });
  const submit = () => {
    if (!q.text) return;
    if (left < 0) return setErr(`That's ${-left} character${left === -1 ? "" : "s"} too long: a note holds ${textRoom(q.time, end)}. Use More… for a plan with room for detail.`);
    const e = onSave(draft());
    setErr(e);
    if (e) return;
    // saved: the box empties, and Every year goes back off so the next note isn't yearly by surprise
    setText("");
    setYearly(false);
    setFresh(true);
  };
  return (
    <form
      className={styles.quick}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor={id} className="sr-only">
        Add a note to {longDay(day)}
      </label>
      <div className={styles.quickRow}>
        <input
          id={id}
          ref={inputRef}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setFresh(false);
            if (err) setErr(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            // Escape clears what's typed; in an empty box it goes back to the day (or closes the phone's sheet)
            if (text) {
              e.preventDefault();
              e.stopPropagation();
              setText("");
              setErr(null);
            } else if (onBack) {
              e.preventDefault();
              e.stopPropagation();
              onBack();
            }
          }}
          placeholder={until ? "Name these days" : "Add a note"}
          title="Enter saves. Start with a time, like 9:30, to set one."
          autoComplete="off"
          enterKeyHint="done"
          data-quick={fresh ? "fresh" : ""}
          maxLength={120}
          aria-invalid={err ? true : undefined}
          aria-describedby={`${id}-hint${err ? ` ${id}-err` : ""}`}
          className={styles.quickInput}
        />
        <button type="submit" className={styles.quickAdd} disabled={!q.text}>
          Add
        </button>
      </div>
      <div className={styles.quickMeta}>
        <label className={styles.quickYearly}>
          <input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} />
          Every year
        </label>
        <label className={styles.quickYearly} title="Then click the last day on the calendar (or drag across the days)">
          <input type="checkbox" checked={until !== null} onChange={(e) => (onSeveral ? onSeveral(e.target.checked) : onUntil(e.target.checked ? addDays(day, 1) : null))} />
          Several days
        </label>
        <span id={`${id}-hint`} className="min-w-0 flex-1 text-micro text-ink-4">
          {q.time && (
            <>
              At <strong className="text-ink-2 font-mono">{q.time}</strong>
            </>
          )}
          {left <= 10 && q.text ? `${q.time ? " · " : ""}${left < 0 ? `${-left} too long` : `${left} left`}` : ""}
        </span>
        <button
          type="button"
          className={styles.quickMore}
          onClick={() => {
            onMore(draft());
            setText("");
          }}
        >
          More…
        </button>
      </div>
      {until !== null && <UntilField id={`${id}-until`} day={day} until={until} onUntil={onUntil} />}
      {err && (
        <p id={`${id}-err`} role="alert" className="m-0 text-tiny text-danger-text">
          {err}
        </p>
      )}
    </form>
  );
}

export function DayPanel({ headingRef, quickRef, ...p }: Props) {
  const [moving, setMoving] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  // when the full editor closes, focus goes back to the note box
  const ownQuick = useRef<HTMLInputElement>(null);
  const quick = quickRef ?? ownQuick;
  const [closed, setClosed] = useState(0);
  useEffect(() => {
    if (closed) quick.current?.focus();
  }, [closed, quick]);
  const closeEditor = () => {
    setDraft(null);
    setClosed((x) => x + 1);
  };
  const zone = zoneName();
  const d = dateOf(p.day);
  const weekday = d.toLocaleDateString("en-GB", { weekday: "long" });
  const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "long" });

  const startEdit = (i: CalItem) => {
    const k = i.source?.type === "kept" ? p.kept.find((x) => x.id === i.source!.id) : null;
    if (!k) return;
    const { time, text } = readLabel(k.label);
    // a note over several days opens with its first and last day as this year shows them
    setDraft({ text, time: time ?? "", kind: isYearly(k.id) ? "yearly" : "note", detail: "", from: i.day, end: i.end ?? "", editing: { id: k.id } });
  };

  return (
    <div className={styles.panel}>
      {/* calm: the day, a note box, what's on it; no personal-day line or standing hints */}
      <div className={`${styles.panelHead} flex items-start justify-between gap-3`}>
        <DayFx kinds={fxOf(p.items)} fall={110} />
        <h2 id={p.headingId} ref={headingRef} tabIndex={-1} aria-label={longDay(p.day)} className="m-0 min-w-0 flex flex-col gap-1 outline-none">
          <span className="microcap text-ink-3">{weekday}</span>
          <span className="display text-[1.7rem] leading-none">{date}</span>
        </h2>
        {p.onClose && (
          <button type="button" className={miniBtn} onClick={p.onClose} aria-label="Close the day">
            ✕
          </button>
        )}
      </div>

      {draft ? (
        <NoteEditor
          key={JSON.stringify(draft)}
          day={p.day}
          initial={draft}
          onCancel={closeEditor}
          onSave={(d) => {
            const err = p.onSave(p.day, d);
            if (!err) closeEditor();
            return err;
          }}
        />
      ) : (
        <QuickNote day={p.day} until={p.until} onUntil={p.onUntil} onSeveral={p.onSeveral} inputRef={quick} onSave={(d) => p.onSave(p.day, d)} onMore={setDraft} onBack={p.onBack} />
      )}

      <ul className="m-0 p-0 list-none flex flex-col gap-2">
        {p.items.map((i) => {
          const c = carryOf(i);
          const label = factLabel(i);
          const keptId = i.source?.type === "kept" ? i.source.id : null;
          const ownNote = keptId !== null && (isNote(keptId) || isYearly(keptId));
          return (
            <li key={i.key}>
              <article
                className={`${fx.card} ${fx.calm} ${styles.card} ${p.holding === i.key ? styles.holding : ""}`}
                style={{ "--a": i.colour, "--b": i.colour, opacity: i.faint ? 0.88 : undefined, userSelect: c ? "none" : undefined } as CSSProperties}
                data-glow=""
                data-movable={c ? "" : undefined}
                data-carried={p.carriedKey === i.key || undefined}
                onPointerMove={glowMove}
                onPointerDown={c ? (e) => !(e.target as HTMLElement).closest("button,input,a,textarea") && p.onPointerDown(e, c) : undefined}
                onKeyDown={(e) => {
                  if (c && (e.key === "m" || e.key === "M") && !(e.target as HTMLElement).closest("input,textarea")) {
                    e.preventDefault();
                    p.onPickUp(c);
                  }
                }}
              >
                <div className="flex items-start gap-3">
                  <span className={styles.glyph} aria-hidden="true">
                    {i.glyph}
                  </span>
                  <div className="min-w-0 flex flex-col gap-1">
                    <h3 className="m-0 text-ink-1 font-semibold text-[0.95rem] leading-snug">
                      {plain(i.title)}
                      {i.done && <span className="text-ink-4 font-normal"> · done</span>}
                    </h3>
                    {isSpan(i) && (
                      <p className="m-0 text-tiny text-ink-4">
                        Day {daysFrom(i.day, p.day) + 1} of {daysFrom(i.day, i.end) + 1}
                      </p>
                    )}
                    {i.time && (
                      <p className="m-0 text-tiny text-ink-4">
                        {i.time} {SKY_KINDS.has(i.kind) || i.kind === "birthday" ? zone : ""}
                      </p>
                    )}
                    {i.fact && (
                      <p className="m-0 text-small text-ink-2 leading-[1.45]">
                        {label && <span className={styles.label}>{label}</span>}
                        {i.fact}
                      </p>
                    )}
                    {i.reading && (
                      <details className={styles.reading}>
                        <summary>{i.kind === "transit" || i.kind === "return" ? "Cyphers' suggestion" : "Reading"}</summary>
                        <p className="m-0 mt-1 text-small text-ink-3 leading-[1.45]">{i.reading}</p>
                      </details>
                    )}
                    <div className="flex flex-wrap gap-2 mt-1">
                      {c && (
                        <button type="button" className={miniBtn} aria-expanded={moving === i.key} onClick={() => setMoving(moving === i.key ? null : i.key)} title="Or drag it, or press M to pick it up">
                          Move…
                        </button>
                      )}
                      {ownNote && (
                        <>
                          <button type="button" className={miniBtn} onClick={() => startEdit(i)}>
                            Edit
                          </button>
                          <button type="button" className={miniBtn} onClick={() => p.onRemove(keptId!)}>
                            Remove
                          </button>
                        </>
                      )}
                      {i.kind === "goal" && i.source?.type === "goal" && (
                        <>
                          <button type="button" className={miniBtn} aria-pressed={!!i.done} onClick={() => p.onDone(i.source!.id, !i.done)}>
                            {i.done ? "Not done" : "Done ✓"}
                          </button>
                          <Link href="/planner" className={`${miniBtn} no-underline`}>
                            Planner
                          </Link>
                        </>
                      )}
                      {i.kind === "kept" && keptId && (
                        <Link href={`/dates?d=${i.day}` as "/dates"} className={`${miniBtn} no-underline`}>
                          On Dates
                        </Link>
                      )}
                      {!i.source && i.kind !== "person" && (
                        <button type="button" className={miniBtn} onClick={() => setDraft({ text: i.title.replace(/your /g, "my ").slice(0, 74), time: "", kind: "note", detail: "", end: "" })}>
                          Keep this date
                        </button>
                      )}
                    </div>
                    {c && moving === i.key && (
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <DateField id={`move-${i.key}`} label={`Move ${i.title} to`} initial={i.day} action="Move" onPick={(d) => p.onMove(c, d)} />
                        <button type="button" className={miniBtn} onClick={() => p.onMove(c, addDays(i.day, -1))}>
                          −1 day
                        </button>
                        <button type="button" className={miniBtn} onClick={() => p.onMove(c, addDays(i.day, 1))}>
                          +1 day
                        </button>
                        <button type="button" className={miniBtn} onClick={() => p.onMove(c, addDays(i.day, 7))}>
                          +1 week
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            </li>
          );
        })}
      </ul>

      {p.lanes.length > 0 && (
        <section aria-label="In the sky" className="flex flex-col gap-1">
          <p className="m-0 microcap">In the sky</p>
          <ul className="m-0 pl-0 list-none flex flex-col gap-1 text-small text-ink-3">
            {p.lanes.map((l) => (
              <li key={l.key} title={[l.title, l.exact.length ? `exact ${l.exact.map((x) => x.slice(8, 10).replace(/^0/, "") + "/" + x.slice(5, 7).replace(/^0/, "")).join(", ")}` : "", l.fact].filter(Boolean).join(" · ")}>
                <span aria-hidden="true" style={{ color: l.colour }}>
                  {l.glyph}
                </span>{" "}
                {plain(l.title)}
              </li>
            ))}
          </ul>
        </section>
      )}

    </div>
  );
}

/** The plans with no date yet: drag one onto a day, or give it a date here. */
export function PlanTray({ goals, holding, carriedKey, onPointerDown, onMove, onPickUp }: { goals: Goal[]; holding: string | null; carriedKey: string | null; onPointerDown: (e: PointerEvent<HTMLElement>, c: Carry) => void; onMove: (c: Carry, day: string) => void; onPickUp: (c: Carry) => void }) {
  if (goals.length === 0) return null;
  return (
    <section aria-label="Plans with no date" className={`${styles.panel} print:hidden`}>
      <p className="m-0 microcap">Plans with no date</p>
      <p className="m-0 text-micro text-ink-4">Drag one onto a day, pick it up with M, or give it a date.</p>
      <ul className="m-0 p-0 list-none flex flex-col gap-2">
        {goals.map((g) => {
          const c: Carry = { key: `goal:${g.id}`, title: g.title, colour: "#3ae1da", source: { type: "goal", id: g.id }, day: null };
          return (
            <li
              key={g.id}
              className={`${styles.mini} ${p(holding, c.key)}`}
              style={{ "--c": "#3ae1da", fontSize: "85%", padding: "6px 8px", whiteSpace: "normal", userSelect: "none" } as CSSProperties}
              data-movable=""
              data-carried={carriedKey === c.key || undefined}
              onPointerDown={(e) => !(e.target as HTMLElement).closest("input,button") && onPointerDown(e, c)}
            >
              <span className={styles.miniGlyph} aria-hidden="true">
                ◎
              </span>
              <span className="min-w-0 flex-1">{g.title}</span>
              <DateField id={`tray-${g.id}`} label={`Date for ${g.title}`} initial="" action="Set" onPick={(d) => onMove(c, d)} />
              <button type="button" className={miniBtn} onClick={() => onPickUp(c)} aria-label={`Pick up ${g.title}`}>
                M
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
const p = (holding: string | null, key: string) => (holding === key ? styles.holding : "");
