"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { flushSync } from "react-dom";
import { DECK, SPREADS, draw, type Drawn, type Spread } from "@/lib/tarot/deck";
import { INTENTIONS, INTENTION_LABEL, THREE_PLACES, type Intention } from "@/lib/tarot/intent";
import { tarotLog, usualName, useTarotLog, type TarotEntry } from "@/lib/tarot/log";
import { buildReading, cardName, keptSummary } from "@/lib/tarot/reading";
import { PageHead, Tabs } from "@/components/community/ui";
import { inputClass, primaryBtn, secondaryBtn } from "@/components/form-styles";
import { DeckGallery } from "./DeckGallery";
import { DeckRail, type Face } from "./DeckRail";
import { useDesk } from "./Holo";
import { KeptFields } from "./KeptFields";
import { ReadingSheet, type SheetHandle } from "./ReadingSheet";
import { SpreadTable, useBeside } from "./SpreadTable";
import { TarotLog } from "./TarotLog";
import { calm, fly } from "./fly";
import { useLitInSight } from "./useLitInSight";
import { usePersonal } from "./usePersonal";
import s from "./holo.module.css";
import r from "./reading.module.css";

type Method = "pick" | "deal";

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
/** What a reading is asked with. `turned`: whether its cards may fall reversed. */
type Choices = { spread: Spread; question: string; intention: Intention; turned: boolean };
/** A finished reading keeps the choices it was made with, and how (`by`), so changing them over it touches nothing. */
type Reading = Choices & { by: Method; cards: Drawn[]; n: number; at: string; clarifiers: Drawn[] };

/** How many clarifiers "Another round" may add to one reading. */
const MAX_ROUNDS = 3;

/** When a card turns over: dealt, one after the other; picked, once it has flown to its place. */
const dealtAt = (i: number) => 260 + i * 220;
const PICKED_MS = 620;

/** A spread with its places named for the intention (the three-card spread's are). */
function spreadFor(sp: Spread, intention: Intention): Spread {
  return sp.key === "three" ? { ...sp, positions: [...THREE_PLACES[intention]] } : sp;
}

const ORDERED: Face[] = DECK.map((card) => ({ card, reversed: false }));
const freshTable = (spread: Spread): Table => ({ spread, rest: ORDERED, picked: [] });

/** How long a card takes to turn over, and a moment to look at it. */
const LOOK_MS = 1500;

/** Does something in a moment, unless the person does something first: a press, a key, a scroll. Returns how to call it off. */
function unlessTouched(run: () => void, ms: number): () => void {
  const signs = ["pointerdown", "touchstart", "wheel", "keydown"];
  const t = window.setTimeout(() => {
    off();
    run();
  }, ms);
  const off = () => {
    window.clearTimeout(t);
    signs.forEach((sign) => window.removeEventListener(sign, off));
  };
  signs.forEach((sign) => window.addEventListener(sign, off, { passive: true }));
  return off;
}

function random(): number {
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  return r[0] / 0x100000000;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * The deck is spread out as the page opens: ask a question if you like,
 * choose a spread, and pick your cards from the fan (scroll it and tap the
 * one that calls you: it flies to its place and turns over). Or have them
 * dealt: a dealt reading is the same for the same question on the same day.
 * The reading itself is a page you can play (ReadingSheet.tsx). Kept, it goes in
 * Tarot reports with your notes (it was called the Tarot log). ?tab=reports opens on them, as Legacy's
 * links do, and ?open= on one of them: an opened reading is a step of its own
 * in the browser's history, so Back closes it and a reload keeps it open.
 */
export function TarotView() {
  const [question, setQuestion] = useState("");
  const [intention, setIntention] = useState<Intention>("general");
  const topics = useLitInSight(intention);
  const [spreadKey, setSpreadKey] = useState("three");
  const [reversals, setReversals] = useState(true);
  const [shuffle, setShuffle] = useState(0);
  const [reading, setReading] = useState<Reading | null>(null);
  const address = useSearchParams();
  const askedRaw = address.get("tab");
  const asked: Tab | null = askedRaw === "reports" || askedRaw === "log" ? "log" : askedRaw === "deck" ? "deck" : askedRaw === "reading" ? "reading" : null;
  const askedFor = asked === "log" ? address.get("open") : null;
  const [tab, setTab] = useState<Tab>(asked ?? "reading");
  /** the kept reading that is open on the wall */
  const [open, setOpen] = useState(askedFor);
  // Next keeps the page alive between visits, so a later link with a new ?tab= still moves it, and so does the browser's Back;
  // only while this page is the one showing (a hidden kept-alive copy sees other pages' addresses)
  const here = `${asked} ${askedFor}`;
  const [seen, setSeen] = useState(here);
  const path = usePathname();
  const [home] = useState(path);
  if (path === home && here !== seen) {
    setSeen(here);
    if (asked) setTab(asked);
    // on another tab it stays open for when you come back to the wall
    if (asked === "log" || !asked) setOpen(askedFor);
  }
  const [method, setMethod] = useMethod();
  const [table, setTable] = useState<Table>(() => freshTable(SPREADS[1]));
  const [flying, setFlying] = useState<string | null>(null);
  const [dealt, setDealt] = useState(0);
  /** the kept copy of the reading on the table, once it is saved */
  const [logged, setLogged] = useState<string | null>(null);
  const kept = useTarotLog();
  const sheet = useRef<SheetHandle>(null);
  const stage = useRef<HTMLElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLFormElement>(null);
  const bar = useRef<HTMLButtonElement>(null);
  /** the choices opened again over a finished reading */
  const [changing, setChanging] = useState(false);
  const desk = useDesk();
  const spread = spreadFor(SPREADS.find((sp) => sp.key === spreadKey) ?? SPREADS[1], intention);
  const picking = method === "pick" && !reading;
  /*
   * Once the cards are down the choices fold into one line, so the reading
   * and its download come up into the first screen. One press opens them again.
   */
  const done = reading !== null;
  const beside = useBeside(reading && !changing ? reading.spread.key : null);
  /** when the last card starts to turn over */
  const lastTurns = reading?.by === "pick" ? PICKED_MS : dealtAt((reading?.cards.length ?? 1) - 1);

  /*
   * A reading lands. What had the focus (Draw, or the last card picked) goes
   * away, so it moves to the line that took its place, and the table comes to
   * the top of the screen. Once the cards have turned over, the page glides on
   * just far enough to show what the reading is called and rated, and the
   * download: never when the person has done
   * something meanwhile, or asked for less motion.
   */
  const landed = useRef(0);
  useEffect(() => {
    if (!done || landed.current === dealt) return;
    landed.current = dealt;
    const at = document.activeElement;
    if (!at || at === document.body || controls.current?.contains(at)) bar.current?.focus({ preventScroll: true });
    // a picked card is in the air already: the page has to be where it lands
    stage.current?.scrollIntoView({ behavior: reading?.by === "pick" || calm() ? "instant" : "smooth", block: "start" });
    if (calm()) return;
    return unlessTouched(() => sheet.current?.reveal(), lastTurns + LOOK_MS);
  }, [done, dealt, reading?.by, lastTurns]);

  /** The tab, and its address, so a reload stays on it. */
  function go(t: Tab) {
    setTab(t);
    window.history.replaceState({ wall: window.history.state?.wall }, "", `?tab=${t === "log" ? "reports" : t}${t === "log" && open ? `&open=${encodeURIComponent(open)}` : ""}`);
  }

  /** Opens a kept reading, or another in its place, or none: the wall again. The change is made at once, so the cover can fly there (TarotLog). */
  function openKept(id: string | null) {
    const { history } = window;
    const to = id ? `?tab=reports&open=${encodeURIComponent(id)}` : "?tab=reports";
    // the address can ask for one that was taken out since: that shows the wall
    const shown = kept.some((e) => e.id === open);
    // off the wall it is a step of its own, taken before the page changes, so the browser keeps the wall's place for Back
    if (id && !shown) history.pushState({ wall: true }, "", to);
    flushSync(() => setOpen(id));
    if (id ? shown : !history.state?.wall) history.replaceState({ wall: history.state?.wall }, "", to);
    // opened from the wall: a step back is the wall. Come to by its own address, there is nothing of ours to go back to
    else if (!id) history.back();
  }

  function clear(sp: Spread) {
    setTable(freshTable(sp));
    setReading(null);
    setLogged(null);
    setChanging(false);
  }

  const goTo = (el: HTMLElement | null) => el?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
  const toTable = () => goTo(stage.current);

  /** A clean table. The deck is shuffled too: dealt again as it lay, the same cards would come back. */
  function clean() {
    clear(spread);
    setShuffle((n) => n + 1);
  }

  function startOver() {
    clean();
    toTable();
  }

  /** From the reports to a new reading. One that is saved has its cover on the wall and makes room; one nobody saved stays, with the choices open over it. */
  function dealAnother() {
    flushSync(() => {
      if (logged) clean();
      else if (reading) setChanging(true);
      go("reading");
    });
    // the button pressed went with the wall
    controls.current?.querySelector("button")?.focus({ preventScroll: true });
    stage.current?.scrollIntoView({ block: "start" });
  }

  /*
   * The choices. While you pick, another topic or spread starts the table
   * again. Over a finished reading they wait for New reading: one press on a
   * topic used to throw away a reading nobody had saved.
   */
  function chooseSpread(sp: Spread) {
    setSpreadKey(sp.key);
    if (!done) clear(spreadFor(sp, intention));
  }

  /** An intention names the places afresh; Yes / No wants one card. */
  function chooseIntention(i: Intention) {
    setIntention(i);
    const key = i === "yesno" ? "one" : spreadKey;
    setSpreadKey(key);
    if (!done) clear(spreadFor(SPREADS.find((sp) => sp.key === key) ?? SPREADS[1], i));
  }

  function chooseMethod(m: Method) {
    setMethod(m);
    if (!done) clear(spread);
  }

  /** Puts the choices back as the reading on the table has them. */
  function choicesOf(of: Reading) {
    setQuestion(of.question);
    setIntention(of.intention);
    setSpreadKey(of.spread.key);
    setReversals(of.turned);
    setMethod(of.by);
  }

  /** Opens the choices over a reading, or closes them with nothing changed. */
  function toggleChoices() {
    if (changing && reading) choicesOf(reading);
    setChanging(!changing);
  }

  function deal(n: number, of: Choices = { spread, question: question.trim(), intention, turned: reversals }) {
    const seed = `${of.question.toLowerCase()}|${today()}|${n}|${of.intention}`;
    setShuffle(n);
    setReading({ spread: of.spread, question: of.question, intention: of.intention, turned: of.turned, by: "deal", cards: draw(of.spread, seed, of.turned), n: dealt + 1, at: new Date().toISOString(), clarifiers: [] });
    setDealt((d) => d + 1);
    setLogged(null);
    setChanging(false);
  }

  /** The same question, shuffled: whatever was changed over it and not used goes back. */
  function shuffleAgain(of: Reading) {
    choicesOf(of);
    deal(shuffle + 1, of);
  }

  /** The choices are made (Enter, or the button beside the question): the cards are dealt, or the deck is there to pick from. */
  function begin() {
    if (method === "deal") {
      const same = reading?.by === "deal" && reading.question === question.trim() && reading.intention === intention && reading.spread.key === spread.key && reading.turned === reversals;
      // nothing changed: the same cards again would look like a button that does nothing
      return deal(same ? shuffle + 1 : shuffle);
    }
    if (reading) {
      flushSync(() => clear(spread));
      board.current?.querySelector<HTMLElement>('[data-slot][tabindex="0"]')?.focus({ preventScroll: true });
    }
    goTo(board.current);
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
    // its slot goes to where the drawn card lay, which can be far along the fan: the keyboard stays where it was
    const focused = document.activeElement === el;
    const commit = () => {
      setTable({ ...table, rest, picked });
      setFlying(face.card.id);
      if (done) {
        setReading({ spread: table.spread, question: question.trim(), intention, turned: reversals, by: "pick", cards: picked, n: dealt + 1, at, clarifiers: [] });
        setDealt((d) => d + 1);
      }
    };
    // the place it lands in names itself (`flying`)
    fly(
      el,
      () => {
        flushSync(commit);
        if (focused && !done) board.current?.querySelectorAll<HTMLElement>("[data-slot]")[Math.min(i, rest.length - 1)]?.focus({ preventScroll: true });
        return null;
      },
      () => setFlying(null),
    );
  }

  const shown = reading ? { spread: reading.spread, picked: reading.cards } : picking ? table : null;
  const built = useMemo(() => (reading ? buildReading(reading.spread, reading.cards, reading.question, reading.intention, reading.clarifiers) : null), [reading]);
  // the personal touch: their Sun sign and the readings they kept, once there is a reading
  const personal = usePersonal(reading?.cards ?? null, reading?.clarifiers ?? NO_CARDS, reading?.at ?? "", logged);
  const entry = kept.find((e) => e.id === logged) ?? null;

  /** Another round: one more card from the rest of the deck, to clear one thing up. It joins the player as its newest card, and the kept copy if there is one. */
  function anotherRound() {
    if (!reading || reading.clarifiers.length >= MAX_ROUNDS) return;
    const used = new Set([...reading.cards, ...reading.clarifiers].map((d) => d.card.id));
    const pool = DECK.filter((c) => !used.has(c.id));
    const card = pool[Math.floor(random() * pool.length)];
    const extra: Drawn = { card, reversed: reading.turned && random() < 0.3, position: `Clarifier ${reading.clarifiers.length + 1}` };
    const next = { ...reading, clarifiers: [...reading.clarifiers, extra] };
    setReading(next);
    if (entry) tarotLog.setNote(entry, entry.note, keptSummary(buildReading(next.spread, next.cards, next.question, next.intention, next.clarifiers)), next.clarifiers);
    sheet.current?.open(next.cards.length + next.clarifiers.length - 1);
  }

  /** Puts the reading in Tarot reports at once, under its usual name (one Save, and the name and the note after). */
  function saveReading() {
    if (!reading || !built) return;
    const name = usualName(reading.spread, reading.question, reading.intention, reading.at);
    setLogged(tarotLog.add(reading.spread, reading.cards, reading.question, "", keptSummary(built), { intention: reading.intention, clarifiers: reading.clarifiers, name }));
    setOpen(null); // the reports open on the wall, where its cover is, and not on the one that was open there before
  }

  return (
    <div className={`${s.page} flex flex-col gap-4 max-w-[980px]`}>
      <PageHead kicker="Mystic" title="Tarot">
        <Tabs
          label="Tarot"
          value={tab}
          onChange={go}
          items={[
            { key: "reading", label: "Reading" },
            // short on a phone, under the page's own "Tarot": with the count beside it the three wouldn't fit in one row
            { key: "log", label: desk ? "Tarot reports" : "Reports", count: kept.length || undefined },
            { key: "deck", label: "The deck", count: DECK.length },
          ]}
        />
      </PageHead>

      {tab === "deck" ? (
        <DeckGallery />
      ) : tab === "log" ? (
        <TarotLog open={open} onOpen={openKept} onRead={dealAnother} />
      ) : (
        <>
          {/* the stage: what it's about, the spread and the draw float over the table, and the cards land on it */}
          <section ref={stage} className={`${s.stage} scroll-mt-[14px]`} data-beside={beside} aria-label="The table">
            {done && (
              <button ref={bar} type="button" className={s.asked} style={tint(reading.intention)} onClick={toggleChoices} aria-expanded={changing} aria-controls="tarot-choices">
                <span>
                  <i aria-hidden="true" className={s.chipGlyph}>
                    {INTENTIONS.find((i) => i.key === reading.intention)?.glyph}
                  </i>
                  {INTENTION_LABEL[reading.intention]} <small>{reading.spread.name}</small>
                </span>
                <b>{changing ? "Close" : "Change"}</b>
              </button>
            )}
            <form
              id="tarot-choices"
              hidden={done && !changing}
              onSubmit={(e) => {
                e.preventDefault();
                begin();
              }}
              ref={controls}
              className={`${s.choices} text-small`}
            >
              {/* one compact row each: what it's about, the question, then the spread and how to draw */}
              <div ref={topics} className={s.chipRow} role="group" aria-label="What the reading is about">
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
                {(done || method === "deal") && (
                  <button type="submit" className={`${primaryBtn} shrink-0`}>
                    {done ? "New reading" : "Draw"}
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
                <div className={s.how} role="group" aria-label="How to draw">
                  <button type="button" onClick={() => chooseMethod("pick")} aria-pressed={method === "pick"} style={tint("pick")} className={`${s.toggle} ${method === "pick" ? s.toggleOn : ""}`}>
                    Pick them myself
                  </button>
                  <button type="button" onClick={() => chooseMethod("deal")} aria-pressed={method === "deal"} title="Same question, same cards until midnight" style={tint("deal")} className={`${s.toggle} ${method === "deal" ? s.toggleOn : ""}`}>
                    Deal for me
                  </button>
                  <label className={s.turned}>
                    <input type="checkbox" checked={reversals} onChange={(e) => setReversals(e.target.checked)} className="accent-primary w-4 h-4" />
                    <span>
                      Reversed<i> cards</i>
                    </span>
                  </label>
                </div>
              </div>
            </form>

            {shown && (
              <div ref={board} className="flex flex-col gap-3 scroll-mt-[14px]" aria-label={`${shown.spread.name} spread`} role="group">
                <SpreadTable
                  spread={shown.spread}
                  cards={shown.picked}
                  picking={picking}
                  onOpen={(i) => sheet.current?.open(i)}
                  flying={flying}
                  dealKey={reading?.by === "deal" ? String(dealt) : "p"}
                  delayOf={reading?.by === "deal" ? dealtAt : () => PICKED_MS}
                />
                {picking && (
                  <div className="flex flex-col gap-1">
                    <DeckRail cards={table.rest} width={desk ? 100 : 82} onPick={pick} />
                    <p className="m-0 -mt-8 text-small text-ink-2 text-center relative" aria-live="polite">
                      {/* which card it was, once it has turned over: on a phone the name on it is too small to read */}
                      {table.picked.slice(-1).map((d) => (
                        <b key={d.card.id} className={`${s.fadeIn} block text-primary`} style={{ animationDelay: `${PICKED_MS + 450}ms` }}>
                          {cardName(d)}
                        </b>
                      ))}
                      <b className="text-ink-1">{pickLine(table.spread.positions.length, table.picked.length)}</b>
                      <span className="text-ink-3"> · next is {table.spread.positions[table.picked.length]}. Scroll the deck and tap the one that calls you.</span>
                    </p>
                    {table.picked.length > 0 && (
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

          {reading && built && (
            // not before the last card is up: its cover would give it away
            <div key={reading.n} className={s.rise} style={{ animationDelay: `${lastTurns + 450}ms` }}>
              <ReadingSheet
                ref={sheet}
                id="tarot-reading"
                reading={built}
                at={reading.at}
                personal={personal}
                beside={<SaveReading entry={entry} onSave={saveReading} onOpenLog={() => go("log")} />}
                actions={
                  <>
                    <button
                      type="button"
                      onClick={anotherRound}
                      disabled={reading.clarifiers.length >= MAX_ROUNDS}
                      title={reading.clarifiers.length >= MAX_ROUNDS ? "Three more cards is plenty: start over for a fresh reading" : "Draw one more card to clear one thing up"}
                    >
                      {reading.clarifiers.length >= MAX_ROUNDS ? "All 3 drawn" : "Another round"}
                    </button>
                    {reading.by === "deal" && (
                      <button type="button" onClick={() => shuffleAgain(reading)}>
                        Shuffle again
                      </button>
                    )}
                    <button type="button" onClick={startOver}>
                      Start over
                    </button>
                  </>
                }
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Save, beside the download: one press keeps it under its usual name; then it says so, and offers the name and the note. */
function SaveReading({ entry, onSave, onOpenLog }: { entry: TarotEntry | null; onSave: () => void; onOpenLog: () => void }) {
  const [naming, setNaming] = useState(false);
  /** saved by a press here (not: come back to, already saved): the keyboard goes on to what took the button's place */
  const [pressed, setPressed] = useState(false);
  const save = () => {
    setPressed(true);
    onSave();
  };
  return (
    <>
      {entry ? (
        <div className={r.saved}>
          <p>
            <span aria-hidden="true">✓</span> Saved
          </p>
          <button type="button" autoFocus={pressed} onClick={() => setNaming((v) => !v)} aria-expanded={naming}>
            {naming ? "Close" : "Add a name or a note"}
          </button>
        </div>
      ) : (
        <button type="button" className={r.save} onClick={save}>
          <span aria-hidden="true">★</span> Save this reading
        </button>
      )}
      {/* there before it has something to say, or it isn't read out */}
      <span role="status" className="sr-only">
        {entry && "Saved in Tarot reports"}
      </span>
      {entry && naming && (
        <div className={r.fields}>
          <KeptFields key={entry.id} e={entry}>
            <button type="button" className={`${secondaryBtn} min-h-[44px]`} onClick={onOpenLog}>
              Open Tarot reports
            </button>
          </KeptFields>
        </div>
      )}
    </>
  );
}

function pickLine(total: number, picked: number): string {
  const left = total - picked;
  if (picked === 0) return total === 1 ? "Pick one card" : `Pick ${total} cards`;
  return left === 1 ? "Pick one more card" : `Pick ${left} more cards`;
}
