"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { DECK, type Card } from "@/lib/tarot/deck";
import { NAME_MAX, entrySpread, tarotLog, useTarotLog, type TarotEntry } from "@/lib/tarot/log";
import { COLLECTION_NAME_MAX, tarotCollections, useTarotCollections, type TarotCollection } from "@/lib/tarot/collections";
import { buildReading } from "@/lib/tarot/reading";
import { reportsSync } from "@/lib/account-lists/lists";
import { Confirm, Empty } from "@/components/community/ui";
import { fieldLabel, hintClass, inputClass, miniBtn, primaryBtn } from "@/components/form-styles";
import { ListSyncNote } from "@/components/ListSyncNote";
import { CardFace } from "./CardFace";
import { TarotReplay } from "./TarotReplay";
import { domainOf } from "./suits";
import s from "./holo.module.css";

const BY_ID = new Map<string, Card>(DECK.map((d) => [d.id, d]));

/** Each collection in a colour of its own, in the order they were made (no purple, orange or brown). */
const SHELF_TINTS = ["#ff8fc8", "#3ae1da", "#ffd447", "#9cc8ff", "#6dffb8", "#ff6f8a", "#f6ffee", "#a2ff57"];
const tintOf = (i: number) => ({ "--c": SHELF_TINTS[i % SHELF_TINTS.length] }) as CSSProperties;
const ALL_TINT = { "--c": "#a2ff57" } as CSSProperties;

function whenOf(at: string) {
  const d = new Date(at);
  return {
    day: d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
    time: d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
  };
}

/** Takes a reading out of the log, and out of every collection it was in. */
function removeReading(id: string) {
  tarotLog.remove(id);
  tarotCollections.forget(id);
}

/**
 * Every reading the member kept, newest first: when, the spread, the
 * question, the cards as pictures and their notes. Open one and it is dealt
 * again, the same cards in the same places (TarotReplay), with the reading
 * under it; add or change a note, put it in a collection, or remove it.
 * Collections (this browser only) group readings under names the member
 * chooses, and show one at a time; above the list, the cards that keep
 * coming up and the balance of the readings being shown.
 */
export function TarotLog({ onRead }: { onRead: () => void }) {
  const entries = useTarotLog();
  const collections = useTarotCollections();
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [month] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth()}`;
  });
  // a collection deleted (here or in another tab) shows everything again
  const active = collections.find((c) => c.id === filter) ?? null;
  const shown = useMemo(() => (active ? entries.filter((e) => active.readings.includes(e.id)) : entries), [entries, active]);
  /** The collections each reading is in, by reading id, with each one's place on the shelf (for its colour). */
  const shelvesOf = useMemo(() => {
    const m = new Map<string, { name: string; i: number }[]>();
    collections.forEach((c, i) => c.readings.forEach((r) => m.set(r, [...(m.get(r) ?? []), { name: c.name, i }])));
    return m;
  }, [collections]);

  const stats = useMemo(() => {
    const counts = new Map<string, number>();
    let cards = 0;
    let majors = 0;
    let reversed = 0;
    const suits: Record<string, number> = {};
    for (const e of shown) {
      for (const d of e.cards) {
        cards++;
        counts.set(d.card.id, (counts.get(d.card.id) ?? 0) + 1);
        if (d.card.arcana === "major") majors++;
        if (d.reversed) reversed++;
        if (d.card.suit) suits[d.card.suit] = (suits[d.card.suit] ?? 0) + 1;
      }
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    const lead = Object.entries(suits).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const thisMonth = shown.filter((e) => {
      const d = new Date(e.at);
      return `${d.getFullYear()}-${d.getMonth()}` === month;
    }).length;
    return { cards, majors, reversed, top, lead, thisMonth };
  }, [shown, month]);

  if (entries.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <Empty>
          No readings kept yet. Finish a reading and press <b className="text-ink-1">Save this reading</b>; it lands here with its name, its cards, your question and your notes.
        </Empty>
        <button type="button" className={`${primaryBtn} self-center`} onClick={onRead}>
          Start a reading
        </button>
        <ListSyncNote sync={reportsSync} thing="your tarot reports" className="text-tiny text-ink-4 text-center" />
      </div>
    );
  }

  const pct = (n: number) => `${Math.round((n / Math.max(1, stats.cards)) * 100)}%`;
  const show = (id: string | null) => {
    setFilter(id);
    setOpen(null);
  };

  return (
    <div className="flex flex-col gap-4">
      <CollectionBar collections={collections} entries={entries} active={active} onShow={show} />

      {shown.length === 0 ? (
        <div className="flex flex-col gap-3">
          <Empty>
            Nothing in <b className="text-ink-1">{active?.name}</b> yet. Open a reading under All readings and add it here.
          </Empty>
          <button type="button" className={`${miniBtn} self-center`} onClick={() => show(null)}>
            Show all readings
          </button>
        </div>
      ) : (
        <>
          <section className="surface-card p-4 grid gap-4 desk:grid-cols-[auto_minmax(0,1fr)] items-start" aria-label={active ? `${active.name} in numbers` : "Your readings in numbers"}>
            <div className="grid grid-cols-2 gap-x-6 gap-y-3">
              <Tile label={active ? "In this collection" : "Readings kept"} value={String(shown.length)} />
              <Tile label="This month" value={String(stats.thisMonth)} />
              <Tile label="Major Arcana" value={pct(stats.majors)} />
              <Tile label="Reversed" value={pct(stats.reversed)} />
            </div>
            <div className="flex flex-col gap-2 min-w-0">
              <span className="eyebrow">Cards that keep coming up</span>
              <ul className="m-0 p-0 list-none flex gap-2.5 overflow-x-auto pb-1">
                {stats.top.map(([id, n]) => {
                  const card = BY_ID.get(id);
                  if (!card) return null;
                  return (
                    <li key={id} className="flex flex-col items-center gap-1 shrink-0">
                      <CardFace card={card} width={52} />
                      <span className="text-tiny text-ink-3">×{n}</span>
                    </li>
                  );
                })}
              </ul>
              {stats.lead && <span className="text-tiny text-ink-4">{`${stats.lead} turn up most: ${domainOf(stats.lead)}.`}</span>}
            </div>
            <ListSyncNote sync={reportsSync} thing="your tarot reports" className="text-tiny text-ink-4 desk:col-span-2" />
          </section>

          <ol className="m-0 p-0 list-none flex flex-col gap-2.5">
            {shown.map((e) => {
              const on = open === e.id;
              const w = whenOf(e.at);
              const shelves = shelvesOf.get(e.id) ?? [];
              return (
                <li key={e.id} className={`surface-card transition-[border-color,box-shadow] ${on ? "border-line-lime shadow-[0_0_30px_-14px_rgba(162,255,87,0.6)]" : "hover:border-line-lime"}`}>
                  <div className="flex items-start desk:items-center">
                    <button type="button" onClick={() => setOpen(on ? null : e.id)} aria-expanded={on} className="flex-1 min-w-0 flex flex-col desk:flex-row desk:items-center gap-3 p-3.5 bg-transparent border-0 text-left cursor-pointer text-inherit">
                      <span className="flex flex-col gap-0.5 desk:w-[150px] shrink-0">
                        <span className="text-small text-ink-1">{w.day}</span>
                        <span className="text-tiny text-ink-4">
                          {w.time} · {e.spread?.name ?? "Reading"}
                        </span>
                      </span>
                      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <span className="text-[15px] font-semibold text-ink-1 truncate">{e.name}</span>
                        {e.question && e.question !== e.name && <span className="text-small truncate text-ink-2 italic">“{e.question}”</span>}
                        {e.note && <span className="text-tiny text-ink-3 truncate">✎ {e.note}</span>}
                        {shelves.length > 0 && (
                          <span className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-tiny text-ink-3" aria-label={`In ${shelves.map((x) => x.name).join(", ")}`}>
                            {shelves.map((x) => (
                              <span key={x.name} className="inline-flex items-center gap-1" aria-hidden="true">
                                <span className="text-[0.75em]" style={{ color: SHELF_TINTS[x.i % SHELF_TINTS.length] }}>
                                  ◆
                                </span>
                                {x.name}
                              </span>
                            ))}
                          </span>
                        )}
                      </span>
                      <span className="flex flex-wrap gap-1.5" aria-label={e.cards.map((d) => d.card.name).join(", ")}>
                        {e.cards.map((d) => (
                          <span key={d.position} aria-hidden="true">
                            <CardFace card={d.card} reversed={d.reversed} width={e.cards.length > 5 ? 34 : 44} />
                          </span>
                        ))}
                      </span>
                    </button>
                    <Confirm
                      label="✕"
                      confirm="Sure? Delete"
                      title="Delete this reading"
                      onConfirm={() => {
                        removeReading(e.id);
                        if (on) setOpen(null);
                      }}
                      className="shrink-0 m-2.5 desk:m-3 h-8 min-w-8 px-2.5 rounded-full border border-line-ctrl bg-transparent text-[13px] leading-none text-ink-3 cursor-pointer hover:border-danger-text hover:text-danger-text whitespace-nowrap"
                    />
                  </div>
                  {on && <EntryOpen e={e} collections={collections} onGone={() => setOpen(null)} />}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="font-display text-[30px] leading-none text-ink-1">{value}</span>
      <span className="text-tiny text-ink-4">{label}</span>
    </div>
  );
}

/**
 * The collections, as chips to show one at a time (or all readings), a way
 * to make a new one, and for the one being shown, rename and delete.
 * Deleting a collection never deletes its readings.
 */
function CollectionBar({ collections, entries, active, onShow }: { collections: TarotCollection[]; entries: TarotEntry[]; active: TarotCollection | null; onShow: (id: string | null) => void }) {
  const [making, setMaking] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const known = useMemo(() => new Set(entries.map((e) => e.id)), [entries]);
  // a reading deleted some other way (the saved-reports library) is not counted
  const countOf = (c: TarotCollection) => c.readings.filter((r) => known.has(r)).length;
  const activeAt = active ? collections.indexOf(active) : -1;

  return (
    <section className="surface-card p-3.5 flex flex-col gap-3" aria-labelledby="tarot-collections-h">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="tarot-collections-h" className="eyebrow m-0 mr-1 flex items-center gap-[0.7em]">
          <span aria-hidden="true" className="text-primary">
            ◆
          </span>
          Collections
        </h3>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
          <button type="button" onClick={() => onShow(null)} aria-pressed={!active} style={ALL_TINT} className={`${s.chip} ${!active ? s.chipOn : ""}`}>
            All readings <span className="num opacity-70">{entries.length}</span>
          </button>
          {collections.map((c, i) => (
            <button key={c.id} type="button" onClick={() => onShow(c.id)} aria-pressed={active?.id === c.id} style={tintOf(i)} className={`${s.chip} ${active?.id === c.id ? s.chipOn : ""}`}>
              <span aria-hidden="true" className={s.chipGlyph}>
                ◆
              </span>
              {c.name} <span className="num opacity-70">{countOf(c)}</span>
            </button>
          ))}
        </div>
        {!making && (
          <button type="button" className={miniBtn} onClick={() => setMaking(true)}>
            <span aria-hidden="true">+</span> New collection
          </button>
        )}
      </div>

      {making && (
        <NameForm
          label="Name the new collection"
          cta="Make it"
          onSubmit={(name) => {
            const id = tarotCollections.create(name);
            if (id) onShow(id);
            return id ? null : "That didn't work: try a shorter name, or delete a collection you don't use.";
          }}
          onDone={() => setMaking(false)}
        />
      )}

      {active &&
        (renaming === active.id ? (
          <NameForm label={`Rename ${active.name}`} cta="Rename" initial={active.name} onSubmit={(name) => (tarotCollections.rename(active.id, name) ? null : "Another collection already has that name.")} onDone={() => setRenaming(null)} />
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-small text-ink-2">
            <span>
              Showing <b className="text-ink-1" style={{ color: SHELF_TINTS[activeAt % SHELF_TINTS.length] }}>{active.name}</b>
            </span>
            <button type="button" className={miniBtn} onClick={() => setRenaming(active.id)}>
              Rename
            </button>
            <Confirm
              label="Delete collection"
              confirm="Sure? Its readings stay in Tarot reports"
              danger
              onConfirm={() => {
                tarotCollections.remove(active.id);
                onShow(null);
              }}
            />
          </div>
        ))}

      <p className={`${hintClass} m-0`}>{collections.length ? "Collections are kept in this browser only. Deleting one never deletes its readings." : "Group readings you want to keep together, like Work or Love. Make a collection, then open a reading and add it. Kept in this browser only."}</p>
    </section>
  );
}

/** A name for a collection: typed, then made or renamed. `onSubmit` answers null when it worked, or what went wrong. */
function NameForm({ label, cta, initial = "", onSubmit, onDone }: { label: string; cta: string; initial?: string; onSubmit: (name: string) => string | null; onDone: () => void }) {
  const [name, setName] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(ev) => {
        ev.preventDefault();
        const wrong = onSubmit(name);
        if (wrong) setProblem(wrong);
        else onDone();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          autoFocus
          className={`${inputClass} flex-1 min-w-[200px] w-auto`}
          value={name}
          onChange={(ev) => {
            setName(ev.target.value);
            setProblem(null);
          }}
          onFocus={(ev) => ev.target.select()}
          maxLength={COLLECTION_NAME_MAX}
          placeholder="Work, Love, This year…"
          aria-label={label}
          aria-invalid={problem ? true : undefined}
        />
        <button type="submit" className={primaryBtn} disabled={!name.trim()}>
          {cta}
        </button>
        <button type="button" className={miniBtn} onClick={onDone}>
          Cancel
        </button>
      </div>
      {problem && <p className="m-0 text-tiny text-danger-text">{problem}</p>}
    </form>
  );
}

function EntryOpen({ e, collections, onGone }: { e: TarotEntry; collections: TarotCollection[]; onGone: () => void }) {
  return (
    <div className="border-t border-line-soft p-3.5 flex flex-col gap-4">
      {/* dealt again as it was drawn: it stays put while the name, notes and collections below change */}
      <TarotReplay entry={e} id={`log-${e.id}`} />
      <EntryShelves e={e} collections={collections} />
      <EntryEdit key={`${e.id}:${e.note}:${e.name}`} e={e} onGone={onGone} />
    </div>
  );
}

/** Which collections this reading is in: tap one to put it in or take it out, or make a new one with it in. */
function EntryShelves({ e, collections }: { e: TarotEntry; collections: TarotCollection[] }) {
  const [making, setMaking] = useState(false);
  return (
    <section className="flex flex-col gap-2" aria-label="Collections this reading is in">
      <span className={fieldLabel}>Collections</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {collections.map((c, i) => {
          const isIn = c.readings.includes(e.id);
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={isIn}
              onClick={() => (isIn ? tarotCollections.take(c.id, e.id) : tarotCollections.add(c.id, e.id))}
              title={isIn ? `Take it out of ${c.name}` : `Put it in ${c.name}`}
              style={tintOf(i)}
              className={`${s.chip} ${isIn ? s.chipOn : ""}`}
            >
              <span aria-hidden="true" className={s.chipGlyph}>
                {isIn ? "✓" : "+"}
              </span>
              {c.name}
            </button>
          );
        })}
        {!making && (
          <button type="button" className={miniBtn} onClick={() => setMaking(true)}>
            <span aria-hidden="true">+</span> New collection
          </button>
        )}
      </div>
      {making && (
        <NameForm
          label="Name a new collection for this reading"
          cta="Make it and add"
          onSubmit={(name) => (tarotCollections.create(name, e.id) ? null : "That didn't work: try a shorter name, or delete a collection you don't use.")}
          onDone={() => setMaking(false)}
        />
      )}
    </section>
  );
}

function EntryEdit({ e, onGone }: { e: TarotEntry; onGone: () => void }) {
  const [note, setNote] = useState(e.note);
  const [name, setName] = useState(e.name);
  const changed = note.trim() !== e.note.trim() || name.trim() !== e.name;
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span className={fieldLabel}>Name</span>
        <input className={inputClass} value={name} onChange={(ev) => setName(ev.target.value)} maxLength={NAME_MAX} placeholder="Call this reading something" />
      </label>
      <label className="flex flex-col gap-1">
        <span className={fieldLabel}>Your notes</span>
        <textarea className={`${inputClass} min-h-[96px] resize-y`} value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="What it meant to you, what happened after…" maxLength={4000} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={primaryBtn}
          disabled={!changed}
          onClick={() => {
            if (name.trim() !== e.name) tarotLog.rename(e, name);
            // the tea is what a kept reading's text carries as "The reading"
            if (note.trim() !== e.note.trim()) tarotLog.setNote(e, note, buildReading(entrySpread(e), e.cards, e.question, e.intention, e.clarifiers).tea);
          }}
        >
          Save changes
        </button>
        <Confirm
          label="Delete this reading"
          confirm="Sure? It can't be undone"
          danger
          onConfirm={() => {
            removeReading(e.id);
            onGone();
          }}
        />
      </div>
    </div>
  );
}
