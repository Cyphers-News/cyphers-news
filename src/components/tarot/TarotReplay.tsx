"use client";

import { useMemo, useState } from "react";
import { entrySpread, type TarotEntry } from "@/lib/tarot/log";
import { miniBtn } from "@/components/form-styles";
import { ReadingSheet } from "./ReadingSheet";
import { SpreadTable } from "./SpreadTable";
import { usePersonal } from "./usePersonal";
import s from "./holo.module.css";

/** When each card turns over: the same timing as "Deal for me" on the Reading tab. */
const dealDelay = (i: number) => 260 + i * 220;
/** How long a flip takes (holo.module.css .flipInner). */
const FLIP_MS = 850;

/**
 * A kept reading, dealt again: the same cards land in the same places on the
 * table, face down, and turn over one by one as they did the first time
 * (the Celtic Cross as a cross), with the written reading under them, notes,
 * clarifiers and the "Just for you" lines included. "Deal it again" runs the
 * deal once more. Nothing is saved, changed or sent.
 *
 * The Tarot log opens its readings with it. Anywhere else a kept reading
 * reopens (the saved-reports library), read the saved report and pass it in:
 *
 *   import { parseTarot } from "@/lib/tarot/log";
 *   import { TarotReplay } from "@/components/tarot/TarotReplay";
 *   const entry = parseTarot(saved); // a Saved of kind "tarot"; null for anything else
 *   {entry && <TarotReplay entry={entry} id={`saved-${saved.id}`} />}
 *
 * `id` has to be unique on the page: it names the sheet, its printed copy
 * and each card's line, which a tap on a card on the table scrolls to.
 */
export function TarotReplay({ entry, id = `replay-${entry.id}` }: { entry: TarotEntry; id?: string }) {
  const [round, setRound] = useState(0);
  const spread = useMemo(() => entrySpread(entry), [entry]);
  const personal = usePersonal(entry.cards, entry.clarifiers, entry.at, entry.id);
  const anchor = `${id}-card`;
  // the written reading rises once most of the cards are face up (sooner for a big spread)
  const sheetAfter = Math.min(dealDelay(entry.cards.length - 1) + FLIP_MS, 1400);

  return (
    <div className="flex flex-col gap-4">
      <section className={s.stage} aria-label={`${spread.name}, dealt again`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow m-0 flex items-center gap-[0.7em]">
            <span aria-hidden="true" className="text-primary">
              ◆
            </span>
            As you drew it
          </p>
          <button type="button" className={miniBtn} onClick={() => setRound((n) => n + 1)} title="Turn the cards over and deal them again">
            <span aria-hidden="true">↺</span> Deal it again
          </button>
        </div>
        {entry.question && <p className="m-0 text-small text-ink-2 italic text-center">“{entry.question}”</p>}
        <SpreadTable spread={spread} cards={entry.cards} dealKey={`replay-${round}`} delayOf={dealDelay} anchor={anchor} />
      </section>
      <div className={s.rise} style={{ animationDelay: `${sheetAfter}ms` }}>
        <ReadingSheet
          spread={spread}
          cards={entry.cards}
          question={entry.question}
          at={entry.at}
          note={entry.note}
          id={id}
          intention={entry.intention}
          clarifiers={entry.clarifiers}
          personal={personal}
          anchor={anchor}
        />
      </div>
    </div>
  );
}
