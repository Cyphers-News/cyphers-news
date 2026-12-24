"use client";

import { BOOKMARK_PATH } from "../bookmark-path";
import Link from "next/link";
import { useEffect, useState } from "react";
import { overPage } from "../over-page";
import { keyOf, savedPhrases, useSavedPhrases } from "./saved-store";
import s from "./chart.module.css";

/** Where a saved phrase can be found: the Saved tab on the Log, Bookmarks. */
export const SAVED_HREF = "/saved";

/** A bookmark, drawn (no emoji for save); filled once saved. */
export function SaveIcon({ on = false }: { on?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={s.saveIcon} fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
      <path d={BOOKMARK_PATH} />
    </svg>
  );
}

/**
 * Save someone else's phrase (a member's, or one from the phrase database):
 * it goes to your saved list, the Log's Saved tab under "Bookmarks" (kept
 * on your account once saved_phrases is live, src/components/community/
 * saved-store.ts), and the Dex lists the saved phrases that land on each
 * number you have caught. Press again to take it out. Your own phrases are
 * your calculator history, "History" on the same tab, so
 * your own published phrase has no Save. Saving says where it went, with a
 * way there. `by` is whose it is, shown on the saved list; `compact` is the
 * icon alone.
 */
export function SavePhrase({ phrase, by = "", mine = false, compact = false }: { phrase: string; by?: string | null; mine?: boolean; compact?: boolean }) {
  const list = useSavedPhrases();
  const p = phrase.trim();
  const k = keyOf(p);
  const saved = list.some((e) => e.key === k);
  const [told, setTold] = useState(0);
  useEffect(() => {
    if (!told) return;
    const t = setTimeout(() => setTold(0), 4000);
    return () => clearTimeout(t);
  }, [told]);
  if (mine || !p) return null;
  const label = saved ? `Remove “${p}” from Bookmarks` : `Save “${p}” to Bookmarks`;
  const press = () => {
    if (saved) {
      savedPhrases.remove(p);
      setTold(0);
    } else if (savedPhrases.add(p, by ?? "")) {
      setTold(Date.now());
    }
  };
  return (
    <>
      <button type="button" onClick={press} aria-pressed={saved} aria-label={label} title={label} className={`${s.cardReact} ${s.save} ${saved ? s.cardReactOn : ""}`}>
        <SaveIcon on={saved} />
        {!compact && (saved ? "Saved" : "Save")}
      </button>
      {told > 0 &&
        overPage(
          <div role="status" className={s.saveToast}>
            <span className="truncate">Saved “{p.length > 28 ? `${p.slice(0, 27)}…` : p}”</span>
            <Link href={SAVED_HREF} onClick={() => setTold(0)}>
              See saved
            </Link>
          </div>,
        )}
    </>
  );
}
