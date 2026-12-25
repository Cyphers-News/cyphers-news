"use client";

import { useState, type ReactNode } from "react";
import { addDays, dateSums, dayOfYear, daysInYear, isoWeek, longDate, MONTHS, shortDate, toIso, WEEKDAYS, weekday, type Ymd } from "@/lib/dates/numerology";
import { NOTABLE } from "@/lib/news/notable";
import { kept, KEPT_FULL, MAX_KEPT, useKept } from "./kept-store";
import s from "./dates.module.css";

/**
 * The top of Dates (board 04): the date large on a solid panel, a day back
 * and a day on either side of it, the weekday, day of the year, days left and
 * week above it; Keep and Download beside it; and under it the six sums as one
 * small strip, each total with its root, the root the only thing that glows.
 * A total the community watches is underlined, its meaning in the title.
 */
export function DateHero({
  a,
  today,
  onPick,
  exporting,
  onExport,
  extra,
  children,
}: {
  a: Ymd;
  today: Ymd;
  onPick: (d: Ymd) => void;
  exporting: boolean;
  onExport: () => void;
  /** Buttons beside Keep and Export (Today, Your birthday). */
  extra?: ReactNode;
  /** Under the strip (the universal numbers, the words). */
  children?: ReactNode;
}) {
  const doy = dayOfYear(a);
  const left = daysInYear(a.y) - doy;
  const sums = dateSums(a);
  const week = isoWeek(a);
  const fromToday = Math.round((Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(today.y, today.m - 1, today.d)) / 86_400_000);

  return (
    <section aria-label={`The date: ${longDate(a)}`} className={s.hero}>
      <div className={s.heroTop}>
        <div className={s.heroDate}>
          <button type="button" onClick={() => onPick(addDays(a, -1))} aria-label={`The day before: ${shortDate(addDays(a, -1))}`} title="The day before" className={s.step}>
            ‹
          </button>
          <div className="min-w-0">
            <p className={s.heroKicker}>
              {WEEKDAYS[weekday(a)]} · day {doy} · {left} left · week {week.week}
              {week.year !== a.y ? ` of ${week.year}` : ""}
              <span className={s.heroWhen}>{fromToday === 0 ? "today" : fromToday > 0 ? `in ${plural(fromToday, "day")}` : `${plural(-fromToday, "day")} ago`}</span>
            </p>
            <h2 className={`display ${s.heroTitle}`}>
              {a.d} {MONTHS[a.m - 1]} {a.y}
            </h2>
          </div>
          <button type="button" onClick={() => onPick(addDays(a, 1))} aria-label={`The day after: ${shortDate(addDays(a, 1))}`} title="The day after" className={s.step}>
            ›
          </button>
        </div>
        <div className={s.heroActions}>
          <KeepBox a={a} />
          <button type="button" onClick={onExport} aria-expanded={exporting} aria-controls="date-export" className={`${s.pill} ${exporting ? s.pillOn : ""}`}>
            <span aria-hidden="true">⇩</span> Download
          </button>
          {extra}
        </div>
      </div>

      <ol className={s.strip} aria-label="The date summed six ways">
        {sums.map((x) => {
          const hot = NOTABLE.get(x.total);
          return (
            <li key={x.key} className={s.cell}>
              <span className={s.cellLabel}>{x.label}</span>
              <span className={s.cellNums}>
                <b className={`${s.cellTotal} ${hot ? s.cellHot : ""}`} title={hot ? `${x.total}: ${hot}` : undefined}>
                  {x.total}
                </b>
                <span className={s.cellRoot} title={`Reduced: ${x.reduced}`}>
                  {x.reduced}
                </span>
              </span>
              <span className={s.cellTerms}>{x.terms.replace(/ /g, "")}</span>
            </li>
          );
        })}
      </ol>
      {children}
    </section>
  );
}

function plural(n: number, word: string) {
  return `${n.toLocaleString("en-GB")} ${word}${n === 1 ? "" : "s"}`;
}

/** Keep, beside the date: why it matters in a word or two, then Keep. Kept in this browser, and in the account for a member. */
function KeepBox({ a }: { a: Ymd }) {
  const list = useKept();
  const [label, setLabel] = useState("");
  const [full, setFull] = useState(false);
  const iso = toIso(a);
  // the Year ahead calendar's notes ("n-"/"y-" ids) share this list; a note on the day doesn't mean the day is kept
  const already = list.some((k) => k.iso === iso && !/^[ny]-/.test(k.id));
  return (
    <>
      <form
        className={s.keep}
        onSubmit={(e) => {
          e.preventDefault();
          if (already) return;
          // the account holds 500 rows, the calendar's notes and colours among them: say so instead of keeping one that can't be saved
          if (kept.all().length >= MAX_KEPT) return setFull(true);
          setFull(false);
          kept.add(iso, label.trim() || longDate(a));
          setLabel("");
        }}
      >
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} disabled={already} placeholder={already ? "Kept: in Kept dates, just below" : "Why keep it? A birthday, a sighting"} aria-label={`Why keep ${shortDate(a)}`} className={s.keepInput} />
        <button type="submit" disabled={already} className={s.keepBtn}>
          <span aria-hidden="true">{already ? "✓" : "◆"}</span> {already ? "Kept" : "Keep"}
        </button>
      </form>
      {full && (
        <p role="alert" className={s.keepFull}>
          {KEPT_FULL}
        </p>
      )}
    </>
  );
}
