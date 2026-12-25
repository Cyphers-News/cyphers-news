"use client";

import type { CSSProperties, ReactNode } from "react";
import type { Drawn, Spread } from "@/lib/tarot/deck";
import { cardName } from "@/lib/tarot/reading";
import { FlipCard, Holo, useDesk, usePhone } from "./Holo";
import { glowOf } from "./suits";
import s from "./holo.module.css";

/**
 * The cards on the table, in their places: the live reading's (TarotView)
 * and a kept reading dealt again (TarotReplay) lay them out the same way.
 * Each card lands face down and turns over after `delayOf(i)` ms; a new
 * `dealKey` deals the same places afresh. While picking, the places still
 * empty wait (the next one glowing) and the cards already down aren't
 * buttons yet; after, a tap on a card brings it to the front of the player
 * below (`onOpen`, ReadingSheet.tsx). Its name isn't written under it: it is
 * on the card, and what it is called and means is the reading's to say,
 * so no name stands on the card and again right under it. A
 * screen reader hears the place and the name.
 */
export function SpreadTable({
  spread,
  cards,
  delayOf,
  dealKey,
  flying = null,
  picking = false,
  onOpen,
}: {
  spread: Spread;
  /** the cards down so far, in place order */
  cards: Drawn[];
  delayOf: (i: number) => number;
  dealKey: string;
  /** the card flying in from the fan, named for the view transition */
  flying?: string | null;
  picking?: boolean;
  /** a card pressed once they are all down: its place, from 0 */
  onOpen?: (i: number) => void;
}) {
  const desk = useDesk();
  const phone = usePhone();
  /*
   * On a phone the cards that are down make a slim strip beside what was
   * asked: the hero is right under them with the key card large, and the
   * page was a long scroll. Which place each has is its number then.
   */
  const slim = phone && !picking;
  const cardWidth = slim ? 52 : spread.key === "one" ? (desk ? 118 : 104) : desk ? 128 : phone ? 76 : 100;

  /**
   * One place in the spread: an empty slot (the next one glowing while you pick), or the card that
   * landed there, turning over. `compact` is the Celtic Cross's, and the strip's on a phone (its
   * number sits on the card's top edge, in place of a line over it); `crossing` is the cross's
   * second card, laid sideways over the first.
   */
  function slot(i: number, w: number, compact: boolean, crossing: boolean): ReactNode {
    const position = spread.positions[i];
    const d = cards[i];
    // a card on its own has no place to name
    const label = !compact && spread.positions.length > 1 && (
      <span className={`microcap ${s.placeName}`}>
        {i + 1}. {position}
      </span>
    );
    if (!d) {
      return (
        <div key={position} className={`${compact ? "p-0.5" : "p-1 desk:p-2"} flex flex-col items-center gap-2`} title={position}>
          {label}
          <span className={s.empty} style={{ width: w, height: w * 1.66 }} data-next={i === cards.length || undefined}>
            {/* the crossing card's place lies on the first one's: its number waits until that card is down */}
            <span className={`font-display ${compact ? "text-[1.4em]" : "text-[2em]"} leading-none`}>{crossing && cards.length === 0 ? "" : i + 1}</span>
            {!compact && i === cards.length && <span className="text-micro px-2">Pick a card</span>}
          </span>
        </div>
      );
    }
    const called = `${i + 1}. ${position}: ${cardName(d)}`;
    return (
      <button
        key={`${dealKey}-${position}-${d.card.id}`}
        type="button"
        disabled={picking}
        onClick={() => onOpen?.(i)}
        aria-label={picking ? called : `${called}. Read it below`}
        title={called}
        className={`relative bg-transparent border border-transparent hover:border-line-ctrl rounded-[10px] ${compact ? "p-0.5" : "p-1 desk:p-2"} text-left cursor-pointer disabled:cursor-default flex flex-col items-center gap-2`}
      >
        {label}
        {compact && !crossing && spread.positions.length > 1 && <span className={s.slotNum}>{i + 1}</span>}
        <span style={flying === d.card.id ? ({ viewTransitionName: "tarot-pick" } as CSSProperties) : undefined}>
          <Holo glow={glowOf(d.card.suit)}>
            <FlipCard card={d.card} reversed={d.reversed} width={w} delay={delayOf(i)} />
          </Holo>
        </span>
      </button>
    );
  }

  if (spread.key === "cross" && spread.positions.length === 10) {
    return <CrossLayout w={desk ? 82 : 56} slot={(i, w, crossing) => slot(i, w, true, crossing)} />;
  }
  const slots = spread.positions.map((_, i) => slot(i, cardWidth, slim, false));
  // three stand in even columns whatever their places are called: with love's long names they fell into two and one on a phone
  if (slots.length === 3)
    return (
      <div className={s.three} data-slim={slim || undefined} data-long={spread.positions.some((p) => p.length > 9) || undefined}>
        {slots}
      </div>
    );
  return <div className="flex flex-wrap gap-2 desk:gap-3 justify-center">{slots}</div>;
}

/** For the table round a finished spread (.stage in holo.module.css): what was asked stands beside the cards. Only the Celtic Cross needs a phone's whole width. */
export function useBeside(spread: string | null): string | undefined {
  const phone = usePhone();
  return spread === null || (phone && spread === "cross") ? undefined : spread;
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
