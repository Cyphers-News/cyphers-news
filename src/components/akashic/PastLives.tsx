"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { inputClass, miniBtn } from "@/components/form-styles";
import { Confirm } from "@/components/community/ui";
import { akashic, LIMITS, REGIONS, regionOf, useAkashic, yearLabel, YEAR_MIN, type LifeInput, type PastLife, type Region } from "@/lib/akashic/store";
import css from "./akashic.module.css";

/**
 * Earth's history in nine bands, each the same width, so the recent
 * centuries (where most remembered lives sit) get as much room as the long
 * ages before them. Dates are the usual rough boundaries historians use.
 */
const ERAS = [
  { from: -12000, to: -3000, label: "Before 3000 BCE", sub: "Prehistory" },
  { from: -3000, to: -800, label: "3000–800 BCE", sub: "Egypt, Sumer, the Indus" },
  { from: -800, to: 500, label: "800 BCE–500 CE", sub: "Greece, Persia, Rome, Han China" },
  { from: 500, to: 1450, label: "500–1450", sub: "The Middle Ages" },
  { from: 1450, to: 1650, label: "1450–1650", sub: "Renaissance and voyages" },
  { from: 1650, to: 1800, label: "1650–1800", sub: "Early modern" },
  { from: 1800, to: 1914, label: "1800–1914", sub: "The industrial age" },
  { from: 1914, to: 2000, label: "1914–2000", sub: "The 20th century" },
  { from: 2000, to: 2100, label: "2000–now", sub: "This life" },
];

/** A year's place along the track, 0–100%. */
function x(year: number): number {
  const y = Math.max(ERAS[0].from, Math.min(ERAS[ERAS.length - 1].to, year));
  let i = ERAS.findIndex((e) => y >= e.from && y < e.to);
  if (i < 0) i = ERAS.length - 1;
  const e = ERAS[i];
  return ((i + (y - e.from) / (e.to - e.from)) / ERAS.length) * 100;
}

/** Puts each life on the first row where it doesn't touch the one before. */
function rows(lives: PastLife[]): { life: PastLife; row: number }[] {
  const ends: number[] = [];
  return lives.map((life) => {
    const start = x(life.from);
    let row = ends.findIndex((end) => end + 0.8 < start);
    if (row < 0) row = ends.length;
    ends[row] = Math.max(x(life.to), start + 1.2);
    return { life, row };
  });
}

const PLACES = [
  "Egypt", "Mesopotamia", "Persia", "Greece", "Rome", "Israel", "Phoenicia", "Ethiopia", "Mali", "Morocco", "India", "Tibet", "China", "Japan", "Korea", "Mongolia",
  "England", "Scotland", "Ireland", "Wales", "France", "Spain", "Portugal", "Italy", "Germany", "the Netherlands", "Scandinavia", "Russia", "Poland", "Hungary", "Turkey",
  "Peru", "Mexico", "the Maya lands", "North America", "Brazil", "the Caribbean", "Australia", "Hawaii", "New Zealand", "Atlantis", "Lemuria",
];

type Draft = { fromN: string; fromEra: "BCE" | "CE"; toN: string; toEra: "BCE" | "CE"; place: string; region: Region; who: string; note: string };
const BLANK: Draft = { fromN: "", fromEra: "CE", toN: "", toEra: "CE", place: "", region: "unknown", who: "", note: "" };

function toDraft(l: PastLife): Draft {
  return { fromN: String(Math.abs(l.from)), fromEra: l.from < 0 ? "BCE" : "CE", toN: String(Math.abs(l.to)), toEra: l.to < 0 ? "BCE" : "CE", place: l.place, region: l.region, who: l.who, note: l.note };
}

/** The draft as a life, or why it can't be one yet. */
function fromDraft(d: Draft): LifeInput | string {
  const year = (n: string, era: "BCE" | "CE") => {
    const v = Number(n);
    if (!/^\d{1,6}$/.test(n.trim()) || v < 1) return null;
    return era === "BCE" ? -v : v;
  };
  const from = year(d.fromN, d.fromEra);
  const to = d.toN.trim() ? year(d.toN, d.toEra) : from;
  const now = new Date().getFullYear();
  if (from === null || to === null) return "Give the years as whole numbers, 1 or more, with BCE or CE.";
  if (from < YEAR_MIN || to < YEAR_MIN) return "That is further back than the log goes (100,000 BCE).";
  if (from > now || to > now) return "A past life ends before this year.";
  if (to < from) return "The life has to end after it begins.";
  return { from, to, place: d.place.trim(), region: d.region, who: d.who.trim(), note: d.note.trim() };
}

/** The past-life log: Earth's timeline with your lives on it, and the list to add to and edit. */
export function PastLives() {
  const { lives, held } = useAkashic();
  const placed = useMemo(() => rows(lives), [lives]);
  const nRows = Math.max(1, ...placed.map((p) => p.row + 1));
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [error, setError] = useState<string | null>(null);
  const [removed, setRemoved] = useState<PastLife | null>(null);
  const [putBack, setPutBack] = useState<string | null>(null);
  // where keyboard focus goes when Undo finds the log full: the message that says so, not a button that deletes
  const heldRef = useRef<HTMLDivElement>(null);
  // one Undo window at a time: a new remove (or an Undo) cancels the last one's timer
  const undoTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(undoTimer.current), []);
  const formRef = useRef<HTMLFormElement>(null);
  const full = lives.length >= LIMITS.lives;
  const nowX = x(new Date().getFullYear());

  const startEdit = (l: PastLife) => {
    setEditing(l.id);
    setDraft(toDraft(l));
    setError(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  const reset = () => {
    setEditing(null);
    setDraft(BLANK);
    setError(null);
  };
  const remove = (l: PastLife) => {
    // a held life (Undo found the log full) goes straight back into the room this makes
    const back = akashic.removeLife(l.id);
    setPutBack(back ? back.who || "a life" : null);
    setRemoved(l);
    if (editing === l.id) reset();
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setRemoved(null), 8000);
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 text-small text-ink-2 max-w-[44em]">
        Lives you sense you have lived, placed on Earth&apos;s history: when, where, and who you were. Past lives are a belief held in Hinduism, Buddhism, Theosophy and many modern practices; this is your own record of what comes to you, not something the site can confirm.
      </p>

      {/* the timeline */}
      <section aria-label="Your past lives on Earth's timeline" className="rounded-[24px] border border-[rgba(255,255,255,0.1)] bg-[rgba(5,8,7,0.6)] p-3">
        <div className="overflow-x-auto [scrollbar-width:thin]">
          <div className={css.track} style={{ height: 64 + nRows * 30 }}>
            {ERAS.map((e, i) => (
              <div key={e.label} className={css.era} style={{ left: `${(i / ERAS.length) * 100}%`, width: `${100 / ERAS.length}%` }}>
                <p className="m-0 px-2 pt-1 text-micro font-semibold text-ink-2 whitespace-nowrap">{e.label}</p>
                <p className="m-0 px-2 text-micro text-ink-4 whitespace-nowrap overflow-hidden text-ellipsis">{e.sub}</p>
              </div>
            ))}
            <span aria-hidden="true" className={css.now} style={{ left: `${nowX}%` }} title="Now" />
            {placed.map(({ life, row }, i) => {
              const r = regionOf(life.region);
              const left = x(life.from);
              const width = Math.max(x(life.to) - left, 0.9);
              return (
                <button
                  key={life.id}
                  type="button"
                  className={css.life}
                  aria-pressed={picked === life.id}
                  aria-label={`${life.who || "A life"}, ${yearLabel(life.from)}${life.to !== life.from ? ` to ${yearLabel(life.to)}` : ""}${life.place ? `, ${life.place}` : ""}`}
                  title={`${life.who || "A life"} · ${yearLabel(life.from)}–${yearLabel(life.to)}${life.place ? ` · ${life.place}` : ""}`}
                  style={{ "--c": r.c, "--i": Math.min(i, 12), left: `${left}%`, width: `${width}%`, top: 52 + row * 30 } as CSSProperties}
                  onClick={() => {
                    setPicked(life.id);
                    document.getElementById(`life-${life.id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                  }}
                />
              );
            })}
          </div>
        </div>
        <ul className="m-0 mt-2 p-0 list-none flex flex-wrap gap-x-3 gap-y-1" aria-label="Regions">
          {REGIONS.map((r) => (
            <li key={r.id} className="inline-flex items-center gap-1.5 text-micro text-ink-3">
              <span aria-hidden="true" className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: r.c, boxShadow: `0 0 6px ${r.c}` }} />
              {r.label}
            </li>
          ))}
        </ul>
      </section>

      <div className="grid grid-cols-1 gap-5 desk:grid-cols-[380px_1fr] items-start">
        {/* add or edit */}
        <form
          ref={formRef}
          className="rounded-[22px] rounded-bl-[8px] border border-[rgba(156,200,255,0.25)] bg-[rgba(5,8,7,0.6)] p-4 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const v = fromDraft(draft);
            if (typeof v === "string") return setError(v);
            const ok = editing ? akashic.updateLife(editing, v) : akashic.addLife(v);
            if (!ok) return setError(full && !editing ? `${LIMITS.lives} lives is the most the log keeps.` : "That could not be saved.");
            reset();
          }}
        >
          <h3 className="m-0 font-display font-normal text-[22px] leading-none tracking-[0.03em] text-[#9cc8ff]">{editing ? "Edit this life" : "Add a life"}</h3>
          <YearField label="From" n={draft.fromN} era={draft.fromEra} onN={(fromN) => setDraft({ ...draft, fromN })} onEra={(fromEra) => setDraft({ ...draft, fromEra })} />
          <YearField label="To" n={draft.toN} era={draft.toEra} onN={(toN) => setDraft({ ...draft, toN })} onEra={(toEra) => setDraft({ ...draft, toEra })} hint="Leave empty for one year" />
          <label className="flex flex-col gap-1 text-tiny text-ink-3">
            Where (a country, region or place)
            <input className={`${inputClass} text-[16px] desk:text-small`} list="ak-places" value={draft.place} maxLength={LIMITS.text} onChange={(e) => setDraft({ ...draft, place: e.target.value })} placeholder="e.g. Egypt" />
            <datalist id="ak-places">
              {PLACES.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>
          <label className="flex flex-col gap-1 text-tiny text-ink-3">
            Part of the world
            <select className={`${inputClass} text-[16px] desk:text-small`} value={draft.region} onChange={(e) => setDraft({ ...draft, region: e.target.value as Region })}>
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-tiny text-ink-3">
            Who you were
            <input className={`${inputClass} text-[16px] desk:text-small`} value={draft.who} maxLength={LIMITS.text} onChange={(e) => setDraft({ ...draft, who: e.target.value })} placeholder="e.g. a temple healer" />
          </label>
          <label className="flex flex-col gap-1 text-tiny text-ink-3">
            What you sense
            <textarea className={`${inputClass} text-[16px] desk:text-small resize-y`} rows={4} value={draft.note} maxLength={LIMITS.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="Images, feelings, people, how it ended…" />
            <span className="self-end text-micro text-ink-4">
              {draft.note.length}/{LIMITS.note}
            </span>
          </label>
          {error && (
            <p role="alert" className="m-0 text-tiny text-danger-text">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={full && !editing} className="rounded-full border-0 px-4 py-[7px] text-tiny font-bold uppercase tracking-[0.1em] text-[#06100a] cursor-pointer disabled:opacity-50" style={{ background: "linear-gradient(180deg, #d6e9ff, #9cc8ff)", boxShadow: "0 0 18px -4px #9cc8ff" }}>
              {editing ? "Save changes" : "◆ Add to the log"}
            </button>
            {editing && (
              <button type="button" className={miniBtn} onClick={reset}>
                Cancel
              </button>
            )}
          </div>
          {full && !editing && <p className="m-0 text-tiny text-ink-3">{LIMITS.lives} lives is the most the log keeps; remove one to add another.</p>}
        </form>

        {/* the lives, oldest first */}
        <section aria-label="Your past lives" className="flex flex-col gap-2">
          {removed && (
            <p role="status" className="m-0 flex flex-wrap items-center gap-2 text-tiny text-ink-2">
              <span className="min-w-0 [overflow-wrap:anywhere]">{`${putBack ? `Put back ${putBack}. ` : ""}Removed ${removed.who || "a life"}.`}</span>
              <button
                type="button"
                className={miniBtn}
                onClick={() => {
                  window.clearTimeout(undoTimer.current);
                  // "full": the store holds it now (a reload keeps it), and its own message below says so
                  const r = akashic.restoreLife(removed);
                  setRemoved(null);
                  setPutBack(null);
                  if (r === "full") requestAnimationFrame(() => heldRef.current?.focus());
                }}
              >
                Undo
              </button>
            </p>
          )}
          {held.length > 0 && (
            <div ref={heldRef} tabIndex={-1} role="status" className="flex flex-col gap-1.5 outline-none">
              {held.map((h, i) => (
                <p key={h.id} className="m-0 flex flex-wrap items-center gap-2 text-tiny text-ink-2">
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {full
                      ? `${h.who || "A removed life"} is waiting to go back in: the log is full (${LIMITS.lives} lives).${i === 0 ? " Remove another life to make room and it goes straight back, or let it go." : ""}`
                      : `${h.who || "A removed life"} is waiting to go back in.`}
                  </span>
                  {!full && (
                    <button type="button" className={miniBtn} onClick={() => akashic.restoreLife(h)}>
                      Put it back
                    </button>
                  )}
                  <Confirm label="Let it go" confirm="Let this life go for good?" onConfirm={() => akashic.letGo(h.id)} danger className={miniBtn} />
                </p>
              ))}
            </div>
          )}
          {lives.length === 0 ? (
            <p className="m-0 rounded-[22px] border border-[rgba(255,255,255,0.1)] bg-[rgba(5,8,7,0.5)] p-4 text-small text-ink-3">No lives logged yet. Add the first one: even a rough century and a feeling is enough.</p>
          ) : (
            <ul className="m-0 p-0 list-none flex flex-col gap-2">
              {lives.map((l) => {
                const r = regionOf(l.region);
                const on = picked === l.id;
                return (
                  <li key={l.id} id={`life-${l.id}`}>
                    <article className="rounded-[20px] rounded-bl-[6px] border p-3 flex flex-col gap-1.5 transition-shadow" style={{ borderColor: on ? r.c : `${r.c}40`, background: `radial-gradient(120% 120% at 0% 0%, ${r.c}17, transparent 60%), rgba(5,8,7,0.6)`, boxShadow: on ? `0 0 22px -8px ${r.c}` : undefined }}>
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-mono text-tiny" style={{ color: r.c }}>
                          {yearLabel(l.from)}
                          {l.to !== l.from ? `–${yearLabel(l.to)}` : ""}
                        </span>
                        <h4 className="m-0 min-w-0 text-small font-semibold text-ink-1 [overflow-wrap:anywhere]">{l.who || "A life"}</h4>
                        <span className="min-w-0 text-tiny text-ink-3 [overflow-wrap:anywhere]">
                          {[l.place, r.id !== "unknown" ? r.label : ""].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                      {l.note && <p className="m-0 text-small text-ink-2 leading-[1.55] whitespace-pre-line [overflow-wrap:anywhere]">{l.note}</p>}
                      <div className="flex gap-2">
                        <button type="button" className={miniBtn} onClick={() => startEdit(l)}>
                          Edit
                        </button>
                        <Confirm label="Remove" confirm="Remove this life?" onConfirm={() => remove(l)} danger className={miniBtn} />
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function YearField({ label, n, era, onN, onEra, hint }: { label: string; n: string; era: "BCE" | "CE"; onN: (v: string) => void; onEra: (v: "BCE" | "CE") => void; hint?: string }) {
  return (
    <fieldset className="m-0 p-0 border-0 flex flex-col gap-1">
      <legend className="text-tiny text-ink-3 mb-1">
        {label}
        {hint && <span className="text-ink-4"> · {hint}</span>}
      </legend>
      <div className="flex gap-2">
        <input className={`${inputClass} text-[16px] desk:text-small`} inputMode="numeric" pattern="[0-9]*" value={n} onChange={(e) => onN(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))} aria-label={`${label} year`} placeholder="Year" />
        <div role="group" aria-label={`${label}: BCE or CE`} className="inline-flex shrink-0 gap-1">
          {(["BCE", "CE"] as const).map((e) => (
            <button key={e} type="button" aria-pressed={era === e} className={`${miniBtn} ${era === e ? "bg-btn-active text-ink-1" : ""}`} onClick={() => onEra(e)}>
              {e}
            </button>
          ))}
        </div>
      </div>
    </fieldset>
  );
}
