"use client";

import type { CSSProperties } from "react";
import { glowMove } from "@/components/astro/Spotlight";
import fx from "@/components/astro/astro.module.css";
import cs from "@/components/community/chart.module.css";
import { RailArrows } from "@/components/legion/RailArrows";
import { useRail } from "@/components/legion/rail";
import { HOLIDAY_COLOUR, holidaysFrom, untilWords } from "@/lib/year/holidays";
import { longDay, shortDay } from "@/lib/year/types";
import styles from "./year.module.css";

/**
 * The next ten holidays in a row of their own: the UK's bank
 * holidays and the days most people mark, each with how far off it is. A
 * tile opens its day. The row swipes, drags with a mouse, and slides with ‹ ›.
 */
export function HolidayRow({ today, onPick }: { today: string; onPick: (day: string) => void }) {
  const list = holidaysFrom(today, 10);
  const { attach, edges, slide, style } = useRail<HTMLOListElement>();
  return (
    <section aria-labelledby="year-holidays" className={`${styles.holidays} print:hidden`}>
      <h2 id="year-holidays" className={styles.holidaysHead}>
        Holidays <span className="text-ink-4">· UK</span>
      </h2>
      <div className={cs.railWrap}>
      <ol ref={attach} style={style} className={`${cs.rail} ${styles.holidayRow}`}>
        {list.map((h) => {
          const when = untilWords(today, h.day);
          return (
            <li key={`${h.day}:${h.name}`}>
              <button
                type="button"
                data-glow=""
                onPointerMove={glowMove}
                className={`${fx.card} ${fx.calm} ${styles.holiday}`}
                style={{ "--a": HOLIDAY_COLOUR, "--b": HOLIDAY_COLOUR } as CSSProperties}
                aria-label={`${h.name}, ${longDay(h.day)}, ${when.toLowerCase()}${h.bank ? ", a bank holiday" : ""}`}
                onClick={() => onPick(h.day)}
              >
                <span className={styles.holidayName}>{h.name.replace(" (bank holiday)", "")}</span>
                <span className={styles.holidayWhen}>
                  {shortDay(h.day)} · {when}
                </span>
                {h.bank && <span className={styles.holidayBank}>Bank holiday</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <RailArrows edges={edges} slide={slide} label="holidays" />
      </div>
    </section>
  );
}
