"use client";

import type { CSSProperties } from "react";
import { isSpan } from "@/lib/year/items";
import { monthKey, monthTitle, shortDay, type CalItem } from "@/lib/year/types";
import styles from "./year.module.css";

/**
 * The year as a list: every day with something on it, month by month,
 * from today for twelve months. The full alternative to the grid (and what
 * prints). A row opens its day.
 */
export function AgendaList({ from, to, byDay, onPick }: { from: string; to: string; byDay: Map<string, CalItem[]>; onPick: (day: string) => void }) {
  // a note over several days is listed once, on its first day (or on the first day shown, when it began before)
  const first = [...byDay.keys()].filter((d) => d >= from && d <= to).sort()[0];
  const listed = (d: string) => (byDay.get(d) ?? []).filter((i) => !isSpan(i) || i.day === d || (d === first && i.day < d));
  const days = [...byDay.keys()].filter((d) => d >= from && d <= to && listed(d).length > 0).sort();
  if (days.length === 0) return <p className="m-0 text-small text-ink-3">Nothing in the year ahead under these layers yet. Add a note to a day, or switch on Everything.</p>;
  const months: { month: string; days: string[] }[] = [];
  for (const d of days) {
    const m = monthKey(d);
    if (months[months.length - 1]?.month !== m) months.push({ month: m, days: [] });
    months[months.length - 1].days.push(d);
  }
  return (
    <div className="flex flex-col gap-6">
      {months.map(({ month, days: list }) => (
        <section key={month} aria-labelledby={`agenda-${month}`}>
          <h3 id={`agenda-${month}`} className="m-0 mb-1 display text-[1.6rem] leading-none">
            {monthTitle(month)}
          </h3>
          {list.map((d) => (
            <div key={d} className={styles.agendaDay}>
              <span className="text-small text-ink-3 font-semibold">{shortDay(d)}</span>
              <ul className="m-0 p-0 list-none flex flex-col gap-1 min-w-0">
                {listed(d).map((i) => (
                  <li key={i.key}>
                    <button type="button" className={styles.agendaRow} style={{ "--c": i.colour } as CSSProperties} data-faint={i.faint || undefined} onClick={() => onPick(d)}>
                      <span aria-hidden="true" style={{ color: i.colour }} className="flex-none">
                        {i.glyph}
                      </span>
                      <span className="min-w-0">
                        {i.time && <span className="text-ink-4 text-tiny mr-[0.5em]">{i.time}</span>}
                        {i.title}
                        {isSpan(i) && <span className="text-ink-4 text-tiny"> · to {shortDay(i.end)}</span>}
                        {i.done && <span className="text-ink-4 text-tiny"> · done</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
