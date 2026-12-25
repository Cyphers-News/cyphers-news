"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { entrySpread, ownName, type TarotEntry } from "@/lib/tarot/log";
import { buildReading } from "@/lib/tarot/reading";
import { miniBtn } from "@/components/form-styles";
import { KeptFields } from "./KeptFields";
import { ReadingSheet, type SheetHandle } from "./ReadingSheet";
import { SpreadTable, useBeside } from "./SpreadTable";
import { usePersonal } from "./usePersonal";
import s from "./holo.module.css";
import r from "./reading.module.css";

/** When each card turns over: the same timing as "Deal for me" on the Reading tab. */
const dealDelay = (i: number) => 260 + i * 220;

/**
 * A kept reading, opened again: the same page as a fresh one (ReadingSheet.tsx),
 * the download included, with its cards dealt once more under the hero, the
 * same cards in the same places, face down and turning over one by one (the
 * Celtic Cross as a cross). "Deal it again" runs the deal once more. The
 * hero comes first here, where a fresh reading has the table first: it is
 * the cover that was pressed, opened. Opening it saves, changes and sends
 * nothing; the name and the note at the foot change only when they are saved.
 *
 * Tarot reports opens its readings with it. Anywhere else a kept reading
 * reopens (the saved-reports library), read the saved report and pass it in:
 *
 *   import { parseTarot } from "@/lib/tarot/log";
 *   import { TarotReplay } from "@/components/tarot/TarotReplay";
 *   const entry = parseTarot(saved); // a Saved of kind "tarot"; null for anything else
 *   {entry && <TarotReplay entry={entry} id={`saved-${saved.id}`} />}
 *
 * `id` has to be unique on the page. `actions` are the quiet buttons at the
 * reading's foot; `children` stand beside the name and the note (in Tarot
 * reports the collections, in the library what it can do with any reading).
 */
export function TarotReplay({ entry, id = `replay-${entry.id}`, actions, children }: { entry: TarotEntry; id?: string; actions?: ReactNode; children?: ReactNode }) {
  const [round, setRound] = useState(0);
  const sheet = useRef<SheetHandle>(null);
  const spread = useMemo(() => entrySpread(entry), [entry]);
  const reading = useMemo(() => buildReading(spread, entry.cards, entry.question, entry.intention, entry.clarifiers), [spread, entry]);
  const personal = usePersonal(entry.cards, entry.clarifiers, entry.at, entry.id);

  return (
    <ReadingSheet
      ref={sheet}
      id={id}
      reading={reading}
      at={entry.at}
      called={ownName(entry)}
      personal={personal}
      actions={actions}
      table={
        <section className={s.stage} data-beside={useBeside(spread.key)} aria-label={`${spread.name}, dealt again`}>
          <div className={s.again}>
            <p className="eyebrow m-0 flex items-center gap-[0.7em]">
              <span aria-hidden="true" className="text-primary">
                ◆
              </span>
              As you drew it
            </p>
            <button type="button" className={`${miniBtn} min-h-[40px]`} onClick={() => setRound((n) => n + 1)} title="Turn the cards over and deal them again">
              <span aria-hidden="true">↺</span> Deal<i> it</i> again
            </button>
          </div>
          <SpreadTable spread={spread} cards={entry.cards} dealKey={`replay-${round}`} delayOf={dealDelay} onOpen={(i) => sheet.current?.open(i)} />
        </section>
      }
    >
      <section className={r.panel} aria-labelledby={`${id}-yours`}>
        <h3 id={`${id}-yours`} className={r.heading}>
          Make it yours
        </h3>
        <div className={r.yours} data-two={children ? "" : undefined}>
          <KeptFields e={entry} />
          {children && <div>{children}</div>}
        </div>
      </section>
    </ReadingSheet>
  );
}
