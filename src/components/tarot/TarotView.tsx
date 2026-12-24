"use client";

import { useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { flushSync } from "react-dom";
import { DECK, SPREADS, draw, type Drawn, type Spread } from "@/lib/tarot/deck";
import { INTENTIONS, INTENTION_LABEL, THREE_PLACES, type Intention } from "@/lib/tarot/intent";
import { NAME_MAX, tarotLog, useTarotLog, type TarotEntry } from "@/lib/tarot/log";
import { buildReading } from "@/lib/tarot/reading";
import { PageHead, Tabs } from "@/components/community/ui";
import { fieldLabel, inputClass, primaryBtn, secondaryBtn } from "@/components/form-styles";
import { DeckGallery } from "./DeckGallery";
import { DeckRail, type Face } from "./DeckRail";
import { useDesk } from "./Holo";
import { ReadingSheet } from "./ReadingSheet";
import { SpreadTable } from "./SpreadTable";
import { TarotLog } from "./TarotLog";
import { makeShareCard } from "./share-card";
import { DownloadPreview } from "@/components/export/DownloadPreview";
import { usePersonal } from "./usePersonal";
import s from "./holo.module.css";

type Method = "pick" | "deal";

const bigPrimary = `${primaryBtn} ${s.fxBtn} text-[16px] px-[1.6em] py-[0.85em]`;
const bigSecondary = `${secondaryBtn} ${s.fxBtn} text-[16px] px-[1.5em] py-[0.85em] text-ink-1 border-line-ctrl-strong`;
/** Each topic, spread and way of drawing in its own colour (no purple, orange or brown). */
const TINT: Record<string, string> = {
  general: "#a2ff57",
  love: "#ff8fc8",
  career: "#3ae1da",
  money: "#ffd447",
  self: "#9cc8ff",
  friends: "#ff6f8a",
  health: "#6dffb8",
  yesno: "#f6ffee",
  one: "#a2ff57",
  three: "#3ae1da",
  cross: "#ffd447",
  pick: "#ff8fc8",
  deal: "#9cc8ff",
};
const tint = (k: string) => ({ "--c": TINT[k] ?? "#a2ff57" }) as CSSProperties;
const NO_CARDS: Drawn[] = [];
type Tab = "reading" | "log" | "deck";
const METHOD_KEY = "cyphers.tarot.method.v1";
const METHOD_EVENT = "cyphers:tarot-method";

/** How you like to draw, kept in this browser; picking is the default. */
function useMethod(): [Method, (m: Method) => void] {
  const method = useSyncExternalStore(
    (cb) => {
      window.addEventListener(METHOD_EVENT, cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener(METHOD_EVENT, cb);
        window.removeEventListener("storage", cb);
      };
    },
    (): Method => (window.localStorage.getItem(METHOD_KEY) === "deal" ? "deal" : "pick"),
    (): Method => "pick",
  );
  const set = (m: Method) => {
    window.localStorage.setItem(METHOD_KEY, m);
    window.dispatchEvent(new Event(METHOD_EVENT));
  };
  return [method, set];
}

/**
 * The table: the face-down deck left to pick from and the cards picked so
 * far, in spread order. The deck is laid out in a fixed order; which card a
 * face-down slot turns out to be is drawn at random the moment it is picked,
 * which is the same as a fair shuffle and lets the page arrive with the cards
 * already spread (nothing random happens before the first tap).
 */
type Table = { spread: Spread; rest: Face[]; picked: Drawn[] };
type Reading = { spread: Spread; cards: Drawn[]; question: string; n: number; at: string; intention: Intention; clarifiers: Drawn[] };

/** How many clarifiers "Another round" may add to one reading. */
const MAX_ROUNDS = 3;

/** A spread with its places named for the intention (the three-card spread's are). */
function spreadFor(sp: Spread, intention: Intention): Spread {
  return sp.key === "three" ? { ...sp, positions: [...THREE_PLACES[intention]] } : sp;
}

const ORDERED: Face[] = DECK.map((card) => ({ card, reversed: false }));
const freshTable = (spread: Spread): Table => ({ spread, rest: ORDERED, picked: [] });

function random(): number {
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  return r[0] / 0x100000000;
}

type ViewTransitionDoc = Document & { startViewTransition?: (update: () => void) => { finished: Promise<void> } };

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * The deck is spread out as the page opens: ask a question if you like,
 * choose a spread, and pick your cards from the fan (scroll it and tap the
 * one that calls you: it flies to its place and turns over). Or have them
 * dealt: a dealt reading is the same for the same question on the same day.
 * A finished reading can be kept in Tarot reports with your notes (it was
 * called the Tarot log).
 * ?tab=reports opens on them, as Legacy's links do.
 */
export function TarotView() {
  const [question, setQuestion] = useState("");
  const [intention, setIntention] = useState<Intention>("general");
  const [spreadKey, setSpreadKey] = useState("three");
  const [reversals, setReversals] = useState(true);
  const [shuffle, setShuffle] = useState(0);
  const [reading, setReading] = useState<Reading | null>(null);
  const askedRaw = useSearchParams().get("tab");
  const asked: Tab | null = askedRaw === "reports" || askedRaw === "log" ? "log" : askedRaw === "deck" ? "deck" : askedRaw === "reading" ? "reading" : null;
  const [tab, setTab] = useState<Tab>(asked ?? "reading");
  // Next keeps the page alive between visits, so a later link with a new ?tab= still moves it;
  // only while this page is the one showing (a hidden kept-alive copy sees other pages' addresses)
  const [seen, setSeen] = useState(asked);
  const path = usePathname();
  const [home] = useState(path);
  if (path === home && asked !== seen) {
    setSeen(asked);
    if (asked) setTab(asked);
  }
  const [method, setMethod] = useMethod();
  const [table, setTable] = useState<Table>(() => freshTable(SPREADS[1]));
  const [flying, setFlying] = useState<string | null>(null);
  const [dealt, setDealt] = useState(0);
  const [logged, setLoggedId] = useState<string | null>(null);
  // the name the member gives a reading before it goes in the log (null: the suggested one)
  const [name, setName] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const setLogged = (id: string | null) => {
    setLoggedId(id);
    setNaming(false);
    if (id === null) setName(null);
  };
  const kept = useTarotLog();
  const board = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLFormElement>(null);
  const desk = useDesk();
  const spread = spreadFor(SPREADS.find((sp) => sp.key === spreadKey) ?? SPREADS[1], intention);
  const picking = method === "pick" && table.picked.length < table.spread.positions.length;

  function reset(sp: Spread) {
    setTable(freshTable(sp));
    setReading(null);
    setLogged(null);
  }

  function startOver() {
    reset(spread);
    controls.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function chooseSpread(sp: Spread) {
    setSpreadKey(sp.key);
    reset(spreadFor(sp, intention));
  }

  /** An intention names the places afresh, so the table starts again; Yes / No wants one card. */
  function chooseIntention(i: Intention) {
    setIntention(i);
    const key = i === "yesno" ? "one" : spreadKey;
    setSpreadKey(key);
    reset(spreadFor(SPREADS.find((sp) => sp.key === key) ?? SPREADS[1], i));
  }

  function chooseMethod(m: Method) {
    setMethod(m);
    reset(spread);
  }

  function deal(n: number) {
    const seed = `${question.trim().toLowerCase()}|${today()}|${n}`;
    setReading({ spread, cards: draw(spread, `${seed}|${intention}`, reversals), question: question.trim(), n: dealt + 1, at: new Date().toISOString(), intention, clarifiers: [] });
    setDealt((d) => d + 1);
    setLogged(null);
  }

  /** Takes the card in slot i out of the fan; it flies to the next empty place in the spread (where the browser can animate it) and turns over there. */
  function pick(i: number, el: HTMLElement) {
    if (!picking) return;
    const j = Math.floor(random() * table.rest.length);
    const face: Face = { card: table.rest[j].card, reversed: reversals && random() < 0.3 };
    // the slot tapped leaves the fan; the card drawn for it is taken from wherever it lay
    const rest = [...table.rest];
    rest[j] = table.rest[i];
    rest.splice(i, 1);
    const picked: Drawn[] = [...table.picked, { ...face, position: table.spread.positions[table.picked.length] }];
    const done = picked.length === table.spread.positions.length;
    const at = new Date().toISOString();
    const commit = () => {
      setTable({ ...table, rest, picked });
      setFlying(face.card.id);
      if (done) {
        setReading({ spread: table.spread, cards: picked, question: question.trim(), n: dealt + 1, at, intention, clarifiers: [] });
        setDealt((d) => d + 1);
      }
    };
    const doc = document as ViewTransitionDoc;
    if (!doc.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      commit();
      return;
    }
    el.style.setProperty("view-transition-name", "tarot-pick");
    document.documentElement.classList.add("tarot-vt");
    const t = doc.startViewTransition(() => {
      el.style.removeProperty("view-transition-name");
      flushSync(commit);
    });
    t.finished.finally(() => {
      document.documentElement.classList.remove("tarot-vt");
      setFlying(null);
    });
  }

  const shown = method === "pick" ? { spread: table.spread, picked: table.picked } : reading ? { spread: reading.spread, picked: reading.cards } : null;
  const started = method === "pick" ? table.picked.length > 0 : reading !== null;
  const built = useMemo(() => (reading ? buildReading(reading.spread, reading.cards, reading.question, reading.intention, reading.clarifiers) : null), [reading]);
  const summary = built?.tea ?? "";
  // the personal touch: their Sun sign and the readings they kept, once there is a reading
  const personal = usePersonal(reading?.cards ?? null, reading?.clarifiers ?? NO_CARDS, reading?.at ?? "", logged);
  const kicker = reading ? `${reading.spread.name}${reading.intention !== "general" ? ` · ${INTENTION_LABEL[reading.intention]}` : ""}` : "";
  /** the download pop-up, open over the reading */
  const [saving, setSaving] = useState(false);

  /** Another round: one more card from the rest of the deck, to clear one thing up; kept with the reading if it was saved. */
  function anotherRound() {
    if (!reading || reading.clarifiers.length >= MAX_ROUNDS) return;
    const used = new Set([...reading.cards, ...reading.clarifiers].map((d) => d.card.id));
    const pool = DECK.filter((c) => !used.has(c.id));
    const card = pool[Math.floor(random() * pool.length)];
    const extra: Drawn = { card, reversed: reversals && random() < 0.3, position: `Clarifier ${reading.clarifiers.length + 1}` };
    const next = { ...reading, clarifiers: [...reading.clarifiers, extra] };
    setReading(next);
    const entry = kept.find((e) => e.id === logged);
    if (entry) tarotLog.setNote(entry, entry.note, buildReading(next.spread, next.cards, next.question, next.intention, next.clarifiers).tea, next.clarifiers);
    window.setTimeout(() => document.getElementById(`reading-card-${next.cards.length + next.clarifiers.length}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  }

  const suggested = reading
    ? reading.question ||
      `${reading.intention !== "general" ? `${INTENTION_LABEL[reading.intention]} · ` : ""}${reading.spread.name} · ${new Date(reading.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`
    : "";
  const nameNow = name ?? suggested;

  /** Puts the reading in the log under the name chosen for it. */
  function saveReading(note: string) {
    if (!reading) return;
    setLogged(tarotLog.add(reading.spread, reading.cards, reading.question, note, summary, { intention: reading.intention, clarifiers: reading.clarifiers, name: nameNow }));
  }


  return (
    <div className="flex flex-col gap-4 max-w-[980px]">
      <PageHead kicker="Mystic" title="Tarot">
        <Tabs
          label="Tarot"
          value={tab}
          onChange={setTab}
          items={[
            { key: "reading", label: "Reading", tint: "#a2ff57" },
            { key: "log", label: "Tarot reports", count: kept.length || undefined, tint: "#ff8fc8" },
            { key: "deck", label: "The deck", count: DECK.length, tint: "#ffd447" },
          ]}
        />
      </PageHead>

      {tab === "deck" ? (
        <DeckGallery />
      ) : tab === "log" ? (
        <TarotLog onRead={() => setTab("reading")} />
      ) : (
        <>
          {/* the stage: what it's about, the spread and the draw float over the table, and the cards land on it */}
          <section className={s.stage} aria-label="The table">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (method === "deal") deal(shuffle);
                else board.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              ref={controls}
              className="flex flex-col gap-2.5 text-small scroll-mt-[84px]"
            >
              {/* one compact row each: what it's about, the question, then the spread and how to draw */}
              <div className={s.chipRow} role="group" aria-label="What the reading is about">
                  {INTENTIONS.map((i) => (
                    <button key={i.key} type="button" onClick={() => chooseIntention(i.key)} aria-pressed={intention === i.key} title={i.hint} style={tint(i.key)} className={`${s.chip} ${intention === i.key ? s.chipOn : ""}`}>
                      <span aria-hidden="true" className={s.chipGlyph}>
                        {i.glyph}
                      </span>
                      {i.label}
                    </button>
                  ))}
              </div>
              <div className="flex gap-2">
                  <input
                    aria-label="Your question (optional)"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={intention === "yesno" ? "Ask it, if you like: Should I…?" : intention === "love" ? "Ask it, if you like: What's really going on with…" : "Ask it, if you like: What do I need to know about…"}
                    className={`${inputClass} ${s.stageInput} flex-1 min-w-0`}
                    maxLength={160}
                  />
                {method === "deal" && (
                  <button type="submit" className={`${primaryBtn} shrink-0`}>
                    {reading ? "Draw again" : "Draw"}
                  </button>
                )}
              </div>
              <div className={s.optRow}>
                {/* the spreads: small tiles, each with how many cards (drawn small) and its name */}
                <div className={s.spreads} role="group" aria-label="Spread">
                  {SPREADS.map((sp) => {
                    const n = sp.positions.length;
                    return (
                      <button key={sp.key} type="button" onClick={() => chooseSpread(sp)} aria-pressed={spreadKey === sp.key} title={`${n} ${n === 1 ? "card" : "cards"} · ${sp.blurb}`} style={tint(sp.key)} className={`${s.tile} ${spreadKey === sp.key ? s.tileOn : ""}`}>
                        <span className={s.tilePips} aria-hidden="true">
                          {Array.from({ length: n }, (_, i) => (
                            <i key={i} />
                          ))}
                        </span>
                        <span className={s.tileName}>{sp.name}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="How to draw">
                  <button type="button" onClick={() => chooseMethod("pick")} aria-pressed={method === "pick"} style={tint("pick")} className={`${s.toggle} ${method === "pick" ? s.toggleOn : ""}`}>
                    Pick them myself
                  </button>
                  <button type="button" onClick={() => chooseMethod("deal")} aria-pressed={method === "deal"} title="Same question, same cards until midnight" style={tint("deal")} className={`${s.toggle} ${method === "deal" ? s.toggleOn : ""}`}>
                    Deal for me
                  </button>
                  <label className="inline-flex items-center gap-[0.5em] text-tiny text-ink-2 cursor-pointer px-1 whitespace-nowrap">
                    <input type="checkbox" checked={reversals} onChange={(e) => setReversals(e.target.checked)} className="accent-primary w-4 h-4" />
                    Reversed cards
                  </label>
                </div>
              </div>
            </form>

            {shown && (
              <div ref={board} className="flex flex-col gap-3 scroll-mt-[84px]" aria-label={`${shown.spread.name} spread`} role="group">
                {reading && !picking && reading.question && <p className="m-0 text-small text-ink-2 italic text-center">“{reading.question}”</p>}
                <SpreadTable
                  spread={shown.spread}
                  cards={shown.picked}
                  picking={picking}
                  flying={flying}
                  dealKey={method === "deal" ? String(dealt) : "p"}
                  delayOf={method === "pick" ? () => 620 : (i) => 260 + i * 220}
                />
                {picking && (
                  <div className="flex flex-col gap-1">
                    <DeckRail cards={table.rest} width={desk ? 100 : 82} onPick={pick} />
                    <p className="m-0 -mt-8 text-small text-ink-2 text-center relative">
                      <b className="text-ink-1">{pickLine(table.spread.positions.length, table.picked.length)}</b>
                      <span className="text-ink-3"> · next is {table.spread.positions[table.picked.length]}. Scroll the deck and tap the one that calls you.</span>
                    </p>
                    {started && (
                      <div className="flex justify-center pt-2">
                        <button type="button" className={bigSecondary} onClick={startOver}>
                          <span aria-hidden="true">↺</span> Start over
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {reading && !picking && (
            <section className={`${s.rise} flex flex-col gap-4`}>
              <div className={`${s.glassBar} p-3 flex flex-wrap items-center justify-center gap-3`} role="group" aria-label="This reading">
                {logged ? (
                  <>
                    <span className="inline-flex items-center gap-2 text-[15px] text-ink-1 font-medium" role="status">
                      <span aria-hidden="true" className="text-primary text-[18px]">
                        ✓
                      </span>
                      Saved to Tarot reports
                    </span>
                    <button type="button" className={bigSecondary} onClick={() => setTab("log")}>
                      Open Tarot reports
                    </button>
                  </>
                ) : naming ? (
                  <form
                    className="flex flex-wrap items-center justify-center gap-2 w-full desk:w-auto"
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveReading("");
                    }}
                  >
                    <label className="flex items-center gap-2 flex-1 min-w-[220px]">
                      <span className="text-small text-ink-2 shrink-0">Name it</span>
                      <input autoFocus className={`${inputClass} flex-1`} value={nameNow} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} maxLength={NAME_MAX} aria-label="Name this reading" />
                    </label>
                    <button type="submit" className={bigPrimary}>
                      <span aria-hidden="true">★</span> Save to my log
                    </button>
                    <button type="button" className={bigSecondary} onClick={() => setNaming(false)}>
                      Cancel
                    </button>
                  </form>
                ) : (
                  <button type="button" className={bigPrimary} onClick={() => setNaming(true)}>
                    <span aria-hidden="true">★</span> Save this reading
                  </button>
                )}
                <button
                  type="button"
                  className={bigSecondary}
                  onClick={anotherRound}
                  disabled={reading.clarifiers.length >= MAX_ROUNDS}
                  title={reading.clarifiers.length >= MAX_ROUNDS ? "Three clarifiers is plenty: start over for a fresh reading" : "Draw one more card to clear one thing up"}
                >
                  <span aria-hidden="true">✦</span> Another round{reading.clarifiers.length ? ` (${reading.clarifiers.length}/${MAX_ROUNDS})` : ""}
                </button>
                <button type="button" className={bigSecondary} onClick={() => setSaving(true)} disabled={!built} title="See the reading as a picture, then download it to keep or post">
                  <span aria-hidden="true">⇩</span> Download as picture
                </button>
                {method === "deal" && (
                  <button
                    type="button"
                    className={bigSecondary}
                    onClick={() => {
                      setShuffle((n) => n + 1);
                      deal(shuffle + 1);
                    }}
                  >
                    Shuffle again
                  </button>
                )}
                <button type="button" className={bigSecondary} onClick={startOver}>
                  <span aria-hidden="true">↺</span> Start over
                </button>
              </div>
              <ReadingSheet key={`sheet-${reading.n}`} spread={reading.spread} cards={reading.cards} question={reading.question} at={reading.at} id="tarot-reading" intention={reading.intention} clarifiers={reading.clarifiers} personal={personal} />
              <KeepReading key={`keep-${reading.n}`} summary={summary} logged={logged} entry={kept.find((e) => e.id === logged) ?? null} name={nameNow} onName={setName} onSave={saveReading} onOpenLog={() => setTab("log")} />
            </section>
          )}
        </>
      )}
      {saving && built && (
        <DownloadPreview
          title="Download your reading"
          what="The cards with their names, the bottom line and the whole reading, as one picture."
          make={() => makeShareCard(built, kicker)}
          version={`${reading?.n ?? 0}-${reading?.clarifiers.length ?? 0}`}
          onClose={() => setSaving(false)}
        />
      )}
    </div>
  );
}

/** A note on the reading: kept with it when you save, or added to it once it is saved. */
function KeepReading({
  summary,
  logged,
  entry,
  name,
  onName,
  onSave,
  onOpenLog,
}: {
  summary: string;
  logged: string | null;
  entry: TarotEntry | null;
  name: string;
  onName: (name: string) => void;
  onSave: (note: string) => void;
  onOpenLog: () => void;
}) {
  const [note, setNote] = useState("");
  const [noted, setNoted] = useState(false);
  const saved = !!logged;
  return (
    <section className="surface-card p-4 flex flex-col gap-3" aria-labelledby="keep-h">
      <h3 id="keep-h" className="eyebrow m-0 flex items-center gap-[0.7em]">
        <span aria-hidden="true" className="text-primary">
          ◆
        </span>
        {saved ? "Add a note to your saved reading" : "Save it with a name and a note"}
      </h3>
      {!saved && (
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>Name</span>
          <input className={inputClass} value={name} onChange={(e) => onName(e.target.value)} maxLength={NAME_MAX} placeholder="Call this reading something" />
        </label>
      )}
      <textarea
        className={`${inputClass} min-h-[80px] resize-y`}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          setNoted(false);
        }}
        placeholder="What you were asking about, what you decided to do…"
        maxLength={4000}
        aria-label="A note on this reading"
      />
      <div className="flex flex-wrap items-center gap-3">
        {saved ? (
          <>
            <button
              type="button"
              className={bigPrimary}
              disabled={!entry || !note.trim() || noted}
              onClick={() => {
                if (!entry) return;
                tarotLog.setNote(entry, note, summary);
                setNoted(true);
              }}
            >
              {noted ? "Note saved" : "Save the note"}
            </button>
            <button type="button" className={secondaryBtn} onClick={onOpenLog}>
              Open Tarot reports
            </button>
          </>
        ) : (
          <button type="button" className={bigPrimary} onClick={() => onSave(note)}>
            <span aria-hidden="true">★</span> Save this reading
          </button>
        )}
      </div>
    </section>
  );
}

function pickLine(total: number, picked: number): string {
  const left = total - picked;
  if (picked === 0) return total === 1 ? "Pick one card" : `Pick ${total} cards`;
  return left === 1 ? "Pick one more card" : `Pick ${left} more cards`;
}
