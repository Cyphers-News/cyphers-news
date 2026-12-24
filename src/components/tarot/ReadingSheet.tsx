"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { createPortal, flushSync } from "react-dom";
import type { Drawn, Spread } from "@/lib/tarot/deck";
import { TAROT_ART } from "@/lib/tarot/art";
import { INTENTION_LABEL, type Intention } from "@/lib/tarot/intent";
import { buildReading, type DetailedReading, type ReadingCard } from "@/lib/tarot/reading";
import { secondaryBtn } from "@/components/form-styles";
import { CardFace } from "./CardFace";
import r from "./reading.module.css";

const noop = () => () => {};
// steady defaults, so the reading isn't worked out again on every render
const NONE: Drawn[] = [];
const NO_LINES: string[] = [];

function when(at: string): string {
  const d = new Date(at);
  return `${d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, ${d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
}

/**
 * The full written reading of a spread (lib/tarot/reading.ts), with a Print
 * button. The printed copy is a plain light page of its own, kept under
 * <body> beside the site (so its pictures are loaded before anyone prints)
 * and shown only while this sheet is the one being printed: globals.css
 * hides everything else on paper. `personal` is the short "Just for you"
 * part (usePersonal.ts); `anchor` names each card's line (`${anchor}-${n}`)
 * so a tap on the table can find it, and differs per sheet when there are
 * several on a page.
 */
export function ReadingSheet({
  spread,
  cards,
  question,
  at,
  note,
  id,
  intention = "general",
  clarifiers = NONE,
  personal = NO_LINES,
  anchor = "reading-card",
}: {
  spread: Spread;
  cards: Drawn[];
  question: string;
  at: string;
  note?: string;
  id?: string;
  intention?: Intention;
  clarifiers?: Drawn[];
  personal?: string[];
  anchor?: string;
}) {
  const reading = useMemo(() => buildReading(spread, cards, question, intention, clarifiers), [spread, cards, question, intention, clarifiers]);
  const kicker = `${reading.spreadName}${intention !== "general" ? ` · ${INTENTION_LABEL[intention]}` : ""}`;
  const client = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const [printing, setPrinting] = useState(false);

  const print = () => {
    flushSync(() => setPrinting(true));
    document.documentElement.classList.add("printing-sheet");
    const done = () => {
      document.documentElement.classList.remove("printing-sheet");
      setPrinting(false);
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    window.print();
  };

  return (
    <>
      <article className={`${r.sheet} surface-card`} id={id} aria-labelledby={id ? `${id}-h` : undefined}>
        <header className={r.head}>
          <div className="min-w-0">
            <p className="eyebrow m-0 mb-2">Your reading · {kicker}</p>
            <h2 id={id ? `${id}-h` : undefined} className={r.title}>
              {reading.question ? `“${reading.question}”` : reading.title}
            </h2>
            <p className="m-0 mt-1 text-tiny text-ink-4">{when(at)}</p>
          </div>
          <button type="button" className={`${secondaryBtn} shrink-0`} onClick={print}>
            Print this reading
          </button>
        </header>
        <Body reading={reading} note={note} personal={personal} anchor={anchor} screen />
      </article>
      {client &&
        createPortal(
          <div className="print-root" data-on={printing || undefined} aria-hidden="true">
            <div className={r.paper}>
              <p className={r.paperKicker}>Cyphers Tarot · {kicker}</p>
              <h1 className={r.paperTitle}>{reading.question ? `“${reading.question}”` : reading.title}</h1>
              <p className={r.paperWhen}>{when(at)}</p>
              <Body reading={reading} note={note} personal={personal} anchor={anchor} />
              <p className={r.paperFoot}>Read on cyphers.news</p>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

const MOOD_CLASS = { good: r.good, mixed: r.mixed, hard: r.hard } as const;

function Body({ reading, note, personal, anchor, screen }: { reading: DetailedReading; note?: string; personal: string[]; anchor: string; screen?: boolean }) {
  const pic = screen ? 64 : 70;
  return (
    <div className={r.body}>
      {/* the bottom line first */}
      <section className={r.verdict} aria-label="The bottom line">
        {reading.answer && (
          <p className={r.answer}>
            <span className={`${r.answerWord} ${MOOD_CLASS[reading.lean.mood]}`}>{reading.answer.word}</span>
            <span>{reading.answer.line}</span>
          </p>
        )}
        <p className={r.verdictTop}>
          <span className={`${r.badge} ${MOOD_CLASS[reading.lean.mood]}`}>{reading.lean.label}</span>
          <span className={r.verdictLine}>{reading.lean.line}</span>
        </p>
        {reading.cards.length > 1 && (
          <p className={r.keyLine}>
            <b>Key card:</b> {reading.key.card.drawn.card.name}
            {reading.key.card.drawn.reversed ? " (reversed)" : ""}, {reading.key.card.position.toLowerCase()}. {reading.key.why}
          </p>
        )}
      </section>

      <section className={r.section}>
        <h3 className={r.sectionTitle}>The tea</h3>
        <p className={r.tea}>{reading.tea}</p>
      </section>

      {personal.length > 0 && (
        <section className={r.section} aria-label="Just for you">
          <h3 className={r.sectionTitle}>Just for you</h3>
          <ul className={r.forYouList}>
            {personal.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      )}

      {(reading.pros.length > 0 || reading.cons.length > 0) && (
        <section className={`${r.section} ${r.pc}`} aria-label="Working for you, and what to watch out for">
          <div>
            <h3 className={r.sectionTitle}>Working for you</h3>
            <ul className={`${r.pcList} ${r.pro}`}>
              {reading.pros.length ? reading.pros.map((p) => <li key={p}>{p}</li>) : <li>Mostly you, honestly. The cards want you to work for this one.</li>}
            </ul>
          </div>
          <div>
            <h3 className={`${r.sectionTitle} ${r.conTitle}`}>Watch out</h3>
            <ul className={`${r.pcList} ${r.con}`}>
              {reading.cons.length ? reading.cons.map((p) => <li key={p}>{p}</li>) : <li>Nothing big. Just don&apos;t get complacent.</li>}
            </ul>
          </div>
        </section>
      )}

      <section className={r.section}>
        <h3 className={r.sectionTitle}>{reading.steps.length === 1 ? "What to do" : "What to do next"}</h3>
        <ol className={r.steps}>
          {reading.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>

      <section aria-label="Card by card" className={r.cards}>
        {reading.cards.length > 1 && <h3 className={r.sectionTitle}>Card by card</h3>}
        {reading.cards.map((c) => (
          <CardRow key={c.n} c={c} pic={pic} anchor={anchor} screen={screen} />
        ))}
      </section>

      {reading.clarifiers.length > 0 && (
        <section aria-label="Another round" className={r.cards}>
          <h3 className={r.sectionTitle}>Another round</h3>
          {reading.clarifiers.map((c) => (
            <CardRow key={c.n} c={c} pic={pic} anchor={anchor} screen={screen} />
          ))}
        </section>
      )}

      {reading.notice.length > 0 && (
        <section className={r.section}>
          <h3 className={r.sectionTitle}>Worth noticing</h3>
          <ul className={r.notice}>
            {reading.notice.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      )}

      {note && note.trim() && (
        <section className={r.section}>
          <h3 className={r.sectionTitle}>Your notes</h3>
          <p className={`${r.para} whitespace-pre-wrap`}>{note.trim()}</p>
        </section>
      )}

      <p className={r.small}>Tarot is for reflection, not prediction: you make the call.</p>
    </div>
  );
}

/** One card of the reading: its picture, place and name, the bestie line, what it means there, and what to do. */
function CardRow({ c, pic, anchor, screen }: { c: ReadingCard; pic: number; anchor: string; screen?: boolean }) {
  return (
    <div className={r.card} id={screen ? `${anchor}-${c.n}` : undefined}>
      <span className={r.pic} style={{ width: pic }}>
        {screen ? (
          <CardFace card={c.drawn.card} reversed={c.drawn.reversed} width={pic} />
        ) : TAROT_ART[c.drawn.card.id] ? (
          // eslint-disable-next-line @next/next/no-img-element -- the printed page: the plain file, loaded with the page so it is there when printing
          <img src={TAROT_ART[c.drawn.card.id]} alt="" width={pic} height={Math.round(pic * 1.66)} loading="eager" style={{ transform: c.drawn.reversed ? "rotate(180deg)" : undefined }} />
        ) : null}
      </span>
      <div className="min-w-0">
        <p className={r.place}>
          {c.n}. {c.position}
        </p>
        <h4 className={r.cardName}>
          <span className={`${r.dot} ${MOOD_CLASS[c.mood]}`} aria-hidden="true" />
          {c.drawn.card.name}
          {c.drawn.reversed && <span className={r.rev}> · reversed</span>}
        </h4>
        {c.vibe && <p className={r.vibe}>{c.vibe}</p>}
        <p className={r.means}>{c.means}</p>
        {c.todo && (
          <p className={r.todo}>
            <span aria-hidden="true">→ </span>
            {c.todo}
          </p>
        )}
      </div>
    </div>
  );
}
