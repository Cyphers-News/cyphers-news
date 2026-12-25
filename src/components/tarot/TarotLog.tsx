"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { flushSync } from "react-dom";
import { TAROT_ART } from "@/lib/tarot/art";
import { DECK, SUIT_INFO, type Card, type Suit } from "@/lib/tarot/deck";
import { entrySpread, ownName, tarotLog, useTarotLog, type TarotEntry } from "@/lib/tarot/log";
import { COLLECTION_NAME_MAX, tarotCollections, useTarotCollections, type TarotCollection } from "@/lib/tarot/collections";
import { answerBefore } from "@/lib/tarot/rating";
import { buildReading, cardName } from "@/lib/tarot/reading";
import { reportsSync } from "@/lib/account-lists/lists";
import { Confirm, Empty } from "@/components/community/ui";
import { fieldLabel, inputClass, miniBtn, primaryBtn } from "@/components/form-styles";
import { ListSyncNote } from "@/components/ListSyncNote";
import { CardFace } from "./CardFace";
import { CardBack, Holo } from "./Holo";
import { Dial, widest } from "./ReadingSheet";
import { TarotReplay } from "./TarotReplay";
import { fly } from "./fly";
import { TONE_TINT, domainOf, glowOf, tinted, washed } from "./suits";
import { useLitInSight } from "./useLitInSight";
import s from "./holo.module.css";
import w from "./wall.module.css";

const BY_ID = new Map<string, Card>(DECK.map((d) => [d.id, d]));

/** Each collection in a colour of its own, in the order they were made (no purple, orange or brown). */
const SHELF_TINTS = ["#ff8fc8", "#3ae1da", "#ffd447", "#9cc8ff", "#6dffb8", "#ff6f8a", "#f6ffee", "#a2ff57"];
const shelfTint = (i: number) => SHELF_TINTS[i % SHELF_TINTS.length];

/** A collection a reading is in: its name, and its place on the shelf (for its colour). */
type Mark = { name: string; i: number };

/** The day on a sleeve: the year only when it isn't this one. */
function dayOf(at: string): string {
  const d = new Date(at);
  const other = d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: other ? "numeric" : undefined });
}

/** Takes a reading out of the log, and out of every collection it was in. */
function removeReading(id: string) {
  tarotLog.remove(id);
  tarotCollections.forget(id);
}

/**
 * Every reading the member kept, as a wall of covers, newest first. A sleeve carries its key card, what the
 * reading is called and rated, and a mark for each collection it is in;
 * pressed, its card flies up into the reading's own page (TarotReplay), the
 * same one as a fresh reading's, where the name, the note and the
 * collections can be changed and the next reading is one press on. Over the
 * wall, the collections (this browser only) to show one at a time, and the
 * readings in numbers. Which one is open is in the page's address, so
 * TarotView keeps it (`open`); `onOpen` makes the change at once.
 */
export function TarotLog({ open, onOpen, onRead }: { open: string | null; onOpen: (id: string | null) => void; onRead: () => void }) {
  const entries = useTarotLog();
  const collections = useTarotCollections();
  const [filter, setFilter] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  // a collection deleted (here or in another tab) shows everything again
  const active = collections.find((c) => c.id === filter) ?? null;
  const shown = useMemo(() => (active ? entries.filter((e) => active.readings.includes(e.id)) : entries), [entries, active]);
  /** The collections each reading is in, by reading id. */
  const marksOf = useMemo(() => {
    const m = new Map<string, Mark[]>();
    collections.forEach((c, i) => c.readings.forEach((r) => m.set(r, [...(m.get(r) ?? []), { name: c.name, i }])));
    return m;
  }, [collections]);

  // one taken out of the collection being shown stays open; it just has no neighbours there any more
  const reading = entries.find((e) => e.id === open) ?? null;
  const at = shown.findIndex((e) => e.id === open);

  const cover = () => top.current?.querySelector<HTMLElement>("[data-cover]") ?? null;

  /*
   * However a reading opens or closes (its sleeve, a button here, Escape, the
   * browser's Back) the page and the keyboard go with it: up to the reading,
   * and back to its sleeve, with the wall where it was left.
   */
  const was = useRef(open);
  const wallAt = useRef(0);
  /** the sleeve to go back to, once the reading that was open is off the wall */
  const heir = useRef<string | null>(null);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = open;
    if (open === before) return;
    if (open) {
      top.current?.scrollIntoView({ behavior: "instant", block: "start" });
      // on the arrows beside it the keyboard stays, so Enter goes on to the next
      if (!back.current?.parentElement?.contains(document.activeElement)) back.current?.focus({ preventScroll: true });
      return;
    }
    window.scrollTo({ top: wallAt.current, behavior: "instant" });
    land(top.current, heir.current ?? before);
    heir.current = null;
  }, [open]);
  // the browser puts the wall back where it was left, a moment later; the reading flicked to since may hang further down
  useEffect(() => {
    const again = () => requestAnimationFrame(() => document.activeElement?.closest("[data-sleeve]")?.scrollIntoView({ behavior: "instant", block: "nearest" }));
    window.addEventListener("popstate", again);
    return () => window.removeEventListener("popstate", again);
  }, []);

  /** A sleeve pressed: its card flies up into the reading it opens. */
  const openIt = (id: string) => {
    wallAt.current = window.scrollY;
    fly(sleeveIn(top.current, id), () => {
      onOpen(id);
      return cover();
    });
  };
  /** And back to its place on the wall. */
  const close = () => {
    const id = open;
    fly(cover(), () => {
      onOpen(null);
      return sleeveIn(top.current, id);
    });
  };
  /** The next reading on the wall, or the one before: they go round, like the cards in the player. */
  const flick = (dir: 1 | -1) => onOpen(shown[(at + dir + shown.length) % shown.length].id);
  /** Off the wall, from its sleeve or from its own page: the keyboard goes on from the sleeve that took its place. */
  const remove = (id: string) => {
    const i = shown.findIndex((e) => e.id === id);
    const beside = (shown[i + 1] ?? shown[i - 1])?.id ?? null;
    heir.current = beside;
    flushSync(() => removeReading(id));
    if (open) onOpen(null);
    else land(top.current, beside);
  };

  // Escape puts an opened reading back, unless it was meant for a field, a dialog or something else on the page
  const shut = useRef(() => {});
  useEffect(() => {
    shut.current = close;
  });
  const isOpen = !!reading;
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement;
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (at !== document.body && (!top.current?.contains(at) || at.matches("input, textarea"))) return;
      shut.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen]);

  if (entries.length === 0) {
    return (
      <div ref={top} className="flex flex-col gap-3">
        <div className={w.none}>
          <Fan />
          <div>
            <h2 tabIndex={-1} data-land="">
              Your covers land here
            </h2>
            <p>Finish a reading and press Save this reading. It gets a cover of its own, with its key card, its rating and your note inside.</p>
            <button type="button" className={`${primaryBtn} min-h-[48px]`} onClick={onRead}>
              Start a reading
            </button>
          </div>
        </div>
        <ListSyncNote sync={reportsSync} thing="your tarot reports" className={w.quiet} />
      </div>
    );
  }

  if (reading) {
    const many = at >= 0 && shown.length > 1;
    return (
      <div ref={top} className={w.opened}>
        <nav className={w.bar} aria-label="Your readings">
          <button ref={back} type="button" className={w.back} onClick={close}>
            <span aria-hidden="true">‹</span> {active ? active.name : "All readings"}
          </button>
          {many && (
            <span className={w.flick}>
              <button type="button" onClick={() => flick(-1)} aria-label="The reading before">
                ‹
              </button>
              <span className="num">
                {at + 1} of {shown.length}
              </span>
              <button type="button" onClick={() => flick(1)} aria-label="The next reading">
                ›
              </button>
            </span>
          )}
        </nav>
        <TarotReplay
          key={reading.id}
          entry={reading}
          id={`log-${reading.id}`}
          actions={
            <>
              <button type="button" onClick={close}>
                All readings
              </button>
              {many && (
                <button type="button" onClick={() => flick(1)}>
                  Next reading
                </button>
              )}
            </>
          }
        >
          <EntryShelves e={reading} collections={collections} />
          <Confirm
            label="Delete this reading"
            confirm="Sure? It can't be undone"
            danger
            className={`${miniBtn} ${w.del}`}
            onConfirm={() => remove(reading.id)}
          />
        </TarotReplay>
      </div>
    );
  }

  return (
    <div ref={top} className={w.shelf}>
      <CollectionBar collections={collections} entries={entries} active={active} onShow={setFilter} />

      {shown.length === 0 ? (
        <div className="flex flex-col gap-3">
          <Empty>
            Nothing in <b className="text-ink-1">{active?.name}</b> yet. Open a reading under All readings and add it here.
          </Empty>
          <button type="button" data-land="" className={`${miniBtn} min-h-[40px] self-center`} onClick={() => setFilter(null)}>
            Show all readings
          </button>
        </div>
      ) : (
        <>
          {/* one or two readings make no numbers worth reading */}
          {shown.length > 2 && <Strip shown={shown} name={active?.name ?? null} />}
          <ol className={w.wall}>
            {shown.map((e) => (
              <Sleeve key={e.id} e={e} marks={marksOf.get(e.id) ?? []} onOpen={() => openIt(e.id)} onRemove={() => remove(e.id)} />
            ))}
            {/* the rest of the last row, so no row ends in a gap; a row of its own is not worth it */}
            <li className={w.more} data-two={shown.length % 2} data-three={shown.length % 3} data-four={shown.length % 4}>
              <button type="button" onClick={onRead}>
                <Fan />
                <span>
                  <b>Deal a new one</b>
                  <small>Save it, and its cover lands here.</small>
                </span>
              </button>
            </li>
          </ol>
        </>
      )}
      <p className={w.quiet}>
        <ListSyncNote sync={reportsSync} thing="your tarot reports" /> {collections.length > 0 && "Collections always stay in this browser. Deleting one never deletes its readings."}
      </p>
    </div>
  );
}

/** A reading's sleeve on the wall. */
const sleeveIn = (wall: HTMLElement | null, id: string | null) => (id && wall?.querySelector<HTMLElement>(`[data-sleeve="${CSS.escape(id)}"]`)) || null;

/** Puts the keyboard on a sleeve, and the sleeve in sight; with none left, on what the wall says instead. */
function land(wall: HTMLElement | null, id: string | null) {
  const el = sleeveIn(wall, id) ?? wall?.querySelector<HTMLElement>("[data-land]");
  el?.scrollIntoView({ behavior: "instant", block: "nearest" });
  el?.focus({ preventScroll: true });
}

/** Three cards face down, fanned: where the next reading comes from. */
const Fan = () => (
  <span className={w.fan} aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <span key={i}>
        <CardBack width={74} />
      </span>
    ))}
  </span>
);

/**
 * One kept reading as a record sleeve: its key card's picture, the name the
 * member gave it or else its headline, big, and its rating. It tilts under
 * the pointer and the record slides out a little.
 */
function Sleeve({ e, marks, onOpen, onRemove }: { e: TarotEntry; marks: Mark[]; onOpen: () => void; onRemove: () => void }) {
  const { title, rating, answer, key } = useMemo(() => buildReading(entrySpread(e), e.cards, e.question, e.intention, e.clarifiers), [e]);
  const { card } = key.card.drawn;
  const art = TAROT_ART[card.id];
  const name = ownName(e);
  const big = name || title;
  const under = name ? title : e.question ? `“${e.question}”` : cardName(key.card.drawn);
  const said = answerBefore(answer, rating);
  const rated = said ? `${said}: ${rating.name}` : rating.name;
  // a long name goes over three lines or four, a headline over two
  const line = big.length > 26 ? Math.max(Math.ceil(big.length / 3) + 2, ...big.split(" ").map((x) => x.length)) : widest(big, 12);
  const spread = entrySpread(e).name;
  return (
    <li className={w.sleeve} style={{ ...tinted(TONE_TINT[rating.tone]), ...washed(card.id) }}>
      <span className={w.disc} aria-hidden="true" />
      <button
        type="button"
        data-sleeve={e.id}
        className={w.press}
        onClick={onOpen}
        aria-label={`Open ${big}. ${spread}, ${dayOf(e.at)}. ${rated}, ${rating.score} out of 10.${marks.length ? ` In ${marks.map((m) => m.name).join(", ")}.` : ""}`}
      >
        <Holo glow={glowOf(card.suit)} max={13} className={w.tilt}>
          <span className={w.face}>
            {art && <Image src={art} alt="" fill sizes="(min-width: 911px) 240px, (min-width: 640px) 34vw, 50vw" className={w.art} />}
            {marks.length > 0 && (
              <span className={w.marks}>
                {marks.map((m) => (
                  <i key={m.name} style={{ color: shelfTint(m.i) }} title={m.name}>
                    ◆
                  </i>
                ))}
              </span>
            )}
            <span className={w.words}>
              <span className={w.day}>
                {dayOf(e.at)} <span>{spread}</span>
              </span>
              <b className={w.title} style={{ "--line": line } as CSSProperties}>
                {big}
              </b>
              <span className={w.under}>{under}</span>
              <span className={w.rated}>
                <Dial score={rating.score} small />
                <span>{rated}</span>
              </span>
            </span>
          </span>
        </Holo>
      </button>
      <Confirm label="✕" confirm="Sure? Delete" title={`Delete ${big}`} onConfirm={onRemove} className={w.bin} />
    </li>
  );
}

/** The readings being shown, in numbers: one slim strip, which slides sideways where there's no room. */
function Strip({ shown, name }: { shown: TarotEntry[]; name: string | null }) {
  const [now] = useState(() => new Date());
  const stats = useMemo(() => {
    const counts = new Map<string, number>();
    const suits = new Map<Suit, number>();
    let cards = 0;
    let majors = 0;
    let reversed = 0;
    for (const e of shown) {
      for (const d of e.cards) {
        cards++;
        counts.set(d.card.id, (counts.get(d.card.id) ?? 0) + 1);
        if (d.card.arcana === "major") majors++;
        if (d.reversed) reversed++;
        if (d.card.suit) suits.set(d.card.suit, (suits.get(d.card.suit) ?? 0) + 1);
      }
    }
    const pct = (n: number) => `${Math.round((n / Math.max(1, cards)) * 100)}%`;
    // the month where you are, as the day on the sleeve is: not the one it is in Greenwich
    const isNow = (d: Date) => d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    return {
      thisMonth: shown.filter((e) => isNow(new Date(e.at))).length,
      majors: pct(majors),
      reversed: pct(reversed),
      // a card that came up once isn't coming back
      again: [...counts.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 5),
      lead: [...suits.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    };
  }, [shown, now]);
  const figures: { label: string; value: string; suit?: Suit }[] = [
    { label: name ? "in here" : "kept", value: String(shown.length) },
    { label: "this month", value: String(stats.thisMonth) },
    // before the percentages: on a phone what comes after is a slide away
    ...(stats.lead ? [{ label: "turn up most", value: stats.lead, suit: stats.lead }] : []),
    { label: "Major Arcana", value: stats.majors },
    { label: "reversed", value: stats.reversed },
  ];
  return (
    <section className={w.strip} aria-label={name ? `${name} in numbers` : "Your readings in numbers"}>
      <dl>
        {figures.map(({ label, value, suit }) => (
          <div key={label} title={suit && `${suit}: ${domainOf(suit)}`}>
            <dt>{label}</dt>
            <dd className={suit ? undefined : "num"} style={suit && { color: glowOf(suit) }}>
              {suit && <span aria-hidden="true">{SUIT_INFO[suit].glyph} </span>}
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {stats.again.length > 0 && (
        <div className={w.again}>
          <h3>Keep coming up</h3>
          <ul>
            {stats.again.map(([id, n]) => {
              const card = BY_ID.get(id);
              return card ? (
                <li key={id} title={`${card.name}, ${n} times`}>
                  <CardFace card={card} width={26} />
                  <span className="num">×{n}</span>
                </li>
              ) : null;
            })}
          </ul>
        </div>
      )}
    </section>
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
  const row = useLitInSight(active?.id);
  const known = useMemo(() => new Set(entries.map((e) => e.id)), [entries]);
  // a reading deleted some other way (the saved-reports library) is not counted
  const countOf = (c: TarotCollection) => c.readings.filter((r) => known.has(r)).length;

  return (
    <section className={w.collections} aria-label="Collections">
      <div ref={row} className={w.chips} role="group" aria-label="Show">
        <button type="button" onClick={() => onShow(null)} aria-pressed={!active} className={`${s.chip} ${!active ? s.chipOn : ""}`}>
          All readings <span className="num">{entries.length}</span>
        </button>
        {collections.map((c, i) => (
          <button key={c.id} type="button" onClick={() => onShow(c.id)} aria-pressed={active?.id === c.id} style={tinted(shelfTint(i))} className={`${s.chip} ${active?.id === c.id ? s.chipOn : ""}`}>
            <span aria-hidden="true" className={s.chipGlyph}>
              ◆
            </span>
            {c.name} <span className="num">{countOf(c)}</span>
          </button>
        ))}
        {!making && (
          <button type="button" className={w.add} onClick={() => setMaking(true)} title="Put readings together under a name, like Work or Love">
            <span aria-hidden="true">+</span> New collection
          </button>
        )}
      </div>

      {active && renaming !== active.id && (
        <div className={w.tools}>
          <button type="button" onClick={() => setRenaming(active.id)}>
            Rename
          </button>
          <Confirm
            label="Delete collection"
            confirm="Sure? Its readings stay"
            className=""
            onConfirm={() => {
              tarotCollections.remove(active.id);
              onShow(null);
            }}
          />
        </div>
      )}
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
      {active && renaming === active.id && (
        <NameForm label={`Rename ${active.name}`} cta="Rename" initial={active.name} onSubmit={(name) => (tarotCollections.rename(active.id, name) ? null : "Another collection already has that name.")} onDone={() => setRenaming(null)} />
      )}
    </section>
  );
}

/** A name for a collection: typed, then made or renamed. `onSubmit` answers null when it worked, or what went wrong. */
function NameForm({ label, cta, initial = "", onSubmit, onDone }: { label: string; cta: string; initial?: string; onSubmit: (name: string) => string | null; onDone: () => void }) {
  const [name, setName] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-1.5 basis-full"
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
          className={`${inputClass} text-[16px] flex-1 min-w-[180px] w-auto`}
          value={name}
          onChange={(ev) => {
            setName(ev.target.value);
            setProblem(null);
          }}
          onFocus={(ev) => ev.target.select()}
          onKeyDown={(ev) => {
            if (ev.key === "Escape") onDone();
          }}
          maxLength={COLLECTION_NAME_MAX}
          placeholder="Work, Love, This year…"
          aria-label={label}
          aria-invalid={problem ? true : undefined}
        />
        <button type="submit" className={`${primaryBtn} min-h-[44px]`} disabled={!name.trim()}>
          {cta}
        </button>
        <button type="button" className={`${miniBtn} min-h-[44px]`} onClick={onDone}>
          Cancel
        </button>
      </div>
      {problem && (
        <p role="alert" className="m-0 text-tiny text-danger-text">
          {problem}
        </p>
      )}
    </form>
  );
}

/** Which collections this reading is in: tap one to put it in or take it out, or make a new one with it in. */
function EntryShelves({ e, collections }: { e: TarotEntry; collections: TarotCollection[] }) {
  const [making, setMaking] = useState(false);
  return (
    <section className="flex flex-col gap-2" aria-label="Collections this reading is in">
      <span className={fieldLabel}>Collections</span>
      <div className="flex flex-wrap items-center gap-2">
        {collections.map((c, i) => {
          const isIn = c.readings.includes(e.id);
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={isIn}
              onClick={() => (isIn ? tarotCollections.take(c.id, e.id) : tarotCollections.add(c.id, e.id))}
              title={isIn ? `Take it out of ${c.name}` : `Put it in ${c.name}`}
              style={tinted(shelfTint(i))}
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
          <button type="button" className={w.add} onClick={() => setMaking(true)}>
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
      {collections.length === 0 && !making && <p className="m-0 text-tiny text-ink-3 leading-[1.4]">Put readings together under a name, like Work or Love.</p>}
    </section>
  );
}
