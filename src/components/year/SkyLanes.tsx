"use client";

import { useState, type CSSProperties } from "react";
import { daysInMonth, type Lane } from "@/lib/year/types";
import styles from "./year.module.css";

const SHOWN = 8;

/**
 * The slow transits and the backward runs that touch the month, each a lane
 * across the days it is within orb, in a gradient from the moving planet to
 * the birth planet, with a bright notch on the exact day. A lane opens its
 * exact day (or its first day in the month).
 */
export function SkyLanes({ month, lanes, onPick }: { month: string; lanes: Lane[]; onPick: (day: string) => void }) {
  const [all, setAll] = useState(false);
  const days = daysInMonth(month);
  const first = `${month}-01`;
  const last = `${month}-${String(days).padStart(2, "0")}`;
  const here = lanes.filter((l) => l.end >= first && l.start <= last).sort((a, b) => a.tier - b.tier || a.start.localeCompare(b.start));
  if (here.length === 0) return <p className="m-0 text-tiny text-ink-4">No slow transits or backward runs touch this month.</p>;
  const pos = (day: string) => {
    if (day < first) return 0;
    if (day > last) return 1;
    return (Number(day.slice(8, 10)) - 1) / days;
  };
  const list = all ? here : here.slice(0, SHOWN);
  return (
    <div className="flex flex-col gap-2">
      <ul className={styles.lanes} aria-label="Slow transits and backward runs this month">
        {list.map((l) => {
          const a = pos(l.start);
          const b = l.end > last ? 1 : pos(l.end) + 1 / days;
          const exactHere = l.exact.filter((d) => d >= first && d <= last);
          const target = exactHere[0] ?? (l.start > first ? l.start : first);
          return (
            <li key={l.key}>
              <button
                type="button"
                className={styles.lane}
                title={l.fact}
                aria-label={`${l.title}. ${l.fact}${exactHere.length ? ` Exact on day ${exactHere.map((d) => Number(d.slice(8, 10))).join(" and ")}.` : ""}`}
                onClick={() => onPick(target)}
              >
                <span className={styles.laneLabel}>
                  <span aria-hidden="true" style={{ color: l.colour }}>
                    {l.glyph}
                  </span>{" "}
                  {l.title}
                </span>
                <span className={styles.track} aria-hidden="true">
                  <span className={styles.bar} style={{ left: `${a * 100}%`, width: `${Math.max(1.5, (b - a) * 100)}%`, "--a": l.colour, "--b": l.colourTo } as CSSProperties} />
                  {exactHere.map((d) => (
                    <span key={d} className={styles.notch} style={{ left: `${(pos(d) + 0.5 / days) * 100}%`, "--a": l.colour } as CSSProperties} />
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {here.length > SHOWN && (
        <button type="button" className="self-start border-0 bg-transparent p-0 text-tiny text-primary cursor-pointer" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${here.length}`}
        </button>
      )}
    </div>
  );
}
