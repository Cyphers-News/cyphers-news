"use client";

import Link from "next/link";
import { useState } from "react";
import type { Cypher, NumberMode } from "@/lib/cyphers/engine";
import { openInCalculator } from "@/lib/calculator";
import { publishPhrase } from "@/lib/community/publish";
import { Notice } from "@/components/community/ui";
import { RelatedPhrases } from "./RelatedPhrases";
import { Readout } from "./Readout";
import s from "./news.module.css";

export { initials } from "./Readout";

/** What a note is started with when the member presses Decoded it: the words and where they landed. */
export type Decoded = { phrase: string; cipher: string; value: number };

/**
 * What the words pressed in a headline come to: the phrase, its value in
 * every cypher that is on (a notable number starred), and what to do with
 * it. Calculator puts it in the calculator; Publish sends it to Legion as
 * the member's phrase, in the primary cypher; Decoded it starts a note on
 * the story. One of them is the primary: Decoded it where notes are on,
 * else Publish, and Calculator for a visitor, who gets the way to log in
 * for the rest.
 */
export function WordPick({ phrase, cyphers, primary, mode, userId, canNote, onDecoded, onClose }: { phrase: string; cyphers: Cypher[]; primary: Cypher; mode: NumberMode; userId: string | null; canNote: boolean; onDecoded: (d: Decoded) => void; onClose: () => void }) {
  const [related, setRelated] = useState(false);
  const [busy, setBusy] = useState(false);
  // the verdict on the last publish, kept with the phrase it was for: a new pick shows none
  const [said, setSaid] = useState<{ phrase: string; tone: "ok" | "bad"; text: string } | null>(null);
  const note = said?.phrase === phrase ? said : null;

  const values = cyphers.map((cy) => cy.value(phrase, mode));
  const pv = primary.value(phrase, mode);
  const words = phrase.split(/\s+/).length;

  async function publish() {
    if (!userId) return;
    setBusy(true);
    setSaid(null);
    try {
      setSaid({ phrase, tone: "ok", text: await publishPhrase(userId, phrase, primary.name, pv) });
    } catch (e) {
      setSaid({ phrase, tone: "bad", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const calculator = (primaryAction: boolean) => (
    <button type="button" onClick={() => openInCalculator(phrase)} className={primaryAction ? s.sigilBtn : s.rune}>
      {primaryAction && <span aria-hidden="true">◆</span>}
      Calculator
    </button>
  );
  const publishButton = (primaryAction: boolean) => (
    <button type="button" onClick={publish} disabled={busy} className={primaryAction ? s.sigilBtn : s.rune} title={`Publish “${phrase}” to the Log in ${primary.name}`}>
      {primaryAction && <span aria-hidden="true">◆</span>}
      {busy ? "Publishing…" : "Publish"}
    </button>
  );

  return (
    <div className={s.pick} role="region" aria-label={`${phrase} in the cyphers`}>
      <div className={s.pickHead}>
        <span>◆ Your pick</span>
        <button type="button" onClick={onClose} className={s.close} aria-label="Clear the pick">
          ×
        </button>
      </div>
      <p className={s.pickPhrase}>
        {phrase}
        <small>
          {words} {words === 1 ? "word" : "words"}
        </small>
      </p>
      <Readout cyphers={cyphers} values={values} big />
      <div className={s.pickActions}>
        {userId ? (
          <>
            {canNote ? (
              <button type="button" onClick={() => onDecoded({ phrase, cipher: primary.name, value: pv })} className={s.sigilBtn} title="Start a note on this story with these words">
                <span aria-hidden="true">◆</span>
                Decoded it
              </button>
            ) : (
              publishButton(true)
            )}
            <span className={s.runes}>
              {calculator(false)}
              {canNote && publishButton(false)}
            </span>
          </>
        ) : (
          <>
            {calculator(true)}
            <Link href="/login?next=/decode" className={s.runeLink}>
              Log in to publish or note it
            </Link>
          </>
        )}
      </div>
      <button type="button" className={s.findRelated} aria-expanded={related} onClick={() => setRelated(v => !v)}>
        <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        Find related phrases <span aria-hidden="true">{related ? "−" : "+"}</span>
      </button>
      {related && <RelatedPhrases key={phrase + mode + cyphers.map(c => c.name).join("|")} phrase={phrase} cyphers={cyphers} mode={mode} member={!!userId} />}
      {note && (
        <div className={s.pickLine}>
          <Notice tone={note.tone}>{note.text}</Notice>
        </div>
      )}
    </div>
  );
}
