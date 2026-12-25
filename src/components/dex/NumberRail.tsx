"use client";

import type { CSSProperties } from "react";
import { useRail } from "@/components/legion/rail";
import { RailArrows } from "@/components/legion/RailArrows";
import rail from "@/components/community/chart.module.css";
import d from "./dex.module.css";
import s from "./numbers.module.css";

/** Each number's own light, from the house colours. */
const TONES = ["#beff83", "#89e9ff", "#ffe27a", "#ffabd4", "#83f6d1", "#a9ccff"];

/** The most entered numbers as lit tiles in one row that swipes and slides (legion/rail.ts); a press opens what can be done with one. */
export function NumberRail({ rows, selected, onPick }: { rows: { n: number; count: number }[]; selected: number | null; onPick: (n: number) => void }) {
  const { attach, edges, slide, style } = useRail<HTMLDivElement>();
  return (
    <div className={rail.railWrap}>
      <div ref={attach} style={style} className={`${rail.rail} ${rail.tabsRail}`}>
        {rows.map((r, i) => (
          <button
            key={r.n}
            type="button"
            aria-pressed={selected === r.n}
            aria-label={`${r.n}, entered ${r.count === 1 ? "once" : `${r.count} times`}`}
            onClick={() => onPick(r.n)}
            className={`${s.tile} ${d.shine}`}
            style={{ "--tone": TONES[i % TONES.length] } as CSSProperties}
          >
            <strong>{r.n}</strong>
            <span aria-hidden="true">×{r.count}</span>
          </button>
        ))}
      </div>
      <RailArrows edges={edges} slide={slide} label="numbers" />
    </div>
  );
}
