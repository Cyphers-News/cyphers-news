import type { ReactNode } from "react";
import type { DayFx } from "@/lib/year/fx";

/*
 * The calendar's little drawings, one for each animation: 24
 * by 24, in one colour (currentColor), solid enough to read at the size of a
 * phone's square. They stand on the tiles, in the corner of a day, and run
 * along a bar; ./DayFx moves them.
 */

const line = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;
const HEART = "M12 20.6C5.3 16 2.8 12.5 2.8 9.1a4.9 4.9 0 0 1 4.9-5c1.8 0 3.3.9 4.3 2.4 1-1.5 2.5-2.4 4.3-2.4a4.9 4.9 0 0 1 4.9 5c0 3.4-2.5 6.9-9.2 11.5z";

// the ball's tiles: the left half, row by row (half-widths of a sphere), and the same mirrored
const BALL = [
  [2.06, 6.25, 0.4, 6.25, 0.4, 8.95, 6.48, 8.95],
  [7.1, 9.75, 4.8, 9.75, 5.56, 12.45, 8.33, 12.45],
  [4, 9.75, 0.4, 9.75, 0.4, 12.45, 4.76, 12.45],
  [8.49, 13.25, 5.66, 13.25, 5.66, 15.95, 8.49, 15.95],
  [4.86, 13.25, 0.4, 13.25, 0.4, 15.95, 4.86, 15.95],
  [8.33, 16.75, 5.56, 16.75, 4.8, 19.45, 7.1, 19.45],
  [4.76, 16.75, 0.4, 16.75, 0.4, 19.45, 4, 19.45],
  [6.48, 20.25, 0.4, 20.25, 0.4, 22.95, 2.06, 22.95],
].flatMap((t) => [-1, 1].map((side) => `M${[0, 2, 4, 6].map((i) => `${(12 + side * t[i]).toFixed(2)} ${t[i + 1]}`).join("L")}z`));

const ART: Record<DayFx, ReactNode> = {
  // a cake with one candle
  birthday: (
    <>
      <path d="M12 1.6c1.4 1.5 2 2.4 2 3.4a2 2 0 0 1-4 0c0-1 .6-1.9 2-3.4z" />
      <rect x="11.1" y="7.6" width="1.8" height="3" rx=".6" />
      <path d="M4.4 14.3v-1a2.7 2.7 0 0 1 2.7-2.7h9.8a2.7 2.7 0 0 1 2.7 2.7v1c-1.1 0-1.4 1.2-2.6 1.2s-1.4-1.2-2.5-1.2-1.4 1.2-2.5 1.2-1.4-1.2-2.5-1.2-1.4 1.2-2.5 1.2-1.5-1.2-2.6-1.2z" />
      <path d="M4.4 16.6c1 0 1.3 1.2 2.6 1.2s1.4-1.2 2.5-1.2 1.4 1.2 2.5 1.2 1.4-1.2 2.5-1.2 1.4 1.2 2.5 1.2 1.6-1.2 2.6-1.2v3.2c0 1-.8 1.8-1.8 1.8H6.2c-1 0-1.8-.8-1.8-1.8z" />
    </>
  ),
  date: <path d={HEART} />,
  // on air: a dot and its waves
  stream: (
    <>
      <circle cx="12" cy="12" r="3.1" />
      <g {...line} strokeWidth="2.2">
        <path d="M7.4 16.6a6.5 6.5 0 0 1 0-9.2M16.6 7.4a6.5 6.5 0 0 1 0 9.2" />
        <path d="M4.2 19.8a11 11 0 0 1 0-15.6M19.8 4.2a11 11 0 0 1 0 15.6" />
      </g>
    </>
  ),
  // a plane climbing to the right
  holiday: <path transform="rotate(-38 12 12)" d="M22.6 12c0-1-.9-1.7-2-1.7h-5.3L9.6 2.6H7.3l2.6 7.7H5.2L3.4 8H1.6l1.2 4-1.2 4h1.8l1.8-2.3h4.7l-2.6 7.7h2.3l5.7-7.7h5.3c1.1 0 2-.7 2-1.7z" />,
  // a rocket on its flame
  launch: (
    <g transform="rotate(38 12 12)">
      <path fillRule="evenodd" d="M12 1.4c3.2 2.5 4.8 5.8 4.8 9.6 0 1.9-.3 3.6-.9 5.1H8.1c-.6-1.5-.9-3.2-.9-5.1 0-3.8 1.6-7.1 4.8-9.6zm0 6.4a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2z" />
      <path d="M6.2 12.3 3.6 15.6v4.1l3.6-2.5a17 17 0 0 1-1-4.9zM17.8 12.3l2.6 3.3v4.1l-3.6-2.5a17 17 0 0 0 1-4.9z" />
      <path d="M9.9 17.6h4.2c0 2-.7 3.5-2.1 5-1.4-1.5-2.1-3-2.1-5z" />
    </g>
  ),
  // a mirror ball on its thread, tile by tile, with a glint
  party: (
    <>
      <rect x="11.4" y="0" width="1.2" height="5.4" />
      {BALL.map((d) => (
        <path key={d} d={d} />
      ))}
      <path d="M20.6 1.4l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z" />
    </>
  ),
  // two notes on one beam
  gig: <path d="M8.2 5.2 20.6 2.4v13.9a3.6 3 0 1 1-2.2-2.7V7.4L10.4 9.2v9.9a3.6 3 0 1 1-2.2-2.7z" />,
  // time running out: a ring, and what is left of the hour in it
  deadline: (
    <>
      <circle cx="12" cy="12" r="9.3" {...line} strokeWidth="2.4" />
      <path d="M12 5.4A6.6 6.6 0 1 1 5.4 12H12z" />
    </>
  ),
  snow: (
    <g {...line} strokeWidth="2">
      <path d="M12 2.4v19.2M3.7 7.2l16.6 9.6M20.3 7.2 3.7 16.8" />
      <path d="M9.4 4.4 12 6.9l2.6-2.5M9.4 19.6l2.6-2.5 2.6 2.5M4.1 11 7.6 10 6.7 6.4M19.9 13l-3.5 1 .9 3.6M17.3 6.4 16.4 10l3.5 1M6.7 17.6l.9-3.6L4.1 13" />
    </g>
  ),
  fireworks: (
    <>
      <g {...line} strokeWidth="2.1">
        <path d="M12 8.4V2.2M12 21.8v-6.2M8.4 12H2.2M21.8 12h-6.2M9.5 9.5 5.9 5.9M18.1 18.1l-3.6-3.6M9.5 14.5l-3.6 3.6M18.1 5.9l-3.6 3.6" />
      </g>
      <circle cx="12" cy="12" r="1.7" />
    </>
  ),
  hearts: <path d={HEART} />,
  shamrocks: (
    <>
      <path d="M12 11.6C8.9 9.6 7.6 8 7.6 6a2.7 2.7 0 0 1 4.4-2A2.7 2.7 0 0 1 16.4 6c0 2-1.3 3.6-4.4 5.6z" />
      <path d="M11.4 12.4c.4 3.7-.1 5.7-1.5 7.1a2.7 2.7 0 0 1-4.6-1.6 2.7 2.7 0 0 1-1.6-4.6c1.4-1.4 3.7-1.7 7.7-.9zM12.6 12.4c4-.8 6.3-.5 7.7.9a2.7 2.7 0 0 1-1.6 4.6 2.7 2.7 0 0 1-4.6 1.6c-1.4-1.4-1.9-3.4-1.5-7.1z" />
      <path d="M12 12.6c0 4 .5 6.6 2.4 9.2" {...line} strokeWidth="1.8" />
    </>
  ),
  // a small friendly ghost
  spooks: <path fillRule="evenodd" d="M12 2.2a7.6 7.6 0 0 0-7.6 7.6v11.6l2.6-1.9 2.5 1.9 2.5-1.9 2.5 1.9 2.5-1.9 2.6 1.9V9.8A7.6 7.6 0 0 0 12 2.2zM9.3 8.2c.8 0 1.4.8 1.4 1.8s-.6 1.8-1.4 1.8S7.9 11 7.9 10s.6-1.8 1.4-1.8zm5.4 0c.8 0 1.4.8 1.4 1.8s-.6 1.8-1.4 1.8-1.4-.8-1.4-1.8.6-1.8 1.4-1.8z" />,
  // an egg with a painted band
  easter: <path fillRule="evenodd" d="M12 1.8c4.1 0 7.6 6.3 7.6 11.7 0 5-3.2 8.7-7.6 8.7s-7.6-3.7-7.6-8.7C4.4 8.1 7.9 1.8 12 1.8zM5.9 12.2l2 2.5 2-2.5 2.1 2.5 2.1-2.5 2 2.5 2-2.5.1 1.3-2.1 2.7-2-2.5-2.1 2.5-2.1-2.5-2 2.5-2.1-2.7z" />,
};

export function FxArt({ kind, className }: { kind: DayFx; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true" focusable="false">
      {ART[kind]}
    </svg>
  );
}

/** The sun a plane flies towards: its rays turn on their own. */
export function Sun({ className, rays }: { className?: string; rays?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="5" />
      <g className={rays} {...line} strokeWidth="2.1">
        <path d="M12 3.6V1.4M12 22.6v-2.2M3.6 12H1.4M22.6 12h-2.2M6.1 6.1 4.5 4.5M19.5 19.5l-1.6-1.6M6.1 17.9l-1.6 1.6M19.5 4.5l-1.6 1.6" />
      </g>
    </svg>
  );
}

/** A bat, for Halloween. */
export function Bat({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 12" fill="currentColor" className={className} aria-hidden="true" focusable="false">
      <path d="M12 3.6c.5-.2 1-.9 1.2-1.9.6.5.9 1.2.9 2 1.5-1.9 5-2.9 9.4-2-1.7.6-2.7 1.8-2.9 3.7-1.2-.8-2.6-.7-3.6.4-.9-.8-2.3-.6-3 .5-.4.7-1 1.8-2 3.6-1-1.8-1.6-2.9-2-3.6-.7-1.1-2.1-1.3-3-.5-1-1.1-2.4-1.2-3.6-.4C3.2 3.5 2.2 2.3.5 1.7c4.4-.9 7.9.1 9.4 2 0-.8.3-1.5.9-2 .2 1 .7 1.7 1.2 1.9z" />
    </svg>
  );
}
