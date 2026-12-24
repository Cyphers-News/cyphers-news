"use client";

import type { CSSProperties, ReactNode } from "react";
import type { Drawn, Spread } from "@/lib/tarot/deck";
import { FlipCard, Holo, useDesk } from "./Holo";
import { glowOf } from "./suits";
import s from "./holo.module.css";

/**
 * The cards on the table, in their places: the live reading's (TarotView)
 * and a kept reading dealt again (TarotReplay) lay them out the same way.
 * Each card lands face down and turns over after `delayOf(i)` ms; a new
 * `dealKey` deals the same places afresh. While picking, the places still
 * empty wait (the next one glowing) and the cards already down aren't
 * buttons yet; after, a tap on a card scrolls to its line in the written
 * reading (`${anchor}-${n}`, which ReadingSheet sets).
 */
export function SpreadTable({
  spread,
  cards,
  delayOf,
  dealKey,
  flying = null,
  picking = false,
  anchor = "reading-card",
}: {
  spread: Spread;
  /** the cards down so far, in place order */
  cards: Drawn[];
  delayOf: (i: number) => number;
  dealKey: string;
  /** the card flying in from the fan, named for the view transition */
  flying?: string | null;
  picking?: boolean;
  anchor?: string;
}) {
  const desk = useDesk();
  const cardWidth = (key: string) => (key === "one" ? (desk ? 176 : 150) : key === "three" ? (desk ? 128 : 64) : desk ? 118 : 120);

  /**
   * One place in the spread: an empty slot (the next one glowing while you pick), or the card that
   * landed there, turning over. `compact` is the Celtic Cross's (a number over the card, the name
   * under it, no keywords); `crossing` is its second card, laid sideways over the first.
   */
  function slot(i: number, w: number, compact: boolean, crossing: boolean): ReactNode {
    const position = spread.positions[i];
    const d = cards[i];
    const delay = delayOf(i);
    const label = compact ? (
      <span className={s.slotNum} title={position}>
        {i + 1}
      </span>
    ) : (
      <span className="microcap self-start">
        {i + 1}. {position}
      </span>
    );
    if (!d) {
      return (
        <div key={position} className={`${compact ? "" : "p-1 desk:p-2"} flex flex-col items-center gap-2`} title={position}>
          {!crossing && label}
          <span className={s.empty} style={{ width: w, height: w * 1.66 }} data-next={i === cards.length || undefined}>
            <span className={`font-display ${compact ? "text-[1.4em]" : "text-[2em]"} leading-none`}>{i + 1}</span>
            {!compact && <span className="text-micro px-2">{i === cards.length ? "Pick a card" : position}</span>}
          </span>
        </div>
      );
    }
    return (
      <button
        key={`${dealKey}-${position}-${d.card.id}`}
        type="button"
        disabled={picking}
        onClick={() => document.getElementById(`${anchor}-${i + 1}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
        title={picking ? `${i + 1}. ${position}: ${d.card.name}` : `${i + 1}. ${position}: read ${d.card.name} below`}
        className={`bg-transparent border border-transparent hover:border-line-ctrl rounded-[10px] ${compact ? "p-0.5" : "p-1 desk:p-2"} text-left cursor-pointer disabled:cursor-default flex flex-col items-center gap-2`}
      >
        {!crossing && label}
        <span style={flying === d.card.id ? ({ viewTransitionName: "tarot-pick" } as CSSProperties) : undefined}>
          <Holo glow={glowOf(d.card.suit)}>
            <FlipCard card={d.card} reversed={d.reversed} width={w} delay={delay} />
          </Holo>
        </span>
        {!crossing && (
          <span className={`${s.fadeIn} ${compact ? "text-micro" : "text-small"} text-ink-1 text-center leading-tight`} style={{ animationDelay: `${delay + 450}ms`, maxWidth: compact ? w + 8 : w }}>
            {d.card.name}
            {d.reversed && <span className="text-tiny text-ink-4">{compact ? " ↺" : " (reversed)"}</span>}
          </span>
        )}
        {!compact && (
          <span className={`${s.fadeIn} text-tiny text-ink-3 text-center`} style={{ animationDelay: `${delay + 550}ms`, maxWidth: w }}>
            {(d.reversed ? d.card.reversed : d.card.upright).join(" · ")}
          </span>
        )}
      </button>
    );
  }

  if (spread.key === "cross" && spread.positions.length === 10) {
    return <CrossLayout w={desk ? 92 : 56} slot={(i, w, crossing) => slot(i, w, true, crossing)} />;
  }
  return <div className="flex flex-wrap gap-2 desk:gap-3 justify-center">{spread.positions.map((_, i) => slot(i, cardWidth(spread.key), false, false))}</div>;
}

/**
 * The Celtic Cross as a cross: the heart (1) with what crosses it (2) laid
 * sideways over it, the root (3) below, the recent past (4) to the left,
 * the crown (5) above and the near future (6) to the right; then the staff
 * up the right side, 7 at the foot to 10 at the top. The same shape on a
 * phone, smaller.
 */
function CrossLayout({ w, slot }: { w: number; slot: (i: number, w: number, crossing: boolean) => ReactNode }) {
  const at = (i: number) => slot(i, w, false);
  return (
    <div className={s.cross} style={{ "--w": `${w}px` } as CSSProperties}>
      <div className={s.crossGrid}>
        <div className={s.cCrown}>{at(4)}</div>
        <div className={s.cPast}>{at(3)}</div>
        <div className={s.cHeart}>
          {at(0)}
          <div className={s.cCrossing}>{slot(1, w, true)}</div>
        </div>
        <div className={s.cFuture}>{at(5)}</div>
        <div className={s.cRoot}>{at(2)}</div>
      </div>
      <div className={s.staff}>
        {at(9)}
        {at(8)}
        {at(7)}
        {at(6)}
      </div>
    </div>
  );
}
