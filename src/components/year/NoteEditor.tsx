"use client";

import { useId, useState, type CSSProperties, type KeyboardEvent } from "react";
import { inputClass, primaryBtn, secondaryBtn } from "@/components/form-styles";
import { MAX_TEXT, MAX_TITLE } from "@/lib/planner/store";
import { daysFrom, MAX_SPAN_DAYS, spanWords, textRoom } from "@/lib/year/items";
import type { Mark } from "@/lib/year/label";
import { addDays, isPlainDay } from "@/lib/year/types";
import { LookRows } from "./LookRows";
import type { CalendarLook } from "./look-store";
import styles from "./year.module.css";

export type DraftKind = "note" | "yearly" | "plan";
/**
 * What is being written. `end` is the last day of a note over several days
 * ("" for one day); `from` is its first day as the calendar shows it (a
 * yearly note's day this year), when that is not the panel's day. `mark` is
 * the colour or animation picked by hand, when its words don't decide.
 */
export type Draft = { text: string; time: string; kind: DraftKind; detail: string; end?: string; from?: string; mark?: Mark; editing?: { id: string } };

/**
 * A note for the day (kept with the Dates page's kept dates: 80 characters,
 * an optional time, once or every year) or a plan (on the Planner too: a
 * title, a date and a note). Says what it costs before it is written.
 */
export function NoteEditor({ day, initial, look, onChange, onSave, onCancel, onBrands }: { day: string; initial: Draft; look: CalendarLook; /** Every change, so the words outlast the panel (./unsaved). */ onChange: (d: Draft) => void; onSave: (d: Draft) => string | null; onCancel: () => void; onBrands: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const first = d.from ?? day;
  // a last day only counts once it is a real day after the first (a date box sends half-typed years)
  const end = d.kind !== "plan" && d.end && isPlainDay(d.end) && d.end > first && daysFrom(first, d.end) <= MAX_SPAN_DAYS ? d.end : undefined;
  const max = d.kind === "plan" ? MAX_TITLE : textRoom(d.time || undefined, end, d.mark);
  // a change never cuts the text short: too long for its kind, the counter goes below zero and saving says so
  const set = (patch: Partial<Draft>) => {
    setError(null);
    const next = { ...d, ...patch };
    setD(next);
    onChange(next);
  };
  // a note being edited keeps its kind: turning it yearly would give it a new id, which the account sync can't follow
  const kinds: { k: DraftKind; label: string }[] = d.editing
    ? []
    : [
        { k: "note", label: "Note" },
        { k: "yearly", label: "Every year" },
        { k: "plan", label: "Plan" },
      ];
  const near = max - d.text.length <= 10;
  // a radio group: one tab stop, the arrow keys choose
  const onKinds = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = kinds.findIndex((x) => x.k === d.kind);
    const next = kinds[(i + step + kinds.length) % kinds.length];
    set({ kind: next.k });
    document.getElementById(`${id}-kind-${next.k}`)?.focus();
  };
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        // a half-typed last day is no last day
        setError(onSave({ ...d, end: end ?? "" }));
      }}
    >
      {d.editing ? (
        <p className="m-0 text-micro text-ink-4">{d.kind === "yearly" ? "Every year." : "Once."} To change that, add it again as the other kind and remove this one.</p>
      ) : null}
      <div role="radiogroup" aria-label="What to add" className="flex flex-wrap gap-2" hidden={kinds.length === 0} onKeyDown={onKinds}>
        {kinds.map(({ k, label }) => (
          <button key={k} id={`${id}-kind-${k}`} type="button" role="radio" aria-checked={d.kind === k} tabIndex={d.kind === k ? 0 : -1} className={styles.chip} style={{ "--c": k === "plan" ? "#3ae1da" : k === "yearly" ? "#6dffb8" : "#a2ff57" } as CSSProperties} onClick={() => set({ kind: k })}>
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-1">
        <label className="flex flex-col gap-1">
          <span className="microcap">{d.kind === "plan" ? "The plan" : "The note"}</span>
          <input
            className={`${inputClass} ${styles.field}`}
            value={d.text}
            maxLength={max}
            autoFocus
            aria-describedby={`${id}-count`}
            onChange={(e) => set({ text: e.target.value })}
            placeholder={d.kind === "plan" ? "Send the first draft" : "Dentist, a launch, call Mum…"}
          />
        </label>
        <span id={`${id}-count`} className="text-micro text-ink-4 self-end">
          {d.text.length} of {max} characters
        </span>
        {/* said out loud only near the limit, not on every key */}
        <span className="sr-only" aria-live="polite">
          {near ? `${max - d.text.length} characters left` : ""}
        </span>
      </div>
      {d.kind !== "plan" ? (
        <>
          <div className={styles.when}>
            <label>
              <span className="microcap">Time, if any</span>
              <input type="time" className={`${inputClass} ${styles.field}`} value={d.time} onChange={(e) => set({ time: e.target.value })} />
            </label>
            <label>
              <span className="microcap">Last day, if any</span>
              <input type="date" min={addDays(first, 1)} max={addDays(first, MAX_SPAN_DAYS)} className={`${inputClass} ${styles.field}`} value={d.end ?? ""} onChange={(e) => set({ end: e.target.value })} />
            </label>
            {end && <p className="m-0 text-micro text-ink-3">{spanWords(first, end)}</p>}
          </div>
        </>
      ) : (
        <label className="flex flex-col gap-1">
          <span className="microcap">Details (optional)</span>
          <textarea className={`${inputClass} ${styles.field} min-h-[4.5em]`} value={d.detail} maxLength={MAX_TEXT} onChange={(e) => set({ detail: e.target.value })} />
        </label>
      )}
      <LookRows text={d.text} mark={d.mark} look={look} onMark={(mark) => set({ mark })} onBrands={onBrands} />
      {error && (
        <p role="alert" className="m-0 text-small text-danger-text">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={primaryBtn} disabled={!d.text.trim()}>
          {d.editing ? "Save" : d.kind === "plan" ? "Add the plan" : "Add the note"}
        </button>
        <button type="button" className={secondaryBtn} onClick={onCancel}>
          Cancel
        </button>
      </div>
      <p className="m-0 text-micro text-ink-4 leading-[1.4]">
        {d.kind === "plan"
          ? "Plans also show on the Planner, with their check-ins. Sixty open or done at most."
          : "Notes are kept with your Dates page's kept dates (one list, shown in both places): up to 80 characters each, a time if you like, a last day for one that covers several days (up to a year), and repeats are yearly only."}
      </p>
    </form>
  );
}
