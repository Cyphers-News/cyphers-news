import { useMemo } from "react";
import { saved, useSaved } from "@/lib/reports/saved";
import type { Drawn, Spread } from "./deck.ts";
import { fitName, parseTarot, subtitleOf, tarotText, titleOf, type TarotEntry, type TarotExtras } from "./kept.ts";

export { NAME_MAX, entrySpread, ownName, parseTarot, usualName, wordsOf, type TarotEntry, type TarotExtras } from "./kept.ts";
export { joinNotes } from "./note.ts";

/**
 * The tarot log: readings a member chose to keep. Each is a saved report of
 * kind "tarot" (src/lib/reports/saved.ts), so it shows in Saved reports too
 * and, signed in, is kept in the account. How one is written down and read
 * back, old formats included, is kept.ts.
 */

const lost: Spread = { key: "", name: "Reading", blurb: "", positions: [] };

export const tarotLog = {
  /** Keeps a finished reading; returns its id. */
  add(spread: Spread, cards: Drawn[], question: string, note: string, summary: string, extras: TarotExtras = {}): string {
    const name = fitName(extras.name ?? "");
    return saved.addText("tarot", name || titleOf(spread, question), subtitleOf(cards), tarotText(spread, cards, question, note, summary, extras)).id;
  },
  /** Gives a kept reading a new name (an empty one goes back to its question or spread). */
  rename(e: TarotEntry, name: string) {
    saved.edit(e.id, { title: fitName(name) || titleOf(e.spread ?? lost, e.question) });
  },
  /** Rewrites a kept reading with a new note (and any clarifiers drawn since it was kept). */
  setNote(e: TarotEntry, note: string, summary: string, clarifiers: Drawn[] = e.clarifiers) {
    saved.edit(e.id, { text: tarotText(e.spread ?? lost, e.cards, e.question, note, summary, { intention: e.intention, clarifiers }) });
  },
  remove(id: string) {
    saved.remove(id);
  },
};

/** Every kept reading, newest first. */
export function useTarotLog(): TarotEntry[] {
  const list = useSaved();
  return useMemo(() => list.map(parseTarot).filter((e): e is TarotEntry => !!e).sort((a, b) => b.at.localeCompare(a.at)), [list]);
}
