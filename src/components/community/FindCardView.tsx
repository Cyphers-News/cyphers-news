"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { AlmanacLink } from "@/components/almanac/AlmanacLink";
import { NumberEmblems } from "@/components/almanac/NumberEmblems";
import { openInCalculator } from "@/lib/calculator";
import { cleanTags } from "@/lib/community/api";
import type { FindCard, PhraseCard } from "@/lib/community/extras";
import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { MemberLink } from "./ui";
import s from "./post-extra.module.css";

/** From this many characters on a phrase is set smaller, so that it does not fill the screen. */
const LONG = 90;

/**
 * A find from the Log on a post, in its cypher's colour as it is there: the
 * phrase, its number, the cyphers, the marks of the societies whose number
 * it is, and who found it. A phrase from the phrase database has no finder
 * and is not in the Log, so it goes without both; the browser that sent it
 * said its cypher and number, so they are only shown when that is what the
 * cypher makes of the words. `compact`: the small one, in a quoted post.
 */
export function FindCardView({ card: sent, compact = false }: { card: FindCard | PhraseCard; compact?: boolean }) {
  const find = "user_id" in sent ? sent : null;
  const right = !!find || CYPHER_BY_NAME.get(sent.cipher ?? "")?.value(sent.phrase) === sent.value;
  const card = right ? sent : { ...sent, cipher: null, value: null };
  const colour = CYPHER_BY_NAME.get(card.cipher ?? "")?.colour;
  const further = cleanTags(find?.tags, card.cipher);
  return (
    <div className={s.find} data-compact={compact || undefined} style={colour ? ({ "--c": colour } as CSSProperties) : undefined}>
      <div className={s.findTop}>
        <span className="microcap">{find ? "A find from the Log" : right ? "From the phrase database" : "A phrase"}</span>
        <NumberEmblems value={card.value} also={further.map((t) => t.value)} phrase={card.phrase} size={compact ? 20 : 26} />
      </div>
      <div className={s.findMain}>
        {card.value !== null && (
          <span className={s.findNumber} data-long={String(card.value).length > 3 || undefined}>
            <AlmanacLink value={card.value} cipher={card.cipher} />
          </span>
        )}
        <div className={s.findText}>
          <button
            type="button"
            className={s.phrase}
            data-long={card.phrase.length > LONG || undefined}
            title="Put this phrase in the calculator"
            onClick={() => openInCalculator(card.phrase)}
          >
            {card.phrase}
          </button>
          {(card.cipher || further.length > 0) && (
            <div className={s.cyphers}>
              {card.cipher && <span>{card.cipher}</span>}
              {further.map((t) => (
                <span
                  key={t.cipher}
                  className={s.further}
                  data-same={(t.value !== null && t.value === card.value) || undefined}
                  style={{ "--c": CYPHER_BY_NAME.get(t.cipher)?.colour } as CSSProperties}
                >
                  {t.value !== null && (
                    <AlmanacLink value={t.value} cipher={t.cipher} className="num text-inherit">
                      <b className="num">{t.value}</b>
                    </AlmanacLink>
                  )}
                  {t.cipher}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      {find && (
        <div className={s.findEnd}>
          Found by
          <MemberLink id={find.user_id} name={find.name ?? "A member"} avatar={find.avatar} size={22} />
          {!compact && (
            <Link href={`/log?q=${encodeURIComponent(find.phrase.slice(0, 120))}` as never} className={s.open}>
              In the Log
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
