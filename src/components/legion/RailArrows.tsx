"use client";

import s from "@/components/community/chart.module.css";

/**
 * The ‹ › that slide a rail (rail.ts), over its two ends, each only while
 * there is more that way. Put it beside the rail, inside the same
 * s.railWrap. Hidden on touch screens, where the row swipes.
 */
export function RailArrows({ edges, slide, label }: { edges: { left: boolean; right: boolean }; slide: (dir: -1 | 1) => void; label: string }) {
  return (
    <>
      {edges.left && (
        <button type="button" onClick={() => slide(-1)} className={`${s.railBtn} ${s.railPrev}`} aria-label={`Slide the ${label} back`}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {edges.right && (
        <button type="button" onClick={() => slide(1)} className={`${s.railBtn} ${s.railNext}`} aria-label={`Slide the ${label} on`}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </>
  );
}
