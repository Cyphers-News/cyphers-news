"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { openInCalculator, openManyInCalculator } from "@/lib/calculator";
import styles from "../almanac.module.css";

type Picks = { has: (p: string) => boolean; toggle: (p: string) => void };
const PickContext = createContext<Picks | null>(null);

/**
 * The Index page's picks: every decode on it has a tick box, and while any
 * are ticked a bar along the bottom sends them all to the calculator at
 * once. Pressing a phrase itself sends just that one.
 */
export function PickProvider({ children }: { children: ReactNode }) {
  const [picked, setPicked] = useState<string[]>([]);
  const value = useMemo<Picks>(
    () => ({
      has: (p) => picked.includes(p),
      toggle: (p) => setPicked((xs) => (xs.includes(p) ? xs.filter((x) => x !== p) : [...xs, p])),
    }),
    [picked],
  );
  return (
    <PickContext.Provider value={value}>
      {children}
      {picked.length > 0 && (
        <div role="region" aria-label="Picked phrases" className={styles.pickBar}>
          <span className="min-w-0 truncate">
            <b className="font-mono">{picked.length}</b> picked
            <span className="text-ink-3 max-desk:hidden"> · {picked.slice(-3).join(" · ")}</span>
          </span>
          <button type="button" onClick={() => setPicked([])} className={styles.pickClear}>
            Clear
          </button>
          <button type="button" onClick={() => openManyInCalculator(picked)} className={styles.pickGo}>
            Add {picked.length} to calculator
          </button>
        </div>
      )}
    </PickContext.Provider>
  );
}

/** A decode: a tick box to pick it, and the phrase, which sends it to the calculator on its own. */
export function PickPhrase({ phrase }: { phrase: string }) {
  const picks = useContext(PickContext);
  const on = picks?.has(phrase) ?? false;
  return (
    <span className={styles.pick}>
      {picks && <input type="checkbox" checked={on} onChange={() => picks.toggle(phrase)} aria-label={`Pick “${phrase}”`} className={styles.pickBox} />}
      <button type="button" onClick={() => openInCalculator(phrase)} title="Put this phrase in the calculator" className={styles.pickText}>
        {phrase}
      </button>
    </span>
  );
}
