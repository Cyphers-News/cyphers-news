"use client";

import { useImperativeHandle, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import Image from "next/image";
import { DownloadPreview } from "@/components/export/DownloadPreview";
import { TAROT_ART } from "@/lib/tarot/art";
import { INTENTION_LABEL } from "@/lib/tarot/intent";
import { answerBefore } from "@/lib/tarot/rating";
import { cardName, type DetailedReading, type Part, type Point, type ReadingCard, type Step } from "@/lib/tarot/reading";
import { CardFace } from "./CardFace";
import { Holo, useDesk } from "./Holo";
import { Player } from "./Player";
import { calm } from "./fly";
import { TAG_TINT, TONE_TINT, glowOf, tinted, washed } from "./suits";
import { usePicture } from "./usePicture";
import { usePlayer } from "./usePlayer";
import r from "./reading.module.css";

/** What the table above can ask of a reading: bring a card (from 0) to the front of the player, and go there; or bring the download into sight. */
export type SheetHandle = { open: (i: number) => void; reveal: () => void };

/** What a reading is called over its title and on its picture: "Three cards · Love". */
export const kickerOf = (g: Pick<DetailedReading, "spreadName" | "intention">) => `${g.spreadName}${g.intention !== "general" ? ` · ${INTENTION_LABEL[g.intention]}` : ""}`;

function when(at: string): string {
  const d = new Date(at);
  return `${d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}, ${d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
}

/**
 * A reading as a page you can play. Each part once, in this order: the
 * hero in the key card's own colours with its title, its rating and the
 * download; 01 the down low, with what's for you and against you; 02 the
 * cards, as a player; 03 what to do next; and at the foot the picture once
 * more with the quiet buttons. A fresh reading (TarotView) and a kept one
 * (TarotReplay) are the same page.
 *
 * `id` has to be unique on the page: there can be several. `beside` stands
 * next to the download (Save, on a fresh reading), `table` between the hero
 * and the down low (a kept reading's cards, dealt again), `actions` in the
 * row at the foot, and `children` under everything.
 */
export function ReadingSheet({
  ref,
  id,
  reading,
  at,
  called = "",
  personal,
  beside,
  table,
  actions,
  children,
}: {
  ref?: Ref<SheetHandle>;
  id: string;
  reading: DetailedReading;
  at: string;
  /** the name the member gave it */
  called?: string;
  /** the "Just for you" lines (usePersonal.ts) */
  personal: string[];
  beside?: ReactNode;
  table?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const kicker = kickerOf(reading);
  const cards = [...reading.cards, ...reading.clarifiers];
  const alone = cards.length === 1;
  const controls = usePlayer(cards.length);
  const picture = usePicture(reading, kicker);
  const [saving, setSaving] = useState(false);
  const download = useRef<HTMLButtonElement>(null);
  const { show } = controls;

  /** Brings a card forward and goes to it, the focus too, so the arrow keys work there: from the table, the hero, a step, or its name in the down low. */
  const open = (i: number) => {
    show(i);
    const player = document.getElementById(`${id}-cards`);
    player?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
    // once it is in front
    requestAnimationFrame(() => player?.querySelector<HTMLElement>("[data-front]")?.focus({ preventScroll: true }));
  };
  /** Only as far as it takes: where the download shows already, nothing moves. */
  const reveal = () => download.current?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "nearest" });
  useImperativeHandle(ref, () => ({ open, reveal }));

  /** From a card in the player to the step that says what to do about it: with the focus on it, it is lit. */
  const toStep = (nth: number) => {
    const step = document.getElementById(`${id}-step-${nth}`);
    step?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "nearest" });
    step?.focus({ preventScroll: true });
  };

  const next = (
    <section aria-labelledby={`${id}-next`}>
      <h3 id={`${id}-next`} className={r.heading}>
        <span aria-hidden="true">03</span> Do this next
      </h3>
      <Steps id={id} steps={reading.steps} />
    </section>
  );

  return (
    <article className={r.record} id={id} aria-labelledby={`${id}-h`}>
      <Hero id={id} reading={reading} kicker={kicker} at={at} called={called} onCard={() => open(reading.key.card.n - 1)}>
        <button ref={download} type="button" className={r.download} data-download="" onClick={() => setSaving(true)}>
          <Peek small={picture.small} reading={reading} />
          <span className={r.downloadWords}>
            <b>Download your picture</b>
            <small>Your whole reading, ready to keep or post</small>
          </span>
          <Arrow />
          <span className={r.gleam} aria-hidden="true" />
        </button>
        {beside}
      </Hero>

      {table}

      {/* on a computer for and against stand beside the heading and the words, which half filled the panel on their own */}
      <section className={`${r.panel} ${r.lit} ${r.told}`} aria-labelledby={`${id}-low`}>
        <h3 id={`${id}-low`} className={r.heading}>
          <span aria-hidden="true">01</span> The down low
        </h3>
        <div className={r.low}>
          {reading.low.map((p, k) => (
            <p key={k}>
              <Said parts={p} cards={cards} onOpen={open} />
            </p>
          ))}
        </div>
        <div className={r.sides}>
          <Side title="Working for you" mark="+" tint="#a2ff57" points={reading.pros} none={reading.noPros} />
          <Side title="Watch out" mark="!" tint="#ff7f90" points={reading.cons} none={reading.noCons} />
        </div>
        {personal.length > 0 && (
          <div className={r.forYou}>
            <h4>Just for you</h4>
            <p>{personal.join(" ")}</p>
          </div>
        )}
      </section>

      <section className={r.panel} id={`${id}-cards`} aria-labelledby={`${id}-cards-h`}>
        <h3 id={`${id}-cards-h`} className={r.heading}>
          <span aria-hidden="true">02</span> {alone ? "The card" : "The cards"}
        </h3>
        {/* a card on its own has no rows and nothing to play: what to do next takes that place */}
        <Player id={id} cards={cards} controls={controls} steps={reading.steps} onStep={toStep}>
          {alone && next}
        </Player>
      </section>

      {!alone && <div className={r.panel}>{next}</div>}

      <div className={r.foot}>
        <div className={r.lastWords}>
          {reading.notice.length > 0 && (
            <div className={r.notice}>
              <h4>Worth noticing</h4>
              {reading.notice.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </div>
          )}
          <p className={r.small}>For reflection, not prediction: you make the call.</p>
        </div>
        <button type="button" className={r.slim} onClick={() => setSaving(true)}>
          <b>Keep it: download your picture</b>
          <Arrow />
          <span className={r.gleam} aria-hidden="true" />
        </button>
        {actions && <div className={r.actions}>{actions}</div>}
      </div>

      {children}

      {saving && (
        <DownloadPreview
          title="Download your picture"
          what="Your cards, the title, the rating and the whole down low."
          make={picture.make}
          version={`${cards.length}`}
          onClose={() => setSaving(false)}
        />
      )}
    </article>
  );
}

/** How many letters the widest line has, with a title of more than `one` letters laid over two lines of about the same length. */
export function widest(title: string, one = 20): number {
  if (title.length <= one) return title.length;
  const words = title.split(" ");
  const cuts = words.slice(1).map((_, k) => Math.max(words.slice(0, k + 1).join(" ").length, words.slice(k + 1).join(" ").length));
  return Math.min(title.length, ...cuts);
}

/** The first thing you see: the key card, large, on a wash of its own colours; what the reading is called and rated; and what to do with it. */
function Hero({ id, reading, kicker, at, called, onCard, children }: { id: string; reading: DetailedReading; kicker: string; at: string; called: string; onCard: () => void; children: ReactNode }) {
  const desk = useDesk();
  const { rating, answer, key, title } = reading;
  const { card, reversed } = key.card.drawn;
  const art = TAROT_ART[card.id];
  const question = reading.question === called ? "" : reading.question;
  // on a phone the title stands beside the card, or, where a long question or name fills that place, under both
  const under = Math.ceil(called.length / 22) + Math.ceil(question.length / 26) > 2;
  const longest = Math.max(...title.split(/[\s-]+/).map((x) => x.length));
  const said = answerBefore(answer, rating);
  return (
    <header className={r.hero} data-under={under || undefined} style={{ ...tinted(TONE_TINT[rating.tone]), ...washed(card.id) }}>
      <span className={r.wash} aria-hidden="true">
        {art && <Image src={art} alt="" fill sizes="128px" />}
      </span>
      <button type="button" className={r.cover} data-cover="" onClick={onCard} aria-label={`${cardName(key.card.drawn)}: read this card below`}>
        <Holo glow={glowOf(card.suit)}>
          <CardFace card={card} reversed={reversed} width={desk ? 196 : 116} />
        </Holo>
      </button>
      <div className={r.kick}>
        <p className={r.kicker}>
          {kicker} <time dateTime={at}>{when(at)}</time>
        </p>
        {called && <p className={r.called}>{called}</p>}
        {question && <p className={r.asked}>“{question}”</p>}
      </div>
      <h2 id={`${id}-h`} className={r.title} style={{ "--n": title.length, "--word": longest, "--line": widest(title), "--two": widest(title, 0) } as CSSProperties}>
        {title}
      </h2>
      <p className={r.why}>{key.why}</p>
      <div className={r.rating}>
        <Dial score={rating.score} />
        <div className={r.rated}>
          <p className={r.ratedName} data-answer={(answer && !said) || undefined}>
            {said && <b>{said}</b>}
            <span>{rating.name}</span>
          </p>
          <p className={r.ratedLine}>{rating.line}</p>
        </div>
      </div>
      <div className={r.keep}>{children}</div>
    </header>
  );
}

/** The score as a small record: its rim lit as far as the score goes, the number on the label. */
export function Dial({ score, small }: { score: number; small?: boolean }) {
  return (
    <span className={r.dial} data-small={small || undefined} style={{ "--score": score } as CSSProperties} role="img" aria-label={`${score} out of 10`}>
      <span aria-hidden="true">
        <b>{score}</b>
        <small>of 10</small>
      </span>
    </span>
  );
}

/** The real picture in small, once it is made; until then the key card stands in for it. */
function Peek({ small, reading }: { small: string | null; reading: DetailedReading }) {
  const { card, reversed } = reading.key.card.drawn;
  const art = TAROT_ART[card.id];
  return (
    <span className={r.peek} aria-hidden="true">
      {art && <Image src={art} alt="" fill sizes="96px" className={`object-cover ${reversed ? "rotate-180" : ""}`} />}
      {/* eslint-disable-next-line @next/next/no-img-element -- a picture made in this browser a moment ago, which the image optimiser can't read */}
      {small && <img src={small} alt="" />}
    </span>
  );
}

const Arrow = () => (
  <span className={r.arrow} aria-hidden="true">
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v11M6.8 10.4 12 15.6l5.2-5.2M5 20h14" />
    </svg>
  </span>
);

/** A paragraph of the down low: the cards named in it can be pressed, each in its tag's colour, and come forward in the player. */
function Said({ parts, cards, onOpen }: { parts: Part[]; cards: ReadingCard[]; onOpen: (i: number) => void }) {
  /** What touches the name before it (the ":" its scene starts with): it stands in the name's chip, as beside it it was a loose dot. */
  const tail = (p: Part | undefined) => (typeof p === "string" ? (/^\S+/.exec(p)?.[0] ?? "") : "");
  return parts.map((p, k) => {
    if (typeof p === "string") return k > 0 && typeof parts[k - 1] !== "string" ? p.slice(tail(p).length) : p;
    const c = cards.find((x) => x.n === p.n);
    return (
      <button key={k} type="button" className={r.named} style={tinted(c ? TAG_TINT[c.tag.key] : "#a2ff57")} onClick={() => onOpen(p.n - 1)} title={`Read ${p.name} below`}>
        {p.name}
        {tail(parts[k + 1])}
      </button>
    );
  });
}

/**
 * What to do next: a few big words each, and how, so
 * no step has to be pressed to find out what to actually do. They
 * take the focus when the player sends you to one.
 */
function Steps({ id, steps }: { id: string; steps: Step[] }) {
  return (
    <ol className={r.steps}>
      {steps.map((s, k) => (
        <li key={s.n} id={`${id}-step-${k + 1}`} tabIndex={-1}>
          <b>{s.text}</b>
          <p>{s.how}</p>
        </li>
      ))}
    </ol>
  );
}

/** What's for you, or what to watch out for, a line each. A side with nothing on it says why. */
function Side({ title, mark, tint, points, none }: { title: string; mark: string; tint: string; points: Point[]; none: string }) {
  return (
    <div className={r.side} style={tinted(tint)}>
      <h4>{title}</h4>
      {points.length ? (
        <ul>
          {points.map((p) => (
            <li key={`${p.n}-${p.text}`} data-mark={mark}>
              {p.text}
            </li>
          ))}
        </ul>
      ) : (
        <p>{none}</p>
      )}
    </div>
  );
}
