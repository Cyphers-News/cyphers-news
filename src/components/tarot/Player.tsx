"use client";

import { useEffect, useRef, type CSSProperties, type DragEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { cardName, readingTime, type ReadingCard, type Step } from "@/lib/tarot/reading";
import { useReducedMotion } from "@/components/legion/rail";
import { CardFace } from "./CardFace";
import { Holo, useDesk } from "./Holo";
import { TAG_TINT, glowOf, tinted } from "./suits";
import type { PlayerControls } from "./usePlayer";
import p from "./player.module.css";

/** Below this many pixels of travel a press is a press, not a drag. */
const DRAG_FROM = 6;
/** How far sideways the wheel goes for one card. */
const WHEEL_STEP = 90;
/** The cards further from the front than this are out of sight. */
const IN_SIGHT = 3;

const two = (n: number) => String(n).padStart(2, "0");

/**
 * How many places card `k` stands from the one in front, the short way round:
 * with three cards or more they stand in a ring, so there is one on either
 * side whichever is in front.
 */
function awayFrom(front: number, k: number, count: number): number {
  const d = k - front;
  if (count < 3) return d;
  const half = Math.floor((count - 1) / 2);
  return ((((d + half) % count) + count) % count) - half;
}

/**
 * The cards of a reading as a player. They
 * stand in a row like records in a crate: the one in front is big and turns
 * over at a press, the others lean behind it at the sides. A swipe, a drag,
 * the wheel sideways, the arrow keys or a press brings another forward, and
 * its own words change beside it. Play goes through the reading by itself,
 * each card in front for as long as its words take to read, with a bar per
 * card that fills; it waits when touched and when nobody is looking. The dots
 * over the bars are the cards' weights, so the line through them is the shape
 * the rating names.
 *
 * For whoever asked for less motion nothing turns by itself: play steps to
 * the next card. A card with one of the `steps` under the player says which,
 * and a press goes there (`onStep`); the others say here what to do.
 * `children` stand where the play button would, for a card on its own.
 */
export function Player({
  id,
  cards,
  controls,
  steps,
  onStep,
  children,
}: {
  id: string;
  cards: ReadingCard[];
  controls: PlayerControls;
  steps: Step[];
  onStep: (nth: number) => void;
  children?: ReactNode;
}) {
  const { at, show, step, turn, face, pause, toggle, next } = controls;
  const desk = useDesk();
  const calm = useReducedMotion();
  const crate = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; id: number; at: number; moved: boolean } | null>(null);
  const swiped = useRef(-1000);
  const last = cards.length - 1;
  const i = Math.min(at.i, last);
  const now = cards[i];
  const w = desk ? 172 : 150;
  const many = cards.length > 1;
  /** Which step a card has, from 1; 0 for none. */
  const stepOf = (c: ReadingCard) => steps.findIndex((s) => s.n === c.n) + 1;
  const nth = stepOf(now);

  // the wheel sideways flicks through them; the page must not go back a page for it, so this listener may stop the event
  useEffect(() => {
    const el = crate.current;
    if (!el) return;
    let sum = 0;
    let seen = 0;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (e.timeStamp - seen > 200) sum = 0;
      seen = e.timeStamp;
      sum += e.deltaX;
      if (Math.abs(sum) < WHEEL_STEP) return;
      step(Math.sign(sum));
      sum = 0;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [step]);

  // the arrow keys move the card in front: the focus goes with it when it was on a card
  useEffect(() => {
    const el = crate.current;
    if (el?.contains(document.activeElement)) el.querySelector<HTMLElement>("[data-front]")?.focus({ preventScroll: true });
  }, [i]);

  /** How far the drag has gone, in cards: they follow the finger until it lets go. */
  const travelled = (x: number) => (from.current ? (from.current.x - x) / (w * 0.72) : 0);
  const swipe = {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return;
      from.current = { x: e.clientX, id: e.pointerId, at: e.timeStamp, moved: false };
      pause();
    },
    onPointerMove: (e: PointerEvent) => {
      const f = from.current;
      const el = crate.current;
      if (!f || !el || f.id !== e.pointerId || !many) return;
      if (!(e.buttons & 1)) return letGo(e, false); // let go outside: the cards must not follow a mouse that holds nothing
      if (!f.moved && Math.abs(e.clientX - f.x) < DRAG_FROM) return;
      if (!f.moved) {
        f.moved = true;
        el.setPointerCapture(e.pointerId);
        el.dataset.drag = "";
      }
      el.style.setProperty("--d", travelled(e.clientX).toFixed(3));
    },
    onPointerUp: (e: PointerEvent) => letGo(e, true),
    onPointerCancel: (e: PointerEvent) => letGo(e, false),
    // a mouse would pick the card's picture up to drop it somewhere, and the drag would be over
    onDragStart: (e: DragEvent) => e.preventDefault(),
    onClickCapture: (e: MouseEvent) => {
      // the end of a drag is not a press on what is under the finger
      if (e.timeStamp - swiped.current > 300) return;
      e.preventDefault();
      e.stopPropagation();
    },
  };
  function letGo(e: PointerEvent, counts: boolean) {
    const f = from.current;
    const el = crate.current;
    if (!f || !el || f.id !== e.pointerId) return;
    const gone = travelled(e.clientX);
    from.current = null;
    if (!f.moved) return;
    swiped.current = e.timeStamp;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    delete el.dataset.drag;
    el.style.removeProperty("--d");
    if (!counts) return;
    // a quick flick is one card at least, however short
    const quick = Math.abs(e.clientX - f.x) > 24 && e.timeStamp - f.at < 260;
    const n = Math.round(gone) || (quick ? Math.sign(gone) : 0);
    if (n) step(n);
  }

  const keys = (e: KeyboardEvent) => {
    // Alt and an arrow is the browser's Back, not ours
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: last }[e.key];
    if (to !== undefined && many) {
      e.preventDefault();
      if (to !== i) step(to - i);
    } else if (e.key === "Escape" && at.back) {
      e.stopPropagation();
      face();
    }
  };

  const tint = tinted(TAG_TINT[now.tag.key]);
  const play = calm ? (i === last ? "Back to the first card" : "Next card") : at.playing ? "Pause" : at.over && i === last ? "Play it again" : "Play the reading";

  const hint = desk
    ? at.back
      ? "Press it to turn it back"
      : `Press the card to turn it over${many ? ", or drag to flick through" : ""}`
    : // one line on the smallest phone too: a second one lay over the foot of the card
      `Tap to turn${at.back ? " it back" : many ? ", swipe for the next" : ""}`;

  return (
    <div className={p.player} role="group" aria-label={many ? "The cards, one at a time" : "Your card"} onKeyDown={keys} data-single={!many || undefined} style={tint}>
      <div ref={crate} className={p.crate} {...swipe}>
        <div className={p.row}>
          {cards.map((c, k) => (
            <CrateCard key={`${c.n}-${c.drawn.card.id}`} c={c} k={awayFrom(i, k, cards.length)} w={w} back={k === i && at.back} onPress={() => (k === i ? turn() : show(k))} />
          ))}
        </div>
        <p className={p.hint} aria-hidden="true">
          <b>↻</b> {hint}
        </p>
      </div>

      {/* one card's words at a time; they lie on top of each other, so the page keeps its height whichever is showing */}
      <div className={p.words}>
        {cards.map((c, k) => (
          <CardWords key={c.n} c={c} on={k === i} side={k < i ? -1 : 1} many={many} step={stepOf(c)} boxes={cards.length > steps.length} onStep={onStep} />
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {at.yours ? (at.back ? backWords(now) : `${now.n} of ${cards.length}. ${now.position}: ${cardName(now.drawn)}. ${now.tag.label}. ${now.vibe} ${now.means} ${nth ? `What to do about it is step ${nth}, under Do this next.` : now.todo}`) : ""}
      </p>

      {children && <div className={p.extra}>{children}</div>}
      {many && (
        <div className={p.transport}>
          <button type="button" className={p.play} onClick={calm ? () => show(i === last ? 0 : i + 1) : toggle} aria-label={play} title={play}>
            <PlayIcon as={calm ? "next" : at.playing ? "pause" : "play"} />
          </button>
          <Shape cards={cards} i={i} onShow={show} fill={calm ? null : { run: at.run, ms: readingTime(now, nth ? "" : now.todo), playing: at.playing, over: at.over, onEnd: next }} />
        </div>
      )}

      {many && (
        <ol className={p.rows} data-cols={cards.length === 3 || cards.length === 6 ? 3 : 2} data-many={cards.length > 5 || undefined} data-long={cards.some((c) => c.position.length > 12) || undefined} style={{ "--half": Math.ceil(cards.length / 2) } as CSSProperties}>
          {cards.map((c, k) => (
            <li key={c.n}>
              <button type="button" id={`${id}-row-${c.n}`} className={p.track} style={tinted(TAG_TINT[c.tag.key])} aria-current={k === i || undefined} onClick={() => show(k)}>
                <span className={p.no}>
                  {k === i ? (
                    <span className={p.bars} data-still={!at.playing || undefined} aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  ) : (
                    two(c.n)
                  )}
                </span>
                <span className={p.trackName}>
                  {c.drawn.card.name}
                  {c.drawn.reversed && <small> reversed</small>}
                </span>
                <span className={p.trackSub}>
                  <span className={p.trackPlace}>{c.position}</span>
                  <b className={p.trackTag}>{c.tag.label}</b>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

const backWords = (c: ReadingCard) => `${cardName(c.drawn)}: ${c.words.join(", ")}. The other way up: ${c.other.words.join(", ")}. ${c.other.vibe}`;

/** One card in the crate: `k` is how many places it stands from the front. In front it turns over; behind, a press brings it forward. */
function CrateCard({ c, k, w, back, onPress }: { c: ReadingCard; k: number; w: number; back: boolean; onPress: () => void }) {
  const front = k === 0;
  const name = cardName(c.drawn);
  return (
    <button
      type="button"
      className={p.card}
      style={{ "--k": k, "--w": `${w}px`, zIndex: 50 - Math.abs(k), ...tinted(TAG_TINT[c.tag.key]) } as CSSProperties}
      data-front={front || undefined}
      data-far={Math.abs(k) > IN_SIGHT || undefined}
      tabIndex={front ? 0 : -1}
      aria-hidden={front ? undefined : true}
      aria-label={front ? (back ? `${name}, its back. Turn it over again` : `${name}. Turn it over`) : undefined}
      onClick={onPress}
    >
      <Holo glow={glowOf(c.drawn.card.suit)} max={front ? 14 : 0}>
        <span className={p.flip}>
          <span className={p.sides} data-back={back || undefined}>
            <span className={p.side}>
              <CardFace card={c.drawn.card} reversed={c.drawn.reversed} width={w} />
            </span>
            <span className={`${p.side} ${p.other}`}>
              <span className={p.backWords}>
                {c.words.map((x) => (
                  <span key={x}>{x}</span>
                ))}
              </span>
              <span className={p.backLine}>
                <b>{c.drawn.reversed ? "The right way up" : "The other way up"}</b>
                {c.other.vibe}
              </span>
            </span>
          </span>
        </span>
      </Holo>
      <span className={p.shade} aria-hidden="true" />
    </button>
  );
}

/**
 * The words of one card: where it fell, its name and tag, the line to
 * remember, what it means there and what to do, or the way to the step that
 * says it. With more cards than steps each has its box for that (`boxes`), so
 * no card leaves a gap where the others have theirs. A card on its own lies on
 * its face, so its back says what it means already, and "Do this next" beside
 * it what to do: those two are left out, or only read out, so nothing is on
 * the page twice.
 */
function CardWords({ c, on, side, many, step, boxes, onStep }: { c: ReadingCard; on: boolean; side: 1 | -1; many: boolean; step: number; boxes: boolean; onStep: (nth: number) => void }) {
  const there = many && step > 0 && (
    <button type="button" className={p.toStep} onClick={() => onStep(step)}>
      What to do: step {step} <span aria-hidden="true">↓</span>
    </button>
  );
  return (
    <div className={p.say} data-on={on || undefined} aria-hidden={!on} style={{ "--from": side, ...tinted(TAG_TINT[c.tag.key]) } as CSSProperties}>
      <p className={p.place}>
        {/* a card on its own has no place to name: only what it is like */}
        {many && (
          <>
            <span>{two(c.n)}</span> {c.position}
          </>
        )}
        <span className={p.tag}>{c.tag.label}</span>
      </p>
      <h4 className={p.name}>
        {c.drawn.card.name}
        {c.drawn.reversed && <small>reversed</small>}
      </h4>
      <p className={p.vibe}>{c.vibe}</p>
      <p className={many ? p.means : "sr-only"}>
        {c.means}
        {!boxes && there}
      </p>
      {boxes && (
        <p className={p.todo}>
          <span aria-hidden="true">→</span>
          {there || c.todo}
        </p>
      )}
    </div>
  );
}

type Fill = { run: number; ms: number; playing: boolean; over: boolean; onEnd: () => void };

/**
 * The reading's shape: a dot per card at the height of its weight, a line
 * through the spread's from the first to the last (the one the rating names;
 * a card drawn after it stands by itself), and under each a bar that fills
 * while the card plays. Pressing anywhere over a card brings it forward, and
 * so does sliding along the line: with ten cards on a phone each has only a
 * few millimetres to itself, and a thumb meant for one hit the next.
 */
function Shape({ cards, i, onShow, fill }: { cards: ReadingCard[]; i: number; onShow: (i: number) => void; fill: Fill | null }) {
  const n = cards.length;
  // -3 to 3 as a height, with room for the dots at the top and the foot
  const y = (c: ReadingCard) => 50 - c.weight * 12;
  const x = (k: number) => ((k + 0.5) / n) * 100;
  const line = cards.filter((c) => !c.extra).map((c, k) => (k === 0 ? `M${x(0)} ${y(c)}` : `C${(x(k - 1) + x(k)) / 2} ${y(cards[k - 1])} ${(x(k - 1) + x(k)) / 2} ${y(c)} ${x(k)} ${y(c)}`)).join("");
  const slide = (e: PointerEvent<HTMLElement>) => {
    if (!(e.buttons & 1)) return;
    const box = e.currentTarget.getBoundingClientRect();
    const k = Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * n)));
    if (k !== i) onShow(k);
  };
  return (
    <div className={p.shape}>
      <div className={p.graph} onPointerMove={slide}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 50H100" className={p.level} />
          <path d={line} className={p.wave} />
        </svg>
        {cards.map((c, k) => (
          <button
            key={c.n}
            type="button"
            className={p.stop}
            style={{ "--x": `${x(k)}%`, "--y": `${y(c)}%`, "--n": n, ...tinted(TAG_TINT[c.tag.key]) } as CSSProperties}
            aria-current={k === i || undefined}
            aria-label={`${c.position}: ${cardName(c.drawn)}, ${c.tag.label}`}
            title={`${c.position}: ${cardName(c.drawn)}, ${c.tag.label}`}
            onClick={() => onShow(k)}
          >
            <i />
          </button>
        ))}
      </div>
      <div className={p.segments} aria-hidden="true">
        {cards.map((c, k) => (
          <span key={c.n} className={p.segment} data-done={k < i || (k === i && fill?.over) || undefined} data-here={k === i || undefined}>
            {k === i && fill && !fill.over && <i key={fill.run} style={{ animationDuration: `${fill.ms}ms`, animationPlayState: fill.playing ? "running" : "paused" }} onAnimationEnd={fill.onEnd} />}
          </span>
        ))}
      </div>
    </div>
  );
}

function PlayIcon({ as }: { as: "play" | "pause" | "next" }) {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
      {as === "pause" ? <path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" /> : as === "next" ? <path d="M6 5.2v13.6L15.4 12zM16 5h3v14h-3z" /> : <path d="M8 4.8v14.4L19.4 12z" />}
    </svg>
  );
}
