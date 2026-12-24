"use client";

import type { CSSProperties } from "react";
import { openInCalculator } from "@/lib/calculator";
import { cardWhen, checkMatch, cipherColour, entryWord, type LogCard, type MatchCard, type ShareCard } from "@/lib/share/cards";
import s from "./share.module.css";

const LOG_LIGHT = "#3ae1da";

/**
 * A share card in a chat, a group or a lodge (or the preview before it is
 * sent): a calculator match, worked out again here so a number cannot be
 * faked, or a Log entry.
 */
export function ShareCardView({ card, preview }: { card: ShareCard; preview?: boolean }) {
  return card.kind === "match" ? <Match card={card} preview={preview} /> : <Log card={card} />;
}

function Match({ card, preview }: { card: MatchCard; preview?: boolean }) {
  const check = checkMatch(card);
  const colour = cipherColour(card.cipher) ?? "#a2ff57";
  const [first, ...rest] = card.phrases;
  return (
    <div role="group" aria-label={`Match card: ${card.value} in ${card.cipher}`} className={s.card} style={{ "--c": colour } as CSSProperties}>
      <div className={s.kicker}>
        <span>Match</span>
        <span className={s.cipher}>{card.cipher}</span>
        {check.status === "ok" && (
          <span className={s.ok} title="Worked out again here: every phrase comes to this number">
            ✓ adds up
          </span>
        )}
        {check.status === "off" && (
          <span className={s.off} title="Worked out again here, at least one phrase comes to another number">
            doesn&apos;t add up here
          </span>
        )}
        {check.status === "unknown" && (
          <span className={s.unknown} title="A cipher this site does not have, so the number is as sent">
            own cipher
          </span>
        )}
      </div>
      <p className={s.value}>{card.value}</p>
      <ol className={s.phrases}>
        {[first, ...rest].map((p, i) => (
          <li key={`${i}-${p}`}>
            {i > 0 && <span aria-hidden="true" className={s.eq}>=</span>}
            {preview ? (
              <span className={s.phrase}>{p}</span>
            ) : (
              <button type="button" className={s.phrase} title="Open in the calculator" onClick={() => openInCalculator(p)}>
                {p}
              </button>
            )}
            {check.status === "off" && check.values[i] !== card.value && check.values[i] !== null && <span className={s.was}>{check.values[i]} here</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Log({ card }: { card: LogCard }) {
  const numeric = card.entry === "clock" || card.entry === "number" || card.entry === "date";
  return (
    <div role="group" aria-label={`Log card: ${entryWord(card.entry)}, ${card.what}`} className={s.card} style={{ "--c": LOG_LIGHT } as CSSProperties}>
      <div className={s.kicker}>
        <span>From the Log</span>
        <span className={s.cipher}>{entryWord(card.entry)}</span>
      </div>
      <p className={numeric ? s.value : s.what}>{card.what}</p>
      <p className={s.when}>
        {cardWhen(card.at)}
        {card.where && <span> · {card.where}</span>}
      </p>
      {card.note && <p className={s.note}>{card.note}</p>}
    </div>
  );
}
