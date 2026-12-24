"use client";

import type { CSSProperties } from "react";
import type { Birth } from "@/components/astro/birth-store";
import type { Chart } from "@/lib/astro/chart";
import { MEANING } from "@/lib/numerology/core";
import { nextSolarReturn } from "@/lib/year/items";
import { NUMBER_COLOUR, NUMBERS_LINE, numbersOn, yearTurns } from "@/lib/year/numbers";
import { addDays, dayOf, longDay, shortDay, timeOf } from "@/lib/year/types";
import styles from "./year.module.css";

/**
 * The year in one line: the personal year in force, the day it turns and the
 * solar return, each date a jump to its day. The long readings are in the
 * Text tab; how the year is counted is in the number's tooltip.
 */
export function YearCard({ birth, natal, today, onJump, onEdit, editing = false }: { birth: Birth; natal: Chart | null; today: string; onJump: (day: string) => void; onEdit?: () => void; editing?: boolean }) {
  const n = numbersOn(birth.date, today);
  if (!n) return null;
  const turn = yearTurns(birth.date, addDays(today, 1), addDays(today, 400))[0];
  const sr = natal ? nextSolarReturn(birth, natal, today) : null;
  const colour = NUMBER_COLOUR[n.year] ?? "#a2ff57";
  const title = MEANING[n.year]?.title.toLowerCase();
  return (
    <section aria-label="Your year" className={styles.yearLine} style={{ "--a": colour } as CSSProperties}>
      <span className={styles.yearNum} aria-hidden="true" title={NUMBERS_LINE}>
        {n.year}
      </span>
      <p className="m-0 min-w-0 text-small text-ink-2 leading-snug">
        <strong className="text-ink-1">Personal year {n.year}</strong>
        {title ? `, ${title}` : ""}
        <span className="sr-only"> ({NUMBERS_LINE})</span>
        {turn && (
          <>
            {" "}
            · turns {turn.year} on{" "}
            <button type="button" className={styles.jump} onClick={() => onJump(turn.day)} aria-label={`Turns to ${turn.year} on ${longDay(turn.day)}`}>
              {shortDay(turn.day)}
            </button>
          </>
        )}
        {sr && (
          <>
            {" "}
            · solar return{" "}
            <button type="button" className={styles.jump} onClick={() => onJump(dayOf(sr))} aria-label={`Solar return on ${longDay(dayOf(sr))} at ${timeOf(sr)}`}>
              {shortDay(dayOf(sr))}
            </button>
          </>
        )}
      </p>
      {onEdit && (
        <button
          id="year-edit-birth"
          type="button"
          className={`${styles.edit} print:hidden`}
          onClick={onEdit}
          aria-expanded={editing}
          aria-controls={editing ? "year-edit-form" : undefined}
          aria-label="Edit your birth details"
          title="Edit your birth details"
        >
          ✎
        </button>
      )}
    </section>
  );
}
